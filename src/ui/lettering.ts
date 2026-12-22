/**
 * Voltswarm's display lettering: an original chamfered stroke alphabet drawn in code.
 * Each glyph is a list of polylines ("x,y x,y;x,y x,y") on a grid 6 units tall.
 */
const SVG_NS = 'http://www.w3.org/2000/svg';

const GLYPHS: Record<string, string> = {
  A: '0,6 0,2 2,0 4,2 4,6;0,4 4,4',
  B: '0,0 3,0 4,1 4,2 3,3 4,4 4,5 3,6 0,6 0,0;0,3 3,3',
  C: '4,1 3,0 1,0 0,1 0,5 1,6 3,6 4,5',
  D: '0,0 2,0 4,2 4,4 2,6 0,6 0,0',
  E: '4,0 0,0 0,6 4,6;0,3 3,3',
  F: '4,0 0,0 0,6;0,3 3,3',
  G: '4,1 3,0 1,0 0,1 0,5 1,6 3,6 4,5 4,3 2,3',
  H: '0,0 0,6;4,0 4,6;0,3 4,3',
  I: '0,0 2,0;1,0 1,6;0,6 2,6',
  J: '4,0 4,5 3,6 1,6 0,5',
  K: '0,0 0,6;4,0 4,1 2,3 4,5 4,6;0,3 2,3',
  L: '0,0 0,6 4,6',
  M: '0,6 0,0 2,2 4,0 4,6',
  N: '0,6 0,0 4,6 4,0',
  O: '1,0 3,0 4,1 4,5 3,6 1,6 0,5 0,1 1,0',
  P: '0,6 0,0 3,0 4,1 4,2 3,3 0,3',
  Q: '1,0 3,0 4,1 4,5 3,6 1,6 0,5 0,1 1,0;2,4 4,6',
  R: '0,6 0,0 3,0 4,1 4,2 3,3 0,3;2,3 4,5 4,6',
  S: '4,1 3,0 1,0 0,1 0,2 1,3 3,3 4,4 4,5 3,6 1,6 0,5',
  T: '0,0 4,0;2,0 2,6',
  U: '0,0 0,5 1,6 3,6 4,5 4,0',
  V: '0,0 0,3 2,6 4,3 4,0',
  W: '0,0 0,6 2,4 4,6 4,0',
  X: '0,0 0,1 4,5 4,6;4,0 4,1 0,5 0,6',
  Y: '0,0 0,1 2,3 4,1 4,0;2,3 2,6',
  Z: '0,0 4,0 4,1 0,5 0,6 4,6',
  0: '1,0 3,0 4,1 4,5 3,6 1,6 0,5 0,1 1,0;1.4,4 2.6,2',
  1: '0.5,1.5 2,0 2,6;0.5,6 3.5,6',
  2: '0,1 1,0 3,0 4,1 4,2 0,6 4,6',
  3: '0,0 3,0 4,1 4,2 3,3 4,4 4,5 3,6 0,6;1,3 3,3',
  4: '3,6 3,0 0,4 4,4',
  5: '4,0 0,0 0,3 3,3 4,4 4,5 3,6 0,6',
  6: '3,0 1,0 0,1 0,5 1,6 3,6 4,5 4,4 3,3 0,3',
  7: '0,0 4,0 4,1 1.5,6',
  8: '1,0 3,0 4,1 4,2 3,3 1,3 0,2 0,1 1,0;1,3 0,4 0,5 1,6 3,6 4,5 4,4 3,3',
  9: '4,3 1,3 0,2 0,1 1,0 3,0 4,1 4,5 3,6 1,6',
  '.': '0,6 0,5.9',
  ',': '0.4,5.6 0,6.6',
  ':': '0,1.8 0,1.9;0,4.2 0,4.3',
  ';': '0.4,1.8 0.4,1.9;0.4,4.4 0,5.4',
  '!': '0,0 0,3.8;0,6 0,5.9',
  '?': '0,1 1,0 3,0 4,1 4,2 2,3.5 2,4;2,6 2,5.9',
  '-': '0,3 2.5,3',
  '+': '0,3 3,3;1.5,1.5 1.5,4.5',
  '=': '0,2 3,2;0,4 3,4',
  '/': '0,6 3,0',
  "'": '0,0 0,1.5',
  '"': '0,0 0,1.5;1.4,0 1.4,1.5',
  '(': '1.5,0 0,1.5 0,4.5 1.5,6',
  ')': '0,0 1.5,1.5 1.5,4.5 0,6',
  '%': '0,6 4,0;0,0 1,0 1,1 0,1 0,0;3,5 4,5 4,6 3,6 3,5',
  '×': '0,2 3,5;3,2 0,5',
};

/** Space between glyphs, and the width of a word space. */
const GAP = 1.8;
const SPACE = 2.4;
/** Room around the drawing for the stroke and its glow. */
const PAD = 1;

interface Layout {
  paths: string[];
  width: number;
}

function layout(text: string): Layout {
  const paths: string[] = [];
  let x = 0;
  for (const char of text.toUpperCase()) {
    const glyph = GLYPHS[char];
    if (!glyph) {
      x += SPACE;
      continue;
    }
    let width = 0;
    const d = glyph
      .split(';')
      .map((line) =>
        line
          .split(' ')
          .map((point, i) => {
            const [px = 0, py = 0] = point.split(',').map(Number);
            width = Math.max(width, px);
            return `${i ? 'L' : 'M'}${+(px + x).toFixed(2)} ${py}`;
          })
          .join(''),
      )
      .join('');
    paths.push(d);
    x += width + GAP;
  }
  return { paths, width: Math.max(x - GAP, 0) };
}

/** Redraws an element made by `lettering` with new text. */
export function setLettering(svg: SVGSVGElement, text: string): void {
  const { paths, width } = layout(text);
  svg.setAttribute('viewBox', `${-PAD} ${-PAD} ${+(width + PAD * 2).toFixed(2)} ${6 + PAD * 2}`);
  svg.setAttribute('aria-label', text);
  // Height comes from CSS; this keeps the aspect ratio in flex layouts.
  svg.style.aspectRatio = `${(width + PAD * 2) / (6 + PAD * 2)}`;
  svg.replaceChildren(
    ...paths.map((d, i) => {
      const path = document.createElementNS(SVG_NS, 'path');
      path.setAttribute('d', d);
      path.setAttribute('pathLength', '1');
      path.style.setProperty('--i', String(i));
      return path;
    }),
  );
}

/** An SVG drawing of `text`; its accessible name is the text itself. */
export function lettering(text: string, className = ''): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', `vs-lettering ${className}`.trim());
  svg.setAttribute('role', 'img');
  setLettering(svg, text);
  return svg;
}
