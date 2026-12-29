#!/usr/bin/env node
'use strict';

/**
 * Validação sem dependências dos SVGs e do README gerados.
 * - XML bem formado (checagens estruturais + entidades escapadas)
 * - Sem scripts, fontes, imagens ou recursos externos
 * - Versões dark/light presentes, role/aria-label, prefers-reduced-motion
 * - README: todo <img> tem alt, todo <picture> tem source light + img dark,
 *   e todos os assets referenciados existem.
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const ASSETS = path.join(ROOT, 'assets');
const README = path.join(ROOT, 'README.md');
const config = JSON.parse(fs.readFileSync(path.join(ROOT, 'config.json'), 'utf8'));

const errors = [];
const warnings = [];
const fail = (msg) => errors.push(msg);
const warn = (msg) => warnings.push(msg);

function checkSvgs() {
  const expected = [
    'header', 'about', 'stats', 'languages', 'contributions', 'projects',
    ...config.projects.map((_, i) => `project-${i + 1}`),
    ...(config.buttons || []).slice(0, 3).map((_, i) => `link-${i + 1}`),
    'footer',
  ];
  for (const theme of ['dark', 'light']) {
    for (const base of expected) {
      if (!fs.existsSync(path.join(ASSETS, `${base}-${theme}.svg`))) {
        fail(`SVG ausente: assets/${base}-${theme}.svg`);
      }
    }
  }

  const files = fs.readdirSync(ASSETS).filter((f) => f.endsWith('.svg'));
  if (!files.length) fail('Nenhum SVG encontrado em assets/.');

  const rawAmp = /&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/;
  const integerOrDecimal = /^[0-9]+(?:\.[0-9]+)?$/;

  for (const file of files) {
    const rel = `assets/${file}`;
    const svg = fs.readFileSync(path.join(ASSETS, file), 'utf8');

    if (!/^<svg\s[^>]*xmlns="http:\/\/www\.w3\.org\/2000\/svg"/.test(svg)) fail(`${rel}: elemento <svg> com xmlns inválido/ausente`);
    if (!/<\/svg>\s*$/.test(svg)) fail(`${rel}: fechamento </svg> ausente`);
    if (!/\bviewBox="0 0 [0-9.]+ [0-9.]+"/.test(svg)) fail(`${rel}: viewBox ausente`);
    if (!/\bwidth="[0-9.]+"/.test(svg) || !/\bheight="[0-9.]+"/.test(svg)) fail(`${rel}: width/height ausentes`);
    if (!/\brole="img"/.test(svg)) fail(`${rel}: role="img" ausente`);
    if (!/\baria-label="[^"]+"/.test(svg)) fail(`${rel}: aria-label ausente`);
    if (!/<title>[^<]+<\/title>/.test(svg)) fail(`${rel}: <title> ausente`);
    if (!svg.includes('@media (prefers-reduced-motion:reduce){*{animation:none!important}}')) {
      fail(`${rel}: regra prefers-reduced-motion ausente`);
    }

    // Segurança / recursos externos
    if (/<script\b/i.test(svg)) fail(`${rel}: contém <script>`);
    if (/\son[a-z]+\s*=/i.test(svg)) fail(`${rel}: contém atributo de evento inline`);
    if (/<foreignObject\b/i.test(svg)) fail(`${rel}: contém <foreignObject>`);
    if (/@import\b/i.test(svg)) fail(`${rel}: contém @import`);
    if (/url\(\s*['"]?(?!#)/i.test(svg)) fail(`${rel}: contém url() externo`);
    if (/\b(?:xlink:)?href\s*=\s*["'](?!#)/i.test(svg)) fail(`${rel}: contém href externo`);
    if (/@font-face\b/i.test(svg)) fail(`${rel}: contém @font-face`);
    if (/<image\b/i.test(svg)) fail(`${rel}: contém <image>`);

    // XML: '&' precisa estar escapado; atributos numéricos básicos
    if (rawAmp.test(svg)) fail(`${rel}: '&' não escapado`);
    if (/[<>]/.test(svg.match(/<text\b[^>]*>([\s\S]*?)<\/text>/)?.[1] || '')) {
      // text pode conter entidades (&lt; etc.), mas não '<' ou '>' crus
      for (const m of svg.matchAll(/<text\b[^>]*>([\s\S]*?)<\/text>/g)) {
        if (/[<>]/.test(m[1])) fail(`${rel}: texto contém < ou > sem escape`);
      }
    }

    // Números em atributos geométricos não podem ser NaN/undefined
    if (/\b(?:x|y|cx|cy|r|rx|ry|width|height|x1|x2|y1|y2|stroke-width|font-size)="(?:NaN|undefined|null|Infinity)"/.test(svg)) {
      fail(`${rel}: atributo numérico inválido`);
    }
    for (const m of svg.matchAll(/\bwidth="([^"]+)"|\bheight="([^"]+)"/g)) {
      const val = m[1] || m[2];
      if (!integerOrDecimal.test(val) && !val.endsWith('%')) fail(`${rel}: width/height inválido "${val}"`);
    }
  }

  return files;
}

function checkReadme(svgFiles) {
  if (!fs.existsSync(README)) {
    fail('README.md ausente');
    return;
  }
  const readme = fs.readFileSync(README, 'utf8');

  // <img> precisa de alt
  const imgs = [...readme.matchAll(/<img\b[^>]*>/g)].map((m) => m[0]);
  if (!imgs.length) fail('README.md: nenhum <img> encontrado');
  imgs.forEach((tag, i) => {
    const alt = tag.match(/\balt="([^"]*)"/);
    if (!alt || !alt[1].trim()) fail(`README.md: <img> #${i + 1} sem alt`);
    if (!/\bsrc="assets\/[^"]+\.svg"/.test(tag)) fail(`README.md: <img> #${i + 1} com src inesperado`);
    if (/\bsrc="https?:/.test(tag)) fail(`README.md: <img> #${i + 1} aponta para imagem externa`);
  });

  // <picture> precisa de source light + img dark
  const pictures = [...readme.matchAll(/<picture>([\s\S]*?)<\/picture>/g)].map((m) => m[1]);
  if (!pictures.length) fail('README.md: nenhum <picture> encontrado');
  pictures.forEach((inner, i) => {
    const src = inner.match(/<source\b[^>]*media="\(prefers-color-scheme: light\)"[^>]*srcset="assets\/([^"]+)-light\.svg"/);
    const img = inner.match(/<img\b[^>]*src="assets\/([^"]+)-dark\.svg"/);
    if (!src || !img) fail(`README.md: <picture> #${i + 1} sem par light/dark`);
    else if (src[1] !== img[1]) fail(`README.md: <picture> #${i + 1} com light/dark de seções diferentes`);
    const s = inner.match(/srcset="([^"]+)"/);
    const g = inner.match(/<img\b[^>]*src="([^"]+)"/);
    for (const rel of [s && s[1], g && g[1]].filter(Boolean)) {
      if (!fs.existsSync(path.join(ROOT, rel))) fail(`README.md: asset referenciado não existe: ${rel}`);
    }
  });

  // Links
  for (const m of readme.matchAll(/<a\b[^>]*href="([^"]+)"/g)) {
    if (!/^https?:\/\//.test(m[1])) fail(`README.md: link inválido ${m[1]}`);
  }

  // Todos os SVGs gerados devem ser usados no README
  const used = new Set();
  for (const m of readme.matchAll(/assets\/([^"]+\.svg)/g)) used.add(m[1]);
  for (const f of svgFiles) {
    if (!used.has(f)) warn(`SVG não referenciado no README: assets/${f}`);
  }

  // Não pode haver HTML solto perigoso
  if (/<script\b/i.test(readme)) fail('README.md: contém <script>');
  if (/\son[a-z]+\s*=/i.test(readme)) fail('README.md: contém atributo de evento inline');
}

function main() {
  const files = checkSvgs();
  checkReadme(files);

  if (warnings.length) {
    console.log('Avisos:');
    warnings.forEach((w) => console.log(`  - ${w}`));
  }
  if (errors.length) {
    console.error('Falha na validação:');
    errors.forEach((e) => console.error(`  - ${e}`));
    process.exit(1);
  }
  console.log(`OK: ${files.length} SVGs e README.md validados (XML, acessibilidade, recursos externos e pares light/dark).`);
}

main();
