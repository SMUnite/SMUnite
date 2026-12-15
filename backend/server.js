const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const dotenv = require('dotenv');
const path = require('path');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const seedAdmin = require('./seed');

dotenv.config();

const app = express();

// Security headers
app.use(helmet({ contentSecurityPolicy: false })); // CSP disabled ΓÇö frontend is served separately via Vercel static

// CORS ΓÇö only allow known trusted origins
app.use(cors({
  origin: (origin, callback) => {
    if (!origin) return callback(null, true); // allow mobile apps, curl, Postman
    const allowed = [
      'http://localhost:3000',
      'http://127.0.0.1:3000',
      'http://localhost:4173',
      'http://127.0.0.1:4173',
      'http://localhost:5173',
      'http://127.0.0.1:5173',
      'https://smunite.vercel.app',
    ];
    if (allowed.includes(origin)) return callback(null, true);
    callback(new Error(`CORS: origin ${origin} not allowed`));
  },
  credentials: true,
}));

// Body size limits ΓÇö prevent oversized payload DoS
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// Replay safe responses when an offline mutation is retried.
app.use('/api', require('./middleware/idempotency'));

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
app.use('/api/ranking', require('./routes/ranking'));
app.use('/api/applicationforms', require('./routes/applicationforms'));
app.use('/api/admin', require('./routes/admin'));

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'OK', message: 'SMUnite API is running' });
});

// Supabase wake-up ping — fires after login to prevent cold-start delays on first upload
app.get('/api/ping-supabase', async (req, res) => {
  try {
    const { createClient } = require('@supabase/supabase-js');
    const supabase = createClient(
      process.env.SUPABASE_URL,
      process.env.SUPABASE_SERVICE_KEY
    );
    await supabase.storage.getBucket('documents');
  } catch (_) {
    // intentionally swallowed — goal is to wake the instance, not to surface errors
  }
  res.json({ status: 'ok' });
});
app.get('/api/stats', async (req, res) => {
  try {
    const Partner   = require('./models/Partner');
    const Applicant = require('./models/Applicant');
    const [partners, inboundFaculty, inboundStudent, outboundFaculty, outboundStudent] = await Promise.all([
      Partner.countDocuments(),
      Applicant.countDocuments({ mobilityType: 'IZN Involvement of Faculty', mobilityDirection: 'Inbound' }),
      Applicant.countDocuments({ mobilityType: 'Inbound Foreign Students' }),
      Applicant.countDocuments({ mobilityType: 'IZN Involvement of Faculty', mobilityDirection: 'Outbound' }),
      Applicant.countDocuments({ mobilityType: 'Outbound Filipino Students' }),
    ]);
    res.json({ partners, inboundFaculty, inboundStudent, outboundFaculty, outboundStudent });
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
    await require('./models/IdempotencyRecord').init();
    await seedAdmin();
    const seedRankingConfig = require('./scripts/seedRankingConfig');
    await seedRankingConfig();

    // One-time fix: null out malformed schoolYear values (e.g. "2024-2027")
    try {
      const Applicant = require('./models/Applicant');
      const all = await Applicant.find({ schoolYear: { $exists: true, $ne: null } }).lean();
      const badIds = all
        .filter(doc => {
          const m = (doc.schoolYear || '').match(/^(\d{4})-(\d{4})$/);
          return !m || parseInt(m[2]) !== parseInt(m[1]) + 1;
        })
        .map(doc => doc._id);
      if (badIds.length > 0) {
        await Applicant.updateMany({ _id: { $in: badIds } }, { $set: { schoolYear: null } });
        console.log(`[startup] Fixed ${badIds.length} malformed schoolYear record(s).`);
      }
    } catch (fixErr) {
      console.error('[startup] schoolYear fix error:', fixErr.message);
    }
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
