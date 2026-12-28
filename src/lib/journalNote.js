import { stripHtml } from '@/lib/pageUtils';

// The formatting the journal's writing area can make. Anything else is reduced to its text.
const TAGS = {
  P: 'p', DIV: 'p', H1: 'p', H2: 'p', H3: 'p', H4: 'p', H5: 'p', H6: 'p', BLOCKQUOTE: 'p',
  STRONG: 'strong', B: 'strong', EM: 'em', I: 'em', U: 'u', SPAN: 'span', OL: 'ol', UL: 'ul', LI: 'li',
};
const DROPPED = new Set(['SCRIPT', 'STYLE', 'TEMPLATE', 'NOSCRIPT', 'IFRAME', 'OBJECT', 'SVG', 'MATH', 'TITLE', 'TEXTAREA']);
const COLOR = /^(#[0-9a-f]{3,8}|rgba?\([\d\s.,%]+\)|[a-z]+)$/i;

const escapeText = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const cleanNode = (node) => {
  if (node.nodeType === Node.TEXT_NODE) return escapeText(node.nodeValue);
  if (node.nodeType !== Node.ELEMENT_NODE || DROPPED.has(node.nodeName.toUpperCase())) return '';
  if (node.nodeName === 'BR') return '<br>';
  const inner = Array.from(node.childNodes).map(cleanNode).join('');
  const tag = TAGS[node.nodeName];
  if (!tag) return inner;
  const style = ['color', 'background-color']
    .map((name) => [name, node.style?.getPropertyValue(name)])
    .filter(([, value]) => value && COLOR.test(value))
    .map(([name, value]) => `${name}: ${value};`)
    .join(' ');
  return `<${tag}${style ? ` style="${style}"` : ''}>${inner}</${tag}>`;
};

/** A reflection as the editor expects it: HTML stays, and plain text from older pages becomes a paragraph. */
export const reflectionHtml = (value) => {
  const raw = String(value || '').trim();
  if (!raw || /<[a-z][\s\S]*>/i.test(raw)) return raw;
  return `<p>${raw.replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br/>')}</p>`;
};

/** A reflection that is safe to show: plain formatting only, rebuilt tag by tag. */
export const cleanReflectionHtml = (value) => {
  const { body } = new DOMParser().parseFromString(reflectionHtml(value), 'text/html');
  return Array.from(body.childNodes).map(cleanNode).join('');
};

/** The page text that published books, search and narration read, in the same form the backend writes. */
export const buildJournalNote = ({ title, dadNotes, momNotes } = {}) => {
  const heading = String(title || '').trim();
  return [
    heading && `<h2>${escapeText(heading)}</h2>`,
    ...[['Dad', dadNotes], ['Mom', momNotes]].map(([who, notes]) => (
      stripHtml(String(notes || '')) && `<p><strong>${who}:</strong></p>${cleanReflectionHtml(notes)}`
    )),
  ].filter(Boolean).join('');
};
