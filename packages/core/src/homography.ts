export type Point = [number, number];

/** Solves A x = b by Gaussian elimination with partial pivoting (A is n x n). */
function solve(a: number[][], b: number[]): number[] {
  const n = b.length;
  const m = a.map((row, i) => [...row, b[i]!]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(m[r]![col]!) > Math.abs(m[pivot]![col]!)) pivot = r;
    [m[col], m[pivot]] = [m[pivot]!, m[col]!];
    for (let r = col + 1; r < n; r++) {
      const f = m[r]![col]! / m[col]![col]!;
      for (let c = col; c <= n; c++) m[r]![c]! -= f * m[col]![c]!;
    }
  }
  const x = new Array<number>(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = m[r]![n]!;
    for (let c = r + 1; c < n; c++) s -= m[r]![c]! * x[c]!;
    x[r] = s / m[r]![r]!;
  }
  return x;
}

/**
 * The 3x3 perspective transform (row-major, h33 = 1) that maps the corners of a `w` x `h` rectangle
 * (TL, TR, BR, BL) onto the four points of `quad` in the same order.
 */
export function rectToQuad(w: number, h: number, quad: [Point, Point, Point, Point]): number[] {
  const src: Point[] = [[0, 0], [w, 0], [w, h], [0, h]];
  const a: number[][] = [];
  const b: number[] = [];
  src.forEach(([x, y], i) => {
    const [u, v] = quad[i]!;
    a.push([x, y, 1, 0, 0, 0, -u * x, -u * y], [0, 0, 0, x, y, 1, -v * x, -v * y]);
    b.push(u, v);
  });
  return [...solve(a, b), 1];
}

/** Applies a 3x3 perspective transform to a point. */
export function project(h: number[], [x, y]: Point): Point {
  const d = h[6]! * x + h[7]! * y + h[8]!;
  return [(h[0]! * x + h[1]! * y + h[2]!) / d, (h[3]! * x + h[4]! * y + h[5]!) / d];
}

/** CSS `matrix3d(...)` for a 3x3 perspective transform (use with transform-origin: 0 0). */
export function toMatrix3d(h: number[]): string {
  const [a, b, c, d, e, f, g, hh] = h as [number, number, number, number, number, number, number, number];
  // CSS matrices are column-major.
  return `matrix3d(${[a, d, 0, g, b, e, 0, hh, 0, 0, 1, 0, c, f, 0, 1].join(',')})`;
}
