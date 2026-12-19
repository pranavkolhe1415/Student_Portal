const MessageThread = require('../models/MessageThread');
const Message = require('../models/Message');
const User = require('../models/User');
const { getIO, isUserConnected, isUserActiveInThread, markThreadMessagesRead } = require('../socket');

async function getUnreadCount(req, res, next) {
  try {
    const unreadCount = await Message.countDocuments({
      recipient: req.user._id,
      status: { $ne: 'read' },
    });
    res.json({ unreadCount });
  } catch (err) {
    next(err);
  }
}

async function listThreads(req, res, next) {
  try {
    const filter =
      req.user.role === 'Admin'
        ? { admin: req.user._id }
        : { teacher: req.user._id };

    const threads = await MessageThread.find(filter)
      .populate('teacher', 'name email department employeeId subjects avatarColor')
      .populate('admin', 'name email department employeeId avatarColor')
      .sort({ lastMessageAt: -1 });

    // Attach per-thread unread count & peer active presence
    const threadIds = threads.map((t) => t._id);
    const unreadRows = await Message.aggregate([
      {
        $match: {
          thread: { $in: threadIds },
          recipient: req.user._id,
          status: { $ne: 'read' },
        },
      },
      { $group: { _id: '$thread', count: { $sum: 1 } } },
    ]);
    const unreadMap = new Map(unreadRows.map((r) => [r._id.toString(), r.count]));

    const enriched = threads.map((t) => {
      const obj = t.toObject();
      const peerId = req.user.role === 'Admin' ? t.teacher?._id : t.admin?._id;
      obj.unreadCount = unreadMap.get(t._id.toString()) || 0;
      obj.peerOnline = peerId ? isUserActiveInThread(peerId, t._id) : false;
      return obj;
    });

    const unreadTotal = enriched.reduce((sum, t) => sum + t.unreadCount, 0);
    res.json({ threads: enriched, unreadTotal });
  } catch (err) {
    next(err);
  }
}

async function getThreadMessages(req, res, next) {
  try {
    const thread = await MessageThread.findById(req.params.threadId)
      .populate('teacher', 'name email department employeeId subjects avatarColor')
      .populate('admin', 'name email department employeeId avatarColor');

    if (!thread) {
      return res.status(404).json({ message: 'Message thread not found.' });
    }

    const uid = req.user._id.toString();
    if (thread.teacher._id.toString() !== uid && thread.admin._id.toString() !== uid) {
      return res.status(403).json({ message: 'Access denied to this conversation.' });
    }

    // Opening the thread immediately marks incoming messages as read and notifies sender
    await markThreadMessagesRead(thread._id, req.user._id, req.user.role);

    const messages = await Message.find({ thread: thread._id })
      .populate('sender', 'name role avatarColor')
      .sort({ createdAt: 1 });

    const peerId = req.user.role === 'Admin' ? thread.teacher._id : thread.admin._id;
    const obj = thread.toObject();
    obj.peerOnline = isUserActiveInThread(peerId, thread._id);

    res.json({ thread: obj, messages });
  } catch (err) {
    next(err);
  }
}

