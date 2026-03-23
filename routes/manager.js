const express = require('express');
const router = express.Router();
const Student = require('../models/Student');
const Section = require('../models/Section');
const TechLevel = require('../models/TechLevel');
const QRCode = require('qrcode');
const { authenticate, managerOnly } = require('../middleware/auth');

router.use(authenticate);
router.use(managerOnly);

// --- DASHBOARD STATS ---
router.get('/dashboard-stats', async (req, res) => {
  try {
    const total = await Student.countDocuments();
    const qr = await Student.countDocuments({ qrGenerated: true });
    res.json({ success: true, stats: { totalStudents: total, qrGenerated: qr, qrPending: total - qr } });
  } catch (e) {
    res.status(500).json({ success: false });
  }
});

// --- STUDENT MANAGEMENT ---

// Get all students
router.get('/students', async (req, res) => {
  try {
    const { section, tech, search } = req.query;
    let query = {};
    if (section) query.section = section;
    if (tech) query.tech = tech;
    if (search) {
      const searchRegex = new RegExp(search, 'i');
      query.$or = [
        { fullName: searchRegex },
        { studentId: searchRegex },
        { email: searchRegex }
      ];
    }

    const students = await Student.find(query)
      .select('-pin -qrCodeImage')
      .sort({ createdAt: -1 });

    res.json({ success: true, count: students.length, students });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Error fetching students' });
  }
});

