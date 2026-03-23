const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'theschoolmonitor-secret-key-2026';

// Generate JWT Token
const generateToken = (payload, expiresIn = '8h') => {
  return jwt.sign(payload, JWT_SECRET, { expiresIn });
};

// Verify JWT Token
const verifyToken = (token) => {
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch (error) {
    return null;
  }
};

// Authentication middleware
const authenticate = (req, res, next) => {
  const token = req.cookies.token || req.headers.authorization?.split(' ')[1];
  
  if (!token) {
    return res.status(401).json({ 
      success: false, 
      message: 'Access denied. No token provided.' 
    });
  }
  
  const decoded = verifyToken(token);
  
  if (!decoded) {
    return res.status(401).json({ 
      success: false, 
      message: 'Invalid or expired token.' 
    });
  }
  
  req.user = decoded;
  next();
};

// Role-based authorization
const authorize = (...roles) => {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ 
        success: false, 
        message: 'Access denied. Insufficient permissions.' 
      });
    }
    next();
  };
};

// Admin only middleware
const adminOnly = (req, res, next) => {
  if (req.user.role !== 'admin' && req.user.role !== 'manager') {
    return res.status(403).json({ 
      success: false, 
      message: 'Admin access required.' 
    });
  }
  next();
};

// Manager only middleware
const managerOnly = (req, res, next) => {
  if (req.user.role !== 'manager') {
    return res.status(403).json({ 
      success: false, 
      message: 'Manager access required.' 
    });
  }
  next();
};

// Student only middleware
const studentOnly = (req, res, next) => {
  if (req.user.role !== 'student') {
    return res.status(403).json({ 
      success: false, 
      message: 'Student access required.' 
    });
  }
  next();
};

// Check attendance time window
const checkAttendanceTime = (req, res, next) => {
  // --- TESTING MODE ---
  // Set to 'true' to bypass time restrictions (24/7 access)
  // Set to 'false' to enforce normal school hours (6 AM - 3:15 PM)
  const isTestingMode = true; 

  if (isTestingMode) {
    return next(); // Allow access anytime
  }

  // --- PRODUCTION MODE (Original Logic) ---
  const now = new Date();
  const hours = now.getHours();
  const minutes = now.getMinutes();
  const day = now.getDay();
  
  // Check if weekday (Monday = 1, Friday = 5)
  if (day === 0 || day === 6) {
    return res.status(400).json({ 
      success: false, 
      message: 'Attendance is closed on weekends.' 
    });
  }
  
  // Check time window (6:00 AM - 3:15 PM)
  const timeInMinutes = hours * 60 + minutes;
  const startTime = 6 * 60; // 6:00 AM
  const endTime = 15 * 60 + 15; // 3:15 PM
  
  if (timeInMinutes < startTime || timeInMinutes > endTime) {
    return res.status(400).json({ 
      success: false, 
      message: 'Attendance is closed. Only available from 6:00 AM to 3:15 PM on weekdays.' 
    });
  }
  
  next();
};


// Check location (school premises)
const checkLocation = async (req, res, next) => {
  const { latitude, longitude } = req.body;
  
  if (!latitude || !longitude) {
    return res.status(400).json({ 
      success: false, 
      message: 'Location data required.' 
    });
  }
  
  // School coordinates (example - should be configurable)
  const schoolLat = parseFloat(process.env.SCHOOL_LATITUDE) || 6.5244;
  const schoolLng = parseFloat(process.env.SCHOOL_LONGITUDE) || 3.3792;
  const allowedRadius = parseInt(process.env.SCHOOL_RADIUS) || 100; // meters
  
  // Calculate distance using Haversine formula
  const distance = calculateDistance(latitude, longitude, schoolLat, schoolLng);
  
  if (distance > allowedRadius) {
    return res.status(403).json({ 
      success: false, 
      message: 'Access Denied: Not in school premises.' 
    });
  }
  
  req.location = { latitude, longitude };
  next();
};

// Haversine formula for distance calculation
function calculateDistance(lat1, lon1, lat2, lon2) {
  const R = 6371e3; // Earth's radius in meters
  const φ1 = lat1 * Math.PI / 180;
  const φ2 = lat2 * Math.PI / 180;
  const Δφ = (lat2 - lat1) * Math.PI / 180;
  const Δλ = (lon2 - lon1) * Math.PI / 180;

  const a = Math.sin(Δφ/2) * Math.sin(Δφ/2) +
            Math.cos(φ1) * Math.cos(φ2) *
            Math.sin(Δλ/2) * Math.sin(Δλ/2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));

  return R * c; // Distance in meters
}

module.exports = {
  generateToken,
  verifyToken,
  authenticate,
  authorize,
  adminOnly,
  managerOnly,
  studentOnly,
  checkAttendanceTime,
  checkLocation
};