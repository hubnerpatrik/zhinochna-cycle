// garden/spring/day-dom.js — tiny DOM helpers for the day page (element builders, icons, ids).
// ─────────────────────────────────────────────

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

const ICON_PATHS = {
  x: ['M18 6 6 18', 'm6 6 12 12'],
  'chevron-left': ['m15 18-6-6 6-6'],
  clock: ['M12 6v6l4 2', 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z'],
  'chevron-right': ['m9 18 6-6-6-6'],
  'octagon-x': ['m15 9-6 6', 'm9 9 6 6', 'M2.586 16.726A2 2 0 0 1 2 15.312V8.688a2 2 0 0 1 .586-1.414l4.688-4.688A2 2 0 0 1 8.688 2h6.624a2 2 0 0 1 1.414.586l4.688 4.688A2 2 0 0 1 22 8.688v6.624a2 2 0 0 1-.586 1.414l-4.688 4.688a2 2 0 0 1-1.414.586H8.688a2 2 0 0 1-1.414-.586z'],
};

/** A lucide-style stroke icon (decorative). */
export function icon(name, className) {
  const node = svg('svg', {
    viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 2,
    'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', focusable: 'false', class: className,
  });
  ICON_PATHS[name].forEach(d => node.append(svg('path', { d })));
  return node;
}
