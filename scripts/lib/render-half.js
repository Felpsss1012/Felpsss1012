'use strict';

/** Cartões de meia largura (588px) e botões (280px) do tema Blueprint. */

const {
  W_HALF,
  LINK_W,
  LANG_COLORS,
  svgOpen,
  panelBg,
  text,
  rect,
  sectionHeader,
  compact,
  formatBytes,
  truncateText,
  wrapDescription,
} = require('./theme');

/* -------------------------------------------------------------------------- */
/* Stats / Atividade                                                          */
/* -------------------------------------------------------------------------- */

function renderStats(model, theme) {
  const W = W_HALF;
  const H = 360;
  const stats = model.stats;
  const items = [
    { label: 'Commits', value: stats.commits },
    { label: 'PRs', value: stats.prs },
    { label: 'Issues', value: stats.issues },
    { label: 'Stars', value: stats.stars },
    { label: 'Repos', value: stats.repos },
  ];
  const label = 'GitHub stats: ' + items.map((it) => `${it.label} ${it.value}`).join(', ');
  let out = svgOpen(W, H, label);
  out += panelBg(W, H, theme);
  out += sectionHeader('03', 'Atividade', '/ 12 meses + totais', theme, {
    x: 28,
    top: 26,
    titleSize: 20,
    subSize: 14,
  });

  const trackX = 132;
  const trackW = 354;
  const trackH = 14;
  const valueX = 560;
  const maxValue = Math.max(1, ...items.map((it) => it.value));

  items.forEach((item, i) => {
    const y = 106 + i * 40;
    const value = Math.max(0, Number(item.value) || 0);
    out += text(28, y, item.label, { size: 14, fill: theme.muted });
    out += rect(trackX, y - 11, trackW, trackH, theme.levels[0], { rx: 2 });

    if (value > 0) {
      const ratio = Math.log10(value + 1) / Math.log10(maxValue + 1);
      const w = Math.max(4, Math.min(trackW, ratio * trackW));
      out += rect(trackX, y - 11, w, trackH, theme.levels[3], {
        rx: 2,
        cls: 'fade',
        delay: ((i * 0.25) % 3.5).toFixed(2),
      });
      out += rect(trackX + w - 3, y - 11, 3, trackH, theme.accent2, { rx: 1 });
    } else {
      out += rect(trackX, y - 6, 10, 3, theme.border, { rx: 1 });
    }

    out += text(valueX, y + 1, compact(value), {
      size: 17,
      fill: value > 0 ? theme.text : theme.muted,
      weight: 700,
      anchor: 'end',
    });
  });

  // Régua da escala logarítmica
  out += `<line x1="${trackX}" y1="292" x2="${trackX + trackW}" y2="292" stroke="${theme.border}" stroke-width="1"/>\n`;
  ['1', '10', '100', '1k', '10k'].forEach((tick, i) => {
    const tx = trackX + (trackW / 4) * i;
    out += `<line x1="${tx}" y1="292" x2="${tx}" y2="298" stroke="${theme.border}" stroke-width="1"/>\n`;
    out += text(tx, 312, tick, { size: 10, fill: theme.muted, anchor: 'middle' });
  });

  out += text(28, 340, 'commits, PRs e issues: 12 meses · stars e repos: totais · escala log', {
    size: 11,
    fill: theme.muted,
  });

  out += '</svg>\n';
  return out;
}

/* -------------------------------------------------------------------------- */
/* Languages / Mapa de memória                                                */
/* -------------------------------------------------------------------------- */

function buildLanguageSegments(aggregate) {
  const { totalBytes, sorted } = aggregate;
  if (!totalBytes || !sorted.length) {
    return { totalBytes: 0, segments: [{ name: 'Sem dados', bytes: 0, pctExact: 100, pct: 100 }] };
  }
  const top = sorted
    .slice(0, 5)
    .map((l) => ({ name: l.name, bytes: l.bytes, pctExact: (l.bytes / totalBytes) * 100 }));
  const restBytes = sorted.slice(5).reduce((sum, l) => sum + l.bytes, 0);
  if (restBytes > 0) top.push({ name: 'Outros', bytes: restBytes, pctExact: (restBytes / totalBytes) * 100 });
  return {
    totalBytes,
    segments: top.map((l) => ({ ...l, pct: Math.round(l.pctExact) })),
  };
}

