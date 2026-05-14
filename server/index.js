require('dotenv').config();
const path = require('path');
const express = require('express');
const cors = require('cors');
const connectDB = require('./config/db');
const authRoutes = require('./routes/auth');
const resumeRoutes = require('./routes/resume');
const aiRoutes = require('./routes/ai');

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(express.json({ limit: '2mb' }));

// Lightweight health check (e.g. Render / Railway probes)
app.get('/api/health', (req, res) => {
  res.json({ ok: true, service: 'ai-resume-builder' });
});

// API routes
app.use('/api/auth', authRoutes);
app.use('/api/resume', resumeRoutes);
app.use('/api/ai', aiRoutes);

// Static client (SPA-style: serve HTML from client/)
const clientPath = path.join(__dirname, '..', 'client');
app.use(express.static(clientPath));

// Unknown API paths
app.use('/api', (req, res) => {
  res.status(404).json({ success: false, message: 'Not found' });
});

connectDB().then(() => {
  app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
});