async function createThread(req, res, next) {
  try {
    const { subject, body, teacherId } = req.body;
    if (!subject?.trim() || !body?.trim()) {
      return res.status(400).json({ message: 'Subject and message body are required.' });
    }

    let teacherUser;
    let adminUser;

    if (req.user.role === 'Staff') {
      teacherUser = req.user;
      adminUser = await User.findOne({ role: 'Admin', isActive: true }).sort({ createdAt: 1 });
      if (!adminUser) {
        return res.status(404).json({ message: 'No active Admin account found.' });
      }
    } else if (req.user.role === 'Admin') {
      adminUser = req.user;
      teacherUser = await User.findOne({ _id: teacherId, role: 'Staff', isActive: true });
      if (!teacherUser) {
        return res.status(404).json({ message: 'Select an active Teacher / Staff recipient.' });
      }
    } else {
      return res.status(403).json({ message: 'Messaging is restricted to Admin and Staff.' });
    }

    const recipient = req.user.role === 'Staff' ? adminUser : teacherUser;

    const thread = await MessageThread.create({
      teacher: teacherUser._id,
      admin: adminUser._id,
      subject: subject.trim(),
      lastMessagePreview: body.trim().slice(0, 120),
      lastMessageAt: new Date(),
    });

    const now = new Date();
    let initialStatus = 'sent';
    let deliveredAt = null;
    let readAt = null;

    if (isUserActiveInThread(recipient._id, thread._id)) {
      initialStatus = 'read';
      deliveredAt = now;
      readAt = now;
    } else if (isUserConnected(recipient._id)) {
      initialStatus = 'delivered';
      deliveredAt = now;
    }

    const message = await Message.create({
      thread: thread._id,
      sender: req.user._id,
      recipient: recipient._id,
      subject: subject.trim(),
      body: body.trim(),
      status: initialStatus,
      deliveredAt,
      readAt,
    });

    const [populatedThread, populatedMessage] = await Promise.all([
      MessageThread.findById(thread._id)
        .populate('teacher', 'name email department employeeId subjects avatarColor')
        .populate('admin', 'name email department employeeId avatarColor'),
      Message.findById(message._id).populate('sender', 'name role avatarColor'),
    ]);

    const io = getIO();
    if (io) {
      io.to(`user:${recipient._id}`).emit('message:new', {
        thread: populatedThread,
        message: populatedMessage,
      });
      io.to(`user:${recipient._id}`).emit('unread:sync');
      io.to(`user:${req.user._id}`).emit('message:new', {
        thread: populatedThread,
        message: populatedMessage,
      });
    }

    res.status(201).json({ thread: populatedThread, message: populatedMessage });
  } catch (err) {
    next(err);
  }
}

async function sendMessage(req, res, next) {
  try {
    const { body } = req.body;
    if (!body?.trim()) {
      return res.status(400).json({ message: 'Message body is required.' });
    }

    const thread = await MessageThread.findById(req.params.threadId);
    if (!thread) {
      return res.status(404).json({ message: 'Message thread not found.' });
    }

    const uid = req.user._id.toString();
    if (thread.teacher.toString() !== uid && thread.admin.toString() !== uid) {
      return res.status(403).json({ message: 'Access denied to this conversation.' });
    }

    const recipientId = thread.teacher.toString() === uid ? thread.admin : thread.teacher;

    const now = new Date();
    let initialStatus = 'sent';
    let deliveredAt = null;
    let readAt = null;

    if (isUserActiveInThread(recipientId, thread._id)) {
      initialStatus = 'read';
      deliveredAt = now;
      readAt = now;
    } else if (isUserConnected(recipientId)) {
      initialStatus = 'delivered';
      deliveredAt = now;
    }

    const message = await Message.create({
      thread: thread._id,
      sender: req.user._id,
      recipient: recipientId,
      subject: thread.subject,
      body: body.trim(),
      status: initialStatus,
      deliveredAt,
      readAt,
    });

    thread.lastMessagePreview = body.trim().slice(0, 120);
    thread.lastMessageAt = now;
    await thread.save();

    const [populatedThread, populatedMessage] = await Promise.all([
      MessageThread.findById(thread._id)
        .populate('teacher', 'name email department employeeId subjects avatarColor')
        .populate('admin', 'name email department employeeId avatarColor'),
      Message.findById(message._id).populate('sender', 'name role avatarColor'),
    ]);

    const io = getIO();
    if (io) {
      io.to(`user:${recipientId}`).emit('message:new', {
        thread: populatedThread,
        message: populatedMessage,
      });
      io.to(`user:${recipientId}`).emit('unread:sync');
      io.to(`user:${req.user._id}`).emit('message:new', {
        thread: populatedThread,
        message: populatedMessage,
      });
    }

    res.status(201).json({ thread: populatedThread, message: populatedMessage });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getUnreadCount,
  listThreads,
  getThreadMessages,
  createThread,
  sendMessage,
};
