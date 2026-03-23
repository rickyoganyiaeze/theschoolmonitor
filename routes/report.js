const express = require('express');
const router = express.Router();
const Report = require('../models/Report');
const Student = require('../models/Student');
const Attendance = require('../models/Attendance');

// Get report by token (public access for parents)
router.get('/:token', async (req, res) => {
  try {
    const { token } = req.params;
    
    const report = await Report.findOne({ token });
    
    if (!report) {
      return res.status(404).json({ 
        success: false, 
        message: 'Report not found or has expired' 
      });
    }
    
    // Check if expired
    if (new Date() > report.expiresAt) {
      return res.status(410).json({ 
        success: false, 
        message: 'This report link has expired' 
      });
    }
    
    // Get attendance for the specified date
    const reportDate = new Date(report.date);
    reportDate.setHours(0, 0, 0, 0);
    
    // Build dynamic queries
    let attendanceQuery = { date: reportDate };
    let studentQuery = {};

    // If NOT "All", filter by specific section/tech
    if (report.section !== 'All') {
      attendanceQuery.section = report.section;
      studentQuery.section = report.section;
    }
    if (report.tech !== 'All') {
      attendanceQuery.tech = report.tech;
      studentQuery.tech = report.tech;
    }

    const attendance = await Attendance.find(attendanceQuery).sort({ section: 1, time: 1 });
    
    // UPDATED: Select 'photo' field as well
    const allStudents = await Student.find(studentQuery).select('studentId fullName section tech photo');
    
    // Separate present and absent
    const presentIds = attendance.map(a => a.studentId);

    // Map student details for display
    const studentMap = {};
    allStudents.forEach(s => studentMap[s.studentId] = s);

    const present = attendance.map(a => {
      const student = studentMap[a.studentId];
      return {
        fullName: student?.fullName || 'Unknown',
        section: student?.section || a.section,
        tech: student?.tech || a.tech,
        time: a.time,
        status: a.status,
        photo: student?.photo || null // Include photo
      };
    });
    
    const absent = allStudents
      .filter(s => !presentIds.includes(s.studentId))
      .map(s => ({ 
        fullName: s.fullName, 
        section: s.section,
        tech: s.tech,
        photo: s.photo // Include photo
      }));
    
    res.json({ 
      success: true, 
      report: {
        section: report.section,
        tech: report.tech,
        date: reportDate,
        present,
        absent,
        summary: {
          total: allStudents.length,
          presentCount: present.length,
          absentCount: absent.length
        },
        expiresAt: report.expiresAt
      }
    });
    
  } catch (error) {
    console.error(error);
    res.status(500).json({ 
      success: false, 
      message: 'Error fetching report' 
    });
  }
});

module.exports = router;