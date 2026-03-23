const express = require('express');
const router = express.Router();
const Admin = require('../models/Admin');
const Student = require('../models/Student');
const { generateToken } = require('../middleware/auth');

// Admin/Manager Login
router.post('/admin-login', async (req, res) => {
    try {
        const { pin, role } = req.body;

        if (!pin || !role) {
            return res.status(400).json({
                success: false,
                message: 'PIN and role are required.'
            });
        }

        const admin = await Admin.findOne({ role });

        if (!admin) {
            return res.status(401).json({
                success: false,
                message: 'Invalid credentials.'
            });
        }

        const isMatch = await admin.comparePin(pin);

        if (!isMatch) {
            return res.status(401).json({
                success: false,
                message: 'Invalid PIN.'
            });
        }

        // Update last login
        admin.lastLogin = new Date();
        await admin.save();

        // Generate token
        const token = generateToken({
            id: admin._id,
            role: admin.role
        });

        res.cookie('token', token, {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            maxAge: 8 * 60 * 60 * 1000 // 8 hours
        });

        res.json({
            success: true,
            message: 'Login successful',
            role: admin.role,
            token
        });

    } catch (error) {
        console.error('Admin login error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error. Please try again.'
        });
    }
});

// Student Login
router.post('/student-login', async (req, res) => {
  try {
    let { fullName, pin } = req.body;
    
    if (!fullName || !pin) {
      return res.status(400).json({ 
        success: false, 
        message: 'Please enter your Full Name and PIN.' 
      });
    }
    
    // Normalize username: trim, lowercase, collapse multiple spaces
    const username = fullName.trim().toLowerCase().replace(/\s+/g, ' ');
    
    const student = await Student.findOne({ username });
    
    if (!student) {
      return res.status(401).json({ 
        success: false, 
        message: 'Invalid Name or PIN.' 
      });
    }
    
    const isMatch = await student.comparePin(pin);
    
    if (!isMatch) {
      return res.status(401).json({ 
        success: false, 
        message: 'Invalid Name or PIN.' 
      });
    }
    
    const token = generateToken({ 
      id: student._id, 
      studentId: student.studentId,
      role: 'student' 
    });
    
    res.cookie('token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      maxAge: 8 * 60 * 60 * 1000
    });
    
    res.json({ 
      success: true, 
      message: 'Login successful',
      student: {
        fullName: student.fullName,
        studentId: student.studentId,
        section: student.section,
        tech: student.tech
      },
      token
    });
    
  } catch (error) {
    console.error('Student login error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Logout
router.post('/logout', (req, res) => {
    res.clearCookie('token');
    res.json({
        success: true,
        message: 'Logged out successfully.'
    });
});

// Verify token
router.get('/verify', async (req, res) => {
    try {
        const token = req.cookies.token || req.headers.authorization?.split(' ')[1];

        if (!token) {
            return res.status(401).json({
                success: false,
                message: 'No token provided.'
            });
        }

        const decoded = require('../middleware/auth').verifyToken(token);

        if (!decoded) {
            return res.status(401).json({
                success: false,
                message: 'Invalid or expired token.'
            });
        }

        if (decoded.role === 'student') {
            const student = await Student.findById(decoded.id).select('-pin');
            return res.json({
                success: true,
                user: { ...decoded, ...student.toObject() }
            });
        }

        res.json({ success: true, user: decoded });

    } catch (error) {
        res.status(401).json({
            success: false,
            message: 'Invalid token.'
        });
    }
});

module.exports = router;