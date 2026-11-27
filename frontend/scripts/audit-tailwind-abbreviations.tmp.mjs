import fs from 'node:fs';
import path from 'node:path';
import { parse } from '@babel/parser';

const srcRoot = path.resolve('src');
const extensions = new Set(['.js', '.jsx', '.ts', '.tsx']);
const excludedAttributes = new Set([
  'd',
  'fill',
  'height',
  'points',
  'stroke',
  'style',
  'viewBox',
  'width',
  'x',
  'x1',
  'x2',
  'y',
  'y1',
  'y2',
]);
const prefixes = [
  'min-h',
  'min-w',
  'max-h',
  'max-w',
  'inset-x',
  'inset-y',
  'gap-x',
  'gap-y',
  'space-x',
  'space-y',
  'translate-x',
  'translate-y',
  'rounded-tl',
  'rounded-tr',
  'rounded-br',
  'rounded-bl',
  'rounded-t',
  'rounded-r',
  'rounded-b',
  'rounded-l',
  'border-t',
  'border-r',
  'border-b',
  'border-l',
  'border-x',
  'border-y',
  'ring-offset',
  'outline',
  'rounded',
  'border',
  'ring',
  'size',
  'h',
  'w',
  'p',
  'px',
  'py',
  'pt',
  'pr',
  'pb',
  'pl',
  'm',
  'mx',
  'my',
  'mt',
  'mr',
  'mb',
  'ml',
  'gap',
  'top',
  'right',
  'bottom',
  'left',
  'inset',
];
const prefixPattern = prefixes.map((prefix) => prefix.replace('-', '\\-')).join('|');
const tokenPattern = new RegExp(
  `(?:^|:)(!?-?(?:${prefixPattern})-(?:px|\\d+(?:\\.\\d+)?)(?:\\/\\d+)?)(?:$|:)`,
);

function walkFiles(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      return entry.name === 'ref' ? [] : walkFiles(fullPath);
    }
    return extensions.has(path.extname(entry.name)) ? [fullPath] : [];
  });
}

function walkAst(node, visitors, ancestors = []) {
  if (!node || typeof node !== 'object') return;
  if (typeof node.type === 'string') visitors(node, ancestors);
  const nextAncestors = typeof node.type === 'string' ? [...ancestors, node] : ancestors;
  for (const [key, value] of Object.entries(node)) {
    if (key === 'loc' || key === 'leadingComments' || key === 'trailingComments' || key === 'innerComments') continue;
    if (Array.isArray(value)) {
      for (const child of value) walkAst(child, visitors, nextAncestors);
    } else if (value && typeof value === 'object' && typeof value.type === 'string') {
      walkAst(value, visitors, nextAncestors);
    }
  }
}

function nearestJsxAttribute(ancestors) {
  return [...ancestors].reverse().find((node) => node.type === 'JSXAttribute');
}

const results = new Map();
for (const file of walkFiles(srcRoot)) {
  const source = fs.readFileSync(file, 'utf8');
  const ast = parse(source, {
    sourceType: 'unambiguous',
    plugins: ['jsx', 'typescript', 'decorators-legacy'],
  });
  walkAst(ast, (node, ancestors) => {
    if (node.type !== 'StringLiteral' && node.type !== 'TemplateElement') return;
    const attribute = nearestJsxAttribute(ancestors);
    if (attribute && excludedAttributes.has(attribute.name?.name)) return;
    const value = node.type === 'StringLiteral' ? node.value : node.value?.raw;
    if (!value || !value.includes('-')) return;
    for (const rawToken of value.split(/\s+/)) {
      const token = rawToken.replace(/^["'`]+|["'`]+$/g, '');
      const match = token.match(tokenPattern);
      if (!match) continue;
      const relativePath = path.relative(process.cwd(), file);
      const location = `${relativePath}:${node.loc?.start.line ?? '?'}`;
      const key = match[1];
      if (!results.has(key)) results.set(key, new Set());
      results.get(key).add(location);
    }
  });
}

for (const [token, locations] of [...results.entries()].sort(([a], [b]) => a.localeCompare(b))) {
  console.log(`${token}\t${locations.size}\t${[...locations].join(', ')}`);
}
