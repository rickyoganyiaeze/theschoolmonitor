const mongoose = require('mongoose');

const connectDB = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/theschoolmonitor');
    console.log(`MongoDB Connected: ${conn.connection.host}`);
    
    // Initialize default data
    await initializeDefaultData();
  } catch (error) {
    console.error('Database connection error:', error.message);
    process.exit(1);
  }
};

async function initializeDefaultData() {
  const Section = require('../models/Section');
  const TechLevel = require('../models/TechLevel');
  const Admin = require('../models/Admin');
  
  // Default sections
  const defaultSections = [
    'Bookkeeping', 'Blocklaying', 'Catering', 'Craft Practices',
    'Computer Craft', 'Electronic Work', 'Electrical',
    'Fabrication and Welding', 'Furniture Making', 'Garment Making',
    'Mechanical Craft', 'Motor Vehicle Mechanics', 'Painting and Decoration'
  ];
  
  for (const name of defaultSections) {
    await Section.findOneAndUpdate(
      { name },
      { name, active: true },
      { upsert: true, new: true }
    );
  }
  
  // Default Tech Levels
  const defaultTechLevels = ['Tech 1', 'Tech 2', 'Tech 3'];
  for (const name of defaultTechLevels) {
    await TechLevel.findOneAndUpdate(
      { name },
      { name, active: true },
      { upsert: true, new: true }
    );
  }
  
  // FIX: Clear existing admins and create fresh ones with plain text PINs
  // The Model will automatically hash them
  await Admin.deleteMany({ role: 'admin' });
  await Admin.deleteMany({ role: 'manager' });

  // Create default admin (Model will hash '1234' automatically)
  await Admin.create({ pin: '1234', role: 'admin' });
  console.log('Default admin created with PIN: 1234');
  
  // Create default manager (Model will hash '5678' automatically)
  await Admin.create({ pin: '5678', role: 'manager' });
  console.log('Default manager created with PIN: 5678');
}

module.exports = connectDB;