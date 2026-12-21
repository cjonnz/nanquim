import { SeriesFormat } from '../types';

export interface ShowcasePageSpec {
  format: SeriesFormat;
  seriesTitle: string;
  chapterNumber: number;
  chapterTitle: string;
  pageNumber: number;
  totalPages: number;
  variant: 'TITLE' | 'ACTION' | 'DIALOGUE' | 'SILENT' | 'REVEAL' | 'ENDING';
  accentColor: string;
  secondaryColor: string;
  bgTone: string;
  inkTone: string;
  panelTone: string;
  caption: string;
  dialogueLeft?: string;
  dialogueRight?: string;
  sfx?: string;
  nextChapterHint?: string;
  speaker?: string;
}

const pageCache = new Map<string, string>();

function escXml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function wrapText(text: string, maxChars: number, maxLines = 4): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

function renderTspans(
  lines: string[],
  x: number,
  startY: number,
  lineHeight: number,
  anchor: 'start' | 'middle' | 'end' = 'start',
): string {
  return lines
    .map(
      (line, idx) =>
        `<tspan x="${x}" y="${startY + idx * lineHeight}" text-anchor="${anchor}">${escXml(line)}</tspan>`,
    )
    .join('');
}

function renderMangaPage(spec: ShowcasePageSpec): string {
  const W = 900;
  const H = 1200;
  const p = spec.pageNumber;
  const accent = spec.accentColor;
  const sfx = spec.sfx || 'ゴゴゴ';
  const captionLines = wrapText(spec.caption, 44, 3);
  const leftLines = spec.dialogueLeft ? wrapText(spec.dialogueLeft, 24, 4) : [];
  const rightLines = spec.dialogueRight ? wrapText(spec.dialogueRight, 24, 4) : [];

  const speedlines = Array.from({ length: 18 }, (_, i) => {
    const angle = (i * 20 * Math.PI) / 180;
    const x2 = 450 + Math.cos(angle) * 520;
    const y2 = 420 + Math.sin(angle) * 320;
    const strokeW = i % 3 === 0 ? 2.4 : 1.1;
    return `<line x1="450" y1="420" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#141414" stroke-width="${strokeW}" stroke-opacity="0.16"/>`;
  }).join('');

  const topPanel =
    spec.variant === 'ACTION'
      ? `
      <rect x="44" y="48" width="812" height="390" fill="#EAE6DC" stroke="#111111" stroke-width="5"/>
      <g clip-path="url(#p-top)">
        ${speedlines}
        <polygon points="44,350 380,150 610,270 856,95 856,438 44,438" fill="#18181A" opacity="0.92"/>
        <polygon points="280,260 540,120 510,330 220,390" fill="${accent}" opacity="0.18"/>
        <line x1="120" y1="410" x2="770" y2="88" stroke="#F8F5EE" stroke-width="3.2" stroke-opacity="0.72"/>
        <line x1="175" y1="424" x2="825" y2="128" stroke="#F8F5EE" stroke-width="1.6" stroke-opacity="0.5"/>
        <text x="695" y="198" font-family="serif" font-size="68" font-weight="900" fill="#111111" stroke="#F6F3EC" stroke-width="6" paint-order="stroke" transform="rotate(-11 695 198)" text-anchor="middle">${escXml(sfx)}</text>
      </g>`
      : spec.variant === 'ENDING'
        ? `
      <rect x="44" y="48" width="812" height="540" fill="#151517" stroke="#111111" stroke-width="5"/>
      <circle cx="450" cy="318" r="190" fill="none" stroke="${accent}" stroke-width="1.5" stroke-opacity="0.55" stroke-dasharray="10 7"/>
      <circle cx="450" cy="318" r="128" fill="none" stroke="#F6F3EC" stroke-width="1" stroke-opacity="0.25"/>
      <text x="450" y="290" font-family="serif" font-size="22" letter-spacing="8" fill="${accent}" text-anchor="middle">CAPÍTULO ${String(spec.chapterNumber).padStart(2, '0')} · FIM</text>
      <text x="450" y="346" font-family="Georgia, serif" font-size="40" font-weight="700" fill="#F6F3EC" text-anchor="middle">${escXml(spec.chapterTitle)}</text>
      <line x1="330" y1="378" x2="570" y2="378" stroke="${accent}" stroke-width="2"/>
      ${spec.nextChapterHint ? `<text x="450" y="424" font-family="sans-serif" font-size="18" fill="#D5D0C5" text-anchor="middle">${escXml(spec.nextChapterHint)}</text>` : ''}`
        : `
      <rect x="44" y="48" width="812" height="390" fill="url(#halftone)" stroke="#111111" stroke-width="5"/>
      <polygon points="44,335 240,210 385,280 570,155 856,280 856,438 44,438" fill="#1D1D20"/>
      <polygon points="150,245 270,220 355,270 300,438 120,438" fill="#323134" opacity="0.72"/>
      <rect x="640" y="96" width="128" height="220" fill="${accent}" opacity="0.14" stroke="#111111" stroke-width="2"/>
      <circle cx="704" cy="146" r="24" fill="#F6F3EC" stroke="#111111" stroke-width="2"/>
      <text x="115" y="135" font-family="serif" font-size="44" font-weight="900" fill="#111111" opacity="0.8">${escXml(sfx)}</text>`;

  const midPanels =
    spec.variant === 'ENDING'
      ? `
      <rect x="44" y="616" width="812" height="466" fill="#F1EDE4" stroke="#111111" stroke-width="4"/>
      <text x="450" y="790" font-family="Georgia, serif" font-size="24" fill="#1B1B1E" text-anchor="middle">${renderTspans(captionLines, 450, 790, 38, 'middle')}</text>
      <text x="450" y="948" font-family="monospace" font-size="14" letter-spacing="4" fill="#5D5850" text-anchor="middle">NANQUIM · EDIÇÃO DE DEMONSTRAÇÃO · ${escXml(spec.seriesTitle.toUpperCase())}</text>
      <rect x="415" y="976" width="70" height="70" fill="none" stroke="${accent}" stroke-width="3"/>
      <text x="450" y="1025" font-family="serif" font-size="38" fill="${accent}" text-anchor="middle">完</text>`
      : `
      <rect x="44" y="460" width="386" height="330" fill="#F4F1EA" stroke="#111111" stroke-width="5"/>
      <polygon points="44,680 185,565 290,625 430,520 430,790 44,790" fill="#232225"/>
      <path d="M120,680 Q210,590 315,675" fill="none" stroke="${accent}" stroke-width="3" opacity="0.7"/>
      ${
        leftLines.length > 0
          ? `<rect x="70" y="486" width="300" height="${46 + leftLines.length * 26}" rx="44" fill="#FFFFFF" stroke="#111111" stroke-width="3"/>
             <text font-family="sans-serif" font-size="18" font-weight="600" fill="#121212">${renderTspans(leftLines, 220, 522, 26, 'middle')}</text>`
          : ''
      }
      <rect x="452" y="460" width="404" height="330" fill="#1E1E22" stroke="#111111" stroke-width="5"/>
      <circle cx="654" cy="610" r="102" fill="#F6F3EC" opacity="0.92"/>
      <path d="M560,720 Q654,530 748,720" fill="#151517"/>
      ${
        rightLines.length > 0
          ? `<rect x="480" y="486" width="340" height="${46 + rightLines.length * 26}" rx="42" fill="#FFFFFF" stroke="#111111" stroke-width="3"/>
             <text font-family="sans-serif" font-size="18" font-weight="600" fill="#121212">${renderTspans(rightLines, 650, 522, 26, 'middle')}</text>`
          : ''
      }
      <rect x="44" y="812" width="812" height="296" fill="url(#halftone-soft)" stroke="#111111" stroke-width="5"/>
      <path d="M44,980 L300,880 L580,960 L856,855 L856,1108 L44,1108 Z" fill="#161618"/>
      <rect x="78" y="844" width="744" height="122" fill="#FAF7F0" stroke="#111111" stroke-width="3"/>
      <text font-family="Georgia, serif" font-size="22" font-style="italic" fill="#151517">${renderTspans(captionLines, 110, 888, 34, 'start')}</text>
      <text x="802" y="1064" font-family="monospace" font-size="13" letter-spacing="3" fill="#EAE6DC" text-anchor="end">${escXml(spec.speaker || `CENA ${p}`)}</text>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
    <defs>
      <pattern id="halftone" width="12" height="12" patternUnits="userSpaceOnUse">
        <rect width="12" height="12" fill="#EFEBE1"/>
        <circle cx="6" cy="6" r="2.1" fill="#1B1B1D" fill-opacity="0.22"/>
      </pattern>
      <pattern id="halftone-soft" width="14" height="14" patternUnits="userSpaceOnUse">
        <rect width="14" height="14" fill="#F5F1E8"/>
        <circle cx="7" cy="7" r="1.5" fill="#1B1B1D" fill-opacity="0.14"/>
      </pattern>
      <clipPath id="p-top"><rect x="44" y="48" width="812" height="390"/></clipPath>
    </defs>
    <rect width="${W}" height="${H}" fill="#F6F3EC"/>
    <rect x="20" y="20" width="${W - 40}" height="${H - 40}" fill="none" stroke="#111111" stroke-width="1" stroke-opacity="0.22"/>
    ${topPanel}
    ${midPanels}
    <text x="44" y="1156" font-family="monospace" font-size="13" letter-spacing="2" fill="#5A554E">${escXml(spec.seriesTitle.toUpperCase())} · CAP. ${String(spec.chapterNumber).padStart(2, '0')}</text>
    <text x="450" y="1158" font-family="Georgia, serif" font-size="18" font-weight="700" fill="#161618" text-anchor="middle">${String(p).padStart(2, '0')}</text>
    <text x="856" y="1156" font-family="monospace" font-size="13" fill="#5A554E" text-anchor="end">${p}/${spec.totalPages}</text>
  </svg>`;
}

