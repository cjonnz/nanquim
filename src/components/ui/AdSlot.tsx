import React, { useEffect } from 'react';

interface AdSlotProps {
  adSenseReady: boolean;
  slotId?: string;
  className?: string;
}

export const AdSlot: React.FC<AdSlotProps> = ({ adSenseReady, slotId, className = '' }) => {
  const client = import.meta.env.VITE_ADSENSE_CLIENT as string | undefined;

  useEffect(() => {
    if (!adSenseReady || !client || !slotId) return;
    try {
      const w = window as unknown as { adsbygoogle?: unknown[] };
      w.adsbygoogle = w.adsbygoogle || [];
      w.adsbygoogle.push({});
    } catch {
      // ignore if AdSense script not injected
    }
  }, [adSenseReady, client, slotId]);

  if (!adSenseReady || !client) {
    return null;
  }

  return (
    <aside
      aria-label="Espaço publicitário"
      className={`rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)]/60 p-4 text-center ${className}`}
    >
      <ins
        className="adsbygoogle block"
        style={{ display: 'block' }}
        data-ad-client={client}
        data-ad-slot={slotId || ''}
        data-ad-format="auto"
        data-full-width-responsive="true"
      />
    </aside>
  );
};
