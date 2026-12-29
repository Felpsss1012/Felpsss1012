#!/usr/bin/env node
'use strict';

/**
 * Gera o README de perfil e todos os SVGs (dark + light) no estilo Commit Grid.
 *
 * Fonte de dados:
 *   1. API GraphQL do GitHub (quando GITHUB_TOKEN está definido) — usado na Action diária.
 *   2. APIs públicas do GitHub + contributions API (sem token, para rodar localmente).
 *   3. Cache local (.cache/github-data.json), apenas se as APIs estiverem indisponíveis.
 *
 * Uso: node scripts/generate.js [--verbose]
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..');
const ASSETS = path.join(ROOT, 'assets');
const CACHE_FILE = path.join(ROOT, '.cache', 'github-data.json');
const VERBOSE = process.argv.includes('--verbose');

const config = JSON.parse(fs.readFileSync(path.join(ROOT, 'config.json'), 'utf8'));

/* -------------------------------------------------------------------------- */
/* Tema                                                                       */
/* -------------------------------------------------------------------------- */

const THEMES = {
  dark: {
    name: 'dark',
    bg: '#0A140D',
    border: '#1A2E1F',
    text: '#EEF8F0',
    muted: '#8FB09A',
    accent: '#26A641',
    levels: ['#112016', '#0E4429', '#006D32', '#26A641', '#39D353'],
    streak: '#D8F5DF',
    langRamp: ['#39D353', '#26A641', '#7DE2A8', '#0E8F45', '#8FB09A', '#2F5A45'],
    overlay: '#0A140D',
  },
  light: {
    name: 'light',
    bg: '#F3FAF4',
    border: '#CFE5D3',
    text: '#0B1E10',
    muted: '#557A5E',
    accent: '#1F9D4C',
    levels: ['#E2EFE4', '#A8E2B4', '#5CC47A', '#1F9D4C', '#0D6B32'],
    streak: '#0D6B32',
    langRamp: ['#1F9D4C', '#0D6B32', '#5CC47A', '#16823F', '#557A5E', '#9BC7A6'],
    overlay: '#F3FAF4',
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
  Outros: '#8FB09A',
  Code: '#8FB09A',
};

const FONT = "ui-monospace,SFMono-Regular,Menlo,Consolas,'Liberation Mono',monospace";

const CSS = `
text{font-family:${FONT};font-variant-ligatures:none}
.pop{animation:cgrid-pop 9s ease-in-out infinite}
.fade{animation:cgrid-fade 9s ease-in-out infinite}
@keyframes cgrid-pop{0%,100%{opacity:1}45%,55%{opacity:.4}}
@keyframes cgrid-fade{0%,100%{opacity:1}50%{opacity:.55}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}
`.trim();

/* -------------------------------------------------------------------------- */
/* Utilidades                                                                 */
/* -------------------------------------------------------------------------- */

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

const pct = (value, total) => (total > 0 ? Math.round((value / total) * 100) : 0);

const intFmt = new Intl.NumberFormat('en-US');

function compact(value) {
  const v = Number(value) || 0;
  if (v < 1000) return String(v);
  if (v < 10000) return `${(v / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  if (v < 1000000) return `${Math.round(v / 1000)}k`;
  return `${(v / 1000000).toFixed(1).replace(/\.0$/, '')}m`;
}

function plural(count, singular, pluralWord) {
  return `${intFmt.format(count)} ${count === 1 ? singular : pluralWord || `${singular}s`}`;
}

function hash7(text) {
  return crypto.createHash('sha1').update(String(text)).digest('hex').slice(0, 7);
}

function svgOpen(width, height, label, extra = '') {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" ` +
    `viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(label)}"${extra}>\n` +
    `<title>${esc(label)}</title>\n<style>${CSS}</style>\n`
  );
}

function cardBg(width, height, theme) {
  return `<rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="14" fill="${theme.bg}" stroke="${theme.border}" stroke-width="1"/>\n`;
}

