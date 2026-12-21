import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { X, HardDriveDownload, BookOpen } from 'lucide-react';
import { yomiStorage } from '../../services/storage';
import { OfflineChapter } from '../../types';
import { DeleteButton } from '../ui/DeleteButton';

interface OfflineManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onReadChapter: (seriesId: string, chapterId: string) => void;
}

export const OfflineManagerModal: React.FC<OfflineManagerModalProps> = ({
  isOpen,
  onClose,
  onReadChapter,
}) => {
  const [chapters, setChapters] = useState<OfflineChapter[]>([]);
  const stats = yomiStorage.getOfflineStorageStats();

  useEffect(() => {
    if (!isOpen) return;
    void yomiStorage.refreshOfflineCache().then(setChapters);
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#07040C]/80 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, y: 12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        className="w-full max-w-lg rounded-2xl bg-[var(--color-surface)]/95 border border-[var(--color-border)] overflow-hidden shadow-2xl"
      >
        <div className="px-6 py-4 border-b border-[var(--color-border)] flex items-center justify-between">
          <div>
            <h3 className="font-display text-lg font-semibold flex items-center gap-2 text-[var(--color-text)]">
              <HardDriveDownload size={18} className="text-[var(--color-primary)]" />
              Leitura Offline (IndexedDB)
            </h3>
            <p className="text-xs text-[var(--color-text-muted)] font-mono tabular-nums">
              Capítulos armazenados neste dispositivo ({stats.formatted_size})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface-hover)] cursor-pointer transition-colors"
            aria-label="Fechar"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-6 max-h-[65vh] overflow-y-auto space-y-3">
          {chapters.length === 0 ? (
            <p className="text-xs text-[var(--color-text-muted)] text-center py-8">
              Nenhum capítulo salvo para leitura offline ainda.
            </p>
          ) : (
            chapters.map((item) => {
              const series = yomiStorage.getSeriesById(item.series_id);
              return (
                <div
                  key={item.chapter_id}
                  className="p-3.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {series?.cover_url ? (
                      <img
                        src={series.cover_url}
                        alt={item.series_title}
                        className="w-10 h-14 object-cover rounded-lg shrink-0"
                      />
                    ) : (
                      <div className="w-10 h-14 rounded-lg bg-[var(--color-manhwa)]/25 flex items-center justify-center text-xs font-display font-bold shrink-0">
                        {item.series_title.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <h4 className="font-display text-sm font-bold truncate">
                        {item.series_title}
                      </h4>
                      <p className="text-xs text-[var(--color-text-muted)] truncate">
                        Cap. {item.chapter_number} · {item.pages.length} páginas
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        onReadChapter(item.series_id, item.chapter_id);
                        onClose();
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <BookOpen size={13} /> Ler
                    </button>
                    <DeleteButton
                      label="Remover"
                      onConfirm={async () => {
                        await yomiStorage.removeOfflineChapter(item.chapter_id);
                        setChapters(await yomiStorage.refreshOfflineCache());
                      }}
                    />
                  </div>
                </div>
              );
            })
          )}
        </div>
      </motion.div>
    </div>
  );
};