function renderHqPage(spec: ShowcasePageSpec): string {
  const W = 900;
  const H = 1200;
  const p = spec.pageNumber;
  const captionLines = wrapText(spec.caption, 46, 3);
  const leftLines = spec.dialogueLeft ? wrapText(spec.dialogueLeft, 24, 4) : [];
  const rightLines = spec.dialogueRight ? wrapText(spec.dialogueRight, 24, 4) : [];

  const body =
    spec.variant === 'ENDING'
      ? `
      <rect x="42" y="44" width="816" height="1064" fill="${spec.panelTone}" stroke="#0A0A0D" stroke-width="6"/>
      <rect x="42" y="44" width="816" height="1064" fill="url(#hq-grid)" opacity="0.25"/>
      <line x1="120" y1="310" x2="780" y2="310" stroke="${spec.accentColor}" stroke-width="3"/>
      <text x="450" y="270" font-family="monospace" font-size="16" letter-spacing="6" fill="${spec.accentColor}" text-anchor="middle">FINAL DO CAPÍTULO ${String(spec.chapterNumber).padStart(2, '0')}</text>
      <text x="450" y="410" font-family="Georgia, serif" font-size="44" font-weight="700" fill="${spec.inkTone}" text-anchor="middle">${escXml(spec.chapterTitle)}</text>
      <rect x="130" y="490" width="640" height="220" rx="8" fill="#0E1015" fill-opacity="0.72" stroke="${spec.accentColor}" stroke-width="2"/>
      <text font-family="Georgia, serif" font-size="22" fill="#F3EFE6">${renderTspans(captionLines, 450, 565, 36, 'middle')}</text>
      ${spec.nextChapterHint ? `<text x="450" y="810" font-family="monospace" font-size="18" fill="${spec.secondaryColor}" text-anchor="middle">${escXml(spec.nextChapterHint)}</text>` : ''}
      <text x="450" y="1028" font-family="monospace" font-size="13" letter-spacing="4" fill="#9E9A90" text-anchor="middle">NANQUIM · EDIÇÃO HQ · ${escXml(spec.seriesTitle.toUpperCase())}</text>`
      : `
      <!-- Top cinematic panel -->
      <rect x="42" y="44" width="816" height="410" fill="${spec.panelTone}" stroke="#0A0A0D" stroke-width="6"/>
      <rect x="42" y="44" width="816" height="410" fill="url(#hq-sky)"/>
      <circle cx="690" cy="180" r="95" fill="${spec.accentColor}" opacity="0.28"/>
      <polygon points="42,350 180,250 280,295 405,190 540,285 690,220 858,315 858,454 42,454" fill="#0B0C10"/>
      <line x1="88" y1="382" x2="795" y2="382" stroke="${spec.secondaryColor}" stroke-width="2" stroke-opacity="0.5"/>
      <rect x="64" y="68" width="540" height="${34 + captionLines.length * 29}" fill="#F6D57E" stroke="#0B0C10" stroke-width="3"/>
      <text font-family="Georgia, serif" font-size="19" font-weight="700" fill="#141312">${renderTspans(captionLines, 84, 102, 29, 'start')}</text>
      ${spec.sfx ? `<text x="740" y="328" font-family="sans-serif" font-size="44" font-weight="900" font-style="italic" fill="${spec.accentColor}" stroke="#0A0A0D" stroke-width="4" paint-order="stroke" text-anchor="middle">${escXml(spec.sfx)}</text>` : ''}

      <!-- Middle split panels -->
      <rect x="42" y="476" width="484" height="330" fill="#1A1D26" stroke="#0A0A0D" stroke-width="6"/>
      <rect x="42" y="476" width="484" height="330" fill="url(#hq-grid)" opacity="0.18"/>
      <path d="M42,730 L210,590 L380,680 L526,560 L526,806 L42,806 Z" fill="${spec.accentColor}" opacity="0.24"/>
      ${
        leftLines.length > 0
          ? `<rect x="74" y="504" width="352" height="${42 + leftLines.length * 25}" rx="20" fill="#FAF8F2" stroke="#0B0C10" stroke-width="3"/>
             <text font-family="sans-serif" font-size="17" font-weight="700" fill="#141416">${renderTspans(leftLines, 96, 536, 25, 'start')}</text>`
          : ''
      }

      <rect x="546" y="476" width="312" height="330" fill="#111319" stroke="#0A0A0D" stroke-width="6"/>
      <circle cx="702" cy="656" r="88" fill="${spec.secondaryColor}" opacity="0.22"/>
      <circle cx="702" cy="656" r="52" fill="none" stroke="${spec.accentColor}" stroke-width="2.5"/>
      ${
        rightLines.length > 0
          ? `<rect x="566" y="502" width="272" height="${40 + rightLines.length * 24}" rx="18" fill="#FAF8F2" stroke="#0B0C10" stroke-width="3"/>
             <text font-family="sans-serif" font-size="16" font-weight="700" fill="#141416">${renderTspans(rightLines, 702, 534, 24, 'middle')}</text>`
          : ''
      }

      <!-- Bottom wide cliffhanger panel -->
      <rect x="42" y="828" width="816" height="278" fill="#0F1117" stroke="#0A0A0D" stroke-width="6"/>
      <polygon points="42,1025 320,910 610,975 858,885 858,1106 42,1106" fill="${spec.accentColor}" opacity="0.16"/>
      <line x1="42" y1="955" x2="858" y2="955" stroke="${spec.secondaryColor}" stroke-width="1" stroke-opacity="0.28" stroke-dasharray="6 6"/>
      <text x="82" y="1064" font-family="monospace" font-size="14" letter-spacing="3" fill="${spec.inkTone}" opacity="0.82">${escXml(spec.speaker || `QUADRO ${p}`)}</text>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
    <defs>
      <linearGradient id="hq-sky" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${spec.panelTone}"/>
        <stop offset="100%" stop-color="${spec.bgTone}"/>
      </linearGradient>
      <pattern id="hq-grid" width="32" height="32" patternUnits="userSpaceOnUse">
        <path d="M 32 0 L 0 0 0 32" fill="none" stroke="${spec.secondaryColor}" stroke-width="0.8" stroke-opacity="0.3"/>
      </pattern>
    </defs>
    <rect width="${W}" height="${H}" fill="${spec.bgTone}"/>
    ${body}
    <text x="42" y="1156" font-family="monospace" font-size="13" letter-spacing="2" fill="#A7A299">${escXml(spec.seriesTitle.toUpperCase())} · CAP. ${String(spec.chapterNumber).padStart(2, '0')}</text>
    <text x="450" y="1158" font-family="Georgia, serif" font-size="18" font-weight="700" fill="${spec.inkTone}" text-anchor="middle">${String(p).padStart(2, '0')}</text>
    <text x="858" y="1156" font-family="monospace" font-size="13" fill="#A7A299" text-anchor="end">${p}/${spec.totalPages}</text>
  </svg>`;
}

