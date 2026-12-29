'use strict';

/** Seções de largura total (1200px) do tema Blueprint. */

const {
  W_FULL,
  MONTHS,
  svgOpen,
  panelBg,
  text,
  rect,
  sectionHeader,
  drawChip,
  esc,
  n,
  intFmt,
  pluralPT,
  hash7,
  parseDay,
  fmtRangePT,
  truncateText,
} = require('./theme');

/* -------------------------------------------------------------------------- */
/* Header                                                                     */
/* -------------------------------------------------------------------------- */

/** Avatar em pixel art 28x28 (arte própria, sem imagem externa). */
function buildAvatarGrid() {
  const size = 28;
  const grid = Array.from({ length: size }, () => Array(size).fill(0));
  const inside = (x, y, cx, cy, rx, ry) => {
    const dx = (x + 0.5 - cx) / rx;
    const dy = (y + 0.5 - cy) / ry;
    return dx * dx + dy * dy <= 1;
  };

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let v = 0;

      if (y >= 21 && inside(x, y, 13.5, 31.5, 13.5, 11)) {
        v = 2;
        if (y >= 25 && x >= 9 && x <= 18) v = 1;
        if (y <= 22 && (x === 10 || x === 11 || x === 16 || x === 17)) v = 3;
        if (y >= 24 && (x === 9 || x === 18)) v = 3;
      }
      if (x >= 11 && x <= 16 && y >= 17 && y <= 21) v = 3;
      if (inside(x, y, 13.5, 10.7, 7.0, 8.2) && y >= 3 && y <= 18) v = 3;
      if ((x === 6 || x === 21) && y >= 10 && y <= 12) v = 3;

      const hairTop = inside(x, y, 13.5, 7.0, 7.7, 5.6) && y <= 8;
      const sideburn = (x === 6 || x === 7 || x === 20 || x === 21) && y >= 7 && y <= 11;
      if (hairTop || sideburn) v = 4;
      if (y === 9 && ((x >= 8 && x <= 11) || (x >= 16 && x <= 19))) v = 2;

      const leftLens = x >= 8 && x <= 12 && y >= 10 && y <= 12;
      const rightLens = x >= 15 && x <= 19 && y >= 10 && y <= 12;
      if (leftLens || rightLens) {
        const frame = y === 10 || y === 12 || x === 8 || x === 12 || x === 15 || x === 19;
        v = frame ? 1 : 2;
        if (!frame && ((x === 9 && y === 11) || (x === 16 && y === 11))) v = 4;
      }
      if (y === 10 && (x === 13 || x === 14)) v = 1;
      if (y === 10 && (x === 7 || x === 20)) v = 1;
      if ((x === 13 || x === 14) && (y === 14 || y === 15)) v = 2;
      if (y === 17 && x >= 12 && x <= 15) v = 2;

      grid[y][x] = v;
    }
  }
  return grid;
}