function text(x, y, value, opts = {}) {
  const {
    size = 16,
    fill = '#000',
    weight,
    anchor,
    cls,
    opacity,
    delay,
    spacing,
  } = opts;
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

/* -------------------------------------------------------------------------- */
/* Datas                                                                      */
/* -------------------------------------------------------------------------- */

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const parseDay = (date) => new Date(`${date}T00:00:00Z`);
const isoDay = (date) => date.toISOString().slice(0, 10);

function fmtDay(dateStr, withYear = true) {
  const d = typeof dateStr === 'string' ? parseDay(dateStr) : dateStr;
  const base = `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
  return withYear ? `${base}, ${d.getUTCFullYear()}` : base;
}

function fmtRange(start, end) {
  if (!start || !end) return '—';
  const a = parseDay(start);
  const b = parseDay(end);
  const sameYear = a.getUTCFullYear() === b.getUTCFullYear();
  return `${fmtDay(a, !sameYear)} - ${fmtDay(b, true)}`;
}

/* -------------------------------------------------------------------------- */
/* Coleta de dados                                                            */
/* -------------------------------------------------------------------------- */

async function ghFetch(url, options = {}, tries = 4) {
  for (let attempt = 1; attempt <= tries; attempt += 1) {
    let res;
    try {
      res = await fetch(url, options);
    } catch (err) {
      if (attempt === tries) throw new Error(`Falha de rede em ${url}: ${err.message}`);
      await new Promise((r) => setTimeout(r, 800 * attempt));
      continue;
    }
    if (res.ok) return res;
    const retryable = res.status === 403 || res.status === 429 || res.status >= 500;
    if (!retryable || attempt === tries) {
      const body = await res.text().catch(() => '');
      throw new Error(`HTTP ${res.status} em ${url}: ${body.slice(0, 240)}`);
    }
    const retryAfter = Number(res.headers.get('retry-after'));
    const waitMs = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 1000 * attempt;
    await new Promise((r) => setTimeout(r, Math.min(waitMs, 15000)));
  }
  throw new Error(`Falha inesperada em ${url}`);
}

const LEVEL_MAP = {
  NONE: 0,
  FIRST_QUARTILE: 1,
  SECOND_QUARTILE: 2,
  THIRD_QUARTILE: 3,
  FOURTH_QUARTILE: 4,
};

function normalizeDays(rawDays) {
  const byDate = new Map();
  for (const d of rawDays) {
    if (!d || !d.date) continue;
    byDate.set(d.date, {
      date: d.date,
      count: Math.max(0, Number(d.count) || 0),
      level: Math.max(0, Math.min(4, Number(d.level) || 0)),
    });
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

function computeStreaks(days) {
  let longest = { length: 0, start: null, end: null };
  let runStart = null;
  let runLength = 0;
  for (const day of days) {
    if (day.count > 0) {
      if (runLength === 0) runStart = day.date;
      runLength += 1;
      if (runLength >= longest.length) {
        longest = { length: runLength, start: runStart, end: day.date };
      }
    } else {
      runLength = 0;
      runStart = null;
    }
  }

  let current = { length: 0, start: null, end: null };
  let i = days.length - 1;
  while (i >= 0 && days[i].count > 0) i -= 1;
  if (i < days.length - 1) {
    current = {
      length: days.length - 1 - i,
      start: days[i + 1].date,
      end: days[days.length - 1].date,
    };
  }
  return { current, longest };
}

function aggregateLanguages(repos) {
  const totals = {};
  for (const repo of repos) {
    for (const [lang, bytes] of Object.entries(repo.languages || {})) {
      if (!lang || !bytes) continue;
      totals[lang] = (totals[lang] || 0) + Number(bytes);
    }
  }
  const totalBytes = Object.values(totals).reduce((a, b) => a + b, 0);
  const sorted = Object.entries(totals)
    .map(([name, bytes]) => ({ name, bytes }))
    .sort((a, b) => b.bytes - a.bytes || a.name.localeCompare(b.name));
  return { totalBytes, sorted };
}

async function fetchGraphQL(login, fromISO, toISO) {
  const token = process.env.GITHUB_TOKEN;
  const query = `
    query Profile($login: String!, $from: DateTime!, $to: DateTime!) {
      user(login: $login) {
        login
        name
        location
        repositories(first: 100, ownerAffiliations: [OWNER], privacy: PUBLIC, isFork: false, orderBy: {field: STARGAZERS, direction: DESC}) {
          totalCount
          nodes {
            name
            description
            url
            homepageUrl
            stargazerCount
            primaryLanguage { name }
            languages(first: 100, orderBy: {field: SIZE, direction: DESC}) {
              edges { size node { name } }
            }
          }
        }
        contributionsCollection(from: $from, to: $to) {
          totalCommitContributions
          totalPullRequestContributions
          totalIssueContributions
          contributionCalendar {
            totalContributions
            weeks {
              contributionDays {
                date
                contributionCount
                contributionLevel
              }
            }
          }
        }
      }
    }
  `;

  const res = await ghFetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': 'commit-grid-profile-generator',
    },
    body: JSON.stringify({ query, variables: { login, from: fromISO, to: toISO } }),
  });
  const payload = await res.json();
  if (payload.errors && payload.errors.length) {
    throw new Error(`GraphQL: ${payload.errors.map((e) => e.message).join('; ')}`);
  }
  const user = payload.data && payload.data.user;
  if (!user) throw new Error(`Usuário GraphQL não encontrado: ${login}`);

  const repos = (user.repositories.nodes || []).filter(Boolean).map((repo) => {
    const languages = {};
    for (const edge of (repo.languages && repo.languages.edges) || []) {
      if (edge && edge.node && edge.node.name) languages[edge.node.name] = Number(edge.size) || 0;
    }
    return {
      name: repo.name,
      description: repo.description || '',
      url: repo.url,
      homepage: repo.homepageUrl || '',
      stars: Number(repo.stargazerCount) || 0,
      language: repo.primaryLanguage ? repo.primaryLanguage.name : '',
      languages,
    };
  });

  const cc = user.contributionsCollection;
  const days = [];
  for (const week of (cc.contributionCalendar && cc.contributionCalendar.weeks) || []) {
    for (const day of week.contributionDays || []) {
      days.push({
        date: day.date,
        count: Number(day.contributionCount) || 0,
        level: LEVEL_MAP[day.contributionLevel] || 0,
      });
    }
  }

  return {
    source: 'graphql',
    user: { login: user.login, name: user.name || '', location: user.location || '' },
    stats: {
      commits: Number(cc.totalCommitContributions) || 0,
      prs: Number(cc.totalPullRequestContributions) || 0,
      issues: Number(cc.totalIssueContributions) || 0,
      stars: repos.reduce((sum, r) => sum + r.stars, 0),
      repos: repos.length,
      commitsScope: 'contributions',
    },
    repos,
    days: normalizeDays(days),
    fromDate: fromISO,
    toDate: toISO,
  };
}

async function fetchPublic(login, fromDate) {
  const headers = { 'User-Agent': 'commit-grid-profile-generator', Accept: 'application/vnd.github+json' };

  const contribUrl = `https://github-contributions-api.jogruber.de/v4/${encodeURIComponent(login)}?y=last`;
  const reposUrl = `https://api.github.com/users/${encodeURIComponent(login)}/repos?per_page=100&type=owner&sort=updated`;
  const commitsUrl = `https://api.github.com/search/commits?q=${encodeURIComponent(`author:${login} committer-date:>=${fromDate}`)}&per_page=1`;
  const prsUrl = `https://api.github.com/search/issues?q=${encodeURIComponent(`author:${login} type:pr created:>=${fromDate}`)}&per_page=1`;
  const issuesUrl = `https://api.github.com/search/issues?q=${encodeURIComponent(`author:${login} type:issue created:>=${fromDate}`)}&per_page=1`;

  const [contribRes, reposRes, commitsRes, prsRes, issuesRes] = await Promise.all([
    ghFetch(contribUrl, { headers }),
    ghFetch(reposUrl, { headers }),
    ghFetch(commitsUrl, { headers: { ...headers, Accept: 'application/vnd.github.cloak-preview+json' } }),
    ghFetch(prsUrl, { headers }),
    ghFetch(issuesUrl, { headers }),
  ]);

  const contrib = await contribRes.json();
  const rawRepos = await reposRes.json();
  const commits = await commitsRes.json();
  const prs = await prsRes.json();
  const issues = await issuesRes.json();

  if (!Array.isArray(rawRepos)) throw new Error('Resposta inesperada de /users/:username/repos');

  const repos = rawRepos
    .filter((r) => r && !r.fork)
    .map((r) => ({
      name: r.name,
      description: r.description || '',
      url: r.html_url,
      homepage: r.homepage || '',
      stars: Number(r.stargazers_count) || 0,
      language: r.language || '',
      languagesUrl: r.languages_url,
      languages: {},
    }));

  // Idiomas por repositório (REST). Em paralelo, mas com limite para não estourar rate limit.
  const queue = [...repos];
  async function worker() {
    while (queue.length) {
      const repo = queue.shift();
      try {
        const res = await ghFetch(repo.languagesUrl, { headers });
        repo.languages = (await res.json()) || {};
      } catch (err) {
        console.warn(`[aviso] idiomas de ${repo.name}: ${err.message}`);
        repo.languages = {};
      }
      delete repo.languagesUrl;
    }
  }
  await Promise.all([worker(), worker(), worker(), worker()]);

  const rawDays = Array.isArray(contrib.contributions) ? contrib.contributions : [];
  const days = normalizeDays(
    rawDays.map((d) => ({ date: d.date, count: d.count, level: d.level }))
  );

  return {
    source: 'public',
    user: { login, name: '', location: '' },
    stats: {
      commits: Number(commits.total_count) || 0,
      prs: Number(prs.total_count) || 0,
      issues: Number(issues.total_count) || 0,
      stars: repos.reduce((sum, r) => sum + r.stars, 0),
      repos: repos.length,
      commitsScope: 'authored',
    },
    repos,
    days,
    fromDate,
    toDate: days.length ? days[days.length - 1].date : fromDate,
  };
}

async function collectData() {
  const login = config.username;
  const now = new Date();
  // Janela de 12 meses (365 dias, inclusive). A API GraphQL aceita até 1 ano.
  const from = new Date(now.getTime() - 364 * 24 * 60 * 60 * 1000);
  const fromISO = from.toISOString();
  const fromDate = isoDay(from);
  const toISO = now.toISOString();

  if (process.env.GITHUB_TOKEN) {
    try {
      console.log(`Buscando dados de ${login} via GraphQL...`);
      const data = await fetchGraphQL(login, fromISO, toISO);
      saveCache(data);
      return data;
    } catch (err) {
      console.warn(`[aviso] GraphQL falhou: ${err.message}`);
      console.warn('[aviso] Tentando fallback público...');
    }
  } else {
    console.log('GITHUB_TOKEN não definido: usando APIs públicas (fallback local).');
  }

  try {
    const data = await fetchPublic(login, fromDate);
    if (!data.days.length) throw new Error('calendário de contribuições vazio');
    saveCache(data);
    return data;
  } catch (err) {
    console.warn(`[aviso] APIs públicas falharam: ${err.message}`);
    if (fs.existsSync(CACHE_FILE)) {
      console.warn('[aviso] Usando cache local .cache/github-data.json');
      const cached = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8'));
      return { ...cached, fromCache: true };
    }
    throw err;
  }
}

function saveCache(data) {
  try {
    fs.mkdirSync(path.dirname(CACHE_FILE), { recursive: true });
    fs.writeFileSync(CACHE_FILE, JSON.stringify(data, null, 2));
  } catch (err) {
    console.warn(`[aviso] não foi possível salvar o cache: ${err.message}`);
  }
}

function prepareModel(data) {
  const login = config.username;
  const days = data.days.slice();
  const total = days.reduce((sum, d) => sum + d.count, 0);
  const streaks = computeStreaks(days);
  const languages = aggregateLanguages(data.repos);

  const repoByName = new Map(data.repos.map((r) => [r.name.toLowerCase(), r]));
  const repoByUrl = new Map(data.repos.map((r) => [r.url.toLowerCase(), r]));

  const projects = (config.projects || []).slice(0, 4).map((p) => {
    const repoName = p.repo || (p.url ? p.url.split('/').pop() : '');
    const repo = repoByName.get(String(repoName).toLowerCase()) || (p.url ? repoByUrl.get(String(p.url).toLowerCase()) : null);
    if (!repo) console.warn(`[aviso] repositório do config não encontrado na API: ${repoName}`);
    return {
      name: repo ? repo.name : repoName || 'projeto',
      url: p.url || (repo ? repo.url : `https://github.com/${login}/${repoName}`),
      description: p.description || (repo && repo.description) || '',
      stars: repo ? repo.stars : 0,
      language: p.language || (repo ? repo.language : '') || 'Code',
    };
  });

  const fromDate = days.length ? days[0].date : isoDay(new Date(data.fromDate));
  const toDate = days.length ? days[days.length - 1].date : isoDay(new Date(data.toDate));

  return {
    login,
    displayName: config.displayName || (data.user && data.user.name) || login,
    role: config.role || '',
    location: config.location || (data.user && data.user.location) || '',
    about: config.about || {},
    stats: data.stats,
    repos: data.repos,
    projects,
    buttons: (config.buttons || []).slice(0, 3),
    days,
    total,
    streaks,
    languages,
    fromDate,
    toDate,
    source: data.source,
    fromCache: !!data.fromCache,
  };
}

/* -------------------------------------------------------------------------- */
/* Header                                                                     */
/* -------------------------------------------------------------------------- */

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

      // Ombros / jaqueta
      if (y >= 21 && inside(x, y, 13.5, 31.5, 13.5, 11)) {
        v = 2;
        if (y >= 25 && x >= 9 && x <= 18) v = 1; // camiseta escura
        if (y <= 22 && (x === 10 || x === 11 || x === 16 || x === 17)) v = 3; // gola
        if (y >= 24 && (x === 9 || x === 18)) v = 3; // lapela
      }

      // Pescoço
      if (x >= 11 && x <= 16 && y >= 17 && y <= 21) v = 3;

      // Rosto
      if (inside(x, y, 13.5, 10.7, 7.0, 8.2) && y >= 3 && y <= 18) v = 3;

      // Orelhas
      if ((x === 6 || x === 21) && y >= 10 && y <= 12) v = 3;

      // Cabelo
      const hairTop = inside(x, y, 13.5, 7.0, 7.7, 5.6) && y <= 8;
      const sideburn = (x === 6 || x === 7 || x === 20 || x === 21) && y >= 7 && y <= 11;
      if (hairTop || sideburn) v = 4;
      if (hairTop && x >= 9 && x <= 12 && y <= 4) v = 4;

      // Sobrancelhas
      if (y === 9 && ((x >= 8 && x <= 11) || (x >= 16 && x <= 19))) v = 2;

      // Óculos
      const leftLens = x >= 8 && x <= 12 && y >= 10 && y <= 12;
      const rightLens = x >= 15 && x <= 19 && y >= 10 && y <= 12;
      if (leftLens || rightLens) {
        const frame = y === 10 || y === 12 || x === 8 || x === 12 || x === 15 || x === 19;
        v = frame ? 1 : 2;
        if (!frame && ((x === 9 && y === 11) || (x === 16 && y === 11))) v = 4; // reflexo
      }
      if (y === 10 && (x === 13 || x === 14)) v = 1; // ponte
      if (y === 10 && (x === 7 || x === 20)) v = 1; // hastes

      // Nariz e boca
      if ((x === 13 || x === 14) && (y === 14 || y === 15)) v = 2;
      if (y === 17 && x >= 12 && x <= 15) v = 2;

      grid[y][x] = v;
    }
  }
  return grid;
}

