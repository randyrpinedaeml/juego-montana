import * as THREE from 'three';

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const suave = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const acercar = (v, meta, rapidez, dt) => lerp(v, meta, 1 - Math.exp(-rapidez * dt));

export function azar(semilla) {
  let s = semilla >>> 0;
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const perm = new Float32Array(4096); { const r = azar(7); for (let i = 0; i < 4096; i++) perm[i] = r(); }
const h = (x, y, z) => perm[(Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) & 4095];
export function ruido(x, y, z = 0) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
  let u = x - i, v = y - j, w = z - k; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
  const c = (a, b, t) => a + (b - a) * t;
  return 2 * c(c(c(h(i, j, k), h(i + 1, j, k), u), c(h(i, j + 1, k), h(i + 1, j + 1, k), u), v), c(c(h(i, j, k + 1), h(i + 1, j, k + 1), u), c(h(i, j + 1, k + 1), h(i + 1, j + 1, k + 1), u), v), w) - 1;
}
export function crestas(x, y, z = 0, oct = 5) {
  let s = 0, a = 0.5, p = 1;
  for (let o = 0; o < oct; o++) { let n = 1 - Math.abs(ruido(x, y, z)); n *= n; s += n * a * p; p = clamp(n * 1.6); x *= 2.07; y *= 2.07; z *= 2.07; a *= 0.5; }
  return s;
}

/** Convierte una funcion de distancia en malla (surface nets). */
export function superficie(sdf, min, max, paso) {
  const n = [0, 1, 2].map((e) => Math.ceil((max[e] - min[e]) / paso) + 1), [nx, ny, nz] = n;
  const v = new Float32Array(nx * ny * nz), I = (i, j, k) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) v[I(i, j, k)] = sdf(min[0] + i * paso, min[1] + j * paso, min[2] + k * paso);
  const celda = new Int32Array(nx * ny * nz).fill(-1), pos = [], ind = [];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let c = 0, sx = 0, sy = 0, sz = 0;
    const cruza = (a, b, x0, y0, z0, e) => { const p = v[a], q = v[b]; if (p < 0 === q < 0) return; const t = p / (p - q); sx += x0 + (e === 0 ? t : 0); sy += y0 + (e === 1 ? t : 0); sz += z0 + (e === 2 ? t : 0); c++; };
    for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) {
      cruza(I(i, j + a, k + b), I(i + 1, j + a, k + b), 0, a, b, 0);
      cruza(I(i + a, j, k + b), I(i + a, j + 1, k + b), a, 0, b, 1);
      cruza(I(i + a, j + b, k), I(i + a, j + b, k + 1), a, b, 0, 2);
    }
    if (c) { celda[I(i, j, k)] = pos.length / 3; pos.push(min[0] + (i + sx / c) * paso, min[1] + (j + sy / c) * paso, min[2] + (k + sz / c) * paso); }
  }
  const cara = (a, b, c, d, dir) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; dir ? ind.push(a, b, c, a, c, d) : ind.push(a, c, b, a, d, c); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const p = v[I(i, j, k)] < 0;
    if (p !== v[I(i + 1, j, k)] < 0) cara(celda[I(i, j - 1, k - 1)], celda[I(i, j, k - 1)], celda[I(i, j, k)], celda[I(i, j - 1, k)], p);
    if (p !== v[I(i, j + 1, k)] < 0) cara(celda[I(i - 1, j, k - 1)], celda[I(i - 1, j, k)], celda[I(i, j, k)], celda[I(i, j, k - 1)], p);
    if (p !== v[I(i, j, k + 1)] < 0) cara(celda[I(i - 1, j - 1, k)], celda[I(i, j - 1, k)], celda[I(i, j, k)], celda[I(i - 1, j, k)], p);
  }
  const nor = new Float32Array(pos.length), e = paso * 0.5;
  for (let q = 0; q < pos.length; q += 3) {
    const [x, y, z] = [pos[q], pos[q + 1], pos[q + 2]];
    const a = sdf(x + e, y, z) - sdf(x - e, y, z), b = sdf(x, y + e, z) - sdf(x, y - e, z), c = sdf(x, y, z + e) - sdf(x, y, z - e), l = Math.hypot(a, b, c) || 1;
    nor[q] = a / l; nor[q + 1] = b / l; nor[q + 2] = c / l;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setIndex(ind);
  return g;
}
/** Distancia a una capsula cuyo radio cambia entre a y b. */
export function capsula(x, y, z, a, b, ra, rb = ra) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2];
  const t = clamp((px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz || 1));
  return Math.hypot(px - dx * t, py - dy * t, pz - dz * t) - lerp(ra, rb, t);
}
export const unir = (a, b, k) => { const t = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - t * t * k * 0.25; };

/** Puntos al azar sobre los triangulos de una geometria. */
export function muestrear(geo, cantidad, r, matriz) {
  const p = geo.attributes.position, ix = geo.index, tri = (ix ? ix.count : p.count) / 3, ac = new Float32Array(tri), V = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], cr = new THREE.Vector3(), cb = new THREE.Vector3(); let s = 0;
  const lee = (t) => { for (let q = 0; q < 3; q++) V[q].fromBufferAttribute(p, ix ? ix.getX(t * 3 + q) : t * 3 + q); };
  for (let t = 0; t < tri; t++) { lee(t); s += cr.subVectors(V[1], V[0]).cross(cb.subVectors(V[2], V[0])).length(); ac[t] = s; }
  const out = [], o = new THREE.Vector3();
  for (let c = 0; c < cantidad; c++) {
    const m = r() * s; let a = 0, b = tri - 1; while (a < b) { const q = (a + b) >> 1; ac[q] < m ? a = q + 1 : b = q; }
    lee(a); let u = r(), v = r(); if (u + v > 1) { u = 1 - u; v = 1 - v; }
    o.copy(V[0]).addScaledVector(cr.subVectors(V[1], V[0]), u).addScaledVector(cb.subVectors(V[2], V[0]), v); if (matriz) o.applyMatrix4(matriz); out.push(o.x, o.y, o.z);
  }
  return out;
}
