import { SeriesFormat } from '../types';

export type ShowcaseLayoutVariant =
  | 'TITLE'
  | 'WIDE_SPLIT'
  | 'DIAGONAL_SLASH'
  | 'THREE_TIER'
  | 'HERO_BLEED'
  | 'STAGGERED_GRID'
  | 'CLOSE_UP_STACK'
  | 'ENDING';

export interface ShowcasePageSpec {
  format: SeriesFormat;
  seriesTitle: string;
  chapterNumber: number;
  chapterTitle: string;
  pageNumber: number;
  totalPages: number;
  variant: ShowcaseLayoutVariant;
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
  seed?: number;
  sceneMotif?:
    | 'RAIN_CITY'
    | 'MOUNTAIN_BRIDGE'
    | 'NOIR_ALLEY'
    | 'MARS_HORIZON'
    | 'JADE_MIRROR'
    | 'CYBER_GRID';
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

function seededRand(seed: number): () => number {
  let s = (Math.abs(Math.floor(seed)) || 1) % 2147483647;
  return () => {
    s = (s * 48271) % 2147483647;
    return (s - 1) / 2147483646;
  };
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

function renderSceneArt(
  spec: ShowcasePageSpec,
  x: number,
  y: number,
  w: number,
  h: number,
  rng: () => number,
  darkBackdrop: boolean,
): string {
  const accent = spec.accentColor;
  const secondary = spec.secondaryColor;
  const fg = darkBackdrop ? '#F3EFE6' : '#161618';
  const sub = darkBackdrop ? '#1E212B' : '#2C2A28';
  const motif = spec.sceneMotif || 'RAIN_CITY';

  const parts: string[] = [];

  if (motif === 'RAIN_CITY') {
    const buildings = 9;
    for (let i = 0; i < buildings; i++) {
      const bw = w / buildings + rng() * 14;
      const bh = h * (0.28 + rng() * 0.52);
      const bx = x + i * (w / buildings) - 6;
      const by = y + h - bh;
      parts.push(
        `<rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" fill="${i % 2 === 0 ? sub : fg}" opacity="${(0.65 + rng() * 0.3).toFixed(2)}"/>`,
      );
      if (rng() > 0.35) {
        parts.push(
          `<rect x="${(bx + 10).toFixed(1)}" y="${(by + 16).toFixed(1)}" width="${Math.max(6, bw * 0.2).toFixed(1)}" height="8" fill="${accent}" opacity="0.55"/>`,
        );
      }
    }
    for (let i = 0; i < 16; i++) {
      const rx = x + rng() * w;
      const ry = y + rng() * h * 0.7;
      const len = 30 + rng() * 65;
      parts.push(
        `<line x1="${rx.toFixed(1)}" y1="${ry.toFixed(1)}" x2="${(rx - len * 0.22).toFixed(1)}" y2="${(ry + len).toFixed(1)}" stroke="${fg}" stroke-width="${(0.8 + rng() * 1.1).toFixed(1)}" stroke-opacity="0.28"/>`,
      );
    }
    parts.push(
      `<circle cx="${(x + w * (0.2 + rng() * 0.6)).toFixed(1)}" cy="${(y + h * (0.18 + rng() * 0.22)).toFixed(1)}" r="${(26 + rng() * 36).toFixed(1)}" fill="${accent}" opacity="0.3"/>`,
    );
  } else if (motif === 'MOUNTAIN_BRIDGE') {
    const peaks = Array.from({ length: 6 }, (_, i) => {
      const px = x + (i / 5) * w;
      const py = y + h * (0.36 + rng() * 0.42);
      return `${px.toFixed(1)},${py.toFixed(1)}`;
    }).join(' ');
    parts.push(
      `<polygon points="${x},${y + h} ${peaks} ${x + w},${y + h}" fill="${sub}" opacity="0.88"/>`,
    );
    const bridgeY = y + h * (0.45 + rng() * 0.2);
    parts.push(
      `<path d="M${x},${bridgeY.toFixed(1)} Q${x + w / 2},${(bridgeY + 42).toFixed(1)} ${x + w},${(bridgeY - 12).toFixed(1)}" fill="none" stroke="${accent}" stroke-width="3.5"/>`,
    );
    for (let i = 0; i < 7; i++) {
      const px = x + (0.1 + rng() * 0.8) * w;
      const py = y + (0.12 + rng() * 0.45) * h;
      const size = 10 + rng() * 14;
      parts.push(
        `<polygon points="${px.toFixed(1)},${py.toFixed(1)} ${(px + size).toFixed(1)},${(py - size * 0.4).toFixed(1)} ${(px + size * 0.35).toFixed(1)},${(py + size * 0.5).toFixed(1)}" fill="${darkBackdrop ? '#F3EFE6' : accent}" opacity="${(0.35 + rng() * 0.45).toFixed(2)}"/>`,
      );
    }
  } else if (motif === 'NOIR_ALLEY') {
    const vpX = x + w * (0.28 + rng() * 0.44);
    const vpY = y + h * (0.36 + rng() * 0.22);
    parts.push(
      `<polygon points="${x},${y} ${vpX.toFixed(1)},${vpY.toFixed(1)} ${x},${y + h}" fill="#090A0E" opacity="0.72"/>`,
      `<polygon points="${x + w},${y} ${vpX.toFixed(1)},${vpY.toFixed(1)} ${x + w},${y + h}" fill="#14161E" opacity="0.78"/>`,
      `<circle cx="${vpX.toFixed(1)}" cy="${(vpY - 14).toFixed(1)}" r="${(30 + rng() * 34).toFixed(1)}" fill="${accent}" opacity="0.34"/>`,
      `<line x1="${vpX.toFixed(1)}" y1="${y}" x2="${vpX.toFixed(1)}" y2="${y + h}" stroke="${secondary}" stroke-width="1.2" stroke-opacity="0.25" stroke-dasharray="6 6"/>`,
    );
    for (let i = 0; i < 6; i++) {
      const ly = y + h * (0.58 + i * 0.065);
      parts.push(
        `<line x1="${x + 18}" y1="${ly.toFixed(1)}" x2="${x + w - 18}" y2="${ly.toFixed(1)}" stroke="${accent}" stroke-opacity="${(0.08 + i * 0.04).toFixed(2)}" stroke-width="2"/>`,
      );
    }
  } else if (motif === 'MARS_HORIZON') {
    const horY = y + h * (0.52 + rng() * 0.16);
    parts.push(
      `<circle cx="${(x + w * (0.25 + rng() * 0.5)).toFixed(1)}" cy="${(horY - 56).toFixed(1)}" r="${(48 + rng() * 36).toFixed(1)}" fill="${accent}" opacity="0.35"/>`,
      `<circle cx="${(x + w * (0.25 + rng() * 0.5)).toFixed(1)}" cy="${(horY - 56).toFixed(1)}" r="${(84 + rng() * 28).toFixed(1)}" fill="none" stroke="${secondary}" stroke-width="1.5" stroke-opacity="0.4" stroke-dasharray="8 8"/>`,
      `<path d="M${x},${horY.toFixed(1)} Q${x + w * 0.3},${(horY - 26 - rng() * 30).toFixed(1)} ${x + w * 0.65},${(horY + 18).toFixed(1)} T${x + w},${(horY - 14).toFixed(1)} L${x + w},${y + h} L${x},${y + h} Z" fill="${sub}" opacity="0.92"/>`,
    );
    for (let i = 0; i < 14; i++) {
      parts.push(
        `<circle cx="${(x + rng() * w).toFixed(1)}" cy="${(y + rng() * (horY - y)).toFixed(1)}" r="${(1 + rng() * 2).toFixed(1)}" fill="#F6F2E9" opacity="${(0.35 + rng() * 0.55).toFixed(2)}"/>`,
      );
    }
  } else if (motif === 'JADE_MIRROR') {
    const cx = x + w * (0.35 + rng() * 0.3);
    const cy = y + h * 0.48;
    parts.push(
      `<polygon points="${cx.toFixed(1)},${(cy - h * 0.38).toFixed(1)} ${(cx + w * 0.19).toFixed(1)},${cy.toFixed(1)} ${cx.toFixed(1)},${(cy + h * 0.38).toFixed(1)} ${(cx - w * 0.19).toFixed(1)},${cy.toFixed(1)}" fill="${secondary}" fill-opacity="0.24" stroke="${accent}" stroke-width="2.5"/>`,
      `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${(Math.min(w, h) * (0.2 + rng() * 0.14)).toFixed(1)}" fill="none" stroke="${accent}" stroke-width="1.6" stroke-opacity="0.65"/>`,
    );
    for (let i = 0; i < 5; i++) {
      const a = rng() * Math.PI * 2;
      const sx = cx + Math.cos(a) * w * 0.28;
      const sy = cy + Math.sin(a) * h * 0.28;
      parts.push(
        `<line x1="${cx.toFixed(1)}" y1="${cy.toFixed(1)}" x2="${sx.toFixed(1)}" y2="${sy.toFixed(1)}" stroke="${fg}" stroke-opacity="0.28" stroke-width="1.5"/>`,
      );
    }
    for (let i = 0; i < 8; i++) {
      parts.push(
        `<ellipse cx="${(x + rng() * w).toFixed(1)}" cy="${(y + rng() * h).toFixed(1)}" rx="7" ry="3.5" transform="rotate(${Math.floor(rng() * 180)})" fill="${accent}" opacity="0.4"/>`,
      );
    }
  } else {
    // CYBER_GRID
    const cols = 7;
    const rows = 5;
    for (let c = 0; c <= cols; c++) {
      const gx = x + (c / cols) * w;
      parts.push(
        `<line x1="${gx.toFixed(1)}" y1="${y}" x2="${gx.toFixed(1)}" y2="${y + h}" stroke="${secondary}" stroke-opacity="0.16" stroke-width="1"/>`,
      );
    }
    for (let r = 0; r <= rows; r++) {
      const gy = y + (r / rows) * h;
      parts.push(
        `<line x1="${x}" y1="${gy.toFixed(1)}" x2="${x + w}" y2="${gy.toFixed(1)}" stroke="${accent}" stroke-opacity="0.16" stroke-width="1"/>`,
      );
    }
    for (let i = 0; i < 6; i++) {
      const rx = x + rng() * (w - 80);
      const ry = y + rng() * (h - 24);
      const rw = 42 + rng() * 140;
      parts.push(
        `<rect x="${rx.toFixed(1)}" y="${ry.toFixed(1)}" width="${rw.toFixed(1)}" height="${(6 + rng() * 14).toFixed(1)}" fill="${i % 2 === 0 ? accent : secondary}" opacity="${(0.22 + rng() * 0.35).toFixed(2)}"/>`,
      );
    }
  }

  return parts.join('');
}

function renderSpeechBubble(
  lines: string[],
  x: number,
  y: number,
  w: number,
  fontSize: number,
  lineHeight: number,
  fill: string,
  stroke: string,
  textColor: string,
  rx = 26,
): string {
  if (lines.length === 0) return '';
  const bh = 38 + lines.length * lineHeight;
  return `<rect x="${x}" y="${y}" width="${w}" height="${bh}" rx="${rx}" fill="${fill}" stroke="${stroke}" stroke-width="3"/>
    <text font-family="sans-serif" font-size="${fontSize}" font-weight="600" fill="${textColor}">${renderTspans(lines, x + w / 2, y + 32, lineHeight, 'middle')}</text>`;
}

function renderMangaPage(spec: ShowcasePageSpec): string {
  const W = 900;
  const H = 1200;
  const p = spec.pageNumber;
  const accent = spec.accentColor;
  const sfx = spec.sfx || 'ゴゴゴ';
  const seed = spec.seed || spec.chapterNumber * 131 + p * 37;
  const rng = seededRand(seed);
  const captionLines = wrapText(spec.caption, 44, 3);
  const leftLines = spec.dialogueLeft ? wrapText(spec.dialogueLeft, 24, 4) : [];
  const rightLines = spec.dialogueRight ? wrapText(spec.dialogueRight, 24, 4) : [];
  const clipId = `mc-${seed}`;
  const isDarkBg = spec.bgTone.startsWith('#1') || spec.bgTone.startsWith('#0') || spec.bgTone.startsWith('#2');
  const paperBg = isDarkBg ? '#EFE9DD' : spec.bgTone;

  if (spec.variant === 'TITLE') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
      <defs>
        <clipPath id="${clipId}-t"><rect x="52" y="56" width="796" height="960"/></clipPath>
      </defs>
      <rect width="${W}" height="${H}" fill="${paperBg}"/>
      <rect x="52" y="56" width="796" height="960" fill="${spec.panelTone}" stroke="#111111" stroke-width="6"/>
      <g clip-path="url(#${clipId}-t)">
        ${renderSceneArt(spec, 52, 56, 796, 960, rng, true)}
        <rect x="52" y="56" width="796" height="960" fill="#0B0B0E" opacity="0.28"/>
      </g>
      <rect x="86" y="102" width="160" height="46" fill="${accent}"/>
      <text x="166" y="132" font-family="monospace" font-size="16" font-weight="700" letter-spacing="3" fill="#FFFFFF" text-anchor="middle">CAP. ${String(spec.chapterNumber).padStart(2, '0')}</text>
      <rect x="86" y="760" width="728" height="206" fill="${paperBg}" fill-opacity="0.94" stroke="#111111" stroke-width="4"/>
      <text x="122" y="812" font-family="monospace" font-size="15" letter-spacing="4" fill="${accent}">${escXml(spec.seriesTitle.toUpperCase())}</text>
      <text x="122" y="878" font-family="Georgia, serif" font-size="48" font-weight="700" fill="#141416">${escXml(spec.chapterTitle)}</text>
      <text font-family="Georgia, serif" font-size="18" font-style="italic" fill="#3C3934">${renderTspans(wrapText(spec.caption, 56, 2), 122, 918, 26, 'start')}</text>
      <text x="450" y="1110" font-family="monospace" font-size="14" letter-spacing="3" fill="#4A453F" text-anchor="middle">MANGÁ · ABERTURA DO CAPÍTULO ${String(spec.chapterNumber).padStart(2, '0')} · ${String(p).padStart(2, '0')}/${spec.totalPages}</text>
    </svg>`;
  }

  if (spec.variant === 'ENDING') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
      <rect width="${W}" height="${H}" fill="${paperBg}"/>
      <rect x="44" y="48" width="812" height="540" fill="${spec.panelTone}" stroke="#111111" stroke-width="5"/>
      <circle cx="450" cy="318" r="192" fill="none" stroke="${accent}" stroke-width="1.8" stroke-opacity="0.6" stroke-dasharray="10 7"/>
      <circle cx="450" cy="318" r="126" fill="none" stroke="#F6F3EC" stroke-width="1" stroke-opacity="0.28"/>
      <text x="450" y="290" font-family="serif" font-size="22" letter-spacing="8" fill="${accent}" text-anchor="middle">CAPÍTULO ${String(spec.chapterNumber).padStart(2, '0')} · FIM</text>
      <text x="450" y="346" font-family="Georgia, serif" font-size="40" font-weight="700" fill="#F6F3EC" text-anchor="middle">${escXml(spec.chapterTitle)}</text>
      <line x1="330" y1="378" x2="570" y2="378" stroke="${accent}" stroke-width="2"/>
      ${spec.nextChapterHint ? `<text x="450" y="424" font-family="sans-serif" font-size="18" fill="#D5D0C5" text-anchor="middle">${escXml(spec.nextChapterHint)}</text>` : ''}
      <rect x="44" y="616" width="812" height="466" fill="#FAF7F0" stroke="#111111" stroke-width="4"/>
      <text font-family="Georgia, serif" font-size="23" fill="#1B1B1E">${renderTspans(captionLines, 450, 770, 38, 'middle')}</text>
      <text x="450" y="948" font-family="monospace" font-size="14" letter-spacing="4" fill="#5D5850" text-anchor="middle">NANQUIM · ${escXml(spec.seriesTitle.toUpperCase())}</text>
      <rect x="415" y="976" width="70" height="70" fill="none" stroke="${accent}" stroke-width="3"/>
      <text x="450" y="1025" font-family="serif" font-size="38" fill="${accent}" text-anchor="middle">完</text>
      <text x="450" y="1158" font-family="Georgia, serif" font-size="18" font-weight="700" fill="#161618" text-anchor="middle">${String(p).padStart(2, '0')}/${spec.totalPages}</text>
    </svg>`;
  }

  let body = '';
  if (spec.variant === 'DIAGONAL_SLASH') {
    body = `
      <rect x="44" y="48" width="812" height="492" fill="#EAE4D7" stroke="#111111" stroke-width="5"/>
      <g clip-path="url(#${clipId}-a)">${renderSceneArt(spec, 44, 48, 812, 492, rng, false)}</g>
      <polygon points="44,500 856,365 856,540 44,540" fill="${spec.panelTone}" opacity="0.92"/>
      <line x1="44" y1="500" x2="856" y2="365" stroke="${accent}" stroke-width="4"/>
      <text x="690" y="210" font-family="serif" font-size="62" font-weight="900" fill="#111111" stroke="#F6F3EC" stroke-width="6" paint-order="stroke" transform="rotate(-12 690 210)" text-anchor="middle">${escXml(sfx)}</text>
      ${renderSpeechBubble(leftLines, 74, 84, 330, 17, 25, '#FFFFFF', '#111111', '#121212', 36)}
      <rect x="44" y="562" width="490" height="534" fill="${spec.panelTone}" stroke="#111111" stroke-width="5"/>
      <g clip-path="url(#${clipId}-b)">${renderSceneArt(spec, 44, 562, 490, 534, rng, true)}</g>
      ${renderSpeechBubble(rightLines, 72, 600, 350, 17, 25, '#FFFFFF', '#111111', '#121212', 36)}
      <rect x="556" y="562" width="300" height="534" fill="#FAF7F0" stroke="#111111" stroke-width="5"/>
      <text font-family="Georgia, serif" font-size="20" font-style="italic" fill="#151517">${renderTspans(wrapText(spec.caption, 21, 7), 706, 660, 34, 'middle')}</text>
      <text x="706" y="1048" font-family="monospace" font-size="13" letter-spacing="3" fill="${accent}" text-anchor="middle">${escXml(spec.speaker || `CENA ${p}`)}</text>`;
  } else if (spec.variant === 'HERO_BLEED') {
    body = `
      <rect x="44" y="48" width="812" height="726" fill="${spec.panelTone}" stroke="#111111" stroke-width="5"/>
      <g clip-path="url(#${clipId}-h)">${renderSceneArt(spec, 44, 48, 812, 726, rng, true)}</g>
      <text x="120" y="168" font-family="serif" font-size="56" font-weight="900" fill="${accent}" stroke="#111111" stroke-width="4" paint-order="stroke">${escXml(sfx)}</text>
      ${renderSpeechBubble(leftLines, 78, 560, 340, 18, 25, '#FFFFFF', '#111111', '#121212', 38)}
      ${renderSpeechBubble(rightLines, 474, 594, 348, 18, 25, '#FFFFFF', '#111111', '#121212', 38)}
      <rect x="44" y="798" width="812" height="302" fill="#F4F0E6" stroke="#111111" stroke-width="5"/>
      <rect x="82" y="842" width="736" height="156" fill="#FFFFFF" stroke="#111111" stroke-width="3"/>
      <text font-family="Georgia, serif" font-size="22" font-style="italic" fill="#161618">${renderTspans(captionLines, 450, 898, 34, 'middle')}</text>
      <text x="816" y="1062" font-family="monospace" font-size="13" letter-spacing="3" fill="#4E4A44" text-anchor="end">${escXml(spec.speaker || `CENA ${p}`)}</text>`;
  } else if (spec.variant === 'THREE_TIER') {
    body = `
      <rect x="44" y="48" width="812" height="320" fill="#ECE6D9" stroke="#111111" stroke-width="5"/>
      <g clip-path="url(#${clipId}-1)">${renderSceneArt(spec, 44, 48, 812, 320, rng, false)}</g>
      <rect x="70" y="72" width="600" height="${36 + captionLines.length * 30}" fill="#FAF7F0" stroke="#111111" stroke-width="3"/>
      <text font-family="Georgia, serif" font-size="19" font-style="italic" fill="#161618">${renderTspans(captionLines, 92, 108, 30, 'start')}</text>
      <rect x="44" y="392" width="812" height="332" fill="${spec.panelTone}" stroke="#111111" stroke-width="5"/>
      <g clip-path="url(#${clipId}-2)">${renderSceneArt(spec, 44, 392, 812, 332, rng, true)}</g>
      ${renderSpeechBubble(leftLines, 78, 430, 350, 18, 25, '#FFFFFF', '#111111', '#121212', 36)}
      <text x="720" y="610" font-family="serif" font-size="54" font-weight="900" fill="#F6F3EC" opacity="0.88" text-anchor="middle">${escXml(sfx)}</text>
      <rect x="44" y="748" width="812" height="352" fill="#E9E3D7" stroke="#111111" stroke-width="5"/>
      <g clip-path="url(#${clipId}-3)">${renderSceneArt(spec, 44, 748, 812, 352, rng, false)}</g>
      ${renderSpeechBubble(rightLines, 476, 790, 344, 18, 25, '#FFFFFF', '#111111', '#121212', 36)}
      <text x="74" y="1068" font-family="monospace" font-size="13" letter-spacing="3" fill="#161618">${escXml(spec.speaker || `CENA ${p}`)}</text>`;
  } else if (spec.variant === 'STAGGERED_GRID') {
    body = `
      <rect x="44" y="48" width="320" height="440" fill="${spec.panelTone}" stroke="#111111" stroke-width="5"/>
      <g clip-path="url(#${clipId}-s1)">${renderSceneArt(spec, 44, 48, 320, 440, rng, true)}</g>
      <rect x="386" y="48" width="470" height="440" fill="#EDE7DA" stroke="#111111" stroke-width="5"/>
      <g clip-path="url(#${clipId}-s2)">${renderSceneArt(spec, 386, 48, 470, 440, rng, false)}</g>
      ${renderSpeechBubble(leftLines, 420, 88, 370, 18, 25, '#FFFFFF', '#111111', '#121212', 38)}
      <text x="200" y="340" font-family="serif" font-size="48" font-weight="900" fill="${accent}" text-anchor="middle">${escXml(sfx)}</text>
      <rect x="44" y="512" width="470" height="588" fill="#FAF7F0" stroke="#111111" stroke-width="5"/>
      <g clip-path="url(#${clipId}-s3)">${renderSceneArt(spec, 44, 512, 470, 588, rng, false)}</g>
      <rect x="74" y="880" width="410" height="184" fill="#FFFFFF" fill-opacity="0.94" stroke="#111111" stroke-width="3"/>
      <text font-family="Georgia, serif" font-size="19" font-style="italic" fill="#161618">${renderTspans(wrapText(spec.caption, 32, 4), 279, 926, 30, 'middle')}</text>
      <rect x="536" y="512" width="320" height="588" fill="${spec.panelTone}" stroke="#111111" stroke-width="5"/>
      <g clip-path="url(#${clipId}-s4)">${renderSceneArt(spec, 536, 512, 320, 588, rng, true)}</g>
      ${renderSpeechBubble(rightLines, 560, 560, 272, 16, 23, '#FFFFFF', '#111111', '#121212', 30)}`;
  } else if (spec.variant === 'CLOSE_UP_STACK') {
    body = `
      <rect x="44" y="48" width="812" height="236" fill="${spec.panelTone}" stroke="#111111" stroke-width="5"/>
      <g clip-path="url(#${clipId}-c1)">${renderSceneArt(spec, 44, 48, 812, 236, rng, true)}</g>
      <rect x="44" y="308" width="812" height="236" fill="#EBE5D8" stroke="#111111" stroke-width="5"/>
      <g clip-path="url(#${clipId}-c2)">${renderSceneArt(spec, 44, 308, 812, 236, rng, false)}</g>
      ${renderSpeechBubble(leftLines, 78, 344, 350, 18, 25, '#FFFFFF', '#111111', '#121212', 32)}
      <rect x="44" y="568" width="812" height="236" fill="${spec.panelTone}" stroke="#111111" stroke-width="5"/>
      <g clip-path="url(#${clipId}-c3)">${renderSceneArt(spec, 44, 568, 812, 236, rng, true)}</g>
      ${renderSpeechBubble(rightLines, 472, 606, 350, 18, 25, '#FFFFFF', '#111111', '#121212', 32)}
      <rect x="44" y="828" width="812" height="272" fill="#FAF7F0" stroke="#111111" stroke-width="5"/>
      <text font-family="Georgia, serif" font-size="22" font-style="italic" fill="#161618">${renderTspans(captionLines, 450, 938, 36, 'middle')}</text>
      <text x="814" y="1068" font-family="monospace" font-size="13" letter-spacing="3" fill="${accent}" text-anchor="end">${escXml(sfx)} · ${escXml(spec.speaker || `CENA ${p}`)}</text>`;
  } else {
    // WIDE_SPLIT
    body = `
      <rect x="44" y="48" width="812" height="390" fill="#EAE4D8" stroke="#111111" stroke-width="5"/>
      <g clip-path="url(#${clipId}-w1)">${renderSceneArt(spec, 44, 48, 812, 390, rng, false)}</g>
      <text x="128" y="140" font-family="serif" font-size="48" font-weight="900" fill="#111111" stroke="#FAF7F0" stroke-width="4" paint-order="stroke">${escXml(sfx)}</text>
      <rect x="44" y="462" width="386" height="330" fill="#F4F1EA" stroke="#111111" stroke-width="5"/>
      <g clip-path="url(#${clipId}-w2)">${renderSceneArt(spec, 44, 462, 386, 330, rng, false)}</g>
      ${renderSpeechBubble(leftLines, 72, 492, 322, 17, 25, '#FFFFFF', '#111111', '#121212', 36)}
      <rect x="452" y="462" width="404" height="330" fill="${spec.panelTone}" stroke="#111111" stroke-width="5"/>
      <g clip-path="url(#${clipId}-w3)">${renderSceneArt(spec, 452, 462, 404, 330, rng, true)}</g>
      ${renderSpeechBubble(rightLines, 484, 492, 340, 17, 25, '#FFFFFF', '#111111', '#121212', 36)}
      <rect x="44" y="816" width="812" height="288" fill="#FAF7F0" stroke="#111111" stroke-width="5"/>
      <rect x="78" y="858" width="744" height="146" fill="#FFFFFF" stroke="#111111" stroke-width="3"/>
      <text font-family="Georgia, serif" font-size="22" font-style="italic" fill="#151517">${renderTspans(captionLines, 112, 906, 34, 'start')}</text>
      <text x="808" y="1072" font-family="monospace" font-size="13" letter-spacing="3" fill="${accent}" text-anchor="end">${escXml(spec.speaker || `CENA ${p}`)}</text>`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
    <defs>
      <clipPath id="${clipId}-a"><rect x="44" y="48" width="812" height="492"/></clipPath>
      <clipPath id="${clipId}-b"><rect x="44" y="562" width="490" height="534"/></clipPath>
      <clipPath id="${clipId}-h"><rect x="44" y="48" width="812" height="726"/></clipPath>
      <clipPath id="${clipId}-1"><rect x="44" y="48" width="812" height="320"/></clipPath>
      <clipPath id="${clipId}-2"><rect x="44" y="392" width="812" height="332"/></clipPath>
      <clipPath id="${clipId}-3"><rect x="44" y="748" width="812" height="352"/></clipPath>
      <clipPath id="${clipId}-s1"><rect x="44" y="48" width="320" height="440"/></clipPath>
      <clipPath id="${clipId}-s2"><rect x="386" y="48" width="470" height="440"/></clipPath>
      <clipPath id="${clipId}-s3"><rect x="44" y="512" width="470" height="588"/></clipPath>
      <clipPath id="${clipId}-s4"><rect x="536" y="512" width="320" height="588"/></clipPath>
      <clipPath id="${clipId}-c1"><rect x="44" y="48" width="812" height="236"/></clipPath>
      <clipPath id="${clipId}-c2"><rect x="44" y="308" width="812" height="236"/></clipPath>
      <clipPath id="${clipId}-c3"><rect x="44" y="568" width="812" height="236"/></clipPath>
      <clipPath id="${clipId}-w1"><rect x="44" y="48" width="812" height="390"/></clipPath>
      <clipPath id="${clipId}-w2"><rect x="44" y="462" width="386" height="330"/></clipPath>
      <clipPath id="${clipId}-w3"><rect x="452" y="462" width="404" height="330"/></clipPath>
    </defs>
    <rect width="${W}" height="${H}" fill="${paperBg}"/>
    <rect x="20" y="20" width="${W - 40}" height="${H - 40}" fill="none" stroke="#111111" stroke-width="1" stroke-opacity="0.22"/>
    ${body}
    <text x="44" y="1156" font-family="monospace" font-size="13" letter-spacing="2" fill="#5A554E">${escXml(spec.seriesTitle.toUpperCase())} · CAP. ${String(spec.chapterNumber).padStart(2, '0')}</text>
    <text x="450" y="1158" font-family="Georgia, serif" font-size="18" font-weight="700" fill="#161618" text-anchor="middle">${String(p).padStart(2, '0')}</text>
    <text x="856" y="1156" font-family="monospace" font-size="13" fill="#5A554E" text-anchor="end">${p}/${spec.totalPages}</text>
  </svg>`;
}

function renderHqPage(spec: ShowcasePageSpec): string {
  const W = 900;
  const H = 1200;
  const p = spec.pageNumber;
  const seed = spec.seed || spec.chapterNumber * 179 + p * 43;
  const rng = seededRand(seed);
  const clipId = `hq-${seed}`;
  const captionLines = wrapText(spec.caption, 46, 3);
  const leftLines = spec.dialogueLeft ? wrapText(spec.dialogueLeft, 24, 4) : [];
  const rightLines = spec.dialogueRight ? wrapText(spec.dialogueRight, 24, 4) : [];

  if (spec.variant === 'TITLE') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
      <defs>
        <clipPath id="${clipId}-t"><rect x="44" y="48" width="812" height="1010"/></clipPath>
      </defs>
      <rect width="${W}" height="${H}" fill="${spec.bgTone}"/>
      <rect x="44" y="48" width="812" height="1010" fill="${spec.panelTone}" stroke="#0A0A0D" stroke-width="6"/>
      <g clip-path="url(#${clipId}-t)">${renderSceneArt(spec, 44, 48, 812, 1010, rng, true)}</g>
      <rect x="78" y="88" width="210" height="44" fill="${spec.accentColor}"/>
      <text x="183" y="117" font-family="monospace" font-size="15" font-weight="800" letter-spacing="3" fill="#0B0C10" text-anchor="middle">EDIÇÃO #${String(spec.chapterNumber).padStart(2, '0')}</text>
      <rect x="78" y="740" width="744" height="248" fill="#0B0C12" fill-opacity="0.88" stroke="${spec.accentColor}" stroke-width="3"/>
      <text x="114" y="794" font-family="monospace" font-size="14" letter-spacing="4" fill="${spec.secondaryColor}">${escXml(spec.seriesTitle.toUpperCase())}</text>
      <text x="114" y="866" font-family="Georgia, serif" font-size="48" font-weight="700" fill="${spec.inkTone}">${escXml(spec.chapterTitle)}</text>
      <text font-family="Georgia, serif" font-size="19" fill="#DDD7CC">${renderTspans(wrapText(spec.caption, 56, 2), 114, 916, 28, 'start')}</text>
      <text x="450" y="1138" font-family="monospace" font-size="14" letter-spacing="3" fill="#A7A299" text-anchor="middle">HQ · CAP. ${String(spec.chapterNumber).padStart(2, '0')} · ${String(p).padStart(2, '0')}/${spec.totalPages}</text>
    </svg>`;
  }

  if (spec.variant === 'ENDING') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
      <rect width="${W}" height="${H}" fill="${spec.bgTone}"/>
      <rect x="42" y="44" width="816" height="1064" fill="${spec.panelTone}" stroke="#0A0A0D" stroke-width="6"/>
      <line x1="120" y1="310" x2="780" y2="310" stroke="${spec.accentColor}" stroke-width="3"/>
      <text x="450" y="270" font-family="monospace" font-size="16" letter-spacing="6" fill="${spec.accentColor}" text-anchor="middle">FINAL DO CAPÍTULO ${String(spec.chapterNumber).padStart(2, '0')}</text>
      <text x="450" y="410" font-family="Georgia, serif" font-size="44" font-weight="700" fill="${spec.inkTone}" text-anchor="middle">${escXml(spec.chapterTitle)}</text>
      <rect x="130" y="490" width="640" height="220" rx="8" fill="#0E1015" fill-opacity="0.78" stroke="${spec.accentColor}" stroke-width="2"/>
      <text font-family="Georgia, serif" font-size="22" fill="#F3EFE6">${renderTspans(captionLines, 450, 565, 36, 'middle')}</text>
      ${spec.nextChapterHint ? `<text x="450" y="810" font-family="monospace" font-size="18" fill="${spec.secondaryColor}" text-anchor="middle">${escXml(spec.nextChapterHint)}</text>` : ''}
      <text x="450" y="1028" font-family="monospace" font-size="13" letter-spacing="4" fill="#9E9A90" text-anchor="middle">NANQUIM · EDIÇÃO HQ · ${escXml(spec.seriesTitle.toUpperCase())} · ${p}/${spec.totalPages}</text>
    </svg>`;
  }

  let body = '';
  if (spec.variant === 'HERO_BLEED') {
    body = `
      <rect x="42" y="44" width="816" height="726" fill="${spec.panelTone}" stroke="#0A0A0D" stroke-width="6"/>
      <g clip-path="url(#${clipId}-h)">${renderSceneArt(spec, 42, 44, 816, 726, rng, true)}</g>
      <rect x="68" y="72" width="560" height="${36 + captionLines.length * 29}" fill="#F6D57E" stroke="#0B0C10" stroke-width="3"/>
      <text font-family="Georgia, serif" font-size="19" font-weight="700" fill="#141312">${renderTspans(captionLines, 88, 108, 29, 'start')}</text>
      ${renderSpeechBubble(leftLines, 78, 568, 350, 17, 24, '#FAF8F2', '#0B0C10', '#141416', 18)}
      ${renderSpeechBubble(rightLines, 480, 594, 344, 17, 24, '#FAF8F2', '#0B0C10', '#141416', 18)}
      <rect x="42" y="794" width="816" height="314" fill="#111319" stroke="#0A0A0D" stroke-width="6"/>
      <g clip-path="url(#${clipId}-b)">${renderSceneArt(spec, 42, 794, 816, 314, rng, true)}</g>
      ${spec.sfx ? `<text x="720" y="968" font-family="sans-serif" font-size="52" font-weight="900" font-style="italic" fill="${spec.accentColor}" stroke="#0A0A0D" stroke-width="4" paint-order="stroke" text-anchor="middle">${escXml(spec.sfx)}</text>` : ''}
      <text x="80" y="1072" font-family="monospace" font-size="14" letter-spacing="3" fill="${spec.inkTone}">${escXml(spec.speaker || `QUADRO ${p}`)}</text>`;
  } else if (spec.variant === 'DIAGONAL_SLASH') {
    body = `
      <rect x="42" y="44" width="816" height="492" fill="${spec.panelTone}" stroke="#0A0A0D" stroke-width="6"/>
      <g clip-path="url(#${clipId}-d1)">${renderSceneArt(spec, 42, 44, 816, 492, rng, true)}</g>
      <polygon points="42,468 858,342 858,536 42,536" fill="${spec.bgTone}" opacity="0.88"/>
      <line x1="42" y1="468" x2="858" y2="342" stroke="${spec.accentColor}" stroke-width="4"/>
      ${renderSpeechBubble(leftLines, 72, 86, 344, 17, 25, '#FAF8F2', '#0B0C10', '#141416', 18)}
      <rect x="42" y="558" width="490" height="550" fill="#171923" stroke="#0A0A0D" stroke-width="6"/>
      <g clip-path="url(#${clipId}-d2)">${renderSceneArt(spec, 42, 558, 490, 550, rng, true)}</g>
      ${renderSpeechBubble(rightLines, 74, 598, 360, 17, 25, '#FAF8F2', '#0B0C10', '#141416', 18)}
      <rect x="554" y="558" width="304" height="550" fill="#0F1118" stroke="#0A0A0D" stroke-width="6"/>
      <rect x="580" y="616" width="252" height="240" fill="#F6D57E" stroke="#0B0C10" stroke-width="3"/>
      <text font-family="Georgia, serif" font-size="18" font-weight="700" fill="#141312">${renderTspans(wrapText(spec.caption, 21, 6), 706, 658, 30, 'middle')}</text>
      ${spec.sfx ? `<text x="706" y="968" font-family="sans-serif" font-size="44" font-weight="900" font-style="italic" fill="${spec.secondaryColor}" text-anchor="middle">${escXml(spec.sfx)}</text>` : ''}`;
  } else if (spec.variant === 'THREE_TIER' || spec.variant === 'CLOSE_UP_STACK') {
    body = `
      <rect x="42" y="44" width="816" height="328" fill="${spec.panelTone}" stroke="#0A0A0D" stroke-width="6"/>
      <g clip-path="url(#${clipId}-t1)">${renderSceneArt(spec, 42, 44, 816, 328, rng, true)}</g>
      <rect x="68" y="68" width="540" height="${34 + captionLines.length * 28}" fill="#F6D57E" stroke="#0B0C10" stroke-width="3"/>
      <text font-family="Georgia, serif" font-size="18" font-weight="700" fill="#141312">${renderTspans(captionLines, 88, 102, 28, 'start')}</text>
      <rect x="42" y="396" width="816" height="332" fill="#1A1D26" stroke="#0A0A0D" stroke-width="6"/>
      <g clip-path="url(#${clipId}-t2)">${renderSceneArt(spec, 42, 396, 816, 332, rng, true)}</g>
      ${renderSpeechBubble(leftLines, 78, 434, 344, 17, 24, '#FAF8F2', '#0B0C10', '#141416', 18)}
      ${spec.sfx ? `<text x="712" y="610" font-family="sans-serif" font-size="48" font-weight="900" font-style="italic" fill="${spec.accentColor}" stroke="#0A0A0D" stroke-width="4" paint-order="stroke" text-anchor="middle">${escXml(spec.sfx)}</text>` : ''}
      <rect x="42" y="752" width="816" height="356" fill="#0F1117" stroke="#0A0A0D" stroke-width="6"/>
      <g clip-path="url(#${clipId}-t3)">${renderSceneArt(spec, 42, 752, 816, 356, rng, true)}</g>
      ${renderSpeechBubble(rightLines, 474, 796, 346, 17, 24, '#FAF8F2', '#0B0C10', '#141416', 18)}
      <text x="80" y="1072" font-family="monospace" font-size="14" letter-spacing="3" fill="${spec.inkTone}">${escXml(spec.speaker || `QUADRO ${p}`)}</text>`;
  } else {
    // WIDE_SPLIT / STAGGERED_GRID
    body = `
      <rect x="42" y="44" width="816" height="410" fill="${spec.panelTone}" stroke="#0A0A0D" stroke-width="6"/>
      <g clip-path="url(#${clipId}-w1)">${renderSceneArt(spec, 42, 44, 816, 410, rng, true)}</g>
      <rect x="64" y="68" width="540" height="${34 + captionLines.length * 29}" fill="#F6D57E" stroke="#0B0C10" stroke-width="3"/>
      <text font-family="Georgia, serif" font-size="19" font-weight="700" fill="#141312">${renderTspans(captionLines, 84, 102, 29, 'start')}</text>
      ${spec.sfx ? `<text x="740" y="338" font-family="sans-serif" font-size="44" font-weight="900" font-style="italic" fill="${spec.accentColor}" stroke="#0A0A0D" stroke-width="4" paint-order="stroke" text-anchor="middle">${escXml(spec.sfx)}</text>` : ''}
      <rect x="42" y="476" width="484" height="330" fill="#1A1D26" stroke="#0A0A0D" stroke-width="6"/>
      <g clip-path="url(#${clipId}-w2)">${renderSceneArt(spec, 42, 476, 484, 330, rng, true)}</g>
      ${renderSpeechBubble(leftLines, 74, 506, 352, 17, 25, '#FAF8F2', '#0B0C10', '#141416', 20)}
      <rect x="546" y="476" width="312" height="330" fill="#111319" stroke="#0A0A0D" stroke-width="6"/>
      <g clip-path="url(#${clipId}-w3)">${renderSceneArt(spec, 546, 476, 312, 330, rng, true)}</g>
      ${renderSpeechBubble(rightLines, 566, 504, 272, 16, 24, '#FAF8F2', '#0B0C10', '#141416', 18)}
      <rect x="42" y="828" width="816" height="278" fill="#0F1117" stroke="#0A0A0D" stroke-width="6"/>
      <g clip-path="url(#${clipId}-w4)">${renderSceneArt(spec, 42, 828, 816, 278, rng, true)}</g>
      <text x="82" y="1064" font-family="monospace" font-size="14" letter-spacing="3" fill="${spec.inkTone}" opacity="0.88">${escXml(spec.speaker || `QUADRO ${p}`)}</text>`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
    <defs>
      <clipPath id="${clipId}-h"><rect x="42" y="44" width="816" height="726"/></clipPath>
      <clipPath id="${clipId}-b"><rect x="42" y="794" width="816" height="314"/></clipPath>
      <clipPath id="${clipId}-d1"><rect x="42" y="44" width="816" height="492"/></clipPath>
      <clipPath id="${clipId}-d2"><rect x="42" y="558" width="490" height="550"/></clipPath>
      <clipPath id="${clipId}-t1"><rect x="42" y="44" width="816" height="328"/></clipPath>
      <clipPath id="${clipId}-t2"><rect x="42" y="396" width="816" height="332"/></clipPath>
      <clipPath id="${clipId}-t3"><rect x="42" y="752" width="816" height="356"/></clipPath>
      <clipPath id="${clipId}-w1"><rect x="42" y="44" width="816" height="410"/></clipPath>
      <clipPath id="${clipId}-w2"><rect x="42" y="476" width="484" height="330"/></clipPath>
      <clipPath id="${clipId}-w3"><rect x="546" y="476" width="312" height="330"/></clipPath>
      <clipPath id="${clipId}-w4"><rect x="42" y="828" width="816" height="278"/></clipPath>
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
  const seed = spec.seed || spec.chapterNumber * 211 + p * 53;
  const rng = seededRand(seed);
  const clipId = `mw-${seed}`;
  const captionLines = wrapText(spec.caption, 42, 4);
  const leftLines = spec.dialogueLeft ? wrapText(spec.dialogueLeft, 26, 4) : [];
  const rightLines = spec.dialogueRight ? wrapText(spec.dialogueRight, 26, 4) : [];

  if (spec.variant === 'TITLE') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
      <defs>
        <linearGradient id="${clipId}-bg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${spec.bgTone}"/>
          <stop offset="55%" stop-color="${spec.panelTone}"/>
          <stop offset="100%" stop-color="#090A0E"/>
        </linearGradient>
        <clipPath id="${clipId}-t"><rect x="40" y="60" width="780" height="1260" rx="22"/></clipPath>
      </defs>
      <rect width="${W}" height="${H}" fill="url(#${clipId}-bg)"/>
      <g clip-path="url(#${clipId}-t)">${renderSceneArt(spec, 40, 60, 780, 1260, rng, true)}</g>
      <rect x="40" y="60" width="780" height="1260" rx="22" fill="none" stroke="${spec.accentColor}" stroke-width="2.5" stroke-opacity="0.6"/>
      <rect x="82" y="130" width="230" height="50" rx="25" fill="${spec.accentColor}"/>
      <text x="197" y="162" font-family="monospace" font-size="16" font-weight="800" letter-spacing="3" fill="#0B0C10" text-anchor="middle">EPISÓDIO ${String(spec.chapterNumber).padStart(2, '0')}</text>
      <rect x="78" y="880" width="704" height="310" rx="22" fill="#0A0B10" fill-opacity="0.86" stroke="${spec.accentColor}" stroke-width="2"/>
      <text x="430" y="950" font-family="monospace" font-size="15" letter-spacing="5" fill="${spec.secondaryColor}" text-anchor="middle">${escXml(spec.seriesTitle.toUpperCase())}</text>
      <text x="430" y="1028" font-family="Georgia, serif" font-size="48" font-weight="700" fill="${spec.inkTone}" text-anchor="middle">${escXml(spec.chapterTitle)}</text>
      <text font-family="Georgia, serif" font-size="21" fill="#DDD9CE">${renderTspans(wrapText(spec.caption, 44, 3), 430, 1088, 32, 'middle')}</text>
      <text x="430" y="1418" font-family="monospace" font-size="14" letter-spacing="3" fill="#9E9A90" text-anchor="middle">WEBTOON · ${String(p).padStart(2, '0')}/${spec.totalPages}</text>
    </svg>`;
  }

