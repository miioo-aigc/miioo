/**
 * 画布提示词快照的最小安全序列化。
 *
 * 编辑器实时 DOM 包含 hover 删除按钮、SVG 和交互态样式，这些内容不应写入画布文档。
 * 快照只保留正文与恢复引用所需的语义标记，蓝色 @ 标签在前端打开时由静态样式重新渲染。
 */

const FILE_TAG_CLASS = 'creation-prompt-reference-tag';
const INLINE_TAG_CLASS = 'creation-prompt-inline-tag';
const REMOVED_TAGS = new Set(['script', 'style', 'svg', 'button', 'input', 'textarea', 'select', 'iframe', 'object', 'embed']);
const STRUCTURAL_TAGS = new Set(['div', 'p']);
const ALLOWED_DATA_ATTRIBUTES = [
  'data-file-ref',
  'data-file-name',
  'data-emotion',
  'data-emotion-key',
  'data-emotion-tone',
  'data-emotion-label',
  'data-emotion-text',
  'data-dubbing-inline-tag',
  'data-dubbing-inline-value',
  'contenteditable',
];
const DUBBING_INLINE_TYPES = new Set(['pause', 'interjection']);

function escapeText(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

function escapeAttribute(value) {
  return escapeText(value)
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function getAttributeValue(node, attribute) {
  if (typeof node.getAttribute === 'function') return node.getAttribute(attribute);
  return node.attributes?.[attribute] ?? null;
}

function hasAttribute(node, attribute) {
  if (typeof node.hasAttribute === 'function') return node.hasAttribute(attribute);
  return Object.prototype.hasOwnProperty.call(node.attributes || {}, attribute);
}

function getDataValue(node, datasetKey, attribute) {
  const dataset = node.dataset || {};
  if (Object.prototype.hasOwnProperty.call(dataset, datasetKey)) return String(dataset[datasetKey] ?? '');
  return String(getAttributeValue(node, attribute) ?? '');
}

function hasDataValue(node, datasetKey, attribute) {
  const dataset = node.dataset || {};
  return Object.prototype.hasOwnProperty.call(dataset, datasetKey) || hasAttribute(node, attribute);
}

function getChildNodes(node) {
  return Array.from(node?.childNodes || []);
}

function serializeChildren(node) {
  return getChildNodes(node).map(serializePromptNode).join('');
}

function serializePromptNode(node) {
  if (!node) return '';
  if (node.nodeType === 3) return escapeText(node.nodeValue ?? node.textContent ?? '');
  if (node.nodeType === 9 || node.nodeType === 11) return serializeChildren(node);
  if (node.nodeType !== 1) return '';

  const tagName = String(node.tagName || '').toLowerCase();
  if (REMOVED_TAGS.has(tagName)) return '';
  if (hasAttribute(node, 'data-voice-wrap-spacer')
    || hasAttribute(node, 'data-emotion-remove')
    || hasAttribute(node, 'data-file-remove')) return '';

  if (hasDataValue(node, 'fileRef', 'data-file-ref')) {
    const fileRef = getDataValue(node, 'fileRef', 'data-file-ref');
    const fileName = getDataValue(node, 'fileName', 'data-file-name');
    const label = String(node.textContent ?? '').trim() || fileName || fileRef;
    return `<span class="${FILE_TAG_CLASS}" contenteditable="false" data-file-ref="${escapeAttribute(fileRef)}" data-file-name="${escapeAttribute(fileName)}">${escapeText(label)}</span>`;
  }

  if (hasDataValue(node, 'dubbingInlineTag', 'data-dubbing-inline-tag')) {
    const tagType = getDataValue(node, 'dubbingInlineTag', 'data-dubbing-inline-tag');
    const value = getDataValue(node, 'dubbingInlineValue', 'data-dubbing-inline-value');
    const typeClass = DUBBING_INLINE_TYPES.has(tagType) ? ` ${INLINE_TAG_CLASS}--${tagType}` : '';
    return `<span class="${INLINE_TAG_CLASS}${typeClass}" contenteditable="false" data-dubbing-inline-tag="${escapeAttribute(tagType)}" data-dubbing-inline-value="${escapeAttribute(value)}">${serializeChildren(node)}</span>`;
  }

  if (getDataValue(node, 'emotion', 'data-emotion') === 'true') {
    const key = getDataValue(node, 'emotionKey', 'data-emotion-key');
    const tone = getDataValue(node, 'emotionTone', 'data-emotion-tone');
    return `<span data-emotion="true" data-emotion-key="${escapeAttribute(key)}" data-emotion-tone="${escapeAttribute(tone)}">${serializeChildren(node)}</span>`;
  }

  if (hasDataValue(node, 'emotionLabel', 'data-emotion-label')) {
    return `<span contenteditable="false" data-emotion-label="true">${escapeText(node.textContent ?? '')}</span>`;
  }

  if (getDataValue(node, 'emotionText', 'data-emotion-text') === 'true') {
    return `<span contenteditable="true" data-emotion-text="true">${serializeChildren(node)}</span>`;
  }

  if (tagName === 'br') return '<br>';
  const content = serializeChildren(node);
  if (STRUCTURAL_TAGS.has(tagName)) return `<${tagName}>${content}</${tagName}>`;
  return content;
}

/** 将编辑器实时 DOM 转成只包含正文与引用身份的静态快照。 */
export function serializeCanvasPromptHtml(editor) {
  return editor ? serializeChildren(editor) : '';
}

function extractAllowedAttributes(rawAttributes) {
  const allowed = new Map();
  const pattern = /\s+([a-z][a-z0-9:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi;
  for (const match of String(rawAttributes || '').matchAll(pattern)) {
    const name = match[1].toLowerCase();
    if (!ALLOWED_DATA_ATTRIBUTES.includes(name)) continue;
    allowed.set(name, match[2] ?? match[3] ?? match[4] ?? '');
  }
  return allowed;
}

function sanitizePromptHtmlString(html) {
  let output = String(html || '');
  output = output
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<!\[CDATA\[[\s\S]*?\]\]>/gi, '')
    .replace(/<![^>]*>/g, '')
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg\s*>/gi, '')
    .replace(/<(script|style|iframe|object|embed)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<button\b[^>]*>[\s\S]*?<\/button\s*>/gi, '')
    .replace(/<(?:input|textarea|select)\b[^>]*\/?>/gi, '')
    .replace(/<span\b[^>]*data-(?:emotion-remove|file-remove|voice-wrap-spacer)[^>]*>[\s\S]*?<\/span>/gi, '');

  return output.replace(/<(\/?)([a-zA-Z][\w:-]*)([^<>]*?)>/g, (_full, closing, rawTagName, rawAttributes) => {
    const tagName = rawTagName.toLowerCase();
    if (![...STRUCTURAL_TAGS, 'span', 'br'].includes(tagName)) return '';
    if (tagName === 'br') return '<br>';
    if (closing) return `</${tagName}>`;
    if (STRUCTURAL_TAGS.has(tagName)) return `<${tagName}>`;

    const allowed = extractAllowedAttributes(rawAttributes);
    const fileRef = allowed.has('data-file-ref');
    const inlineType = allowed.get('data-dubbing-inline-tag') || '';
    const emotionLabel = allowed.get('data-emotion-label') === 'true';
    const emotionText = allowed.get('data-emotion-text') === 'true';
    let className = '';
    if (fileRef) className = FILE_TAG_CLASS;
    else if (inlineType && DUBBING_INLINE_TYPES.has(inlineType)) className = `${INLINE_TAG_CLASS} ${INLINE_TAG_CLASS}--${inlineType}`;
    const contentEditable = fileRef || inlineType || emotionLabel ? 'false' : emotionText ? 'true' : '';
    allowed.delete('contenteditable');
    const attributeEntries = contentEditable ? [['contenteditable', contentEditable], ...allowed] : [...allowed];
    const attributes = attributeEntries.map(([name, value]) => ` ${name}="${escapeAttribute(value)}"`).join('');
    const classAttribute = className ? ` class="${className}"` : '';
    return `<span${classAttribute}${attributes}>`;
  });
}

/** 兼容旧草稿：保存前移除交互 DOM，确保历史快照不再携带 SVG 地址或内联样式。 */
export function sanitizeCanvasPromptHtml(html) {
  if (typeof html !== 'string' || !html) return html || '';
  if (typeof document !== 'undefined') {
    // template 内容处于惰性文档片段中，清洗旧快照时不会触发图片等资源加载。
    const template = document.createElement('template');
    template.innerHTML = html;
    return serializeCanvasPromptHtml(template.content);
  }
  return sanitizePromptHtmlString(html);
}

export function normalizeCanvasPromptSnapshot(snapshot) {
  if (!snapshot || typeof snapshot !== 'object' || typeof snapshot.html !== 'string') return snapshot;
  const html = sanitizeCanvasPromptHtml(snapshot.html);
  return html === snapshot.html ? snapshot : { ...snapshot, html };
}