function renderHeader(model, theme) {
  const W = 1280;
  const H = 420;
  const label = `${model.displayName}, @${model.login}`;
  let out = svgOpen(W, H, label);
  out += `<defs><radialGradient id="hdrGlow" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="${theme.accent}" stop-opacity="0.14"/><stop offset="100%" stop-color="${theme.accent}" stop-opacity="0"/></radialGradient></defs>\n`;
  out += cardBg(W, H, theme);
  out += `<ellipse cx="166" cy="208" rx="210" ry="200" fill="url(#hdrGlow)"/>\n`;

  // Avatar em pixel art (28x28)
  const grid = buildAvatarGrid();
  const cell = 10.8;
  const step = 12.86;
  const ox = 36;
  const oy = 30;
  out += '<g aria-hidden="true">';
  for (let y = 0; y < 28; y += 1) {
    for (let x = 0; x < 28; x += 1) {
      const v = grid[y][x];
      out += rect(ox + x * step, oy + y * step, cell, cell, theme.levels[v], { rx: 1.6 });
    }
  }
  out += '</g>\n';

  // Terminal
  const cmd = `~/${model.login} $ whoami`;
  out += text(452, 78, cmd, { size: 18, fill: theme.muted });

  // Nome em matriz de pontos
  const nameText = normalizeName(model.displayName);
  const glyphs = buildNameGlyphs(nameText);
  const nameX = 452;
  const nameY = 104;
  const maxNameW = 776;
  const pitch = Math.min(12.9, maxNameW / glyphs.cols);
  const sq = Math.max(4.2, pitch - 2.04);
  out += '<g aria-hidden="true">';
  for (let r = 0; r < 7; r += 1) {
    for (let c = 0; c < glyphs.cols; c += 1) {
      const on = glyphs.rows[r][c] === '1';
      const x = nameX + c * pitch;
      const y = nameY + r * pitch;
      if (on) {
        out += rect(x, y, sq, sq, theme.levels[4], {
          rx: 2,
          cls: 'pop',
          delay: ((c * 0.045 + r * 0.07) % 3.6).toFixed(2),
        });
      } else {
        out += rect(x, y, sq, sq, theme.levels[0], { rx: 2 });
      }
    }
  }
  out += '</g>\n';

  // Legenda Less / More
  const legendY = 203.43;
  out += text(1107.82, 214.43, 'Less', { size: 14, fill: theme.muted, anchor: 'end' });
  for (let i = 0; i < 5; i += 1) {
    out += rect(1115.82 + i * 16, legendY, 12, 12, theme.levels[i], { rx: 2 });
  }
  out += text(1199.82, 214.43, 'More', { size: 14, fill: theme.muted });

  // Título / cargo
  let roleSize = 36;
  if (model.role.length > 30) roleSize = 32;
  if (model.role.length > 38) roleSize = 28;
  out += text(452, 278.43, model.role, { size: roleSize, fill: theme.text, weight: 700 });

  // Localização
  out += `<g transform="translate(452 303)" fill="none" stroke="${theme.accent}" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M10 17.5s6-5.1 6-9.5a6 6 0 1 0-12 0c0 4.4 6 9.5 6 9.5z"/><circle cx="10" cy="8" r="2.2"/></g>\n`;
  out += text(482, 320.43, model.location, { size: 22, fill: theme.muted });

  // Handle
  out += text(452, 362.43, `@${model.login}`, { size: 20, fill: theme.accent });

  out += '</svg>\n';
  return out;
}

