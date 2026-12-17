#!/usr/bin/env node
/**
 * fit-cv.mjs — ajusta o espacamento vertical do CV para fechar exatamente
 * no numero de paginas desejado (default 2), distribuindo o espaco livre.
 *
 * Como funciona: o HTML do CV declara as variaveis abaixo em :root. Este script
 * mede a altura renderizada com o Chromium (mesmo motor do generate-pdf.mjs),
 * calcula a sobra de espaco ate o limite de N paginas e distribui essa sobra
 * entre as variaveis de espacamento, proporcionalmente aos pesos definidos.
 *
 * Uso:
 *   node fit-cv.mjs <input.html> [output.html] [--pages=2] [--format=a4]
 *
 * Sem output.html, reescreve o proprio input.
 */
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

// Variaveis de espacamento e seus pesos (quanto maior, mais cresce/encolhe).
// section_gap: distancia entre secoes (o maior peso — e o que mais respira)
// line_gap:    altura de linha do corpo (bullets, summary)
// item_gap:    distancia entre itens dentro de uma secao (jobs, education)
const VARS = {
  '--fit-section-gap': { min: 6, max: 40, weight: 1.2 },
  '--fit-line-gap': { min: 1.32, max: 2.0, weight: 1.0 },
  '--fit-item-gap': { min: 3, max: 14, weight: 0.5 },
};

const PAGE_HEIGHT_MM = { a4: 297, letter: 279.4 };
const PAGE_MARGIN_IN = 0.25;
const PX_PER_MM = 96 / 25.4;

function parseArgs(argv) {
  const args = { input: null, output: null, pages: 2, format: 'a4' };
  const positional = [];
  for (const a of argv.slice(2)) {
    if (a.startsWith('--pages=')) args.pages = Number(a.split('=')[1]);
    else if (a.startsWith('--format=')) args.format = a.split('=')[1];
    else positional.push(a);
  }
  args.input = positional[0];
  args.output = positional[1] || positional[0];
  return args;
}

/** Le o valor numerico de uma variavel em :root. */
function readVar(html, name, fallback) {
  const re = new RegExp(`${name}\\s*:\\s*([0-9.]+)`);
  const m = html.match(re);
  return m ? Number(m[1]) : fallback;
}

