import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptPath = fileURLToPath(import.meta.url);
const repoRoot = path.resolve(path.dirname(scriptPath), '../..');
const fix = process.argv.includes('--fix');
const verbose = process.argv.includes('--verbose');
const canonical = '#FFD400';
const textExtensions = new Set([
  '.bat', '.cjs', '.command', '.cs', '.css', '.html', '.js', '.json', '.jsx',
  '.md', '.mjs', '.ps1', '.scss', '.svg', '.toml', '.ts', '.tsx', '.xaml',
  '.xml', '.yaml', '.yml',
]);
const excludedParts = new Set([
  '.git', '.cache', '.agents', '.claude', '.codex', '.vscode', 'bin', 'build',
  'coverage', 'dist', 'node_modules', 'obj', 'TC/raw',
]);

function repositoryFiles() {
  const output = execFileSync(
    'git',
    ['ls-files', '--cached', '--others', '--exclude-standard'],
    { cwd: repoRoot, encoding: 'utf8' },
  );
  return [...new Set(output.split(/\r?\n/).filter(Boolean))]
    .filter((relativePath) => textExtensions.has(path.extname(relativePath).toLowerCase()))
    .filter((relativePath) => relativePath !== path.relative(repoRoot, scriptPath))
    .filter((relativePath) => {
      const normalized = relativePath.replaceAll('\\', '/');
      return ![...excludedParts].some((part) => (
        part.includes('/')
          ? normalized === part || normalized.startsWith(`${part}/`)
          : normalized.split('/').includes(part)
      ));
    });
}

function rgbHue([red, green, blue]) {
  const [r, g, b] = [red, green, blue].map((value) => Math.max(0, Math.min(255, value)) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const chroma = max - min;
  if (chroma < (2 / 255)) return null;
  let hue;
  if (max === r) hue = 60 * (((g - b) / chroma) % 6);
  else if (max === g) hue = 60 * (((b - r) / chroma) + 2);
  else hue = 60 * (((r - g) / chroma) + 4);
  return hue < 0 ? hue + 360 : hue;
}

function isWarmRgb(rgb) {
  const hue = rgbHue(rgb);
  return hue != null && hue >= 10 && hue < 75;
}

function hexRgbCandidates(raw, extension) {
  const hex = raw.slice(1);
  if (hex.length === 3) return [[0, 1, 2].map((index) => parseInt(hex[index] + hex[index], 16))];
  if (hex.length === 4) {
    const css = [0, 1, 2].map((index) => parseInt(hex[index] + hex[index], 16));
    const xaml = [1, 2, 3].map((index) => parseInt(hex[index] + hex[index], 16));
    return extension === '.xaml' ? [xaml, css] : [css, xaml];
  }
  if (hex.length === 6) return [[0, 2, 4].map((index) => parseInt(hex.slice(index, index + 2), 16))];
  if (hex.length === 8) {
    const css = [0, 2, 4].map((index) => parseInt(hex.slice(index, index + 2), 16));
    const xaml = [2, 4, 6].map((index) => parseInt(hex.slice(index, index + 2), 16));
    return extension === '.xaml' ? [xaml, css] : [css, xaml];
  }
  return [];
}

function parseFunctionalRgb(raw) {
  const values = raw.match(/-?\d*\.?\d+%?/g)?.slice(0, 3) || [];
  if (values.length < 3) return null;
  return values.map((value) => (
    value.endsWith('%') ? Number.parseFloat(value) * 2.55 : Number.parseFloat(value)
  ));
}

function replaceWarmLiterals(source, extension) {
  let output = source.replace(/#[0-9a-fA-F]{3,8}\b/g, (raw) => {
    if (raw.toUpperCase() === canonical) return canonical;
    return hexRgbCandidates(raw, extension).some(isWarmRgb) ? canonical : raw;
  });

  output = output.replace(/rgba?\([^)]*\)/gi, (raw) => {
    const rgb = parseFunctionalRgb(raw);
    return rgb && isWarmRgb(rgb) ? canonical : raw;
  });

  output = output.replace(/hsla?\([^)]*\)/gi, (raw) => {
    const values = raw.match(/-?\d*\.?\d+/g)?.map(Number) || [];
    if (values.length < 3 || values[1] <= 0) return raw;
    const hue = ((values[0] % 360) + 360) % 360;
    return hue >= 10 && hue < 75 ? canonical : raw;
  });

  output = output.replace(/color\(\s*(srgb|display-p3)\s+([^)]*)\)/gi, (raw, _space, body) => {
    const values = body.match(/-?\d*\.?\d+/g)?.slice(0, 3).map((value) => Number(value) * 255) || [];
    return values.length === 3 && isWarmRgb(values) ? canonical : raw;
  });

  return output;
}

