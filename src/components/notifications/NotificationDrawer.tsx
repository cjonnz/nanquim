import React from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { X, Bell, CheckCheck } from 'lucide-react';
import { NotificationItem } from '../../types';

interface NotificationDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  notifications: NotificationItem[];
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onOpenSeries?: (seriesId: string) => void;
}

export const NotificationDrawer: React.FC<NotificationDrawerProps> = ({
  isOpen,
  onClose,
  notifications,
  onMarkRead,
  onMarkAllRead,
  onOpenSeries,
}) => {
  const reduced = useReducedMotion();

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="notif-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-xs"
        >
          <motion.aside
            key="notif-panel"
            initial={reduced ? { opacity: 0 } : { x: '100%' }}
            animate={reduced ? { opacity: 1 } : { x: 0 }}
            exit={reduced ? { opacity: 0 } : { x: '100%' }}
            transition={{ type: 'spring', stiffness: 360, damping: 34 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm h-full bg-[#150E20]/98 border-l border-[var(--color-border-strong)] flex flex-col shadow-2xl backdrop-blur-xl"
          >
            <div className="px-5 py-4 border-b border-[var(--color-border)] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Bell size={16} className="text-[var(--color-primary)]" />
                <h3 className="font-display text-xl font-semibold">Notificações</h3>
              </div>
              <div className="flex items-center gap-2">
                {notifications.some((n) => !n.read) && (
                  <button
                    type="button"
                    onClick={onMarkAllRead}
                    className="link-editorial text-[11px] text-[var(--color-primary)] font-medium cursor-pointer"
                  >
                    <CheckCheck size={13} /> Marcar lidas
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Fechar notificações"
                  className="p-1.5 rounded-lg text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface-hover)] transition-colors cursor-pointer"
                >
                  <X size={17} />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
              {notifications.length === 0 ? (
                <div className="py-16 text-center space-y-2">
                  <span className="font-jp text-2xl text-[var(--color-primary)]/35 block">静</span>
                  <p className="text-xs text-[var(--color-text-muted)]">
                    Nenhuma notificação no momento.
                  </p>
                </div>
              ) : (
                notifications.map((item) => (
                  <div
                    key={item.id}
                    onClick={() => {
                      onMarkRead(item.id);
                      if (item.series_id && onOpenSeries) {
                        onOpenSeries(item.series_id);
                        onClose();
                      }
                    }}
                    className={`p-3.5 rounded-xl border transition-colors cursor-pointer space-y-1 ${
                      item.read
                        ? 'bg-[var(--color-background)]/45 border-[var(--color-border)] opacity-70 hover:opacity-100'
                        : 'bg-[#211430]/80 border-[var(--color-primary)]/35 hover:border-[var(--color-primary)]/65'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-xs text-[var(--color-text)]">{item.title}</span>
                      {!item.read && (
                        <span className="font-jp text-[10px] text-[var(--color-primary)]">新</span>
                      )}
                    </div>
                    <p className="text-xs text-[var(--color-text-muted)] leading-relaxed">
                      {item.message}
                    </p>
                  </div>
                ))
              )}
            </div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
