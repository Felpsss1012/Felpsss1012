#!/usr/bin/env node
'use strict';

/**
 * Gera o README de perfil e todos os SVGs (dark + light) no tema Blueprint.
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

const ROOT = path.resolve(__dirname, '..');
const ASSETS = path.join(ROOT, 'assets');
const config = JSON.parse(fs.readFileSync(path.join(ROOT, 'config.json'), 'utf8'));

const { THEMES, esc, intFmt } = require('./lib/theme');
const { collectData, prepareModel } = require('./lib/data');
const full = require('./lib/render-full');
const half = require('./lib/render-half');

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
    `<p align="center">\n${picture('about', `Sobre ${model.displayName}`, '100%')}\n</p>`
  );

  blocks.push(
    `<p align="center">\n` +
      `${picture('stats', 'GitHub stats: commits, pull requests, issues, stars and repositories', '49%')}\n` +
      `${picture('languages', 'Linguagens mais usadas por bytes', '49%')}\n` +
      `</p>`
  );

  blocks.push(
    `<p align="center">\n${picture('contributions', 'Calendário de contribuições com sequência atual e maior sequência', '100%')}\n</p>`
  );

  blocks.push(`<p align="center">\n${picture('projects', 'Projetos', '100%')}\n</p>`);

  for (let i = 0; i < model.projects.length; i += 2) {
    const pair = model.projects.slice(i, i + 2);
    const cards = pair
      .map((p) => {
        const alt = `${p.name}: ${p.description}`;
        return `  <a href="${esc(p.url)}">\n${picture(
          `project-${model.projects.indexOf(p) + 1}`,
          alt,
          '49%',
          '    '
        )}\n  </a>`;
      })
      .join('\n');
    blocks.push(`<p align="center">\n${cards}\n</p>`);
  }

  if (model.buttons.length) {
    const links = model.buttons
      .map((b, i) => `  <a href="${esc(b.url)}">\n${picture(`link-${i + 1}`, b.label, '23%', '    ')}\n  </a>`)
      .join('\n');
    blocks.push(`<p align="center">\n${links}\n</p>`);
  }

  blocks.push(
    `<p align="center">\n${picture('footer', 'git push origin main: Everything up-to-date', '100%')}\n</p>`
  );

  blocks.push(
    `<p align="center"><sub>Perfil gerado e atualizado automaticamente via GitHub Actions</sub></p>`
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
    files[`header-${themeName}.svg`] = full.renderHeader(model, theme);
    files[`about-${themeName}.svg`] = full.renderAbout(model, theme);
    files[`stats-${themeName}.svg`] = half.renderStats(model, theme);
    files[`languages-${themeName}.svg`] = half.renderLanguages(model, theme);
    files[`contributions-${themeName}.svg`] = full.renderContributions(model, theme);
    files[`projects-${themeName}.svg`] = full.renderProjectsHeader(model, theme);
    model.projects.forEach((project, i) => {
      files[`project-${i + 1}-${themeName}.svg`] = half.renderProjectCard(project, theme, i);
    });
    model.buttons.forEach((button, i) => {
      files[`link-${i + 1}-${themeName}.svg`] = half.renderLink(button, theme, i);
    });
    files[`footer-${themeName}.svg`] = full.renderFooter(model, theme);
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
  const verbose = process.argv.includes('--verbose');
  const data = await collectData(config.username, { offline: process.argv.includes('--offline') });
  const model = prepareModel(data, config);
  if (!model.days.length) throw new Error('Nenhum dado de contribuição disponível.');

  const files = renderAll(model);
  cleanOldAssets(files);
  for (const [name, content] of Object.entries(files)) {
    fs.writeFileSync(path.join(ASSETS, name), content, 'utf8');
  }
  fs.writeFileSync(path.join(ROOT, 'README.md'), renderReadme(model), 'utf8');

  const langInfo = half.buildLanguageSegments(model.languages);
  console.log(`Fonte: ${model.source}${model.fromCache ? ' (cache local)' : ''}`);
  console.log(
    `Stats: commits ${model.stats.commits}, PRs ${model.stats.prs}, issues ${model.stats.issues}, ` +
      `stars ${model.stats.stars}, repos ${model.stats.repos}`
  );
  console.log(
    `Contribuições: ${model.total} (${model.fromDate} a ${model.toDate}); ` +
      `sequência atual ${model.streaks.current.length}, maior ${model.streaks.longest.length} ` +
      `(${model.streaks.longest.start || '—'} a ${model.streaks.longest.end || '—'})`
  );
  console.log(
    'Linguagens: ' + langInfo.segments.map((s) => `${s.name} ${s.pct}%`).join(', ')
  );
  console.log(`Arquivos gerados: ${Object.keys(files).length} SVGs em assets/ + README.md`);
  if (verbose) {
    console.log('Projetos:', model.projects.map((p) => `${p.name} [${p.language}, ★${p.stars}]`).join(' | '));
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error(`Erro: ${err.message}`);
    process.exit(1);
  });
}

module.exports = { THEMES, renderAll, renderReadme, prepareModel, picture };
