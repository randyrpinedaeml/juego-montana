import * as THREE from 'three';
/**
 * Lo unico que cambia entre este prototipo y el muro real.
 * Hoy el mouse hace de medico. En el muro, el sensor de piso y el tactil envian lo mismo:
 *   dispatchEvent(new CustomEvent('muro:caminar', { detail: { metros: 0.3 } }))
 *   dispatchEvent(new CustomEvent('muro:dedo', { detail: { x: 0.5, y: 0.4, toca: true } }))   // x, y de 0 a 1
 */
export function crearEntrada(lienzo) {
  const e = { x: 0.3, y: 0.6, abajo: false, metros: 0, ultima: performance.now(), rastro: [], raton: false };
  const mover = (x, y) => { e.metros += Math.abs(x - e.x) * 5.2; e.x = x; e.y = y; e.rastro.push(new THREE.Vector2(x, y)); if (e.rastro.length > 64) e.rastro.shift(); e.ultima = performance.now(); };
  const de = (ev) => [ev.clientX / innerWidth, ev.clientY / innerHeight];
  addEventListener('pointermove', (ev) => { e.raton = ev.pointerType === 'mouse'; for (const q of ev.getCoalescedEvents?.().length ? ev.getCoalescedEvents() : [ev]) mover(...de(q)); });
  lienzo.addEventListener('pointerdown', (ev) => { e.raton = ev.pointerType === 'mouse'; try { lienzo.setPointerCapture(ev.pointerId); } catch { /* algunos tactiles no permiten capturar */ } const [x, y] = de(ev); e.x = x; e.y = y; e.rastro.length = 0; e.rastro.push(new THREE.Vector2(x, y)); e.abajo = true; e.ultima = performance.now(); });
  for (const n of ['pointerup', 'pointercancel']) addEventListener(n, () => { e.abajo = false; });
  addEventListener('muro:caminar', (ev) => { e.metros += Math.abs(ev.detail.metros); e.ultima = performance.now(); });
  addEventListener('muro:dedo', (ev) => { const { x, y, toca } = ev.detail; e.raton = false; if (toca && !e.abajo) { e.x = x; e.y = y; e.rastro.length = 0; } mover(x, y); e.abajo = toca; });
  return e;
}
/**
 * Sigue una linea con el dedo y recuerda que partes ya se recorrieron: se puede empezar por cualquier punto y en
 * cualquier direccion. Si se sale, avisa y conserva lo avanzado. Con nodos, basta con ir de un punto al siguiente.
 */
export class Trazo {
  constructor(muestras, tol, { cerrada = false, nodos = 0, tolAviso = tol * 1.3 } = {}) {
    Object.assign(this, { m: muestras, tol, cerrada, nodos, tolAviso }); this.n = muestras.length; this.datos = new Uint8Array(this.n * 4);
    this.tex = new THREE.DataTexture(this.datos, this.n, 1); this.tex.magFilter = this.tex.minFilter = THREE.NearestFilter; this.reiniciar();
  }
  reiniciar() { this.datos.fill(0); this.p = 0; this.cabeza = 0; this.previo = null; this.ultimo = -1; this.nodo = -1; this.fuera = false; this.tex.needsUpdate = true; }
  llenar() { this.datos.fill(255); this.p = 1; this.tex.needsUpdate = true; }
  hecho(s) { return this.datos[Math.round(s * (this.n - 1)) * 4] > 0; }
  marcar(a, b) { const paso = Math.sign(b - a) || 1; for (let i = a; ; i += paso) { this.datos.fill(255, ((i + this.n) % this.n) * 4, ((i + this.n) % this.n) * 4 + 4); if (i === b) break; } }
  tocar(x, y, toca) {
    if (!toca) { this.previo = null; this.ultimo = -1; this.fuera = false; return; } if (this.p >= 1) return;
    const a = this.previo || { x, y }, pasos = Math.max(1, Math.ceil(Math.hypot(x - a.x, y - a.y) / 0.02));
    for (let k = 1; k <= pasos; k++) {
      const px = a.x + ((x - a.x) * k) / pasos, py = a.y + ((y - a.y) * k) / pasos; let d = 9, j = 0, dc = 9, jc = -1; const cerca = this.n * 0.12;
      for (let i = 0; i < this.n; i++) { const w = Math.hypot(this.m[i].x - px, this.m[i].y - py); if (w < d) { d = w; j = i; } if (this.ultimo >= 0) { let s = Math.abs(i - this.ultimo); if (this.cerrada) s = Math.min(s, this.n - s); if (s <= cerca && w < dc) { dc = w; jc = i; } } }
      if (jc >= 0 && dc < this.tol) { d = dc; j = jc; } // da prioridad al tramo por donde ya venia
      if (d < this.tol) {
        let desde = j; if (this.ultimo >= 0) { let s = j - this.ultimo; if (this.cerrada && Math.abs(s) > this.n / 2) s -= Math.sign(s) * this.n; if (Math.abs(s) <= cerca) desde = j - s; }
        this.marcar(desde, j); this.ultimo = j; this.cabeza = this.m[j].s; this.fuera = false;
      } else { this.ultimo = -1; if (this.p > 0 && d > this.tolAviso) this.fuera = true; }
      if (this.nodos) { const g = (this.n - 1) / this.nodos; for (let q = 0; q <= this.nodos; q++) { const c = this.m[q * g]; if (Math.hypot(c.x - px, c.y - py) < this.tol) { if (this.nodo >= 0 && Math.abs(q - this.nodo) === 1) this.marcar(this.nodo * g, q * g); this.nodo = q; this.fuera = false; } } }
    }
    let c = 0; for (let i = 0; i < this.n; i++) c += this.datos[i * 4] ? 1 : 0; this.p = c / this.n; if (this.p > 0.965) this.llenar(); this.tex.needsUpdate = true; this.previo = { x, y };
  }
  /** Primer tramo que falta por recorrer. */
  falta() { for (let i = 0; i < this.n; i++) if (!this.datos[i * 4]) return this.m[i].s; return 1; }
  punto(s) { if (this.cerrada) s = ((s % 1) + 1) % 1; return this.m[Math.round(Math.min(1, Math.max(0, s)) * (this.n - 1))]; }
}
