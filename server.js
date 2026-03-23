require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cookieParser = require('cookie-parser');
const path = require('path');

const authRoutes = require('./routes/auth');
const adminRoutes = require('./routes/admin');
const managerRoutes = require('./routes/manager');
const studentRoutes = require('./routes/student');
const reportRoutes = require('./routes/report');

const app = express();

// Middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public')));

// View engine setup for serving HTML
app.set('view engine', 'html');
app.engine('html', require('fs').readFileSync);

// Database connection
const connectDB = require('./config/database');
connectDB();

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/manager', managerRoutes);
app.use('/api/student', studentRoutes);
app.use('/api/report', reportRoutes);

// Serve HTML pages
const pages = [
  '/', '/admin-login', '/manager-login', '/student-login',
  '/dashboard', '/scan', '/attendance-today', '/generate-report',
  '/manage-dashboard', '/add-student', '/edit-student', 
  '/manage-sections', '/generate-qr', '/student-dashboard',
  '/attendance-history', '/profile-upload'
];

pages.forEach(route => {
  app.get(route, (req, res) => {
    const pageMap = {
      '/': 'admin-login',
      '/admin-login': 'admin-login',
      '/manager-login': 'manager-login',
      '/student-login': 'student-login',
      '/dashboard': 'dashboard',
      '/scan': 'scan',
      '/attendance-today': 'attendance-today',
      '/generate-report': 'generate-report',
      '/manage-dashboard': 'manage-dashboard',
      '/add-student': 'add-student',
      '/edit-student': 'edit-student',
      '/manage-sections': 'manage-sections',
      '/generate-qr': 'generate-qr',
      '/student-dashboard': 'student-dashboard',
      '/attendance-history': 'attendance-history',
      '/profile-upload': 'profile-upload'
    };
    res.sendFile(path.join(__dirname, 'public', 'views', `${pageMap[route]}.html`));
  });
});

// Report page with token
app.get('/report/:token', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'views', 'report.html'));
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ 
    success: false, 
    message: 'Something went wrong!',
    error: process.env.NODE_ENV === 'development' ? err.message : undefined
  });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`TheSchoolMonitor running on port ${PORT}`);
});

module.exports = app;