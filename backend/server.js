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
  origin: (origin, callback) => {
    // Allow requests with no origin (mobile apps, curl, Postman)
    if (!origin) return callback(null, true);
    const allowed = [
      'http://localhost:3000',
      'http://127.0.0.1:3000',
      'http://localhost:5173',
      'http://127.0.0.1:5173',
      'https://smunite.vercel.app',
    ];
    // Allow any ngrok tunnel URL or any vercel.app subdomain
    if (
      allowed.includes(origin) ||
      /\.ngrok(-free)?\.(app|dev)$/.test(origin) ||
      /\.ngrok\.io$/.test(origin) ||
      /\.vercel\.app$/.test(origin)
    ) {
      return callback(null, true);
    }
    callback(new Error(`CORS: origin ${origin} not allowed`));
  },
  credentials: true,
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Static folder for uploads
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Serve built frontend
const frontendDist = path.join(__dirname, '..', 'frontend', 'dist');
app.use(express.static(frontendDist));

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
app.use('/api/applicationforms', require('./routes/applicationforms'));
app.use('/api/applicationforms', require('./routes/applicationforms'));

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'OK', message: 'SMUnite API is running' });
});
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

// Catch-all: serve React app for any non-API route (client-side routing)
app.get('*', (req, res) => {
  res.sendFile(path.join(frontendDist, 'index.html'));
});

// Connect to MongoDB
mongoose
  .connect(process.env.MONGO_URI)
  .then(async () => {
    console.log('MongoDB connected');
    await seedAdmin();
    // Only listen on a port when running locally (not on Vercel)
    if (process.env.VERCEL !== '1') {
      const PORT = process.env.PORT || 5000;
      app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
    }
  })
  .catch((err) => {
    console.error('MongoDB connection error:', err.message);
    process.exit(1);
  });

// Export app for Vercel serverless
module.exports = app;
