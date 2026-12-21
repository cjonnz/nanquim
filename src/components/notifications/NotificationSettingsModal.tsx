import React, { useState } from 'react';
import { motion } from 'motion/react';
import { X, Bell } from 'lucide-react';
import { yomiStorage } from '../../services/storage';
import { toast } from '../ui/toaster';

interface NotificationSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const NotificationSettingsModal: React.FC<NotificationSettingsModalProps> = ({
  isOpen,
  onClose,
}) => {
  const [settings, setSettings] = useState(() => yomiStorage.getNotificationSettings());

  if (!isOpen) return null;

  const handleSave = () => {
    yomiStorage.saveNotificationSettings(settings);
    toast.success('Preferências de notificação do NANQUIM atualizadas.');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#07040C]/80 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, y: 12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        className="w-full max-w-md rounded-2xl bg-[var(--color-surface)]/95 border border-[var(--color-border)] p-6 space-y-4 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[var(--color-border)] pb-3.5">
          <h3 className="font-display text-lg font-semibold flex items-center gap-2 text-[var(--color-text)]">
            <Bell size={18} className="text-[var(--color-primary)]" />
            Notificações NANQUIM
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface-hover)] cursor-pointer transition-colors"
            aria-label="Fechar"
          >
            <X size={18} />
          </button>
        </div>

        <div className="space-y-3 text-xs">
          {[
            { key: 'new_chapters' as const, label: 'Novos capítulos das suas séries no NANQUIM' },
            { key: 'community_replies' as const, label: 'Respostas aos seus comentários' },
            { key: 'badges_unlocked' as const, label: 'Conquistas e marcas desbloqueadas' },
            { key: 'system_announcements' as const, label: 'Comunicados editoriais do NANQUIM' },
          ].map((opt) => (
            <label
              key={opt.key}
              className="flex items-center justify-between p-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] cursor-pointer"
            >
              <span>{opt.label}</span>
              <input
                type="checkbox"
                checked={settings[opt.key]}
                onChange={(e) =>
                  setSettings((prev) => ({ ...prev, [opt.key]: e.target.checked }))
                }
                className="accent-[var(--color-primary)]"
              />
            </label>
          ))}
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="btn-yomi-primary px-5 py-2 rounded-xl text-white text-xs font-semibold cursor-pointer"
          >
            Salvar
          </button>
        </div>
      </motion.div>
    </div>
  );
};
