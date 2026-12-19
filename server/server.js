const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '.env') });
const http = require('http');
const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const fs = require('fs');

const { connectDB } = require('./config/db');
const { initSocket } = require('./socket');
const { LOCAL_UPLOAD_DIR } = require('./services/storageService');
const { notFound, errorHandler } = require('./middleware/errorHandler');
const User = require('./models/User');
const { seedDatabase } = require('./seed');

const authRoutes = require('./routes/authRoutes');
const adminRoutes = require('./routes/adminRoutes');
const groupRoutes = require('./routes/groupRoutes');
const taskRoutes = require('./routes/taskRoutes');
const submissionRoutes = require('./routes/submissionRoutes');
const meetingRoutes = require('./routes/meetingRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const messageRoutes = require('./routes/messageRoutes');
const classroomRoutes = require('./routes/classroomRoutes');
const studentRoutes = require('./routes/studentRoutes');
const app = express();

app.use(
  cors({
    origin: process.env.CLIENT_URL || ['http://localhost:5173', 'http://127.0.0.1:5173'],
    credentials: true,
  })
);
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(morgan('dev'));

// Ensure placeholder demo upload artifacts exist for seeded file previews
function ensureDemoPlaceholders() {
  const pdfPath = path.join(LOCAL_UPLOAD_DIR, 'demo-placeholder.pdf');
  const zipPath = path.join(LOCAL_UPLOAD_DIR, 'demo-placeholder.zip');
  if (!fs.existsSync(pdfPath)) {
    fs.writeFileSync(
      pdfPath,
      '%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] >> endobj\nxref\n0 4\n0000000000 65535 f \n0000000009 00000 n \n0000000058 00000 n \n0000000115 00000 n \ntrailer << /Size 4 /Root 1 0 R >>\nstartxref\n190\n%%EOF'
    );
  }
  if (!fs.existsSync(zipPath)) {
    fs.writeFileSync(zipPath, 'PK\x05\x06' + '\x00'.repeat(18));
  }
}
ensureDemoPlaceholders();

// Serve uploaded deliverables statically (local Multer mode)
app.use('/uploads', express.static(LOCAL_UPLOAD_DIR));

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'Student Portal Development API',
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/groups', groupRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api/submissions', submissionRoutes);
app.use('/api/meetings', meetingRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/messages', messageRoutes);
app.use('/api/classrooms', classroomRoutes);
app.use('/api/student', studentRoutes);
app.use(notFound);
app.use(errorHandler);

const PORT = Number(process.env.PORT || 5000);

async function startServer() {
  const dbInfo = await connectDB();

  const existingUsers = await User.countDocuments();
  if (existingUsers === 0) {
    console.log('[Server] Empty database detected — running initial seed...');
    await seedDatabase({ clearExisting: false });
  }

  const httpServer = http.createServer(app);
  initSocket(httpServer);

  httpServer.listen(PORT, () => {
    console.log(`[Server] Running on http://localhost:${PORT} with Socket.IO (DB mode: ${dbInfo.isMemory ? 'In-Memory MongoDB' : 'External MongoDB'})`);
  });
}

if (require.main === module) {
  startServer().catch((err) => {
    console.error('[Fatal Startup Error]', err);
    process.exit(1);
  });
}

module.exports = { app, startServer };