/** Escreve o valor numerico de uma variavel em :root, criando se nao existir. */
function writeVar(html, name, value) {
  const rounded = Math.round(value * 100) / 100;
  const re = new RegExp(`(${name}\\s*:\\s*)([0-9.]+)`);
  if (re.test(html)) return html.replace(re, `$1${rounded}`);
  // nao existe: injeta no :root
  return html.replace(/:root\s*\{/, `:root {\n    ${name}: ${rounded};`);
}

/**
 * Mede o conteudo usando a MESMA quebra de pagina do PDF final: injeta o
 * @page que o generate-pdf.mjs aplica e conta quantas paginas o Chromium
 * produz com page.pdf(). Isso e o que importa — body.scrollHeight ignora a
 * paginacao e da um limite que nao corresponde ao render.
 */
async function measurePages(content, baseDir, browser, pageSize, marginIn) {
  const page = await browser.newPage();
  const tmp = path.join(baseDir, `.fit-measure-${Date.now()}-${Math.random().toString(36).slice(2)}.html`);
  const withPage = content.replace(
    /<\/head>/i,
    `<style id="fit-page-setup">@page { size: ${pageSize}; margin: ${marginIn}in; }</style>\n</head>`
  );
  fs.writeFileSync(tmp, withPage, 'utf8');
  try {
    await page.goto('file:///' + tmp.replace(/\\/g, '/'));
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(120);
    const buf = await page.pdf({ printBackground: true, preferCSSPageSize: true });
    // Conta paginas pelo page tree, igual ao generate-pdf.mjs
    const s = buf.toString('latin1');
    const pages = (s.match(/\/Type\s*\/Page[^s]/g) || []).length;
    return Math.max(1, pages);
  } finally {
    await page.close();
    if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
  }
}

async function main() {
  const args = parseArgs(process.argv);
  if (!args.input) {
    console.error('Uso: node fit-cv.mjs <input.html> [output.html] [--pages=2] [--format=a4]');
    process.exit(1);
  }

  let html = fs.readFileSync(args.input, 'utf8');
  const original = html;
  const baseDir = path.dirname(path.resolve(args.input));

  const pageMm = PAGE_HEIGHT_MM[args.format] ?? PAGE_HEIGHT_MM.a4;
  const usableMm = pageMm - 2 * PAGE_MARGIN_IN * 25.4;
  const limitPx = usableMm * PX_PER_MM * args.pages;
  const pageSize = args.format === 'letter' ? 'Letter' : 'A4';

  const current = {};
  for (const [name, cfg] of Object.entries(VARS)) {
    current[name] = readVar(html, name, (cfg.min + cfg.max) / 2);
  }

  console.log(`Alvo: ${args.pages} paginas ${args.format.toUpperCase()}`);

  const browser = await chromium.launch();
  const basePages = await measurePages(html, baseDir, browser, pageSize, PAGE_MARGIN_IN);
  console.log(`Paginas atuais: ${basePages}`);

  // Alcance: px de altura que cada unidade de variavel produz
  const sectionCount = Math.max(1, (html.match(/class="section"/g) || []).length);
  const itemCount = Math.max(1, (html.match(/class="job"|class="edu-item"/g) || []).length);
  const lineCount = Math.max(1, Math.round(limitPx / 24));

  const reach = {
    '--fit-section-gap': sectionCount,
    '--fit-line-gap': lineCount * 13,
    '--fit-item-gap': itemCount,
  };

  // Cresce/encolhe ate acertar a contagem de paginas.
  // Estrategia: primeiro cresce em passos grandes ate passar de N paginas,
  // depois refina. Guarda sempre o ultimo estado que deu exatamente N.
  let best = null;
  let lo = { ...current };   // configuracoes conhecidas como N paginas
  let hi = null;             // primeira configuracao que passou de N
  let next = { ...current };
  const totalWeight = Object.values(VARS).reduce((s, c) => s + c.weight, 0);

  for (let iter = 1; iter <= 16; iter++) {
    let h = original;
    for (const [name, val] of Object.entries(next)) h = writeVar(h, name, val);
    const pages = await measurePages(h, baseDir, browser, pageSize, PAGE_MARGIN_IN);
    const label = Object.entries(next).map(([k, v]) => `${k.replace('--fit-', '')}=${v.toFixed(1)}`).join(' ');
    console.log(`  iter ${iter}: ${pages} pag  ${label}`);

    if (pages === args.pages) {
      best = { html: h, vars: { ...next }, pages };
      lo = { ...next };
      if (!hi) {
        // ainda cabe: cresce 40% do caminho ate o maximo
        for (const [name, cfg] of Object.entries(VARS)) {
          next[name] = Math.min(cfg.max, next[name] + (cfg.max - next[name]) * 0.4);
        }
      } else {
        // refinando entre lo e hi: meio a meio
        for (const [name] of Object.entries(VARS)) {
          next[name] = (lo[name] + hi[name]) / 2;
        }
        if (Math.abs(hi['--fit-section-gap'] - lo['--fit-section-gap']) < 0.6) break;
      }
    } else {
      // passou de N paginas: guarda o teto e volta
      hi = { ...next };
      if (!best) {
        // nunca vimos N: encolhe a partir daqui
        for (const [name, cfg] of Object.entries(VARS)) {
          next[name] = Math.max(cfg.min, next[name] * 0.7);
        }
      } else {
        for (const [name] of Object.entries(VARS)) {
          if (hi[name] - lo[name] < 0.6) next[name] = lo[name];
          else next[name] = (lo[name] + hi[name]) / 2;
        }
      }
    }
  }

  if (!best) {
    // Nao conseguiu N paginas: usa a configuracao mais fechada
    let h = original;
    for (const [name, cfg] of Object.entries(VARS)) next[name] = cfg.min;
    for (const [name, val] of Object.entries(next)) h = writeVar(h, name, val);
    best = { html: h, vars: { ...next }, pages: await measurePages(h, baseDir, browser, pageSize, PAGE_MARGIN_IN) };
  }

  await browser.close();
  fs.writeFileSync(args.output, best.html, 'utf8');
  console.log(`\nEscrito ${args.output} — ${best.pages} pagina(s)`);
  for (const [k, v] of Object.entries(best.vars)) console.log(`  ${k}: ${v.toFixed(2)}`);
  if (best.pages !== args.pages) {
    console.warn(`\nAviso: alvo era ${args.pages} pagina(s), consegui ${best.pages}.`);
  }
}

main().catch(e => { console.error(e); process.exit(1); });