function normalizeName(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .trim();
}

const FONT_5X7 = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01111', '10000', '10000', '10000', '10000', '10000', '01111'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01111', '10000', '10000', '10011', '10001', '10001', '01111'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['11111', '00100', '00100', '00100', '00100', '00100', '11111'],
  J: ['00111', '00010', '00010', '00010', '00010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '10101', '01010'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  0: ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  1: ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  2: ['01110', '10001', '00001', '00010', '00100', '01000', '11111'],
  3: ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  4: ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  5: ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  6: ['01110', '10000', '10000', '11110', '10001', '10001', '01110'],
  7: ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  8: ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  9: ['01110', '10001', '10001', '01111', '00001', '00001', '01110'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
  '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
  _: ['00000', '00000', '00000', '00000', '00000', '00000', '11111'],
  '@': ['01110', '10001', '10111', '10101', '10111', '10000', '01110'],
  '?': ['01110', '10001', '00001', '00010', '00100', '00000', '00100'],
};

function buildNameGlyphs(name) {
  const chars = [...name];
  const cols = Math.max(1, chars.length * 6 - 1);
  const rows = Array.from({ length: 7 }, () => Array(cols).fill('0'));
  chars.forEach((ch, index) => {
    const glyph = FONT_5X7[ch] || FONT_5X7['?'];
    const start = index * 6;
    for (let r = 0; r < 7; r += 1) {
      for (let c = 0; c < 5; c += 1) {
        if (glyph[r][c] === '1') rows[r][start + c] = '1';
      }
    }
  });
  return { cols, rows };
}

/* -------------------------------------------------------------------------- */
/* About                                                                      */
/* -------------------------------------------------------------------------- */

function renderMiniLogo(x, y, theme) {
  const pattern = [
    [2, 4, 1],
    [3, 2, 4],
  ];
  let out = '';
  for (let r = 0; r < 2; r += 1) {
    for (let c = 0; c < 3; c += 1) {
      out += rect(x + c * 11, y + r * 11, 8, 8, theme.levels[pattern[r][c]], { rx: 1.5 });
    }
  }
  return out;
}

function renderSectionTitle(title, subtitle, theme, opts = {}) {
  const { x = 40, titleX = 84, subX, y = 52, logoY = 37 } = opts;
  let out = renderMiniLogo(x, logoY, theme);
  out += text(titleX, y, title, { size: 24, fill: theme.text, weight: 700 });
  if (subtitle) {
    out += text(subX, y, subtitle, { size: 18, fill: theme.muted });
  }
  return out;
}

function renderAbout(model, theme) {
  const W = 1280;
  const H = 376;
  const label = `About ${model.displayName}`;
  let out = svgOpen(W, H, label);
  out += cardBg(W, H, theme);
  out += renderSectionTitle('About', 'git log --graph', theme, { subX: 170 });
  out += `<rect x="28" y="78" width="1224" height="276" rx="10" fill="none" stroke="${theme.border}" stroke-width="1"/>\n`;
  out += text(52, 118, '$ git log --graph --oneline --decorate', { size: 18, fill: theme.muted });

  const a = model.about || {};
  const commits = [
    {
      message: a.headline || model.role,
      label: 'now',
      head: true,
    },
    {
      message: a.stack || '',
      label: String(parseDay(model.toDate).getUTCFullYear()),
    },
    {
      message: a.status || 'Aberto a novas oportunidades',
      label: 'work',
    },
    {
      message: `${intFmt.format(model.total)} ${model.total === 1 ? 'contribution' : 'contributions'} in the last year`,
      label: 'last 12 months',
    },
  ];

  const firstNodeY = 159;
  const stepY = 52;
  const lastNodeY = firstNodeY + stepY * (commits.length - 1);
  out += `<path d="M66 ${firstNodeY + 9}V${lastNodeY + 9}" stroke="${theme.accent}" stroke-width="3" stroke-linecap="round"/>\n`;

  commits.forEach((commit, i) => {
    const baseline = 175 + i * stepY;
    const nodeTop = firstNodeY + i * stepY;
    const hash = hash7(`${commit.label}|${commit.message}|${i}`);
    out += rect(57, nodeTop, 18, 18, theme.accent, { rx: 3 });
    out += text(96, baseline, hash, { size: 20, fill: theme.accent });
    let msgX = 192;
    if (commit.head) {
      out += text(192, baseline, '(HEAD -> main)', { size: 20, fill: theme.levels[4], weight: 700 });
      msgX = 372;
    }
    out += text(msgX, baseline, truncateText(commit.message, 72), { size: 20, fill: theme.text });
    out += text(1228, baseline, commit.label, { size: 18, fill: theme.muted, anchor: 'end' });
  });

  out += '</svg>\n';
  return out;
}

function truncateText(value, maxChars) {
  const str = String(value || '');
  if (str.length <= maxChars) return str;
  return `${str.slice(0, maxChars - 1).trimEnd()}…`;
}

/* -------------------------------------------------------------------------- */
/* Stats                                                                      */
/* -------------------------------------------------------------------------- */

function renderStats(model, theme) {
  const W = 630;
  const H = 400;
  const stats = model.stats;
  const items = [
    { label: 'Commits', value: stats.commits },
    { label: 'PRs', value: stats.prs },
    { label: 'Issues', value: stats.issues },
    { label: 'Stars', value: stats.stars },
    { label: 'Repos', value: stats.repos },
  ];
  const label =
    'GitHub stats: ' + items.map((it) => `${it.label} ${it.value}`).join(', ');
  let out = svgOpen(W, H, label);
  out += cardBg(W, H, theme);
  out += renderSectionTitle('Stats', 'last 12 months', theme, { x: 30, titleX: 74, subX: 160, y: 50, logoY: 35 });

  const centerX = [79, 197, 315, 433, 551];
  const baseX = centerX.map((c) => c - 28.5);
  const maxBlocks = 8;
  const maxValue = Math.max(1, ...items.map((it) => it.value));
  const baseY = 298;

  items.forEach((item, idx) => {
    const value = Math.max(0, Number(item.value) || 0);
    let height = 0;
    if (value > 0) {
      const ratio = Math.log10(value + 1) / Math.log10(maxValue + 1);
      height = Math.max(1, Math.min(maxBlocks, Math.round(ratio * maxBlocks)));
      // Garante uma barra completa para o maior valor.
      if (value === maxValue) height = maxBlocks;
    }

    for (let k = 0; k < height; k += 1) {
      const y = baseY - 20 * k;
      let level = 1;
      if (k >= 3) level = 2;
      if (k >= 5) level = 3;
      if (k >= 7) level = 4;
      for (let col = 0; col < 3; col += 1) {
        const delay = ((idx * 0.18 + k * 0.22 + col * 0.05) % 3.8).toFixed(2);
        out += rect(baseX[idx] + col * 20, y, 17, 17, theme.levels[level], {
          rx: 2.5,
          cls: 'pop',
          delay,
        });
      }
    }

    const valueY = baseY - 20 * height - 14;
    out += text(centerX[idx], valueY, compact(value), {
      size: 24,
      fill: theme.text,
      weight: 700,
      anchor: 'middle',
    });
    out += text(centerX[idx], 352, item.label, { size: 17, fill: theme.muted, anchor: 'middle' });
  });

  // Régua de base (blocos minúsculos)
  for (let i = 0; i < 27; i += 1) {
    out += rect(52 + i * 20, 312, 5, 5, theme.levels[1], { rx: 1 });
  }
  out += text(315, 382, 'log scale', { size: 13, fill: theme.muted, anchor: 'middle' });

  out += '</svg>\n';
  return out;
}

/* -------------------------------------------------------------------------- */
/* Languages                                                                  */
/* -------------------------------------------------------------------------- */

function buildLanguageSegments(aggregate) {
  const { totalBytes, sorted } = aggregate;
  if (!totalBytes || !sorted.length) {
    return { segments: [{ name: 'Sem dados', pct: 100, squares: 100, bytes: 0 }], totalBytes: 0 };
  }
  const top = sorted.slice(0, 5).map((l) => ({ name: l.name, bytes: l.bytes, pctExact: (l.bytes / totalBytes) * 100 }));
  const restBytes = sorted.slice(5).reduce((sum, l) => sum + l.bytes, 0);
  if (restBytes > 0) top.push({ name: 'Outros', bytes: restBytes, pctExact: (restBytes / totalBytes) * 100 });

  const totalPct = top.reduce((sum, l) => sum + l.pctExact, 0);
  const floors = top.map((l) => Math.floor((l.pctExact / totalPct) * 100));
  let remaining = 100 - floors.reduce((a, b) => a + b, 0);
  const order = top
    .map((l, i) => ({ i, rem: (l.pctExact / totalPct) * 100 - floors[i] }))
    .sort((a, b) => b.rem - a.rem || a.i - b.i);
  for (let k = 0; k < order.length && remaining > 0; k += 1) {
    floors[order[k].i] += 1;
    remaining -= 1;
  }
  // Se ainda sobrar (arredondamento extremo), distribui nos maiores.
  let cursor = 0;
  while (remaining > 0) {
    floors[cursor % floors.length] += 1;
    remaining -= 1;
    cursor += 1;
  }

  return {
    totalBytes,
    segments: top.map((l, i) => ({
      name: l.name,
      bytes: l.bytes,
      pctExact: l.pctExact,
      squares: floors[i],
      pct: Math.round(l.pctExact),
    })),
  };
}

function renderLanguages(model, theme) {
  const W = 630;
  const H = 400;
  const info = buildLanguageSegments(model.languages);
  const segments = info.segments;
  const label = 'Languages: ' + segments.map((s) => `${s.name} ${Math.round(s.pctExact * 10) / 10 || s.pct}%`).join(', ');
  let out = svgOpen(W, H, label);
  out += cardBg(W, H, theme);
  out += renderSectionTitle('Languages', 'by repository', theme, { x: 30, titleX: 74, subX: 217.6, y: 50, logoY: 35 });

  const palette = theme.langRamp;
  const segColors = segments.map((_, i) => (segments[i].name === 'Sem dados' ? theme.muted : palette[i % palette.length]));

  // Grade 10x10
  let index = 0;
  const cells = [];
  segments.forEach((seg, si) => {
    for (let k = 0; k < seg.squares && index < 100; k += 1) {
      cells.push(segColors[si]);
      index += 1;
    }
  });
  while (cells.length < 100) cells.push(theme.levels[0]);

  for (let i = 0; i < 100; i += 1) {
    const col = i % 10;
    const row = Math.floor(i / 10);
    const delay = ((col * 0.08 + row * 0.14) % 3.6).toFixed(2);
    out += rect(34 + col * 25, 86 + row * 25, 21, 21, cells[i], { rx: 3, cls: 'pop', delay });
  }

  // Lista
  const listTop = 104;
  const rowStep = Math.min(34, segments.length > 5 ? 32 : 40);
  segments.forEach((seg, i) => {
    const baseline = listTop + i * rowStep;
    out += rect(346, baseline - 12, 12, 12, segColors[i], { rx: 2.5 });
    out += text(366, baseline, truncateText(seg.name, 21), { size: 19, fill: theme.text });
    out += text(596, baseline, `${seg.pct}%`, { size: 19, fill: theme.text, weight: 700, anchor: 'end' });
  });

  out += text(34, 380, '1 square = 1%', { size: 14, fill: theme.muted });
  out += '</svg>\n';
  return out;
}

/* -------------------------------------------------------------------------- */
/* Contributions / Streak                                                     */
/* -------------------------------------------------------------------------- */

function renderContributions(model, theme) {
  const W = 1280;
  const H = 330;
  const label = `${intFmt.format(model.total)} contributions, current streak ${plural(model.streaks.current.length, 'day')}, longest streak ${plural(model.streaks.longest.length, 'day')}`;
  let out = svgOpen(W, H, label);
  out += cardBg(W, H, theme);
  out += renderSectionTitle('Contributions', 'last 12 months', theme, {
    subX: 84 + 12 * 14.4 + 16,
    x: 40,
    titleX: 84,
    y: 52,
    logoY: 37,
  });

  // Agrupa os dias em semanas (colunas de 7 linhas, Domingo -> Sábado).
  const weeks = [];
  const days = model.days;
  if (days.length) {
    let start = 0;
    // Se o primeiro dia não for domingo, abre uma semana parcial alinhando pelo dia da semana.
    const firstDow = parseDay(days[0].date).getUTCDay();
    if (firstDow !== 0) {
      const firstWeek = Array(7).fill(null);
      for (let i = 0; i < days.length && start < 7 - firstDow; i += 1) {
        firstWeek[firstDow + i] = days[i];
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
  }

  const cols = Math.max(1, weeks.length);
  const gridX = 96;
  const gridY = 112;
  const gap = 15;
  const gridRight = gridX + (cols - 1) * gap + 12;

  // Rótulos de meses (um por mês, sem rótulos adjacentes demais)
  let lastMonth = -1;
  let lastLabelCol = -99;
  weeks.forEach((week, col) => {
    const firstDay = week.find(Boolean);
    if (!firstDay) return;
    const month = parseDay(firstDay.date).getUTCMonth();
    if (month !== lastMonth && (col === 0 || col - lastLabelCol >= 3)) {
      out += text(gridX + col * gap, 100, MONTHS[month], { size: 14, fill: theme.muted });
      lastMonth = month;
      lastLabelCol = col;
    }
  });

  // Dias da semana
  ['Mon', 'Wed', 'Fri'].forEach((name, i) => {
    const row = 1 + i * 2;
    out += text(86, gridY + row * gap + 9.5, name, { size: 14, fill: theme.muted, anchor: 'end' });
  });

  // Células
  const longestCells = new Set();
  const streak = model.streaks.longest;
  for (const week of weeks) {
    for (const day of week) {
      if (day && day.count > 0 && streak.start && day.date >= streak.start && day.date <= streak.end) {
        longestCells.add(day.date);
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
      const inLongest = longestCells.has(day.date);
      const delay = (((col % 13) * 0.06 + row * 0.05) % 3.4).toFixed(2);
      out += rect(x, y, 12, 12, theme.levels[level], {
        rx: 2.4,
        stroke: inLongest ? theme.streak : undefined,
        sw: inLongest ? 1.7 : undefined,
        cls: day.count > 0 ? 'pop' : undefined,
        delay: day.count > 0 ? delay : undefined,
      });
      out += '\n';
    }
  });

  // Rodapé do calendário
  const footY = 245;
  out += rect(96, footY - 11.5, 12, 12, theme.levels[0], { rx: 2.4, stroke: theme.streak, sw: 1.7 });
  out += text(118, footY, 'longest streak', { size: 14, fill: theme.muted });

  const legendLessX = gridRight - 130;
  out += text(legendLessX, footY, 'Less', { size: 14, fill: theme.muted, anchor: 'end' });
  for (let i = 0; i < 5; i += 1) {
    out += rect(legendLessX + 8 + i * 16, footY - 11.5, 12, 12, theme.levels[i], { rx: 2 });
  }
  out += text(legendLessX + 90, footY, 'More', { size: 14, fill: theme.muted });

  const totalPhrase = `${intFmt.format(model.total)} ${model.total === 1 ? 'contribution' : 'contributions'} in the last year`;
  out += text(96, 285, totalPhrase, { size: 17, fill: theme.text });

  // Painel lateral
  out += `<line x1="936" y1="38" x2="936" y2="292" stroke="${theme.border}" stroke-width="1.5" stroke-dasharray="3 7" stroke-linecap="round"/>\n`;

  const panelX = 972;
  const totalRange = fmtRange(model.fromDate, model.toDate);
  const cur = model.streaks.current;
  const curRange = cur.length > 0 ? fmtRange(cur.start, cur.end) : 'Nenhuma sequência ativa';
  const longRange = streak.length > 0 ? fmtRange(streak.start, streak.end) : 'Sem sequências no período';

  out += text(panelX, 96, 'Total contributions', { size: 16, fill: theme.muted });
  out += text(panelX, 128, intFmt.format(model.total), { size: 30, fill: theme.text, weight: 700 });
  out += text(panelX, 150, totalRange, { size: 15, fill: theme.muted });

  out += text(panelX, 176, 'Current streak', { size: 16, fill: theme.muted });
  out += text(panelX, 208, cur.length === 0 ? '0 days' : plural(cur.length, 'day'), { size: 30, fill: theme.text, weight: 700 });
  out += text(panelX, 230, curRange, { size: 15, fill: theme.muted });

  out += text(panelX, 256, 'Longest streak', { size: 16, fill: theme.muted });
  out += text(panelX, 288, streak.length === 0 ? '0 days' : plural(streak.length, 'day'), { size: 30, fill: theme.accent, weight: 700 });
  out += text(panelX, 310, longRange, { size: 15, fill: theme.muted });

  out += '</svg>\n';
  return out;
}

/* -------------------------------------------------------------------------- */
/* Projects                                                                   */
/* -------------------------------------------------------------------------- */

function renderProjectsHeader(model, theme) {
  const W = 1280;
  const H = 100;
  const label = 'Projects';
  let out = svgOpen(W, H, label);
  out += cardBg(W, H, theme);
  out += renderMiniLogo(40, 45, theme);
  out += text(84, 60, 'Projects', { size: 24, fill: theme.text, weight: 700 });
  out += text(213.2, 60, 'click a card to open it', { size: 18, fill: theme.muted });

  for (let i = 0; i < 25; i += 1) {
    const group = Math.min(4, Math.floor(i / 5));
    const level = Math.min(4, group + 1);
    out += rect(798 + i * 17, 41, 13, 13, theme.levels[level], { rx: 2.4 });
  }
  out += '</svg>\n';
  return out;
}

function wrapDescription(description, maxChars = 56, maxLines = 2) {
  const words = String(description || '').trim().split(/\s+/).filter(Boolean);
  const lines = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines) break;
    }
  }
  if (current && lines.length < maxLines) lines.push(current);
  else if (current && lines.length === maxLines && !lines[maxLines - 1].endsWith('…')) {
    // já temos duas linhas cheias; a segunda recebe reticências abaixo
  }

  // Se ainda há palavras não incluídas, garante reticências na última linha.
  const consumed = lines.join(' ').split(/\s+/).length;
  if (consumed < words.length) {
    let last = lines[maxLines - 1] || '';
    if (!last.endsWith('…')) {
      last = `${last.slice(0, maxChars - 1).trimEnd()}…`;
      lines[maxLines - 1] = last;
    }
  }
  if (!lines.length) lines.push('');
  // Evita estourar a largura por causa de palavras gigantes (URLs).
  return lines.map((line) => (line.length > maxChars ? `${line.slice(0, maxChars - 1)}…` : line));
}

