import React, { useState } from 'react';
import { X, FolderPlus } from 'lucide-react';
import { Series } from '../../types';
import { yomiStorage } from '../../services/storage';
import { toast } from '../ui/toaster';

interface CreateCollectionModalProps {
  isOpen: boolean;
  onClose: () => void;
  userId: string;
  allSeries: Series[];
  onCreated: () => void;
}

export const CreateCollectionModal: React.FC<CreateCollectionModalProps> = ({
  isOpen,
  onClose,
  userId,
  allSeries,
  onCreated,
}) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isPublic, setIsPublic] = useState(true);

  if (!isOpen) return null;

  const toggleSeries = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    yomiStorage.createCollection(userId, {
      name: name.trim(),
      description: description.trim(),
      items: selectedIds,
      is_public: isPublic,
    });
    toast.success('Coleção criada com sucesso!');
    setName('');
    setDescription('');
    setSelectedIds([]);
    onCreated();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] overflow-hidden shadow-2xl">
        <div className="px-6 py-4 border-b border-[var(--color-border)] flex items-center justify-between">
          <h3 className="font-display text-base font-bold flex items-center gap-2">
            <FolderPlus size={18} className="text-[var(--color-primary)]" />
            Nova Coleção NANQUIM
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[var(--color-text-muted)] mb-1">
              Nome da Coleção
            </label>
            <input
              type="text"
              required
              maxLength={60}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex.: Favoritos de Ficção Científica"
              className="w-full text-xs px-3 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] focus:outline-none focus:border-[var(--color-primary)]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--color-text-muted)] mb-1">
              Descrição
            </label>
            <textarea
              rows={2}
              maxLength={180}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Tema ou critérios desta lista..."
              className="w-full text-xs p-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] focus:outline-none focus:border-[var(--color-primary)] resize-none"
            />
          </div>

          {allSeries.length > 0 && (
            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-[var(--color-text-muted)]">
                Obras na Coleção ({selectedIds.length})
              </span>
              <div className="max-h-36 overflow-y-auto space-y-1.5 pr-1">
                {allSeries.map((s) => (
                  <label
                    key={s.id}
                    className="flex items-center gap-2.5 p-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] cursor-pointer text-xs"
                  >
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(s.id)}
                      onChange={() => toggleSeries(s.id)}
                      className="accent-[var(--color-primary)]"
                    />
                    <span className="truncate font-medium">{s.title}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          <label className="flex items-center gap-2 text-xs text-[var(--color-text-muted)] cursor-pointer">
            <input
              type="checkbox"
              checked={isPublic}
              onChange={(e) => setIsPublic(e.target.checked)}
              className="accent-[var(--color-primary)]"
            />
            <span>Visível publicamente no perfil</span>
          </label>

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white text-xs font-semibold cursor-pointer"
            >
              Criar Coleção
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