function renderManhwaPage(spec: ShowcasePageSpec): string {
  const W = 860;
  const H = 1480;
  const p = spec.pageNumber;
  const captionLines = wrapText(spec.caption, 42, 4);
  const leftLines = spec.dialogueLeft ? wrapText(spec.dialogueLeft, 26, 4) : [];
  const rightLines = spec.dialogueRight ? wrapText(spec.dialogueRight, 26, 4) : [];

  if (spec.variant === 'ENDING') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
      <defs>
        <linearGradient id="mw-end" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${spec.bgTone}"/>
          <stop offset="50%" stop-color="${spec.panelTone}"/>
          <stop offset="100%" stop-color="#0A0B0F"/>
        </linearGradient>
      </defs>
      <rect width="${W}" height="${H}" fill="url(#mw-end)"/>
      <circle cx="430" cy="540" r="240" fill="${spec.accentColor}" opacity="0.14"/>
      <circle cx="430" cy="540" r="180" fill="none" stroke="${spec.accentColor}" stroke-width="2" stroke-opacity="0.5"/>
      <text x="430" y="490" font-family="monospace" font-size="18" letter-spacing="7" fill="${spec.accentColor}" text-anchor="middle">FIM DO EPISÓDIO ${String(spec.chapterNumber).padStart(2, '0')}</text>
      <text x="430" y="566" font-family="Georgia, serif" font-size="44" font-weight="700" fill="${spec.inkTone}" text-anchor="middle">${escXml(spec.chapterTitle)}</text>
      <text font-family="Georgia, serif" font-size="24" fill="#DDD9CE">${renderTspans(captionLines, 430, 740, 38, 'middle')}</text>
      ${spec.nextChapterHint ? `<rect x="140" y="960" width="580" height="78" rx="39" fill="${spec.accentColor}" fill-opacity="0.18" stroke="${spec.accentColor}" stroke-width="2"/><text x="430" y="1007" font-family="sans-serif" font-size="20" font-weight="600" fill="${spec.inkTone}" text-anchor="middle">${escXml(spec.nextChapterHint)}</text>` : ''}
      <text x="430" y="1390" font-family="monospace" font-size="14" letter-spacing="4" fill="#9E9A90" text-anchor="middle">NANQUIM · WEBTOON VERTICAL · ${p}/${spec.totalPages}</text>
    </svg>`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
    <defs>
      <linearGradient id="mw-bg" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${spec.bgTone}"/>
        <stop offset="48%" stop-color="${spec.panelTone}"/>
        <stop offset="100%" stop-color="${spec.bgTone}"/>
      </linearGradient>
      <radialGradient id="mw-glow" cx="50%" cy="34%" r="48%">
        <stop offset="0%" stop-color="${spec.accentColor}" stop-opacity="0.42"/>
        <stop offset="100%" stop-color="${spec.accentColor}" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="${W}" height="${H}" fill="url(#mw-bg)"/>
    <rect width="${W}" height="${H}" fill="url(#mw-glow)"/>

    <!-- Vertical ribbon geometry -->
    <polygon points="0,280 420,160 860,340 860,590 0,470" fill="#FFFFFF" fill-opacity="0.04"/>
    <polygon points="0,780 860,640 860,960 0,1080" fill="${spec.secondaryColor}" fill-opacity="0.1"/>
    <line x1="88" y1="120" x2="88" y2="1360" stroke="${spec.accentColor}" stroke-width="1.5" stroke-opacity="0.25"/>
    <line x1="772" y1="120" x2="772" y2="1360" stroke="${spec.secondaryColor}" stroke-width="1.5" stroke-opacity="0.25"/>

    <!-- Top atmospheric caption -->
    <rect x="74" y="128" width="712" height="${56 + captionLines.length * 36}" rx="18" fill="#0B0C11" fill-opacity="0.72" stroke="${spec.accentColor}" stroke-width="1.6"/>
    <text font-family="Georgia, serif" font-size="24" fill="${spec.inkTone}">${renderTspans(captionLines, 430, 178, 36, 'middle')}</text>

    <!-- Focal graphic beat -->
    <circle cx="430" cy="610" r="190" fill="none" stroke="${spec.accentColor}" stroke-width="2" stroke-opacity="0.4"/>
    <polygon points="430,450 560,610 430,770 300,610" fill="${spec.secondaryColor}" fill-opacity="0.22" stroke="${spec.inkTone}" stroke-opacity="0.25" stroke-width="2"/>
    ${spec.sfx ? `<text x="430" y="628" font-family="sans-serif" font-size="52" font-weight="800" fill="${spec.inkTone}" fill-opacity="0.88" letter-spacing="6" text-anchor="middle">${escXml(spec.sfx)}</text>` : ''}

    <!-- Staggered vertical scroll speech bubbles -->
    ${
      leftLines.length > 0
        ? `<rect x="64" y="838" width="460" height="${54 + leftLines.length * 32}" rx="34" fill="#FAF9F6" stroke="#111115" stroke-width="2.5"/>
           <text font-family="sans-serif" font-size="21" font-weight="600" fill="#141418">${renderTspans(leftLines, 294, 886, 32, 'middle')}</text>`
        : ''
    }
    ${
      rightLines.length > 0
        ? `<rect x="336" y="1090" width="460" height="${54 + rightLines.length * 32}" rx="34" fill="#12141C" stroke="${spec.accentColor}" stroke-width="2.5"/>
           <text font-family="sans-serif" font-size="21" font-weight="600" fill="${spec.inkTone}">${renderTspans(rightLines, 566, 1138, 32, 'middle')}</text>`
        : ''
    }

    <text x="430" y="1420" font-family="monospace" font-size="14" letter-spacing="3" fill="#B6B2A8" text-anchor="middle">${escXml(spec.seriesTitle.toUpperCase())} · EP. ${String(spec.chapterNumber).padStart(2, '0')} · ${String(p).padStart(2, '0')}/${spec.totalPages}</text>
  </svg>`;
}

export function buildShowcasePageDataUrl(spec: ShowcasePageSpec): string {
  const key = [
    spec.format,
    spec.seriesTitle,
    spec.chapterNumber,
    spec.pageNumber,
    spec.variant,
    spec.caption,
  ].join('|');

  const cached = pageCache.get(key);
  if (cached) return cached;

  const svg =
    spec.format === 'MANGA'
      ? renderMangaPage(spec)
      : spec.format === 'HQ'
        ? renderHqPage(spec)
        : renderManhwaPage(spec);

  const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  pageCache.set(key, dataUrl);
  return dataUrl;
}
