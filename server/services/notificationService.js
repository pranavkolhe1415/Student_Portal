const Notification = require('../models/Notification');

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
  return Notification.insertMany(docs);
}

module.exports = { notifyUsers };