function renderHeader(model, theme) {
  const W = W_FULL;
  const H = 380;
  const label = `${model.displayName}, @${model.login}`;
  let out = svgOpen(W, H, label);
  out += panelBg(W, H, theme);

  // Coluna esquerda: identificação
  out += rect(48, 42, 6, 6, theme.accent, { rx: 1 });
  out += text(62, 50, 'PERFIL // 01', { size: 13, fill: theme.muted, spacing: 1.6 });

  const cmd = `${model.login}@github:~$ whoami`;
  out += text(48, 94, cmd, { size: 16, fill: theme.accent });
  out += rect(48 + cmd.length * 9.6 + 6, 79, 8, 15, theme.accent, { rx: 1, cls: 'blink' });

  const name = String(model.displayName || model.login).toUpperCase();
  const nameSize = Math.min(56, Math.floor(760 / Math.max(1, name.length * 0.62)));
  out += text(46, 166, name, { size: nameSize, fill: theme.text, weight: 700, cls: 'fade' });
  out += rect(48, 182, 72, 4, theme.accent, { rx: 1 });
  out += rect(126, 182, 14, 4, theme.levels[3], { rx: 1 });

  let roleSize = 24;
  if (model.role.length > 40) roleSize = 20;
  if (model.role.length > 48) roleSize = 18;
  out += text(48, 228, '>', { size: roleSize, fill: theme.accent, weight: 700 });
  out += text(48 + roleSize * 0.6 + 8, 228, model.role, { size: roleSize, fill: theme.text });

  const chipA = drawChip(48, 252, 'LOCAL', model.location || '—', theme);
  out += chipA.svg;
  const chipB = drawChip(48 + chipA.width + 12, 252, 'USUÁRIO', `@${model.login}`, theme);
  out += chipB.svg;

  out += `<circle cx="52" cy="326" r="4" fill="${theme.accent2}" class="pulse"/>\n`;
  out += text(64, 330, model.about.status || 'Disponível para novos projetos', { size: 14, fill: theme.muted });

  // Coluna direita: moldura técnica + pixel art
  const frame = { x: 848, y: 24, w: 326, h: 332 };
  out += `<rect x="${frame.x}" y="${frame.y}" width="${frame.w}" height="${frame.h}" rx="4" fill="${theme.panel}" stroke="${theme.border}" stroke-width="1.2"/>\n`;
  out += `<path d="M${frame.x} ${frame.y + 24}V${frame.y + 4}a4 4 0 0 1 4-4h20M${frame.x + frame.w - 24} ${frame.y + frame.h}H${frame.x + frame.w - 4}a4 4 0 0 1 4-4v-20" fill="none" stroke="${theme.accent}" stroke-width="2"/>\n`;

  const grid = buildAvatarGrid();
  const cell = 9.1;
  const step = 10.45;
  const ox = 864;
  const oy = 38;
  out += '<g aria-hidden="true">';
  for (let y = 0; y < 28; y += 1) {
    for (let x = 0; x < 28; x += 1) {
      out += rect(ox + x * step, oy + y * step, cell, cell, theme.levels[grid[y][x]], { rx: 1.4 });
    }
  }
  out += '</g>\n';

  out += text(864, 345, `ID // ${String(model.login).toUpperCase()}`, {
    size: 11,
    fill: theme.muted,
    spacing: 0.9,
  });
  out += '<circle cx="1108" cy="340.5" r="3" fill="' + theme.accent + '" class="pulse"/>\n';
  out += text(1158, 345, 'ATIVO', { size: 11, fill: theme.accent, weight: 700, anchor: 'end', spacing: 1.2 });

  out += '</svg>\n';
  return out;
}

/* -------------------------------------------------------------------------- */
/* About / Registro                                                           */
/* -------------------------------------------------------------------------- */

function renderAbout(model, theme) {
  const W = W_FULL;
  const H = 340;
  let out = svgOpen(W, H, `Sobre ${model.displayName}`);
  out += panelBg(W, H, theme);
  out += sectionHeader('02', 'Registro', '/ git log --oneline', theme, { x: 32, top: 24 });

  // Janela de terminal
  out += `<rect x="32.5" y="66.5" width="1135" height="253" rx="4" fill="${theme.panel}" stroke="${theme.border}" stroke-width="1"/>\n`;
  out += `<path d="M32.5 70.5a4 4 0 0 1 4-4h1127a4 4 0 0 1 4 4V98H32.5z" fill="${theme.bg}" stroke="${theme.border}" stroke-width="1"/>\n`;
  [48, 60, 72].forEach((x, i) => {
    out += `<circle cx="${x}" cy="82" r="3.5" fill="${theme.levels[i + 1]}"/>\n`;
  });
  out += text(600, 87, `${model.displayName}@github: ~/perfil`, {
    size: 12,
    fill: theme.muted,
    anchor: 'middle',
  });

  out += text(50, 125, '$', { size: 15, fill: theme.accent, weight: 700 });
  out += text(68, 125, 'git log --oneline --decorate', { size: 15, fill: theme.muted });

  const a = model.about || {};
  const commits = [
    { message: a.headline || model.role, label: 'agora', head: true },
    { message: a.stack || '', label: String(parseDay(model.toDate).getUTCFullYear()) },
    { message: a.status || 'Aberto a novas oportunidades', label: 'trabalho' },
    {
      message: `${intFmt.format(model.total)} ${model.total === 1 ? 'contribuição' : 'contribuições'} no último ano`,
      label: 'últimos 12 meses',
    },
  ];

  const baselines = [164, 208, 252, 296];
  [178, 222, 266, 310].forEach((y) => {
    out += `<line x1="50" y1="${y}" x2="1150" y2="${y}" stroke="${theme.border}" stroke-width="1" stroke-dasharray="2 5"/>\n`;
  });

  commits.forEach((commit, i) => {
    const y = baselines[i];
    const hash = hash7(`${commit.label}|${commit.message}|${i}`);
    out += text(50, y, String(i + 1).padStart(2, '0'), { size: 12, fill: theme.muted });
    out += text(82, y, hash, { size: 15, fill: theme.accent });
    let msgX = 152;
    if (commit.head) {
      out += text(152, y, '(HEAD -> main)', { size: 15, fill: theme.accent2, weight: 700 });
      msgX = 300;
    }
    out += text(msgX, y, truncateText(commit.message, 72), { size: 17, fill: theme.text });
    out += text(1150, y, commit.label, { size: 12, fill: theme.muted, anchor: 'end' });
  });

  out += '</svg>\n';
  return out;
}

