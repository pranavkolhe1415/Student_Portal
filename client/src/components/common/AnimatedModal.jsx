import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';

export function AnimatedModal({ open, onClose, title, subtitle, children, footer, wide = false }) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={onClose}
        >
          <motion.div
            className={`modal-panel ${wide ? 'modal-panel--wide' : ''}`}
            initial={{ opacity: 0, y: 18, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.97 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-panel__header">
              <div>
                <h3 className="modal-panel__title">{title}</h3>
                {subtitle && <p className="card__subtitle">{subtitle}</p>}
              </div>
              <button type="button" className="icon-btn" onClick={onClose} aria-label="Close modal">
                <X size={17} />
              </button>
            </div>
            <div className="modal-panel__body">{children}</div>
            {footer && <div className="modal-panel__footer">{footer}</div>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