// Get Single Student (FIXED: Search by studentId field)
router.get('/students/:id', async (req, res) => {
  try {
    // Using findOne({ studentId: ... }) instead of findById()
    const student = await Student.findOne({ studentId: req.params.id }).select('+plainPin');
    if (!student) return res.status(404).json({ success: false, message: 'Student not found' });

    res.json({
      success: true,
      student: {
        ...student.toObject(),
        pin: student.plainPin // Show PIN to manager
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Error fetching student' });
  }
});

// Add new student
router.post('/students', async (req, res) => {
  try {
    let { fullName, email, pin, section, tech } = req.body;

    if (!fullName || !email || !pin || !section || !tech) {
      return res.status(400).json({ success: false, message: 'All fields are required' });
    }

    fullName = fullName.trim();
    email = email.toLowerCase().trim();
    const username = fullName.toLowerCase().replace(/\s+/g, ' ').trim();

    const existingUsername = await Student.findOne({ username });
    if (existingUsername) {
      return res.status(400).json({ success: false, message: 'A student with this name already exists.' });
    }

    const existingEmail = await Student.findOne({ email });
    if (existingEmail) {
      return res.status(400).json({ success: false, message: 'Email already exists' });
    }

    const studentId = Student.generateStudentId();

    const student = await Student.create({
      fullName,
      username,
      email,
      pin,
      section,
      tech,
      studentId
    });

    res.status(201).json({
      success: true,
      message: 'Student added successfully',
      student: {
        id: student._id,
        fullName: student.fullName,
        username: student.username,
        email: student.email,
        section: student.section,
        tech: student.tech,
        studentId: student.studentId,
        pin: student.plainPin
      }
    });

  } catch (error) {
    console.error('Add student error:', error);
    res.status(500).json({ success: false, message: 'Error adding student' });
  }
});

// Update Student (FIXED: Search by studentId field)
router.put('/students/:id', async (req, res) => {
  try {
    const { id } = req.params;
    let { fullName, email, pin, section, tech } = req.body;

    // Using findOne({ studentId: ... })
    const student = await Student.findOne({ studentId: id });
    if (!student) return res.status(404).json({ success: false, message: 'Student not found' });

    if (fullName) {
      student.fullName = fullName.trim();
      student.username = fullName.toLowerCase().replace(/\s+/g, ' ').trim();
    }
    if (email) student.email = email.toLowerCase().trim();
    if (pin) student.pin = pin;
    if (section) student.section = section;
    if (tech) student.tech = tech;

    await student.save();

    res.json({
      success: true,
      message: 'Student updated',
      student: {
        ...student.toObject(),
        pin: student.plainPin
      }
    });

  } catch (error) {
    res.status(500).json({ success: false, message: 'Error updating student' });
  }
});

// Delete Student Photo (FIXED: Search by studentId field)
router.delete('/students/:id/photo', async (req, res) => {
  try {
    const student = await Student.findOne({ studentId: req.params.id });
    if (!student) return res.status(404).json({ success: false, message: 'Student not found' });

    student.photo = null;
    await student.save();

    res.json({ success: true, message: 'Photo deleted' });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Error deleting photo' });
  }
});

// Delete Student (FIXED: Search by studentId field)
router.delete('/students/:id', async (req, res) => {
  try {
    const student = await Student.findOneAndDelete({ studentId: req.params.id });
    if (!student) return res.status(404).json({ success: false, message: 'Student not found' });
    res.json({ success: true, message: 'Student deleted' });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Error deleting student' });
  }
});

// --- QR CODE GENERATION ---

// Generate QR for single student
router.get('/generate-qr/:studentId', async (req, res) => {
  try {
    const student = await Student.findOne({ studentId: req.params.studentId }).select('+plainPin');
    if (!student) return res.status(404).json({ success: false, message: 'Student not found' });

    const qrData = JSON.stringify({ studentId: student.studentId });
    const qrCodeUrl = await QRCode.toDataURL(qrData, {
      width: 300, margin: 2, color: { dark: '#16A34A', light: '#FFFFFF' }
    });

    student.qrGenerated = true;
    student.qrCodeImage = qrCodeUrl;
    await student.save();

    res.json({ success: true, qrCodeUrl, student: { fullName: student.fullName, studentId: student.studentId, pin: student.plainPin } });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Error generating QR code' });
  }
});

// Bulk Generate
router.post('/generate-qr-bulk', async (req, res) => {
  try {
    const { section, tech } = req.body;
    let query = { qrGenerated: false };
    if (section) query.section = section;
    if (tech) query.tech = tech;

    const students = await Student.find(query).select('+plainPin');
    if (students.length === 0) return res.status(400).json({ success: false, message: 'No students found' });

    const qrCodes = [];
    for (const student of students) {
      const qrData = JSON.stringify({ studentId: student.studentId });
      const qrCodeUrl = await QRCode.toDataURL(qrData, { width: 200, margin: 2, color: { dark: '#16A34A', light: '#FFFFFF' } });

      student.qrGenerated = true;
      student.qrCodeImage = qrCodeUrl;
      await student.save();

      qrCodes.push({ studentId: student.studentId, fullName: student.fullName, pin: student.plainPin, qrCodeUrl });
    }
    res.json({ success: true, count: qrCodes.length, qrCodes });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Error generating QR codes' });
  }
});

// Saved QR Codes
router.get('/saved-qrs', async (req, res) => {
  try {
    const { section, tech } = req.query;
    let query = { qrGenerated: true, qrCodeImage: { $ne: null } };
    if (section) query.section = section;
    if (tech) query.tech = tech;

    const students = await Student.find(query)
      .select('fullName studentId section tech qrCodeImage plainPin')
      .select('+plainPin')
      .sort({ fullName: 1 });

    const result = students.map(s => ({
      fullName: s.fullName,
      studentId: s.studentId,
      section: s.section,
      tech: s.tech,
      qrCodeImage: s.qrCodeImage,
      pin: s.plainPin
    }));

    res.json({ success: true, count: result.length, students: result });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Error fetching saved QR codes' });
  }
});

// --- SECTIONS & TECH LEVELS MANAGEMENT ---

router.get('/sections', async (req, res) => {
  try {
    const s = await Section.find();
    res.json({ success: true, sections: s });
  } catch (e) {
    res.status(500).json({ success: false })
  }
});

router.post('/sections', async (req, res) => {
  try {
    const { name } = req.body;
    const s = await Section.create({ name: name.trim() });
    res.json({ success: true, section: s });
  } catch (e) {
    res.status(500).json({ success: false })
  }
});

router.delete('/sections/:id', async (req, res) => {
  try {
    await Section.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ success: false })
  }
});

router.get('/tech-levels', async (req, res) => {
  try {
    const t = await TechLevel.find();
    res.json({ success: true, techLevels: t });
  } catch (e) {
    res.status(500).json({ success: false })
  }
});

router.post('/tech-levels', async (req, res) => {
  try {
    const { name } = req.body;
    const t = await TechLevel.create({ name: name.trim() });
    res.json({ success: true, techLevel: t });
  } catch (e) {
    res.status(500).json({ success: false })
  }
});

router.delete('/tech-levels/:id', async (req, res) => {
  try {
    await TechLevel.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ success: false })
  }
});

module.exports = router;