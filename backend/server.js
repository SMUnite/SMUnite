const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const dotenv = require('dotenv');
const path = require('path');
const seedAdmin = require('./seed');

dotenv.config();

const app = express();

// Middleware
app.use(cors({
  origin: ['http://localhost:3000', 'http://127.0.0.1:3000', 'http://localhost:5173', 'http://127.0.0.1:5173'],
  credentials: true,
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Static folder for uploads
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/partners', require('./routes/partners'));
app.use('/api/documents', require('./routes/documents'));
app.use('/api/applicants', require('./routes/applicants'));
app.use('/api/activitylogs', require('./routes/activitylogs'));
app.use('/api/reports',      require('./routes/reports'));
app.use('/api/events',       require('./routes/events'));
app.use('/api/memberships',    require('./routes/memberships'));
app.use('/api/chedactivities', require('./routes/chedactivities'));

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'OK', message: 'SMUnite API is running' });
});

// Public stats — used by login page (no auth required)
app.get('/api/stats', async (req, res) => {
  try {
    const Partner   = require('./models/Partner');
    const Applicant = require('./models/Applicant');
    const Document  = require('./models/Document');
    const [partners, applicants, documents] = await Promise.all([
      Partner.countDocuments(),
      Applicant.countDocuments(),
      Document.countDocuments(),
    ]);
    res.json({ partners, applicants, documents });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Connect to MongoDB
mongoose
  .connect(process.env.MONGO_URI)
  .then(async () => {
    console.log('MongoDB connected');
    await seedAdmin();
    const PORT = process.env.PORT || 5000;
    app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
  })
  .catch((err) => {
    console.error('MongoDB connection error:', err.message);
    process.exit(1);
  });
