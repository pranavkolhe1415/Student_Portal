const Notification = require('../models/Notification');
const { getIO } = require('../socket');

async function notifyUsers({ recipients = [], sender = null, type = 'SYSTEM', title, message, link = '/', metadata = {} }) {
  const uniqueIds = [...new Set(recipients.filter(Boolean).map((id) => id.toString()))];
  if (uniqueIds.length === 0) return [];

  const docs = uniqueIds
    .filter((id) => !sender || id !== sender.toString())
    .map((recipientId) => ({
      recipient: recipientId,
      sender: sender || null,
      type,
      title,
      message,
      link,
      metadata,
    }));

  if (docs.length === 0) return [];
  const inserted = await Notification.insertMany(docs);

  const io = getIO();
  if (io) {
    inserted.forEach((n) => {
      io.to(`user:${n.recipient.toString()}`).emit('notification:new', { notification: n });
    });
  }

  return inserted;
}

module.exports = { notifyUsers };
