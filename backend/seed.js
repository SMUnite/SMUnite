const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const seedAdmin = async () => {
  try {
    const db = mongoose.connection.db;
    const existing = await db.collection('users').findOne({ email: 'admin@smu.edu' });
    if (existing) {
      console.log('Admin already exists, skipping seed.');
      return;
    }

    // Hash manually and insert directly to avoid double-hashing from pre-save hook
    const salt = await bcrypt.genSalt(10);
    const hash = await bcrypt.hash('Admin@1234', salt);

    await db.collection('users').insertOne({
      name: 'SMUnite',
      email: 'admin@smu.edu',
      password: hash,
      role: 'admin',
      title: 'Administrator',
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    console.log('Admin account created: admin@smu.edu / Admin@1234');
  } catch (err) {
    console.error('Seed error:', err.message);
  }
};

module.exports = seedAdmin;