function renderProjectCard(project, theme, index) {
  const W = 630;
  const H = 210;
  const label = `${project.name}. ${project.description}`.trim();
  let out = svgOpen(W, H, label);
  out += cardBg(W, H, theme);

  // Ícone de repositório
  out += `<g transform="translate(32 31) scale(1.25)" fill="none" stroke="${theme.accent}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M5 3h11a2 2 0 0 1 2 2v14a1 1 0 0 1-1 1H7a2 2 0 0 0-2 2V3z"/><path d="M5 18a2 2 0 0 1 2-2h11"/></g>\n`;

  // Título e URL
  let titleSize = 26;
  if (project.name.length > 20) titleSize = 22;
  if (project.name.length > 26) titleSize = 19;
  out += text(70, 54, truncateText(project.name, 32), { size: titleSize, fill: theme.text, weight: 700 });
  const displayUrl = project.url.replace(/^https?:\/\//, '').replace(/\/$/, '');
  out += text(70, 80, truncateText(displayUrl, 48), { size: 15, fill: theme.muted });

  // Bloco 3x3 decorativo (gradiente diagonal)
  const pattern = [
    [2, 3, 4],
    [3, 4, 3],
    [4, 3, 2],
  ];
  for (let r = 0; r < 3; r += 1) {
    for (let c = 0; c < 3; c += 1) {
      out += rect(564 + c * 13, 26 + r * 13, 10, 10, theme.levels[pattern[r][c]], {
        rx: 1.8,
        cls: 'pop',
        delay: ((r + c) * 0.12 + index * 0.1).toFixed(2),
      });
    }
  }

  // Descrição (1 ou 2 linhas)
  const lines = wrapDescription(project.description || 'Sem descrição.', 56, 2);
  if (lines.length === 1) {
    out += text(30, 122, lines[0], { size: 17, fill: theme.text });
  } else {
    out += text(30, 114, lines[0], { size: 17, fill: theme.text });
    out += text(30, 138, lines[1], { size: 17, fill: theme.text });
  }

  // Rodapé: linguagem + estrelas
  const langColor = LANG_COLORS[project.language] || theme.muted;
  out += rect(30, 170, 13, 13, langColor, { rx: 2.5 });
  out += text(51, 182, project.language || 'Code', { size: 16, fill: theme.muted });
  out += text(544, 182, '★', { size: 18, fill: theme.muted, anchor: 'end' });
  out += text(602, 182, compact(project.stars), { size: 16, fill: theme.muted, anchor: 'end' });

  out += '</svg>\n';
  return out;
}

/* -------------------------------------------------------------------------- */
/* Botões (links)                                                             */
/* -------------------------------------------------------------------------- */

function renderLink(button, theme, index) {
  const W = 300;
  const H = 84;
  const label = `${button.label}: ${button.url}`;
  let out = svgOpen(W, H, label);
  out += cardBg(W, H, theme);

  const iconPattern = [
    [2, 4],
    [3, 2],
  ];
  for (let r = 0; r < 2; r += 1) {
    for (let c = 0; c < 2; c += 1) {
      out += rect(26 + c * 17, 25 + r * 17, 14, 14, theme.levels[iconPattern[r][c]], { rx: 2.4 });
    }
  }

  let labelSize = 22;
  if (button.label.length > 12) labelSize = 18;
  else if (button.label.length > 10) labelSize = 20;
  out += text(76, 51, button.label, { size: labelSize, fill: theme.text, weight: 700 });

  // Seta pixelada ↗
  const arrow = [
    [256, 27], [262, 27], [268, 27],
    [262, 33], [268, 33],
    [256, 39], [268, 39],
    [250, 45],
    [244, 51],
  ];
  arrow.forEach(([x, y], i) => {
    out += rect(x, y, 5, 5, theme.accent, { rx: 1, cls: 'pop', delay: ((i * 0.15 + index * 0.2) % 3.2).toFixed(2) });
  });

  out += '</svg>\n';
  return out;
}

/* -------------------------------------------------------------------------- */
/* Footer                                                                     */
/* -------------------------------------------------------------------------- */

function renderFooter(model, theme) {
  const W = 1280;
  const H = 210;
  const label = 'git push origin main. Everything up-to-date.';
  let out = svgOpen(W, H, label);
  out += cardBg(W, H, theme);

  out += text(40, 62, '$', { size: 24, fill: theme.accent, weight: 700 });
  out += text(70, 62, 'git push origin main', { size: 24, fill: theme.text });

  for (let i = 0; i < 25; i += 1) {
    const level = Math.min(4, 1 + Math.floor(i / 7));
    out += rect(40 + i * 24, 88, 19, 19, theme.levels[level], { rx: 2.5 });
  }

  out += text(40, 160, 'Everything up-to-date', { size: 24, fill: theme.accent, weight: 700 });
  out += text(1240, 160, `github.com/${model.login}`, { size: 16, fill: theme.muted, anchor: 'end' });

  out += '</svg>\n';
  return out;
}

/* -------------------------------------------------------------------------- */
/* README                                                                     */
/* -------------------------------------------------------------------------- */

function picture(name, alt, width, indent = '  ') {
  return (
    `${indent}<picture>\n` +
    `${indent}  <source media="(prefers-color-scheme: light)" srcset="assets/${name}-light.svg">\n` +
    `${indent}  <img src="assets/${name}-dark.svg" alt="${esc(alt)}" width="${width}">\n` +
    `${indent}</picture>`
  );
}

function renderReadme(model) {
  const blocks = [];
  const repoUrl = `https://github.com/${model.login}`;

  blocks.push(
    `<p align="center">\n${picture('header', `${model.displayName}, @${model.login}`, '100%')}\n</p>`
  );

  blocks.push(
    `<p align="center">\n${picture('about', `About ${model.displayName}`, '100%')}\n</p>`
  );

  blocks.push(
    `<p align="center">\n` +
      `${picture('stats', 'GitHub stats: commits, pull requests, issues, stars and repositories', '49%')}\n` +
      `${picture('languages', 'Most used languages', '49%')}\n` +
      `</p>`
  );

  blocks.push(
    `<p align="center">\n${picture('contributions', 'Contribution graph with current and longest streak', '100%')}\n</p>`
  );

  blocks.push(
    `<p align="center">\n${picture('projects', 'Projects', '100%')}\n</p>`
  );

  for (let i = 0; i < model.projects.length; i += 2) {
    const pair = model.projects.slice(i, i + 2);
    const cards = pair
      .map((p) => {
        const alt = `${p.name}: ${p.description}`;
        return `  <a href="${esc(p.url)}">\n${picture(`project-${model.projects.indexOf(p) + 1}`, alt, '49%', '    ')}\n  </a>`;
      })
      .join('\n');
    blocks.push(`<p align="center">\n${cards}\n</p>`);
  }

  if (model.buttons.length) {
    const links = model.buttons
      .map((b, i) => {
        return `  <a href="${esc(b.url)}">\n${picture(`link-${i + 1}`, b.label, '23%', '    ')}\n  </a>`;
      })
      .join('\n');
    blocks.push(`<p align="center">\n${links}\n</p>`);
  }

  blocks.push(
    `<p align="center">\n${picture('footer', 'git push origin main: Everything up-to-date', '100%')}\n</p>`
  );

  blocks.push(
    `<p align="center"><sub>Inspirado no template <a href="https://www.gitskins.com/templates/commit-grid">Commit Grid</a> · dados via GitHub API</sub></p>`
  );

  return (
    `<!-- Gerado automaticamente por scripts/generate.js. Não edite manualmente: altere config.json e rode o script. -->\n` +
    `<!-- Perfil: ${repoUrl} -->\n\n` +
    blocks.join('\n\n') +
    '\n'
  );
}

/* -------------------------------------------------------------------------- */
/* Build                                                                      */
/* -------------------------------------------------------------------------- */

function renderAll(model) {
  const files = {};
  for (const themeName of ['dark', 'light']) {
    const theme = THEMES[themeName];
    files[`header-${themeName}.svg`] = renderHeader(model, theme);
    files[`about-${themeName}.svg`] = renderAbout(model, theme);
    files[`stats-${themeName}.svg`] = renderStats(model, theme);
    files[`languages-${themeName}.svg`] = renderLanguages(model, theme);
    files[`contributions-${themeName}.svg`] = renderContributions(model, theme);
    files[`projects-${themeName}.svg`] = renderProjectsHeader(model, theme);
    model.projects.forEach((project, i) => {
      files[`project-${i + 1}-${themeName}.svg`] = renderProjectCard(project, theme, i);
    });
    model.buttons.forEach((button, i) => {
      files[`link-${i + 1}-${themeName}.svg`] = renderLink(button, theme, i);
    });
    files[`footer-${themeName}.svg`] = renderFooter(model, theme);
  }
  return files;
}

function cleanOldAssets(files) {
  fs.mkdirSync(ASSETS, { recursive: true });
  for (const file of fs.readdirSync(ASSETS)) {
    if (/\.svg$/i.test(file) && !(file in files)) {
      fs.unlinkSync(path.join(ASSETS, file));
    }
  }
}

async function main() {
  const data = await collectData();
  const model = prepareModel(data);
  if (!model.days.length) throw new Error('Nenhum dado de contribuição disponível.');

  const files = renderAll(model);
  cleanOldAssets(files);
  for (const [name, content] of Object.entries(files)) {
    fs.writeFileSync(path.join(ASSETS, name), content, 'utf8');
  }
  const readme = renderReadme(model);
  fs.writeFileSync(path.join(ROOT, 'README.md'), readme, 'utf8');

  console.log(`Fonte: ${model.source}${model.fromCache ? ' (cache local)' : ''}`);
  console.log(
    `Stats: commits ${model.stats.commits}, PRs ${model.stats.prs}, issues ${model.stats.issues}, ` +
      `stars ${model.stats.stars}, repos ${model.stats.repos}`
  );
  console.log(
    `Contribuições: ${model.total} (${model.fromDate} a ${model.toDate}); ` +
      `streak atual ${model.streaks.current.length}, maior ${model.streaks.longest.length} ` +
      `(${model.streaks.longest.start || '—'} a ${model.streaks.longest.end || '—'})`
  );
  console.log(
    'Linguagens: ' +
      buildLanguageSegments(model.languages)
        .segments.map((s) => `${s.name} ${s.pct}% (${s.squares} quadrados)`)
        .join(', ')
  );
  console.log(`Arquivos gerados: ${Object.keys(files).length} SVGs em assets/ + README.md`);

  if (VERBOSE) {
    console.log('Projetos:', model.projects.map((p) => `${p.name} [${p.language}, ★${p.stars}]`).join(' | '));
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error(`Erro: ${err.message}`);
    process.exit(1);
  });
}

module.exports = { THEMES, buildLanguageSegments, computeStreaks, wrapDescription, normalizeName, buildNameGlyphs, prepareModel };