function renderLanguages(model, theme) {
  const W = W_HALF;
  const H = 360;
  const info = buildLanguageSegments(model.languages);
  const segments = info.segments;
  const fmtPct = (v) => `${v.toFixed(1).replace('.', ',')}%`;
  const label = 'Linguagens: ' + segments.map((s) => `${s.name} ${fmtPct(s.pctExact)}`).join(', ');

  let out = svgOpen(W, H, label);
  out += panelBg(W, H, theme);
  out += sectionHeader('04', 'Linguagens', '/ memória por bytes', theme, {
    x: 28,
    top: 26,
    titleSize: 20,
    subSize: 14,
  });

  const palette = theme.langRamp;
  const namedPalette = [...palette.slice(0, 4), palette[5] || palette[4]];
  let namedIndex = 0;
  const colors = segments.map((seg) => {
    if (seg.name === 'Sem dados' || seg.name === 'Outros') return theme.muted;
    const color = namedPalette[namedIndex % namedPalette.length];
    namedIndex += 1;
    return color;
  });

  // Barra empilhada (100% da memória mapeada)
  const barX = 28;
  const barY = 92;
  const barW = 532;
  const barH = 30;
  out += rect(barX, barY, barW, barH, theme.levels[0], { rx: 2 });
  const gap = 2;
  const usable = barW - gap * (segments.length - 1);
  let cursor = barX;
  segments.forEach((seg, i) => {
    const isLast = i === segments.length - 1;
    const segW = isLast ? barX + barW - cursor : Math.max(1, (seg.pctExact / 100) * usable);
    out += rect(cursor, barY, segW, barH, colors[i], { rx: 1.5 });
    cursor += segW + gap;
  });

  out += text(28, 144, '0', { size: 11, fill: theme.muted });
  out += text(294, 144, 'mapa de memória', { size: 11, fill: theme.muted, anchor: 'middle', spacing: 0.6 });
  out += text(560, 144, formatBytes(info.totalBytes), { size: 11, fill: theme.muted, anchor: 'end' });

  // Lista com barras de proporção
  const rowStart = 182;
  const rowStep = 28.5;
  segments.forEach((seg, i) => {
    const y = rowStart + i * rowStep;
    out += rect(28, y - 10, 10, 10, colors[i], { rx: 1.5 });
    out += text(48, y, truncateText(seg.name, 21), { size: 15, fill: theme.text });
    out += rect(272, y - 8, 214, 8, theme.levels[0], { rx: 1 });
    const fillW = Math.max(2, (seg.pctExact / 100) * 214);
    out += rect(272, y - 8, fillW, 8, colors[i], { rx: 1 });
    out += text(560, y, `${seg.pct}%`, { size: 15, fill: theme.text, weight: 700, anchor: 'end' });
  });

  out += '</svg>\n';
  return out;
}

/* -------------------------------------------------------------------------- */
/* Project card                                                               */
/* -------------------------------------------------------------------------- */

function renderProjectCard(project, theme, index) {
  const W = W_HALF;
  const H = 196;
  const label = `${project.name}. ${project.description}`.trim();
  let out = svgOpen(W, H, label);
  out += panelBg(W, H, theme);

  // Marcador e número do cartão
  out += rect(20, 22, 4, 26, theme.accent, { rx: 1 });
  out += rect(32, 22, 34, 24, theme.levels[1], { rx: 2 });
  out += text(49, 38.5, String(index + 1).padStart(2, '0'), {
    size: 12,
    fill: theme.accent2,
    weight: 700,
    anchor: 'middle',
  });

  let titleSize = 24;
  if (project.name.length > 20) titleSize = 21;
  if (project.name.length > 26) titleSize = 18;
  if (project.name.length > 32) titleSize = 16;
  out += text(78, 42, truncateText(project.name, 38), {
    size: titleSize,
    fill: theme.text,
    weight: 700,
  });
  out += text(564, 42, `★ ${compact(project.stars)}`, { size: 14, fill: theme.muted, anchor: 'end' });

  const displayUrl = project.url.replace(/^https?:\/\//, '').replace(/\/$/, '');
  out += text(78, 64, truncateText(displayUrl, 48), { size: 13, fill: theme.muted });

  out += `<line x1="24" y1="80" x2="564" y2="80" stroke="${theme.border}" stroke-width="1" stroke-dasharray="2 5"/>\n`;

  const lines = wrapDescription(project.description || 'Sem descrição.', 55, 2);
  if (lines.length === 1) {
    out += text(24, 110, lines[0], { size: 16, fill: theme.text });
  } else {
    out += text(24, 102, lines[0], { size: 16, fill: theme.text });
    out += text(24, 124, lines[1], { size: 16, fill: theme.text });
  }

  const langColor = LANG_COLORS[project.language] || theme.muted;
  out += rect(24, 164, 10, 10, langColor, { rx: 2 });
  out += text(42, 174, project.language || 'Code', { size: 14, fill: theme.muted });
  out += text(564, 174, 'abrir →', { size: 14, fill: theme.accent, anchor: 'end' });

  out += '</svg>\n';
  return out;
}

/* -------------------------------------------------------------------------- */
/* Botões                                                                     */
/* -------------------------------------------------------------------------- */

function renderLink(button, theme, index) {
  const W = LINK_W;
  const H = 74;
  const label = `${button.label}: ${button.url}`;
  let out = svgOpen(W, H, label);
  out += panelBg(W, H, theme, false);

  out += rect(16, 18, 4, 38, theme.accent, { rx: 1 });
  out += text(28, 45, '>', { size: 20, fill: theme.accent, weight: 700 });
  let labelSize = 20;
  if (button.label.length > 10) labelSize = 17;
  if (button.label.length > 14) labelSize = 15;
  out += text(44, 45, button.label, { size: labelSize, fill: theme.text, weight: 700 });
  out += text(252, 45, '↗', { size: 20, fill: theme.accent2, weight: 700, anchor: 'end', cls: 'fade' });
  out += rect(28, 57, 28, 2, theme.levels[2], { rx: 1 });

  out += '</svg>\n';
  return out;
}

module.exports = {
  renderStats,
  renderLanguages,
  renderProjectCard,
  renderLink,
  buildLanguageSegments,
};
