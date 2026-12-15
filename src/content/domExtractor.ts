/**
 * Reads text as a person sees it. Hidden elements are skipped, so content a
 * page has not revealed is never extracted.
 */
const SKIPPED_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'SVG', 'HEAD']);
/** Protects code indentation from trimming; the normalizer turns it back into spaces. */
const NBSP = String.fromCharCode(0xa0);
const BLOCK_DISPLAY = /^(block|flex|grid|list-item|table|table-row|flow-root)$/;

function isClippedAway(style: CSSStyleDeclaration): boolean {
  return (
    style.position === 'absolute' &&
    (/^rect\((0|1)(px)?,/.test(style.clip) || style.clipPath === 'inset(50%)')
  );
}

/** The element's own styles only; callers walk down from a visible root. */
function isHiddenItself(style: CSSStyleDeclaration): boolean {
  return style.display === 'none' || style.opacity === '0' || isClippedAway(style);
}

/** True if the element and all its ancestors are rendered and not transparent. */
export function isVisible(element: Element): boolean {
  if (!element.isConnected) return false;
  const { visibility } = getComputedStyle(element);
  if (visibility === 'hidden' || visibility === 'collapse') return false;
  for (let el: Element | null = element; el; el = el.parentElement) {
    if (isHiddenItself(getComputedStyle(el))) return false;
  }
  return true;
}

/** Flat text cannot show raised or lowered characters, so mark them: x² → x^2. */
function withScript(tag: string, text: string): string {
  const mark = tag === 'SUP' ? '^' : '_';
  const body = text.trim();
  if (!body) return '';
  return Array.from(body).length === 1 || /^\d+$/.test(body) ? mark + body : `${mark}(${body})`;
}

function read(node: Node, preformatted: boolean, visible: boolean): string {
  if (node.nodeType === Node.TEXT_NODE) {
    if (!visible) return '';
    const text = node.textContent ?? '';
    return preformatted ? text.replace(/ /g, NBSP) : text.replace(/\s+/g, ' ');
  }
  if (!(node instanceof Element) || SKIPPED_TAGS.has(node.tagName.toUpperCase())) return '';
  if (node.tagName === 'BR') return '\n';

  const style = getComputedStyle(node);
  if (isHiddenItself(style)) return '';
  // visibility is inherited but a child may turn it back on.
  const shown = style.visibility !== 'hidden' && style.visibility !== 'collapse';
  const pre = /^(pre|break-spaces)/.test(style.whiteSpace) || node.tagName === 'PRE';
  let text = '';
  for (const child of node.childNodes) text += read(child, pre, shown);
  if (node.tagName === 'SUP' || node.tagName === 'SUB') return withScript(node.tagName, text);
  if (!BLOCK_DISPLAY.test(style.display)) return text;
  return `\n${pre ? text : text.replace(/ *\n */g, '\n').trim()}\n`;
}

/** Visible text of an element, with line breaks between blocks. */
export function visibleText(element: Element): string {
  return isVisible(element) ? read(element, false, true) : '';
}
