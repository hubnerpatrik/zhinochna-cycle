// garden/spring/day-dom.js — tiny DOM helpers for the day page (element builders, icons, ids).
// ─────────────────────────────────────────────

import { gardenIcon } from './icons.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
let counter = 0;

/** A unique id, like React's useId. */
export function nextId(prefix = 'gs-day') {
  counter += 1;
  return `${prefix}-${counter}`;
}

/** h('div', 'class', { attr: value }, [children | strings]) → HTMLElement. */
export function h(tag, className, attrs, children) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (attrs) {
    for (const [key, value] of Object.entries(attrs)) {
      if (value === undefined || value === null || value === false) continue;
      node.setAttribute(key, value === true ? '' : String(value));
    }
  }
  if (children !== undefined) append(node, children);
  return node;
}

export function append(node, children) {
  for (const child of [].concat(children)) {
    if (child === undefined || child === null || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

/** svg('path', { d: '…' }, [children]) → SVGElement. */
export function svg(tag, attrs, children) {
  const node = document.createElementNS(SVG_NS, tag);
  if (attrs) {
    for (const [key, value] of Object.entries(attrs)) {
      if (value === undefined || value === null) continue;
      node.setAttribute(key, String(value));
    }
  }
  if (children !== undefined) append(node, children);
  return node;
}

/** A garden glyph (icons.js, decorative). */
export const icon = (name, className) => gardenIcon(name, className);
