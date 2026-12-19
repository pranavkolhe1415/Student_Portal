const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const User = require('./models/User');
const Message = require('./models/Message');
const MessageThread = require('./models/MessageThread');

const JWT_SECRET = process.env.JWT_SECRET || 'enterprise_student_portal_super_secret_key_change_in_prod';

let ioInstance = null;
const connectedSockets = new Map(); // userId -> Set<socketId>
const activeThreadBySocket = new Map(); // socketId -> { userId, role, threadId }

function addConnectedSocket(userId, socketId) {
  const key = userId.toString();
  if (!connectedSockets.has(key)) connectedSockets.set(key, new Set());
  connectedSockets.get(key).add(socketId);
}

function removeConnectedSocket(userId, socketId) {
  const key = userId.toString();
  const set = connectedSockets.get(key);
  if (!set) return;
  set.delete(socketId);
  if (set.size === 0) connectedSockets.delete(key);
}

function isUserConnected(userId) {
  const set = connectedSockets.get(String(userId));
  return Boolean(set && set.size > 0);
}

function isUserActiveInThread(userId, threadId) {
  const uid = String(userId);
  const tid = String(threadId);
  for (const entry of activeThreadBySocket.values()) {
    if (entry.userId === uid && entry.threadId === tid) {
      return true;
    }
  }
  return false;
}

async function emitPresenceToPeer(threadId, userId, online) {
  if (!ioInstance || !threadId) return;
  const thread = await MessageThread.findById(threadId).select('teacher admin');
  if (!thread) return;
  const peerId =
    thread.teacher.toString() === String(userId)
      ? thread.admin.toString()
      : thread.teacher.toString();

  ioInstance.to(`user:${peerId}`).emit('presence:update', {
    threadId: String(threadId),
    userId: String(userId),
    online: Boolean(online),
  });
}

async function markThreadMessagesRead(threadId, readerId, readerRole) {
  const now = new Date();
  const unread = await Message.find({
    thread: threadId,
    recipient: readerId,
    status: { $ne: 'read' },
  }).select('_id sender');

  if (unread.length === 0) return;

  await Message.updateMany(
    { _id: { $in: unread.map((m) => m._id) } },
    { $set: { status: 'read', deliveredAt: now, readAt: now } }
  );

  if (ioInstance) {
    const senderIds = [...new Set(unread.map((m) => m.sender.toString()))];
    senderIds.forEach((sid) => {
      ioInstance.to(`user:${sid}`).emit('message:read', {
        threadId: String(threadId),
        readerId: String(readerId),
        readerRole,
        readAt: now.toISOString(),
        messageIds: unread.map((m) => m._id.toString()),
      });
    });
    ioInstance.to(`user:${readerId}`).emit('unread:sync');
  }
}

function initSocket(httpServer) {
  ioInstance = new Server(httpServer, {
    cors: {
      origin: process.env.CLIENT_URL || ['http://localhost:5173', 'http://127.0.0.1:5173'],
      credentials: true,
    },
  });

  ioInstance.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) return next(new Error('Unauthorized'));
      const decoded = jwt.verify(token, JWT_SECRET);
      const user = await User.findById(decoded.id).select('_id name role isActive');
      if (!user || !user.isActive) return next(new Error('Unauthorized'));
      socket.user = {
        id: user._id.toString(),
        name: user.name,
        role: user.role,
      };
      next();
    } catch (_err) {
      next(new Error('Invalid token'));
    }
  });

  ioInstance.on('connection', async (socket) => {
    const { id: userId, role } = socket.user;
    socket.join(`user:${userId}`);
    addConnectedSocket(userId, socket.id);

    // Upgrade any 'sent' messages waiting for this user to 'delivered' (double tick)
    try {
      const pending = await Message.find({ recipient: userId, status: 'sent' }).select('_id thread sender');
      if (pending.length > 0) {
        const now = new Date();
        await Message.updateMany(
          { _id: { $in: pending.map((m) => m._id) } },
          { $set: { status: 'delivered', deliveredAt: now } }
        );
        const byThreadAndSender = new Map();
        pending.forEach((m) => {
          const key = `${m.thread}:${m.sender}`;
          if (!byThreadAndSender.has(key)) byThreadAndSender.set(key, { threadId: m.thread.toString(), senderId: m.sender.toString(), messageIds: [] });
          byThreadAndSender.get(key).messageIds.push(m._id.toString());
        });
        byThreadAndSender.forEach(({ threadId, senderId, messageIds }) => {
          ioInstance.to(`user:${senderId}`).emit('message:delivered', {
            threadId,
            messageIds,
            deliveredAt: now.toISOString(),
          });
        });
      }
    } catch (_err) {
      // non-fatal
    }

    socket.on('chat:active', async ({ threadId } = {}) => {
      try {
        if (!threadId) return;
        const prev = activeThreadBySocket.get(socket.id);
        if (prev && prev.threadId !== String(threadId)) {
          activeThreadBySocket.delete(socket.id);
          if (!isUserActiveInThread(userId, prev.threadId)) {
            await emitPresenceToPeer(prev.threadId, userId, false);
          }
        }

        const thread = await MessageThread.findById(threadId).select('teacher admin');
        if (!thread) return;
        if (thread.teacher.toString() !== userId && thread.admin.toString() !== userId) return;

        activeThreadBySocket.set(socket.id, { userId, role, threadId: String(threadId) });

        // Mark unread messages as read immediately in real time
        await markThreadMessagesRead(threadId, userId, role);

        // Notify peer that this user is Online inside this active thread
        await emitPresenceToPeer(threadId, userId, true);

        // Send peer's current presence back to this socket
        const peerId = thread.teacher.toString() === userId ? thread.admin.toString() : thread.teacher.toString();
        socket.emit('presence:state', {
          threadId: String(threadId),
          peerId,
          online: isUserActiveInThread(peerId, threadId),
        });
      } catch (_err) {
        // non-fatal
      }
    });

    socket.on('chat:inactive', async () => {
      try {
        const prev = activeThreadBySocket.get(socket.id);
        if (!prev) return;
        activeThreadBySocket.delete(socket.id);
        if (!isUserActiveInThread(userId, prev.threadId)) {
          await emitPresenceToPeer(prev.threadId, userId, false);
        }
      } catch (_err) {
        // non-fatal
      }
    });

    socket.on('disconnect', async () => {
      removeConnectedSocket(userId, socket.id);
      const prev = activeThreadBySocket.get(socket.id);
      if (prev) {
        activeThreadBySocket.delete(socket.id);
        if (!isUserActiveInThread(userId, prev.threadId)) {
          await emitPresenceToPeer(prev.threadId, userId, false).catch(() => {});
        }
      }
    });
  });

  return ioInstance;
}

function getIO() {
  return ioInstance;
}

module.exports = {
  initSocket,
  getIO,
  isUserConnected,
  isUserActiveInThread,
  markThreadMessagesRead,
};
