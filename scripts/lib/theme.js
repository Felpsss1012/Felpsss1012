'use strict';

/**
 * Tema "Blueprint" (azul): paleta, tipografia, utilidades de SVG e formatação.
 * Design próprio: painéis técnicos retos, grade de planta baixa e gráficos
 * horizontais. Nenhum recurso externo é usado nos SVGs.
 */

const W_FULL = 1200;
const W_HALF = 588;
const LINK_W = 280;

const THEMES = {
  dark: {
    name: 'dark',
    bg: '#071426',
    panel: '#0B1F38',
    border: '#1D4874',
    grid: '#123253',
    text: '#E8F3FF',
    muted: '#8FB2D6',
    accent: '#3D9BFF',
    accent2: '#7CC8FF',
    onAccent: '#04101F',
    chipBg: '#123A63',
    chipText: '#8FCBFF',
    levels: ['#0C2037', '#123B63', '#1A5C9B', '#2C86DB', '#62B6FF'],
    streak: '#A9DCFF',
    langRamp: ['#62B6FF', '#2C86DB', '#8FD0FF', '#1A5C9B', '#8FB2D6', '#2A4E75'],
  },
  light: {
    name: 'light',
    bg: '#F2F7FD',
    panel: '#E7F1FB',
    border: '#B5D1EB',
    grid: '#D3E3F3',
    text: '#0A2138',
    muted: '#4E7195',
    accent: '#1266C4',
    accent2: '#0B4F9C',
    onAccent: '#FFFFFF',
    chipBg: '#D6E8FA',
    chipText: '#0F5DAA',
    levels: ['#D9E8F6', '#AFD1F0', '#6BAEE8', '#2C7FD3', '#0E57A8'],
    streak: '#0B4F9C',
    langRamp: ['#0E57A8', '#2C7FD3', '#6BAEE8', '#1266C4', '#4E7195', '#9FC1E0'],
  },
};

const LANG_COLORS = {
  GDScript: '#355570',
  Python: '#3572A5',
  Dart: '#00B4AB',
  JavaScript: '#F1E05A',
  TypeScript: '#3178C6',
  CSS: '#663399',
  HTML: '#E34C26',
  'C++': '#F34B7D',
  C: '#555555',
  CMake: '#DA3434',
  GAP: '#0000CC',
  PowerShell: '#012456',
  Swift: '#F05138',
  Batchfile: '#C1F12E',
  Java: '#B07219',
  Kotlin: '#A97BFF',
  'Objective-C': '#438EFF',
  Outros: '#8FB2D6',
  Code: '#8FB2D6',
};

const FONT = "ui-monospace,SFMono-Regular,Menlo,Consolas,'Liberation Mono',monospace";

const CSS = `
text{font-family:${FONT};font-variant-ligatures:none}
.fade{animation:bp-fade 10s ease-in-out infinite}
.pulse{animation:bp-pulse 8s ease-in-out infinite}
.blink{animation:bp-blink 2.4s steps(1,end) infinite}
@keyframes bp-fade{0%,100%{opacity:1}50%{opacity:.68}}
@keyframes bp-pulse{0%,100%{opacity:1}45%,55%{opacity:.5}}
@keyframes bp-blink{0%,49%{opacity:1}50%,100%{opacity:.15}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}
`.trim();

const MONTHS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

const esc = (value) =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const n = (value) => {
  const rounded = Math.round(value * 100) / 100;
  return Object.is(rounded, -0) ? 0 : rounded;
};

const intFmt = new Intl.NumberFormat('en-US');

function compact(value) {
  const v = Number(value) || 0;
  if (v < 1000) return String(v);
  if (v < 10000) return `${(v / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  if (v < 1000000) return `${Math.round(v / 1000)}k`;
  return `${(v / 1000000).toFixed(1).replace(/\.0$/, '')}m`;
}

function pluralPT(count, singular, plural) {
  return `${intFmt.format(count)} ${count === 1 ? singular : plural}`;
}

function hash7(text) {
  return require('crypto').createHash('sha1').update(String(text)).digest('hex').slice(0, 7);
}

function parseDay(date) {
  return new Date(`${date}T00:00:00Z`);
}

function isoDay(date) {
  return date.toISOString().slice(0, 10);
}

function fmtDayPT(dateStr, withYear = true) {
  const d = typeof dateStr === 'string' ? parseDay(dateStr) : dateStr;
  const base = `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()].toLowerCase()}`;
  return withYear ? `${base} ${d.getUTCFullYear()}` : base;
}

function fmtRangePT(start, end) {
  if (!start || !end) return '—';
  const a = parseDay(start);
  const b = parseDay(end);
  if (a.getUTCFullYear() === b.getUTCFullYear()) {
    return `${fmtDayPT(start, false)} - ${fmtDayPT(end, true)}`;
  }
  return `${fmtDayPT(start, true)} - ${fmtDayPT(end, true)}`;
}

function formatBytes(bytes) {
  const v = Number(bytes) || 0;
  if (v >= 1048576) return `${(v / 1048576).toFixed(1).replace('.', ',')} MB`;
  if (v >= 1024) return `${(v / 1024).toFixed(1).replace('.', ',')} KB`;
  return `${v} B`;
}

function truncateText(value, maxChars) {
  const str = String(value || '');
  if (str.length <= maxChars) return str;
  return `${str.slice(0, maxChars - 1).trimEnd()}…`;
}

function normalizeName(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/* -------------------------------------------------------------------------- */
/* Primitivas SVG                                                             */
/* -------------------------------------------------------------------------- */

function svgOpen(width, height, label) {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" ` +
    `viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(label)}">\n` +
    `<title>${esc(label)}</title>\n<style>${CSS}</style>\n`
  );
}

