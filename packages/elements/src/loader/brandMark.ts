// The TensorPass mark as the stand-in buttons draw it: the shapes of @tensorpass/aiconnect-design/brand-mark in a few
// strokes, since the outlines and the code that computes them would take a tenth of the loader's 10 KB. A square of 8
// under a stroke of 8 is a cell of 16 with corners of 4. A wider line in the button's own colour cuts the cells that
// face the path, with sharp corners where the module's outlines round them by half a pixel.

const SVG = 'http://www.w3.org/2000/svg';
const CELLS = 'M4 4h8v8H4zM24 4h8v8h-8zM4 24h8v8H4zM44 24h8v8h-8zM24 44h8v8h-8zM44 44h8v8h-8z';
const CUT = 'M0 56L56 0';
const PATH = 'M4 44h8v8H4zM24 24h8v8h-8zM8 48L52 4M44 4h8v8';

type Attributes = Record<string, string | number>;

function shape(name: string, attributes: Attributes): SVGElement {
  const element = document.createElementNS(SVG, name);
  Object.entries(attributes).forEach(([key, value]) => element.setAttribute(key, String(value)));
  return element;
}

export function brandMark(className: string, ground: string): SVGElement {
  const svg = shape('svg', {
    class: className, viewBox: '0 0 56 56', fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
    'aria-hidden': 'true',
  });
  svg.append(
    shape('path', { d: CELLS, stroke: 'currentColor', 'stroke-width': 8 }),
    shape('path', { d: CUT, stroke: ground, 'stroke-width': 14 }),
    shape('path', { d: PATH, stroke: '#0ab9f7', 'stroke-width': 8 }),
  );
  return svg;
}
