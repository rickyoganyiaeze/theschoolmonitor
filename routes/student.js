const express = require('express');
const router = express.Router();
const Student = require('../models/Student');
const Attendance = require('../models/Attendance');
const { authenticate, studentOnly } = require('../middleware/auth');

// All routes require authentication and student role
router.use(authenticate);
router.use(studentOnly);

// Get student profile
router.get('/profile', async (req, res) => {
  try {
    const student = await Student.findById(req.user.id).select('-pin');
    
    if (!student) {
      return res.status(404).json({ 
        success: false, 
        message: 'Student not found' 
      });
    }
    
    res.json({ 
      success: true, 
      student 
    });
    
  } catch (error) {
    res.status(500).json({ 
      success: false, 
      message: 'Error fetching profile' 
    });
  }
});

// Get attendance history
router.get('/attendance', async (req, res) => {
  try {
    const { month, year } = req.query;
    
    let query = { studentId: req.user.studentId };
    
    if (month && year) {
      const startDate = new Date(year, month - 1, 1);
      const endDate = new Date(year, month, 0);
      query.date = { $gte: startDate, $lte: endDate };
    }
    
    const attendance = await Attendance.find(query)
      .sort({ date: -1 });
    
    // Calculate statistics
    const present = attendance.filter(a => a.status === 'Present').length;
    const late = attendance.filter(a => a.status === 'Late').length;
    
    res.json({ 
      success: true, 
      attendance,
      stats: {
        total: attendance.length,
        present,
        late
      }
    });
    
  } catch (error) {
    res.status(500).json({ 
      success: false, 
      message: 'Error fetching attendance history' 
    });
  }
});

// Upload passport photo
router.post('/upload-photo', async (req, res) => {
  try {
    const { photo } = req.body; // Base64 encoded image
    
    if (!photo) {
      return res.status(400).json({ 
        success: false, 
        message: 'Photo is required' 
      });
    }
    
    // Validate base64 image
    if (!photo.startsWith('data:image')) {
      return res.status(400).json({ 
        success: false, 
        message: 'Invalid image format' 
      });
    }
    
    // Limit file size (approx 2MB in base64)
    if (photo.length > 2 * 1024 * 1024 * 1.37) {
      return res.status(400).json({ 
        success: false, 
        message: 'Image size should be less than 2MB' 
      });
    }
    
    const student = await Student.findByIdAndUpdate(
      req.user.id,
      { photo },
      { new: true }
    ).select('-pin');
    
    res.json({ 
      success: true, 
      message: 'Photo uploaded successfully',
      student 
    });
    
  } catch (error) {
    res.status(500).json({ 
      success: false, 
      message: 'Error uploading photo' 
    });
  }
});

module.exports = router;