  if (spec.variant === 'ENDING') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
      <defs>
        <linearGradient id="${clipId}-end" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${spec.bgTone}"/>
          <stop offset="50%" stop-color="${spec.panelTone}"/>
          <stop offset="100%" stop-color="#0A0B0F"/>
        </linearGradient>
      </defs>
      <rect width="${W}" height="${H}" fill="url(#${clipId}-end)"/>
      <circle cx="430" cy="540" r="240" fill="${spec.accentColor}" opacity="0.14"/>
      <circle cx="430" cy="540" r="180" fill="none" stroke="${spec.accentColor}" stroke-width="2" stroke-opacity="0.5"/>
      <text x="430" y="490" font-family="monospace" font-size="18" letter-spacing="7" fill="${spec.accentColor}" text-anchor="middle">FIM DO EPISÓDIO ${String(spec.chapterNumber).padStart(2, '0')}</text>
      <text x="430" y="566" font-family="Georgia, serif" font-size="44" font-weight="700" fill="${spec.inkTone}" text-anchor="middle">${escXml(spec.chapterTitle)}</text>
      <text font-family="Georgia, serif" font-size="24" fill="#DDD9CE">${renderTspans(captionLines, 430, 740, 38, 'middle')}</text>
      ${spec.nextChapterHint ? `<rect x="140" y="960" width="580" height="78" rx="39" fill="${spec.accentColor}" fill-opacity="0.18" stroke="${spec.accentColor}" stroke-width="2"/><text x="430" y="1007" font-family="sans-serif" font-size="20" font-weight="600" fill="${spec.inkTone}" text-anchor="middle">${escXml(spec.nextChapterHint)}</text>` : ''}
      <text x="430" y="1390" font-family="monospace" font-size="14" letter-spacing="4" fill="#9E9A90" text-anchor="middle">NANQUIM · WEBTOON VERTICAL · ${p}/${spec.totalPages}</text>
    </svg>`;
  }

  const leftBubbleY = spec.variant === 'DIAGONAL_SLASH' ? 760 : spec.variant === 'HERO_BLEED' ? 920 : 838;
  const rightBubbleY = spec.variant === 'THREE_TIER' ? 1050 : spec.variant === 'CLOSE_UP_STACK' ? 1140 : 1090;
  const focalY = 390 + Math.floor(rng() * 140);

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
    <defs>
      <linearGradient id="${clipId}-bg" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${spec.bgTone}"/>
        <stop offset="48%" stop-color="${spec.panelTone}"/>
        <stop offset="100%" stop-color="${spec.bgTone}"/>
      </linearGradient>
      <clipPath id="${clipId}-scene"><rect x="44" y="${focalY - 120}" width="772" height="440" rx="22"/></clipPath>
    </defs>
    <rect width="${W}" height="${H}" fill="url(#${clipId}-bg)"/>
    <g clip-path="url(#${clipId}-scene)">${renderSceneArt(spec, 44, focalY - 120, 772, 440, rng, true)}</g>
    <rect x="44" y="${focalY - 120}" width="772" height="440" rx="22" fill="none" stroke="${spec.accentColor}" stroke-width="2" stroke-opacity="0.45"/>

    <rect x="74" y="108" width="712" height="${56 + captionLines.length * 36}" rx="18" fill="#0B0C11" fill-opacity="0.82" stroke="${spec.accentColor}" stroke-width="1.8"/>
    <text font-family="Georgia, serif" font-size="24" fill="${spec.inkTone}">${renderTspans(captionLines, 430, 158, 36, 'middle')}</text>

    ${spec.sfx ? `<text x="430" y="${focalY + 120}" font-family="sans-serif" font-size="56" font-weight="800" fill="${spec.inkTone}" fill-opacity="0.92" stroke="#0B0C11" stroke-width="5" paint-order="stroke" letter-spacing="6" text-anchor="middle">${escXml(spec.sfx)}</text>` : ''}

    ${
      leftLines.length > 0
        ? `<rect x="64" y="${leftBubbleY}" width="470" height="${54 + leftLines.length * 32}" rx="34" fill="#FAF9F6" stroke="#111115" stroke-width="2.5"/>
           <text font-family="sans-serif" font-size="21" font-weight="600" fill="#141418">${renderTspans(leftLines, 299, leftBubbleY + 48, 32, 'middle')}</text>`
        : ''
    }
    ${
      rightLines.length > 0
        ? `<rect x="326" y="${rightBubbleY}" width="470" height="${54 + rightLines.length * 32}" rx="34" fill="#12141C" stroke="${spec.accentColor}" stroke-width="2.5"/>
           <text font-family="sans-serif" font-size="21" font-weight="600" fill="${spec.inkTone}">${renderTspans(rightLines, 561, rightBubbleY + 48, 32, 'middle')}</text>`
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
    spec.chapterTitle,
    spec.pageNumber,
    spec.totalPages,
    spec.variant,
    spec.accentColor,
    spec.bgTone,
    spec.seed ?? 0,
    spec.caption,
    spec.dialogueLeft ?? '',
    spec.dialogueRight ?? '',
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
