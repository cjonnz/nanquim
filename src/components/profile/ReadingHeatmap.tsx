import React, { useMemo } from 'react';
import { Flame, Clock, BookOpen } from 'lucide-react';
import { yomiStorage } from '../../services/storage';

export const ReadingHeatmap: React.FC = () => {
  const progresses = yomiStorage.getReadingProgress();

  const daysData = useMemo(() => {
    const days: { date: Date; dateStr: string; count: number; minutes: number }[] = [];
    const today = new Date();
    const activityMap = new Map<string, { count: number; minutes: number }>();

    progresses.forEach((p) => {
      const dateKey = p.last_read_at ? p.last_read_at.split('T')[0] : new Date().toISOString().split('T')[0];
      const current = activityMap.get(dateKey) || { count: 0, minutes: 0 };
      activityMap.set(dateKey, {
        count: current.count + 1,
        minutes: current.minutes + (p.completed ? 12 : 6),
      });
    });

    for (let i = 41; i >= 0; i--) {
      const d = new Date();
      d.setDate(today.getDate() - i);
      const dateStr = d.toISOString().split('T')[0];
      const activity = activityMap.get(dateStr) || { count: 0, minutes: 0 };

      days.push({
        date: d,
        dateStr,
        count: Math.max(0, activity.count),
        minutes: Math.max(0, activity.minutes),
      });
    }

    return days;
  }, [progresses]);

  const currentStreak = useMemo(() => {
    let streak = 0;
    for (let i = daysData.length - 1; i >= 0; i--) {
      if (daysData[i].count > 0) {
        streak++;
      } else if (i === daysData.length - 1) {
        continue;
      } else {
        break;
      }
    }
    return streak;
  }, [daysData]);

  const totalChapters = daysData.reduce((acc, d) => acc + d.count, 0);
  const totalMinutes = daysData.reduce((acc, d) => acc + d.minutes, 0);

  const getHeatColor = (count: number) => {
    if (count === 0) return 'bg-[var(--color-surface-soft)] border border-[var(--color-border)]';
    if (count <= 2) return 'bg-[var(--color-primary)]/30 border border-[var(--color-primary)]/40';
    if (count <= 4) return 'bg-[var(--color-primary)]/60 border border-[var(--color-primary)]/70';
    if (count <= 7) return 'bg-[var(--color-primary)]/85 border border-[var(--color-primary)]';
    return 'bg-[var(--color-primary)] border border-[var(--color-primary)] shadow-[0_0_8px_rgba(241,45,112,0.5)]';
  };

  return (
    <div className="rounded-2xl p-5 bg-[var(--color-surface)] border border-[var(--color-border)] shadow-sm space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[var(--color-border)]">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[var(--color-primary)]/15 text-[var(--color-primary)] flex items-center justify-center">
            <Flame size={20} className="fill-current" />
          </div>
          <div>
            <h3 className="font-display font-bold text-base flex items-center gap-2">
              <span>Ritmo de Leitura</span>
              <span className="text-xs font-sans font-bold text-[var(--color-primary)] px-2 py-0.5 rounded-full bg-[var(--color-primary)]/15 border border-[var(--color-primary)]/30">
                {currentStreak} {currentStreak === 1 ? 'dia seguido' : 'dias seguidos'}
              </span>
            </h3>
            <p className="text-xs text-[var(--color-text-muted)]">
              Histórico real das últimas 6 semanas
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4 text-xs">
          <div className="flex items-center gap-1.5 text-[var(--color-text-muted)]">
            <BookOpen size={14} className="text-[var(--color-primary)]" />
            <span>
              <strong>{totalChapters}</strong> registros recentes
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-[var(--color-text-muted)]">
            <Clock size={14} className="text-amber-400" />
            <span>
              <strong>{Math.round(totalMinutes / 60)}h</strong> estimadas
            </span>
          </div>
        </div>
      </div>

      <div className="overflow-x-auto pb-1 scrollbar-none">
        <div className="min-w-[480px]">
          <div className="grid grid-flow-col grid-rows-7 gap-1.5 w-fit">
            {daysData.map((day) => (
              <div
                key={day.dateStr}
                title={`${day.date.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })}: ${day.count} leitura(s)`}
                className={`w-4 h-4 rounded-xs transition-all hover:scale-125 cursor-pointer relative group ${getHeatColor(day.count)}`}
              >
                <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 hidden group-hover:block z-30 pointer-events-none">
                  <div className="px-2 py-1 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] text-white text-[10px] whitespace-nowrap shadow-lg">
                    {day.date.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })}: {day.count} cap.
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between text-[11px] text-[var(--color-text-muted)] pt-3">
            <span>Últimos 42 dias</span>
            <div className="flex items-center gap-1.5">
              <span>Menos</span>
              <div className="w-3 h-3 rounded-2xs bg-[var(--color-surface-soft)]" />
              <div className="w-3 h-3 rounded-2xs bg-[var(--color-primary)]/30" />
              <div className="w-3 h-3 rounded-2xs bg-[var(--color-primary)]/60" />
              <div className="w-3 h-3 rounded-2xs bg-[var(--color-primary)]" />
              <span>Mais</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
