/** Hexágonos en coordenadas axiales (q, r), punta hacia arriba. */
export interface Hex {
  q: number;
  r: number;
}
export const DIRS: readonly [number, number][] = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];

export const dist = (aq: number, ar: number, bq: number, br: number): number => {
  const dq = aq - bq;
  const dr = ar - br;
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
};

/** Celdas a distancia exacta d, siempre en el mismo orden. */
export function ring(q: number, r: number, d: number): Hex[] {
  if (d === 0) return [{ q, r }];
  const out: Hex[] = [];
  let x = q + DIRS[4]![0] * d;
  let y = r + DIRS[4]![1] * d;
  for (let i = 0; i < 6; i++) {
    for (let j = 0; j < d; j++) {
      out.push({ q: x, r: y });
      x += DIRS[i]![0];
      y += DIRS[i]![1];
    }
  }
  return out;
}

export function disk(q: number, r: number, d: number): Hex[] {
  const out: Hex[] = [];
  for (let i = 0; i <= d; i++) out.push(...ring(q, r, i));
  return out;
}

const S3 = Math.sqrt(3);
/** Centro de la celda en el plano, con radio (centro a esquina) R. */
export const toXY = (q: number, r: number, R: number): [number, number] => [R * S3 * (q + r / 2), R * 1.5 * r];

export function fromXY(x: number, y: number, R: number): Hex {
  const r = y / (1.5 * R);
  const q = x / (S3 * R) - r / 2;
  return round(q, r);
}

export function round(q: number, r: number): Hex {
  const s = -q - r;
  let rq = Math.round(q);
  let rr = Math.round(r);
  const rs = Math.round(s);
  const dq = Math.abs(rq - q);
  const dr = Math.abs(rr - r);
  const ds = Math.abs(rs - s);
  if (dq > dr && dq > ds) rq = -rr - rs;
  else if (dr > ds) rr = -rq - rs;
  return { q: rq + 0, r: rr + 0 };
}
export const key = (q: number, r: number): string => `${q},${r}`;
