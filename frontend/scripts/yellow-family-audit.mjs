import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptPath = fileURLToPath(import.meta.url);
const repoRoot = path.resolve(path.dirname(scriptPath), '../..');
const verbose = process.argv.includes('--verbose');

const approvedHex = new Set([
  '#FFFBE6', '#FFF3B0', '#FFE56B', '#FFDC33', '#FFD400', '#D9B400',
  '#B08F00', '#806800', '#594800', '#332900', '#1F1900', '#020603',
]);
const approvedRgb = new Set([...approvedHex].map(hexToRgb).filter(Boolean).map((rgb) => rgb.join(',')));
const textExtensions = new Set(['.css', '.html', '.js', '.jsx', '.md', '.mjs', '.svg', '.xaml', '.cs']);
const roots = ['frontend/src/', 'frontend/index.html', 'frontend/tailwind.config.js', 'gunline-app/src/', 'gunline-app/docs/', 'design-md/'];
const rawPaletteFiles = new Set([
  'frontend/src/index.css',
  'frontend/src/styles/yellowPalette.js',
  'frontend/src/utils/yellowPalette.test.js',
  'frontend/tailwind.config.js',
  'gunline-app/src/Fdc.Gunline.App/MainWindow.xaml',
  'gunline-app/docs/gunline-window-preview.svg',
]);

function trackedFiles() {
  const output = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], {
    cwd: repoRoot,
    encoding: 'utf8',
  });
  return [...new Set(output.split(/\r?\n/).filter(Boolean))]
    .filter((file) => roots.some((root) => file === root || file.startsWith(root)))
    .filter((file) => textExtensions.has(path.extname(file).toLowerCase()))
    .filter((file) => !/(?:^|\/)(?:node_modules|dist|build|bin|obj|coverage)(?:\/|$)/.test(file))
    .filter((file) => path.resolve(repoRoot, file) !== scriptPath);
}

function hexToRgb(hex) {
  const value = String(hex).replace('#', '');
  if (value.length !== 6) return null;
  return [0, 2, 4].map((index) => Number.parseInt(value.slice(index, index + 2), 16));
}

function hue([red, green, blue]) {
  const [r, g, b] = [red, green, blue].map((value) => value / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  if (delta < (2 / 255)) return null;
  let result = max === r
    ? 60 * (((g - b) / delta) % 6)
    : max === g
      ? 60 * (((b - r) / delta) + 2)
      : 60 * (((r - g) / delta) + 4);
  if (result < 0) result += 360;
  return result;
}

function isWarm(rgb) {
  const value = hue(rgb);
  const max = Math.max(...rgb);
  const min = Math.min(...rgb);
  const saturation = max === 0 ? 0 : (max - min) / max;
  return value != null && (max - min) >= 16 && saturation >= 0.12 && value >= 10 && value < 65;
}

function lineNumber(source, index) {
  return source.slice(0, index).split(/\r?\n/).length;
}

function report(issues, file, source, index, message) {
  const line = lineNumber(source, index);
  issues.push(`${file}:${line} ${message}`);
  if (verbose) {
    const content = source.split(/\r?\n/)[line - 1]?.trim();
    if (content) issues.push(`  ${content}`);
  }
}

function auditDesignSpec(file, source, issues) {
  if (!file.startsWith('design-md/') || !file.endsWith('/DESIGN.md')) return;
  const frontmatter = source.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!frontmatter) return;
  const seenByParent = new Map();
  const stack = [];
  const colors = new Set();
  const lines = frontmatter[1].split(/\r?\n/);
  let inColors = false;
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const match = line.match(/^(\s*)([A-Za-z0-9_.-]+):(?:\s|$)/);
    if (!match) continue;
    const indent = match[1].length;
    const key = match[2];
    while (stack.length && stack.at(-1).indent >= indent) stack.pop();
    const parent = stack.map((item) => item.key).join('.');
    const bucket = `${indent}:${parent}`;
    if (!seenByParent.has(bucket)) seenByParent.set(bucket, new Set());
    if (seenByParent.get(bucket).has(key)) issues.push(`${file}:${index + 2} duplicate YAML key ${parent ? `${parent}.` : ''}${key}`);
    seenByParent.get(bucket).add(key);
    if (indent === 0) inColors = key === 'colors';
    else if (inColors && indent === 2) colors.add(key);
    if (line.trim().endsWith(':')) stack.push({ indent, key });
  }
  for (const match of source.matchAll(/\{colors\.([A-Za-z0-9_.-]+)\}/g)) {
    if (!colors.has(match[1])) report(issues, file, source, match.index, `unknown color token {colors.${match[1]}}`);
  }
}

const issues = [];
for (const file of trackedFiles()) {
  const absolutePath = path.join(repoRoot, file);
  if (!fs.existsSync(absolutePath)) continue;
  const source = fs.readFileSync(absolutePath, 'utf8');
  if (source.includes('\0')) continue;

  for (const match of source.matchAll(/fdc-neon-yellow|on-neon-yellow|NeonYellowBrush|\bneon-yellow\b/gi)) {
    report(issues, file, source, match.index, `legacy monolithic yellow token: ${match[0]}`);
  }
  for (const match of source.matchAll(/(?:(?:[\w-]+):)*(?:text|bg|border(?:-[trblxy])?|ring|outline|fill|stroke|from|via|to)-(?:amber|orange|yellow)-\d+(?:\/\d+)?/gi)) {
    report(issues, file, source, match.index, `non-semantic warm utility: ${match[0]}`);
  }
  for (const match of source.matchAll(/#[0-9a-fA-F]{6}\b/g)) {
    const normalized = match[0].toUpperCase();
    const rgb = hexToRgb(normalized);
    if (isWarm(rgb) && !approvedHex.has(normalized)) {
      report(issues, file, source, match.index, `warm literal outside approved family: ${match[0]}`);
    } else if (approvedHex.has(normalized)
      && file.startsWith('frontend/src/')
      && !rawPaletteFiles.has(file)
      && !file.endsWith('.test.js')) {
      report(issues, file, source, match.index, `raw yellow family literal; use a semantic token: ${match[0]}`);
    }
  }
  for (const match of source.matchAll(/rgba?\(\s*(\d+(?:\.\d+)?)\s*[, ]\s*(\d+(?:\.\d+)?)\s*[, ]\s*(\d+(?:\.\d+)?)/gi)) {
    const rgb = match.slice(1, 4).map(Number);
    if (isWarm(rgb) && !approvedRgb.has(rgb.map(Math.round).join(','))) {
      report(issues, file, source, match.index, `warm RGB literal outside approved family: ${match[0]}`);
    }
  }
  auditDesignSpec(file, source, issues);
}

if (issues.length) {
  console.error(`Yellow-family audit failed with ${issues.length} issue(s):`);
  console.error(issues.join('\n'));
  process.exitCode = 1;
} else {
  console.log('Yellow-family audit passed: semantic tokens, approved tones, and design references are valid.');
}