function replaceTailwindUtilities(source) {
  let output = source.replace(
    /((?:(?:[\w-]+):)*)(text|bg|border(?:-[trblxy])?|ring|outline|fill|stroke|from|via|to)-(?:amber|orange|yellow)-\d+(?:\/\d+)?/gi,
    (_raw, variants, utility) => `${variants}${utility}-fdc-neon-yellow`,
  );
  output = output
    .replace(/fdc-(?:amber|yellow)(?:\/\d+)?/gi, 'fdc-neon-yellow')
    .replace(/fdc-text\b/gi, 'fdc-neon-yellow')
    .replace(/fdc-neon-yellow\/\d+/gi, 'fdc-neon-yellow')
    .replace(/pulse-dot-amber/gi, 'pulse-dot-neon-yellow')
    .replace(/is-amber/gi, 'is-neon-yellow')
    .replace(/(['"])amber\1/gi, '$1neon-yellow$1')
    .replace(/(['"])orange\1/gi, '$1neon-yellow$1')
    .replace(/(['"])(?:brown|gold|yellow|cream|beige|peach|mustard|tan|khaki|ochre|ocher|copper|bronze|rust|sand|sunshine|saffron|honey|caramel|apricot)\1/gi, '$1neon-yellow$1')
    .replace(/\bYellowBrush\b/g, 'NeonYellowBrush')
    .replace(/\.(?:amber|orange|brown|gold2?|yellow|cream|beige|peach|mustard|tan|khaki|ochre|ocher|copper|bronze|rust|sand|sunshine|saffron|honey|caramel|apricot)\b/gi, '.neon-yellow')
    .replace(/class=(['"])([^'"]*)\1/gi, (raw, quote, classes) => {
      const migrated = classes
        .split(/(\s+)/)
        .map((name) => /^(?:amber|orange|brown|gold2?|yellow|cream|beige|peach|mustard|tan|khaki|ochre|ocher|copper|bronze|rust|sand|sunshine|saffron|honey|caramel|apricot)$/i.test(name) ? 'neon-yellow' : name)
        .join('');
      return `class=${quote}${migrated}${quote}`;
    });

  output = output
    .split(/(\r?\n)/)
    .map((line) => line.includes('bg-fdc-neon-yellow')
      ? line.replace(/text-fdc-neon-yellow/g, 'text-fdc-on-neon-yellow')
      : line)
    .join('');
  return output;
}

function canonicalizeMarkdownColorTokens(source) {
  const colorAliases = new Set();
  const output = source.replace(/(^colors:\r?\n)([\s\S]*?)(?=^\S|\z)/m, (raw, heading, body) => {
    const lines = body.split(/(\r?\n)/);
    let keptCanonical = false;
    const migrated = [];
    for (let index = 0; index < lines.length; index += 2) {
      const line = lines[index];
      const newline = lines[index + 1] || '';
      const match = line.match(/^(  )([A-Za-z0-9_.-]+):\s*(["']?)#FFD400\3\s*$/i);
      if (!match) {
        migrated.push(line, newline);
        continue;
      }
      colorAliases.add(match[2]);
      if (!keptCanonical) {
        migrated.push(`${match[1]}neon-yellow: "${canonical}"`, newline);
        keptCanonical = true;
      }
    }
    return heading + migrated.join('');
  });

  let migrated = output;
  for (const alias of colorAliases) {
    migrated = migrated.replaceAll(`{colors.${alias}}`, '{colors.neon-yellow}');
  }
  return migrated;
}

function replaceMarkdownColorLanguage(source, replaceSemanticNames) {
  if (!replaceSemanticNames) {
    return source
      .replace(/([A-Za-z0-9_.-])neon yellow/gi, '$1neon-yellow')
      .replace(/neon yellow(?=[A-Za-z0-9_.-])/gi, 'neon-yellow');
  }
  const protectedValues = [];
  const protect = (value) => {
    const index = protectedValues.push(value) - 1;
    return `__FDC_PROTECTED_COLOR_${index}__`;
  };
  let output = source
    .replace(/neon[- ]yellow/gi, protect)
    .replace(/(?:สี)?เหลืองนีออน(?:นีออน)*(?:อำพัน)?(?:อ่อน|เข้ม)?/g, () => protect('เหลืองนีออน'))
    .replace(/gold standard/gi, protect);
  output = output
    .replace(/\b(?:amber|orange|brown|gold|yellow|cream|beige|peach|mustard|tan|khaki|ochre|ocher|copper|bronze|rust|sand|sunshine|saffron|honey|caramel|apricot)\b/gi, 'neon yellow')
    .replace(/\bbrownish\b/gi, 'neon-yellow-toned')
    .replace(/สีส้ม|สีน้ำตาล(?:อ่อน|เข้ม)?|สีทอง|สีเหลือง|สีอำพัน|ส้ม|น้ำตาล(?:อ่อน|เข้ม)?|ทอง|เหลือง|อำพัน/g, 'เหลืองนีออน');
  return output
    .replace(/__FDC_PROTECTED_COLOR_(\d+)__/g, (_raw, index) => protectedValues[Number(index)])
    .replace(/(?:สี)?เหลืองนีออน(?:นีออน)*(?:อำพัน)?(?:อ่อน|เข้ม)?/g, 'เหลืองนีออน')
    .replace(/([A-Za-z0-9_.-])neon yellow/gi, '$1neon-yellow')
    .replace(/neon yellow(?=[A-Za-z0-9_.-])/gi, 'neon-yellow');
}

function migrate(source, extension) {
  let output = replaceWarmLiterals(source, extension);
  output = replaceTailwindUtilities(output);
  if (extension === '.md') output = replaceMarkdownColorLanguage(output, true);
  return output;
}

const changed = [];
for (const relativePath of repositoryFiles()) {
  const absolutePath = path.join(repoRoot, relativePath);
  if (!fs.existsSync(absolutePath)) continue;
  const source = fs.readFileSync(absolutePath, 'utf8');
  if (source.includes('\0')) continue;
  const extension = path.extname(relativePath).toLowerCase();
  const output = migrate(source, extension);
  if (output === source) continue;
  changed.push(relativePath);
  if (verbose) {
    const beforeLines = source.split(/\r?\n/);
    const afterLines = output.split(/\r?\n/);
    const index = beforeLines.findIndex((line, lineIndex) => line !== afterLines[lineIndex]);
    console.error(`  ${relativePath}:${index + 1}`);
    console.error(`    before: ${beforeLines[index]}`);
    console.error(`    after:  ${afterLines[index]}`);
  }
  if (fix) fs.writeFileSync(absolutePath, output);
}

if (changed.length) {
  const verb = fix ? 'Updated' : 'Warm-family violations';
  console.error(`${verb}: ${changed.length} file(s)`);
  changed.forEach((file) => console.error(`- ${file}`));
  if (!fix) process.exitCode = 1;
} else {
  console.log('Neon-yellow audit passed.');
}
