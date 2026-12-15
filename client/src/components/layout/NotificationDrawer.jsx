import { AnimatePresence, motion } from 'framer-motion';
import { Bell, CheckCheck, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export function NotificationDrawer({ open, onClose, notifications = [], onMarkRead, onMarkAllRead }) {
  const navigate = useNavigate();
  const safeNotifications = Array.isArray(notifications) ? notifications : [];

  function handleSelect(item) {
    if (!item?.isRead && item?._id) onMarkRead(item._id);
    if (item?.link) navigate(item.link);
    onClose();
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="drawer-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.aside
            className="drawer-panel"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-panel__header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Bell size={18} color="#4f46e5" />
                <h3 className="modal-panel__title">Notifications</h3>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <button type="button" className="btn btn--ghost btn--sm" onClick={onMarkAllRead}>
                  <CheckCheck size={14} /> Mark all read
                </button>
                <button type="button" className="icon-btn" style={{ width: 32, height: 32 }} onClick={onClose}>
                  <X size={16} />
                </button>
              </div>
            </div>

            <div style={{ flex: 1, overflowY: 'auto' }}>
              {safeNotifications.length === 0 ? (
                <div className="empty-state">
                  <Bell size={26} />
                  <div>You're all caught up!</div>
                </div>
              ) : (
                safeNotifications.map((item, idx) => (
                  <div
                    key={item?._id ?? idx}
                    className={`notif-item ${!item?.isRead ? 'notif-item--unread' : ''}`}
                    onClick={() => handleSelect(item)}
                  >
                    <div
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: '50%',
                        marginTop: 6,
                        flexShrink: 0,
                        background: item?.isRead ? 'transparent' : 'var(--primary)',
                      }}
                    />
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 600, fontSize: 13.5, color: 'var(--text-main)' }}>{item?.title ?? 'Notification'}</div>
                      <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 2 }}>{item?.message ?? ''}</div>
                      <div className="tabular-nums" style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 6 }}>
                        {item?.createdAt ? new Date(item.createdAt).toLocaleString() : ''}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
