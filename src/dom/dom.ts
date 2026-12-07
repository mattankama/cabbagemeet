/**
 * Building DOM nodes, for the core modules and the screens alike. Framework-free, and it
 * imports nothing (ADR-0003), so any module may use it.
 */

type Attributes = Readonly<Record<string, string>>;

function setAttributes(node: Element, attributes: Attributes): void {
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
}

/**
 * An element with attributes and children, which may be text. `class` is an attribute
 * like any other: it sets the element's class.
 */
export function element<Tag extends keyof HTMLElementTagNameMap>(
  tag: Tag,
  attributes: Attributes = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[Tag] {
  const node = document.createElement(tag);
  setAttributes(node, attributes);
  node.append(...children);
  return node;
}

const SVG = 'http://www.w3.org/2000/svg';

/**
 * An icon: one SVG path in a 24 px box, drawn 20 px wide as a 2 px line in the text
 * colour. It's hidden from assistive technology, so the control it's on needs a name.
 */
export function icon(path: string, className?: string): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  setAttributes(svg, {
    ...(className === undefined ? {} : { class: className }),
    viewBox: '0 0 24 24',
    width: '20',
    height: '20',
    'aria-hidden': 'true',
    focusable: 'false',
  });
  const line = document.createElementNS(SVG, 'path');
  setAttributes(line, {
    d: path,
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': '2',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
  });
  svg.append(line);
  return svg;
}
