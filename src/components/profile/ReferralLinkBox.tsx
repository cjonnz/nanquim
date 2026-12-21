import React, { useState } from 'react';
import { Copy, Check, Users, Gift } from 'lucide-react';

interface ReferralLinkBoxProps {
  username: string;
}

export const ReferralLinkBox: React.FC<ReferralLinkBoxProps> = ({ username }) => {
  const [copied, setCopied] = useState(false);
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://yomi.app';
  const referralUrl = `${origin}/#/?ref=${encodeURIComponent(username || 'leitor')}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(referralUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      const input = document.createElement('input');
      input.value = referralUrl;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  return (
    <div className="p-5 sm:p-6 rounded-2xl bg-gradient-to-r from-[var(--color-background)] to-[var(--color-surface-elevated)] border border-[var(--color-border)] space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-500/10 text-amber-400 font-mono text-[10px] uppercase font-bold tracking-wider">
            <Gift size={12} />
            Indicação de Amigos
          </div>
          <h3 className="font-display text-base sm:text-lg font-bold text-neutral-100">
            Convide Amigos e Desbloqueie Marcas
          </h3>
          <p className="text-xs text-neutral-400 font-sans leading-relaxed max-w-lg">
            Compartilhe seu link exclusivo com outros leitores. Quando eles entrarem na plataforma, você avança nas conquistas <strong className="text-amber-400">Embaixador NANQUIM</strong> e <strong className="text-amber-400">Líder da Guilda</strong>!
          </p>
        </div>
        <div className="w-12 h-12 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400 hidden sm:flex items-center justify-center shrink-0">
          <Users size={24} />
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
        <div className="flex-1 bg-[var(--color-background)] border border-[var(--color-border)] rounded-xl px-3.5 py-2.5 text-xs font-mono text-neutral-300 truncate select-all">
          {referralUrl}
        </div>
        <button
          onClick={handleCopy}
          className={`px-4 py-2.5 rounded-xl font-semibold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer shrink-0 ${
            copied
              ? 'bg-emerald-500 text-white'
              : 'bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white shadow-md'
          }`}
        >
          {copied ? (
            <>
              <Check size={14} /> Link Copiado!
            </>
          ) : (
            <>
              <Copy size={14} /> Copiar Link
            </>
          )}
        </button>
      </div>
    </div>
  );
};