/* -------------------------------------------------------------------------- */
/* Contributions                                                              */
/* -------------------------------------------------------------------------- */

function buildWeeks(days) {
  const weeks = [];
  let start = 0;
  if (!days.length) return weeks;

  const firstDow = parseDay(days[0].date).getUTCDay();
  if (firstDow !== 0) {
    const firstWeek = Array(7).fill(null);
    for (let i = 0; i < days.length && start < 7 - firstDow; i += 1) {
      firstWeek[firstDow + i] = days[start];
      start += 1;
    }
    weeks.push(firstWeek);
  }
  while (start < days.length) {
    const week = Array(7).fill(null);
    let filled = 0;
    while (start < days.length && filled < 7) {
      week[filled] = days[start];
      filled += 1;
      start += 1;
    }
    weeks.push(week);
  }
  return weeks;
}

function renderContributions(model, theme) {
  const W = W_FULL;
  const H = 320;
  const cur = model.streaks.current;
  const longest = model.streaks.longest;
  const label =
    `${intFmt.format(model.total)} contribuições, sequência atual de ${pluralPT(cur.length, 'dia', 'dias')}, ` +
    `maior sequência de ${pluralPT(longest.length, 'dia', 'dias')}`;
  let out = svgOpen(W, H, label);
  out += panelBg(W, H, theme);
  out += sectionHeader('05', 'Contribuições', '/ últimos 12 meses', theme, { x: 32, top: 24 });

  const weeks = buildWeeks(model.days);
  const cols = Math.max(1, weeks.length);
  const gridX = 72;
  const gridY = 104;
  const gap = 14;
  const size = 11.5;
  const gridRight = gridX + (cols - 1) * gap + size;

  // Meses no topo
  let lastMonth = -1;
  let lastLabelCol = -99;
  weeks.forEach((week, col) => {
    const firstDay = week.find(Boolean);
    if (!firstDay) return;
    const month = parseDay(firstDay.date).getUTCMonth();
    if (month !== lastMonth && (col === 0 || col - lastLabelCol >= 3)) {
      out += text(gridX + col * gap, 92, MONTHS[month], { size: 12, fill: theme.muted });
      lastMonth = month;
      lastLabelCol = col;
    }
  });

  // Dias da semana
  ['Seg', 'Qua', 'Sex'].forEach((name, i) => {
    const row = 1 + i * 2;
    out += text(62, gridY + row * gap + 9.4, name, { size: 12, fill: theme.muted, anchor: 'end' });
  });

  // Células
  const longestCells = new Set();
  if (longest.start && longest.end) {
    for (const week of weeks) {
      for (const day of week) {
        if (day && day.count > 0 && day.date >= longest.start && day.date <= longest.end) {
          longestCells.add(day.date);
        }
      }
    }
  }

  weeks.forEach((week, col) => {
    for (let row = 0; row < 7; row += 1) {
      const day = week[row];
      if (!day) continue;
      const x = gridX + col * gap;
      const y = gridY + row * gap;
      const level = Math.max(0, Math.min(4, day.level));
      const marked = longestCells.has(day.date);
      out += rect(x, y, size, size, theme.levels[level], {
        rx: 2.2,
        stroke: marked ? theme.streak : undefined,
        sw: marked ? 1.6 : undefined,
        cls: day.count > 0 ? 'pulse' : undefined,
        delay: day.count > 0 ? (((col % 13) * 0.06 + row * 0.05) % 3.4).toFixed(2) : undefined,
      });
      out += '\n';
    }
  });

  // Legenda Menos -> Mais
  const legendY = 236;
  const lessX = gridRight - 108;
  out += text(lessX, legendY, 'Menos', { size: 12, fill: theme.muted, anchor: 'end' });
  for (let i = 0; i < 5; i += 1) {
    out += rect(lessX + 6 + i * 14, legendY - 10.5, 11, 11, theme.levels[i], { rx: 2 });
  }
  out += text(lessX + 80, legendY, 'Mais', { size: 12, fill: theme.muted });

  out += text(
    72,
    280,
    `${intFmt.format(model.total)} ${model.total === 1 ? 'contribuição' : 'contribuições'} nos últimos 12 meses`,
    { size: 16, fill: theme.text }
  );

  // Painel de números (3 caixas)
  const boxX = 864;
  const boxW = 304;
  const boxH = 66;
  const boxes = [
    {
      y: 68,
      label: 'TOTAL DE CONTRIBUIÇÕES',
      value: intFmt.format(model.total),
      range: fmtRangePT(model.fromDate, model.toDate),
      color: theme.text,
    },
    {
      y: 142,
      label: 'SEQUÊNCIA ATUAL',
      value: pluralPT(cur.length, 'dia', 'dias'),
      range: cur.length > 0 ? fmtRangePT(cur.start, cur.end) : 'Nenhuma sequência ativa',
      color: theme.accent2,
    },
    {
      y: 216,
      label: 'MAIOR SEQUÊNCIA',
      value: pluralPT(longest.length, 'dia', 'dias'),
      range: longest.length > 0 ? fmtRangePT(longest.start, longest.end) : 'Sem sequências no período',
      color: theme.accent,
    },
  ];
  for (const box of boxes) {
    out += `<rect x="${boxX}" y="${box.y}" width="${boxW}" height="${boxH}" rx="4" fill="${theme.panel}" stroke="${theme.border}" stroke-width="1"/>\n`;
    out += rect(boxX, box.y + 8, 3, boxH - 16, theme.levels[3], { rx: 1 });
    out += text(boxX + 16, box.y + 18, box.label, { size: 11, fill: theme.muted, spacing: 0.8 });
    out += text(boxX + 16, box.y + 43, box.value, { size: 24, fill: box.color, weight: 700 });
    out += text(boxX + 16, box.y + 59, box.range, { size: 12, fill: theme.muted });
  }

  out += '</svg>\n';
  return out;
}

