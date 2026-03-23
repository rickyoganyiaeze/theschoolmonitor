const express = require('express');
const router = express.Router();
const Student = require('../models/Student');
const Attendance = require('../models/Attendance');
const Report = require('../models/Report');
const { authenticate, adminOnly, checkAttendanceTime, checkLocation } = require('../middleware/auth');
const { v4: uuidv4 } = require('uuid');

// All routes require authentication and admin role
router.use(authenticate);
router.use(adminOnly);

// Scan QR and mark attendance
router.post('/scan', checkAttendanceTime, async (req, res) => {
  try {
    const { studentId, latitude, longitude } = req.body;

    if (!studentId) {
      return res.status(400).json({ success: false, message: 'Student ID is required.' });
    }

    // Find student
    const student = await Student.findOne({ studentId });
    if (!student) {
      return res.status(404).json({ success: false, message: 'Student not found' });
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Check for existing record today
    let existingAttendance = await Attendance.findOne({
      studentId: student.studentId,
      date: today
    });

    const now = new Date();
    const timeNow = now.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    });

    // SCENARIO 1: FIRST SCAN (SIGN IN)
    if (!existingAttendance) {
      const hours = now.getHours();
      const status = hours >= 8 ? 'Late' : 'Present';

      const attendance = await Attendance.create({
        studentId: student.studentId,
        date: today,
        time: timeNow,
        status,
        section: student.section,
        tech: student.tech,
        markedBy: 'admin',
        location: latitude && longitude ? { latitude, longitude } : undefined
      });

      return res.json({
        success: true,
        action: 'check-in', // Frontend will use this
        message: 'Access Granted (Sign In)',
        student: {
          fullName: student.fullName,
          section: student.section,
          tech: student.tech,
          photo: student.photo,
          studentId: student.studentId
        },
        attendance: { time: timeNow, status }
      });
    }

    // SCENARIO 2: ALREADY SIGNED IN, NOW SIGNING OUT
    if (!existingAttendance.checkOut.time) {
      existingAttendance.checkOut.time = timeNow;
      existingAttendance.checkOut.markedBy = 'admin';
      await existingAttendance.save();

      return res.json({
        success: true,
        action: 'check-out', // Frontend will use this
        message: 'Check-Out Successful',
        student: {
          fullName: student.fullName,
          section: student.section,
          tech: student.tech,
          photo: student.photo,
          studentId: student.studentId
        },
        attendance: {
          time: existingAttendance.time, // Original Sign In time
          status: existingAttendance.status,
          checkOutTime: timeNow // New Sign Out time
        }
      });
    }

    // SCENARIO 3: ALREADY SIGNED IN AND SIGNED OUT
    return res.status(200).json({
      success: true,
      action: 'done',
      message: 'Attendance already completed for today',
      student: {
        fullName: student.fullName,
        section: student.section,
        tech: student.tech,
        photo: student.photo,
        studentId: student.studentId
      },
      attendance: {
        time: existingAttendance.time,
        status: existingAttendance.status,
        checkOutTime: existingAttendance.checkOut.time
      }
    });

  } catch (error) {
    console.error('Scan error:', error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// Get student info by QR scan (preview before marking)
router.get('/student/:studentId', async (req, res) => {
  try {
    const student = await Student.findOne({ studentId: req.params.studentId }).select('-pin');

    if (!student) {
      return res.status(404).json({
        success: false,
        message: 'Student not found'
      });
    }

    // Check if attendance already marked today
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const existingAttendance = await Attendance.findOne({
      studentId: student.studentId,
      date: today
    });

    res.json({
      success: true,
      student: {
        fullName: student.fullName,
        email: student.email,
        section: student.section,
        tech: student.tech,
        photo: student.photo,
        studentId: student.studentId
      },
      alreadyMarked: !!existingAttendance,
      existingAttendance
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error fetching student data'
    });
  }
});

// Get today's attendance
router.get('/attendance-today', async (req, res) => {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    const { section, tech } = req.query;
    
    // 1. Get all students (for reference and absent list)
    let studentQuery = {};
    if (section) studentQuery.section = section;
    if (tech) studentQuery.tech = tech;
    
    const allStudents = await Student.find(studentQuery).select('studentId fullName section tech photo');
    
    // Create a map for quick lookup
    const studentMap = {};
    allStudents.forEach(s => {
      studentMap[s.studentId] = s;
    });

    // 2. Get attendance records
    let query = { date: today };
    if (section) query.section = section;
    if (tech) query.tech = tech;
    
    const attendance = await Attendance.find(query).sort({ time: 1 });
    
    // 3. Enrich attendance records with student details
    const enrichedAttendance = attendance.map(a => {
      const student = studentMap[a.studentId];
      return {
        _id: a._id,
        studentId: a.studentId,
        time: a.time,
        status: a.status,
        section: a.section,
        tech: a.tech,
        fullName: student ? student.fullName : 'Unknown',
        photo: student ? student.photo : null
      };
    });

    // 4. Prepare Absent List
    const presentIds = attendance.map(a => a.studentId);
    const absent = allStudents
      .filter(s => !presentIds.includes(s.studentId))
      .map(s => ({ 
        studentId: s.studentId, 
        fullName: s.fullName,
        section: s.section,
        tech: s.tech,
        photo: s.photo
      }));
    
    res.json({ 
      success: true, 
      date: today,
      attendance: enrichedAttendance, // Send enriched data
      absent,
      summary: {
        total: allStudents.length,
        present: attendance.filter(a => a.status === 'Present').length,
        late: attendance.filter(a => a.status === 'Late').length,
        absent: absent.length
      }
    });
    
  } catch (error) {
    console.error(error);
    res.status(500).json({ 
      success: false, 
      message: 'Error fetching attendance' 
    });
  }
});

/// ... existing code ...

// Generate report link
router.post('/generate-report', async (req, res) => {
  try {
    let { section, tech, date } = req.body;

    // Check if after 3:15 PM
    const now = new Date();
    const hours = now.getHours();
    const minutes = now.getMinutes();
    const timeInMinutes = hours * 60 + minutes;
    const endTime = 15 * 60 + 15; // 3:15 PM

    if (timeInMinutes < endTime) {
      return res.status(400).json({
        success: false,
        message: 'Reports can only be generated after 3:15 PM'
      });
    }

    // UPDATED: Allow "All" for section and tech
    if (!section || !tech || !date) {
        return res.status(400).json({ success: false, message: 'Please select date and filters' });
    }

    // Generate secure token
    const token = uuidv4();
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours

    const report = await Report.create({
      section, // Can be "All"
      tech,    // Can be "All"
      date: new Date(date),
      token,
      expiresAt,
      createdBy: req.user.id
    });

    const reportUrl = `${req.protocol}://${req.get('host')}/report/${token}`;

    res.json({
      success: true,
      message: 'Report generated successfully',
      reportUrl,
      expiresAt
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({
      success: false,
      message: 'Error generating report'
    });
  }
});

// ... existing code ...

// Get sections and tech levels for filters
router.get('/filters', async (req, res) => {
  try {
    const Section = require('../models/Section');
    const TechLevel = require('../models/TechLevel');

    const sections = await Section.find({ active: true }).sort({ name: 1 });
    const techLevels = await TechLevel.find({ active: true }).sort({ name: 1 });

    res.json({
      success: true,
      sections: sections.map(s => s.name),
      techLevels: techLevels.map(t => t.name)
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error fetching filters'
    });
  }
});

module.exports = router;