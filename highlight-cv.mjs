#!/usr/bin/env node
/**
 * highlight-cv.mjs — aplica negrito navy nas keywords da vaga dentro do HTML
 * já renderizado, e reporta a cobertura de keywords.
 *
 * Por que existe: build-cv-html.mjs passa summary e bullets por escapeHtml(),
 * então qualquer <strong> colocado no payload vira texto literal. Este script
 * roda DEPOIS do build e insere as tags no HTML final.
 *
 * Uso:
 *   node highlight-cv.mjs <input.html> [--keywords=a,b,c] [--report=<arquivo.md>]
 *
 * Sem --keywords, usa a lista em data/keywords-<slug>.txt se existir, senão
 * deriva as keywords do próprio texto (termos técnicos capitalizados e siglas).
 */
import fs from 'node:fs';
import path from 'node:path';

// Termos que NUNCA recebem negrito: nomes de empresa, palavras comuns e
// qualquer coisa que já esteja dentro de uma tag.
const NEVER = new Set([
  'ra advocacia', 'ra tech', 'coprodux', 'founder institute', 'dardo',
  'leads for you', 'evolution', 'v4 company', 'uniamérica', 'ufmg', 'bdmg',
  'inovativa', 'ibmec', 'i', 'a', 'the', 'and', 'or', 'of', 'in', 'on', 'to',
  'at', 'for', 'with', 'by', 'from', 'as', 'is', 'was', 'it', 'its',
]);

function parseArgs(argv) {
  const args = { input: null, keywords: null, keywordsFile: null, report: null };
  const pos = [];
  for (const a of argv.slice(2)) {
    if (a.startsWith('--keywords=')) args.keywords = a.slice(11).split(',').map(s => s.trim()).filter(Boolean);
    else if (a.startsWith('--keywords-file=')) args.keywordsFile = a.slice(16);
    else if (a.startsWith('--report=')) args.report = a.slice(9);
    else pos.push(a);
  }
  args.input = pos[0];
  return args;
}

/** Escapa um termo para uso seguro em RegExp. */
function esc(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Envolve cada ocorrência das keywords em <strong>, dentro das regiões de texto
 * do CV (summary e <li>), sem tocar em tags existentes nem em atributos.
 */
function highlight(html, keywords) {
  // Ordena do mais longo para o mais curto: "Azure AI Foundry" antes de "Azure".
  const terms = [...keywords]
    .filter(k => k && !NEVER.has(k.toLowerCase()))
    .sort((a, b) => b.length - a.length);

  if (!terms.length) return { html, hits: {} };

  const pattern = new RegExp(
    // fronteira: não colado a letra/dígito, e não dentro de <strong> já aberto
    `(?<![\\w-])(${terms.map(esc).join('|')})(?![\\w-])`,
    'gi'
  );

  const hits = {};

  // Processa só o conteúdo de .summary-text e dos <li>
  const applyTo = (inner) => {
    // Evita reprocessar o que já está em <strong>
    const parts = inner.split(/(<strong>[\s\S]*?<\/strong>)/i);
    return parts.map((part, i) => {
      if (i % 2 === 1) return part; // já é <strong>, deixa
      return part.replace(pattern, (match) => {
        const key = match;
        hits[key] = (hits[key] || 0) + 1;
        return `<strong>${match}</strong>`;
      });
    }).join('');
  };

  html = html.replace(
    /(<div class="summary-text">)([\s\S]*?)(<\/div>)/g,
    (_, open, inner, close) => open + applyTo(inner) + close
  );

  html = html.replace(
    /(<li>)([\s\S]*?)(<\/li>)/g,
    (_, open, inner, close) => open + applyTo(inner) + close
  );

  return { html, hits };
}

/** Conta quais keywords aparecem no texto puro do CV. */
function coverage(html, keywords) {
  const plain = html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ');

  const present = [];
  const missing = [];
  for (const k of keywords) {
    const re = new RegExp(`(?<![\\w-])${esc(k)}(?![\\w-])`, 'i');
    (re.test(plain) ? present : missing).push(k);
  }
  return { present, missing, plain };
}

function main() {
  const args = parseArgs(process.argv);
  if (!args.input) {
    console.error('Uso: node highlight-cv.mjs <input.html> [--keywords=a,b,c] [--report=saida.md]');
    process.exit(1);
  }

  let keywords = args.keywords;
  if (!keywords && args.keywordsFile) {
    keywords = fs.readFileSync(args.keywordsFile, 'utf8').split('\n').map(s => s.trim()).filter(Boolean);
    console.log(`Keywords lidas de ${args.keywordsFile}`);
  }
  if (!keywords) {
    const sidecar = path.join(path.dirname(args.input), '..', 'data', 'keywords.txt');
    if (fs.existsSync(sidecar)) {
      keywords = fs.readFileSync(sidecar, 'utf8').split('\n').map(s => s.trim()).filter(Boolean);
      console.log(`Keywords lidas de ${sidecar}`);
    } else {
      console.error('Nenhuma keyword: passe --keywords=... ou crie data/keywords.txt');
      process.exit(1);
    }
  }

  const original = fs.readFileSync(args.input, 'utf8');
  const { html, hits } = highlight(original, keywords);
  fs.writeFileSync(args.input, html, 'utf8');

  const { present, missing } = coverage(html, keywords);
  const pct = Math.round((present.length / keywords.length) * 100);

  console.log(`\nCobertura: ${present.length}/${keywords.length} (${pct}%)`);
  console.log(`Destaques aplicados: ${Object.values(hits).reduce((a, b) => a + b, 0)}`);
  const sorted = Object.entries(hits).sort((a, b) => b[1] - a[1]);
  if (sorted.length) console.log('  ' + sorted.map(([k, v]) => `${k}×${v}`).join(', '));
  if (missing.length) console.log(`\nAusentes (${missing.length}): ${missing.join(', ')}`);

  if (args.report) {
    const block = [
      '',
      '## Keyword Match (pós-tailoring)',
      '',
      `**Cobertura: ${pct}%** (${present.length}/${keywords.length})`,
      '',
      `**Presentes (${present.length}):** ${present.join(', ') || '—'}`,
      '',
      `**Ausentes (${missing.length}):** ${missing.join(', ') || '—'}`,
      '',
      `**Destaques aplicados no CV:** ${Object.values(hits).reduce((a, b) => a + b, 0)} ocorrência(s) em negrito.`,
      '',
    ].join('\n');
    fs.appendFileSync(args.report, block, 'utf8');
    console.log(`\nBloco anexado a ${args.report}`);
  }
}

main();