/* -------------------------------------------------------------------------- */
/* Cabeçalho da seção de projetos                                             */
/* -------------------------------------------------------------------------- */

function renderProjectsHeader(model, theme) {
  const W = W_FULL;
  const H = 88;
  let out = svgOpen(W, H, 'Projetos');
  out += panelBg(W, H, theme);
  out += sectionHeader('06', 'Projetos', '/ selecione um cartão', theme, { x: 32, top: 26 });

  const heights = [8, 14, 10, 20, 16, 24, 12, 18, 22, 10, 16, 26, 14, 20, 12, 18, 10, 8];
  heights.forEach((h, i) => {
    out += rect(976 + i * 11, 56 - h, 5, h, theme.levels[1 + (i % 4)], {
      rx: 1,
      cls: 'pulse',
      delay: ((i * 0.13) % 3.2).toFixed(2),
    });
  });

  out += '</svg>\n';
  return out;
}

/* -------------------------------------------------------------------------- */
/* Footer                                                                     */
/* -------------------------------------------------------------------------- */

function renderFooter(model, theme) {
  const W = W_FULL;
  const H = 164;
  let out = svgOpen(W, H, 'git push origin main. Everything up-to-date.');
  out += panelBg(W, H, theme);

  out += text(32, 48, '$', { size: 20, fill: theme.accent, weight: 700 });
  out += text(54, 48, 'git push origin main', { size: 20, fill: theme.text });

  out += `<circle cx="38" cy="78" r="4" fill="${theme.accent2}" class="pulse"/>\n`;
  out += text(50, 84, 'Everything up-to-date', { size: 20, fill: theme.accent, weight: 700 });
  out += text(1168, 84, `github.com/${model.login}`, { size: 14, fill: theme.muted, anchor: 'end' });

  const heights = [8, 12, 6, 14, 10, 16, 8, 12, 6, 14, 10, 16, 8, 12, 6, 14];
  const barW = 63.5;
  const gap = 8;
  heights.forEach((h, i) => {
    out += rect(32 + i * (barW + gap), 132 - h, barW, h, theme.levels[1 + (i % 4)], { rx: 1.5 });
  });

  out += '</svg>\n';
  return out;
}

module.exports = {
  renderHeader,
  renderAbout,
  renderContributions,
  renderProjectsHeader,
  renderFooter,
  buildAvatarGrid,
  buildWeeks,
};
