import React from 'react';
import { X, Users } from 'lucide-react';
import { UserProfile } from '../../types';

interface FollowersModalProps {
  isOpen: boolean;
  onClose: () => void;
  targetUser: UserProfile;
  currentUserId: string;
  onSelectUser: (userId: string) => void;
}

export const FollowersModal: React.FC<FollowersModalProps> = ({
  isOpen,
  onClose,
  targetUser,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] p-6 space-y-4 shadow-2xl">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-base font-bold flex items-center gap-2">
            <Users size={18} className="text-[var(--color-primary)]" />
            Rede de @{targetUser.username}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <p className="text-xs text-[var(--color-text-muted)] py-6 text-center">
          Nenhum seguidor registrado até o momento. Compartilhe seu link de indicação para conectar-se com outros leitores do NANQUIM.
        </p>
      </div>
    </div>
  );
};
