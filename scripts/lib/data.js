'use strict';

/**
 * Coleta de dados reais do GitHub.
 * - Com GITHUB_TOKEN: API GraphQL (usada pela Action diária).
 * - Sem token: APIs públicas (fallback local).
 * - Cache local em .cache/github-data.json é usado só se as APIs falharem.
 */

const fs = require('fs');
const path = require('path');
const { isoDay } = require('./theme');

const ROOT = path.resolve(__dirname, '..', '..');
const CACHE_FILE = path.join(ROOT, '.cache', 'github-data.json');

const LEVEL_MAP = {
  NONE: 0,
  FIRST_QUARTILE: 1,
  SECOND_QUARTILE: 2,
  THIRD_QUARTILE: 3,
  FOURTH_QUARTILE: 4,
};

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
      'User-Agent': 'blueprint-profile-generator',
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
    },
    repos,
    days: normalizeDays(days),
    fromDate: fromISO,
    toDate: toISO,
  };
}

async function fetchPublic(login, fromDate, previousRepos = new Map()) {
  const headers = { 'User-Agent': 'blueprint-profile-generator', Accept: 'application/vnd.github+json' };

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

  const queue = [...repos];
  async function worker() {
    while (queue.length) {
      const repo = queue.shift();
      try {
        const res = await ghFetch(repo.languagesUrl, { headers });
        repo.languages = (await res.json()) || {};
      } catch (err) {
        const prev = previousRepos.get(repo.name.toLowerCase());
        if (prev && prev.languages && Object.keys(prev.languages).length) {
          repo.languages = prev.languages;
          console.warn(`[aviso] idiomas de ${repo.name}: ${err.message} (reutilizando cache local)`);
        } else {
          console.warn(`[aviso] idiomas de ${repo.name}: ${err.message}`);
          repo.languages = {};
        }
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
    },
    repos,
    days,
    fromDate,
    toDate: days.length ? days[days.length - 1].date : fromDate,
  };
}

function saveCache(data) {
  try {
    fs.mkdirSync(path.dirname(CACHE_FILE), { recursive: true });
    fs.writeFileSync(CACHE_FILE, JSON.stringify(data, null, 2));
  } catch (err) {
    console.warn(`[aviso] não foi possível salvar o cache: ${err.message}`);
  }
}

async function collectData(login, options = {}) {
  if (options.offline) {
    if (!fs.existsSync(CACHE_FILE)) {
      throw new Error('--offline pedido, mas .cache/github-data.json não existe.');
    }
    console.log('Modo offline: usando .cache/github-data.json');
    const cached = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8'));
    return { ...cached, fromCache: true };
  }

  let previousRepos = new Map();
  if (fs.existsSync(CACHE_FILE)) {
    try {
      const cached = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8'));
      previousRepos = new Map((cached.repos || []).map((r) => [String(r.name).toLowerCase(), r]));
    } catch {
      previousRepos = new Map();
    }
  }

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
    const data = await fetchPublic(login, fromDate, previousRepos);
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

function prepareModel(data, config) {
  const login = config.username;
  const days = data.days.slice();
  const total = days.reduce((sum, d) => sum + d.count, 0);
  const streaks = computeStreaks(days);
  const languages = aggregateLanguages(data.repos);

  const repoByName = new Map(data.repos.map((r) => [r.name.toLowerCase(), r]));
  const repoByUrl = new Map(data.repos.map((r) => [r.url.toLowerCase(), r]));

  const projects = (config.projects || []).slice(0, 4).map((p) => {
    const repoName = p.repo || (p.url ? p.url.split('/').pop() : '');
    const repo =
      repoByName.get(String(repoName).toLowerCase()) ||
      (p.url ? repoByUrl.get(String(p.url).toLowerCase()) : null);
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

module.exports = {
  collectData,
  prepareModel,
  computeStreaks,
  aggregateLanguages,
  normalizeDays,
  CACHE_FILE,
};