function panelBg(width, height, theme, withGrid = true) {
  let out = '';
  if (withGrid) {
    out +=
      `<defs><pattern id="bpGrid" width="24" height="24" patternUnits="userSpaceOnUse">` +
      `<path d="M24 0H0V24" fill="none" stroke="${theme.grid}" stroke-width="0.6"/>` +
      `</pattern></defs>\n`;
  }
  out += `<rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="4" fill="${theme.bg}" stroke="${theme.border}" stroke-width="1.1"/>\n`;
  if (withGrid) {
    out += `<rect x="1.5" y="1.5" width="${width - 3}" height="${height - 3}" rx="3" fill="url(#bpGrid)" opacity="0.5"/>\n`;
  }
  return out;
}

function text(x, y, value, opts = {}) {
  const { size = 16, fill = '#000', weight, anchor, cls, opacity, delay, spacing } = opts;
  let attrs = `x="${n(x)}" y="${n(y)}" font-size="${size}" fill="${fill}"`;
  if (weight) attrs += ` font-weight="${weight}"`;
  if (anchor) attrs += ` text-anchor="${anchor}"`;
  if (opacity !== undefined) attrs += ` opacity="${opacity}"`;
  if (spacing !== undefined) attrs += ` letter-spacing="${spacing}"`;
  if (cls) attrs += ` class="${cls}"`;
  if (delay !== undefined) attrs += ` style="animation-delay:${n(delay)}s"`;
  return `<text ${attrs}>${esc(value)}</text>\n`;
}

function rect(x, y, w, h, fill, opts = {}) {
  const { rx = 0, stroke, sw, cls, delay, opacity } = opts;
  let attrs = `x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}"`;
  if (rx) attrs += ` rx="${rx}"`;
  attrs += ` fill="${fill}"`;
  if (stroke) attrs += ` stroke="${stroke}" stroke-width="${sw || 1}"`;
  if (opacity !== undefined) attrs += ` opacity="${opacity}"`;
  if (cls) attrs += ` class="${cls}"`;
  if (delay !== undefined) attrs += ` style="animation-delay:${n(delay)}s"`;
  return `<rect ${attrs}/>`;
}

/** Cabeçalho de seção: badge numerado + título + subtítulo. */
function sectionHeader(num, title, subtitle, theme, opts = {}) {
  const { x = 32, top = 24, titleSize = 21, subSize = 15 } = opts;
  const titleX = x + 38 + 12;
  const titleBaseline = top + 22;
  let out = '';
  out += rect(x, top, 38, 24, theme.accent, { rx: 2 });
  out += text(x + 19, top + 16.5, num, {
    size: 13,
    fill: theme.onAccent,
    weight: 700,
    anchor: 'middle',
    spacing: 1,
  });
  out += text(titleX, titleBaseline, title, { size: titleSize, fill: theme.text, weight: 700 });
  if (subtitle) {
    const subX = titleX + title.length * titleSize * 0.6 + 14;
    out += text(subX, titleBaseline - 1, subtitle, { size: subSize, fill: theme.muted });
  }
  return out;
}

/** Etiqueta com rótulo e valor (usada no header). */
function drawChip(x, y, label, value, theme) {
  const labelW = 68;
  const valueW = value.length * 9.6;
  const w = 8 + labelW + 12 + valueW + 12;
  let out = '';
  out += `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="30" rx="2" fill="${theme.bg}" stroke="${theme.border}" stroke-width="1"/>\n`;
  out += rect(x + 4, y + 5, labelW, 20, theme.chipBg, { rx: 1 });
  out += text(x + 4 + labelW / 2, y + 19, label, {
    size: 11,
    fill: theme.chipText,
    weight: 700,
    anchor: 'middle',
    spacing: 0.8,
  });
  out += text(x + 8 + labelW + 10, y + 20.5, value, { size: 16, fill: theme.text });
  return { svg: out, width: w };
}

/** Quebra uma descrição em até 2 linhas, com reticências se precisar. */
function wrapDescription(description, maxChars = 55, maxLines = 2) {
  const clean = String(description || '').replace(/\s+/g, ' ').trim();
  if (!clean) return [''];
  const words = clean.split(' ');
  const lines = [];
  let current = '';
  let consumed = 0;

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) {
      current = candidate;
      consumed += 1;
    } else if (current) {
      lines.push(current);
      current = word;
      consumed += 1;
      if (lines.length === maxLines) {
        current = '';
        consumed -= 1;
        break;
      }
    } else {
      lines.push(truncateText(word, maxChars));
      consumed += 1;
      current = '';
      if (lines.length === maxLines) break;
    }
  }

  if (current && lines.length < maxLines) lines.push(current);
  if (!lines.length) lines.push('');

  if (consumed < words.length) {
    const lastIdx = Math.min(lines.length, maxLines) - 1;
    let last = lines[lastIdx];
    if (!last.endsWith('…')) last = `${last.slice(0, maxChars - 1).trimEnd()}…`;
    lines[lastIdx] = last;
  }
  return lines.slice(0, maxLines).map((line) => truncateText(line, maxChars));
}

module.exports = {
  W_FULL,
  W_HALF,
  LINK_W,
  THEMES,
  LANG_COLORS,
  FONT,
  CSS,
  MONTHS,
  esc,
  n,
  intFmt,
  compact,
  pluralPT,
  hash7,
  parseDay,
  isoDay,
  fmtDayPT,
  fmtRangePT,
  formatBytes,
  truncateText,
  normalizeName,
  svgOpen,
  panelBg,
  text,
  rect,
  sectionHeader,
  drawChip,
  wrapDescription,
};
