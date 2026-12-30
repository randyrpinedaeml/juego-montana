import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { muestrear, azar, clamp, lerp, suave } from './util.js';
import { comun, materializable, GLSL_RUIDO, CIAN } from './fx.js';
import { SALIDA } from './mundo.js';

const LISTA = { acero: [0xaab6c4, 0.32, 0.85], blanco: [0xd3dbe4, 0.5, 0.05], gris: [0x5b6777, 0.55, 0.2], negro: [0x12161e, 0.45, 0.2], tela: [0x2f7fc4, 0.92, 0], azul: [0x2a5fa8, 0.5, 0.05], vidrio: [0x9fd0e6, 0.15, 0.1] };

/** Lineas: primero plano holografico en cian; al deshacerse, silueta dorada. */
function lineas(geo, u) {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...u, uOff: comun.uOff, uT: comun.uT },
    vertexShader: 'varying vec3 vP; void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: `varying vec3 vP; uniform float uOn,uHolo,uOff,uT; uniform vec2 uY; ${GLSL_RUIDO}
      void main(){ float n=fbm(vP*5.), h=(vP.y-uY.x)/(uY.y-uY.x), ver=smoothstep(uHolo*1.3-.02,uHolo*1.3-.2,h+(n-.5)*.15);
        float c=ver*(1.-smoothstep(.72,1.,uOn))*(.55+.45*smoothstep(.1,0.,abs(fract(h*1.5-uT*.6)-.5)));
        float dd=vP.x+(n-.5)*1.7-uOff, g=smoothstep(-.25,.05,dd)*smoothstep(2.3,.2,dd)*step(.5,uOn);
        vec3 col=vec3(.12,.85,.95)*c*1.1+vec3(1.,.55,.16)*g*.95; if(c+g<.01) discard; gl_FragColor=vec4(col,1.); }`,
  });
  const l = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 24), mat); l.renderOrder = 4; return l;
}

class Aparato {
  constructor(nombre, pos, giro = 0) { this.nombre = nombre; this.g = new THREE.Group(); this.g.position.set(...pos); this.g.rotation.y = giro; this.partes = {}; this.extra = []; this.u = { uOn: { value: 0 }, uHolo: { value: 0 }, uY: { value: new THREE.Vector2(0, 1) }, uFilo: { value: CIAN } }; }
  mas(mat, geo, p = [0, 0, 0], r = [0, 0, 0]) { const q = geo.index ? geo.toNonIndexed() : geo; for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(k)) q.deleteAttribute(k); q.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(1, 1, 1))); (this.partes[mat] ||= []).push(q); return this; }
  caja(mat, w, h, d, p, r, rad = 0.018) { return this.mas(mat, new RoundedBoxGeometry(w, h, d, 3, Math.min(rad, w / 2.1, h / 2.1, d / 2.1)), p, r); }
  cil(mat, r1, r2, h, p, r, seg = 24) { return this.mas(mat, new THREE.CylinderGeometry(r1, r2, h, seg), p, r); }
  tubo(mat, pts, r, seg = 40) { return this.mas(mat, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), seg, r, 8)); }
  barra(mat, a, b, r) { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())); return this.cil(mat, r, r, d.length(), A.add(B).multiplyScalar(0.5).toArray(), [e.x, e.y, e.z], 14); }
  ruedas(w, d, r = 0.045) { for (const x of [-w, w]) for (const z of [-d, d]) this.cil('negro', r, r, 0.035, [x, r, z], [0, 0, Math.PI / 2], 16).caja('azul', 0.05, 0.03, 0.07, [x, r * 2 + 0.01, z]); return this; }
  /** Superficie con luz propia: pantalla o lampara. */
  luz(geo, p, r, op) { this.extra.push({ geo, p, r, op }); return this; }
  armar(padre, env) {
    this.env = env;
    const todas = []; let lo = 1e9, hi = -1e9; this.g.updateMatrixWorld(true);
    for (const [k, l] of Object.entries(this.partes)) {
      const g = mergeGeometries(l), [c, ro, me] = LISTA[k]; todas.push(g); g.computeBoundingBox(); lo = Math.min(lo, g.boundingBox.min.y); hi = Math.max(hi, g.boundingBox.max.y);
      const m = new THREE.Mesh(g, materializable(new THREE.MeshStandardMaterial({ color: c, roughness: ro, metalness: me, envMap: this.env, envMapIntensity: 0.5 }), 'aparato', this.u)); m.castShadow = k !== 'vidrio' && this.nombre !== 'lamparas'; m.renderOrder = 2; m.receiveShadow = true; this.g.add(m);
    }
    this.u.uY.value.set(lo + this.g.position.y, hi + this.g.position.y);
    for (const { geo, p, r, op } of this.extra) { const m = new THREE.Mesh(geo, materializable(new THREE.MeshStandardMaterial({ color: 0x05070c, roughness: 0.35, emissive: 0xffffff, ...op }), 'aparato', this.u)); m.position.set(...p); m.rotation.set(...r); this.g.add(m); }
    this.geo = mergeGeometries(todas); this.g.add(lineas(this.geo, this.u)); padre.add(this.g); return this;
  }
}

/** Pantalla del monitor: electro en vivo, al ritmo del latido. */
function pantalla(w, h, dibujo) { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return { t, pinta: (...a) => { dibujo(c.getContext('2d'), w, h, ...a); t.needsUpdate = true; } }; }

export function crearQuirofano(escena, entorno) {
  const g = new THREE.Group(); escena.add(g);
  // Sala
  const pared = (w, h, p, r, color, ro = 0.75) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h, 1, 1), materializable(new THREE.MeshStandardMaterial({ color, roughness: ro, metalness: 0.05 }), 'sala')); m.position.set(...p); m.rotation.set(...r); m.receiveShadow = true; m.renderOrder = 3; g.add(m); return m; };
  pared(7.6, 5.2, [0.2, 2.55, -4.0], [0, 0, 0], 0x4b6278); pared(4.4, 5.2, [-3.5, 2.55, -1.95], [0, Math.PI / 2, 0], 0x3f566c); pared(3.0, 5.2, [3.62, 2.55, -2.6], [0, -Math.PI / 2, 0], 0x3f566c);
  pared(6.9, 4.7, [-0.15, 0.012, -1.7], [-Math.PI / 2, 0, 0], 0x3c5266, 0.32); pared(6.8, 4.4, [-0.2, 4.95, -1.95], [Math.PI / 2, 0, 0], 0x54697e);
  for (const y of [1.15, 3.6]) pared(7.6, 0.05, [0.2, y, -3.985], [0, 0, 0], 0x6f8ba3, 0.4);

  const ecg = pantalla(320, 240, (c, w, h, t, bpm) => {
    c.fillStyle = '#02080a'; c.fillRect(0, 0, w, h); const on = (x) => { const f = (((x % 1) + 1) % 1); return f < 0.06 ? -0.12 * Math.sin((f / 0.06) * Math.PI) : f < 0.12 ? Math.sin(((f - 0.06) / 0.06) * Math.PI) : f < 0.17 ? -0.28 * Math.sin(((f - 0.12) / 0.05) * Math.PI) : f > 0.3 && f < 0.48 ? 0.2 * Math.sin(((f - 0.3) / 0.18) * Math.PI) : 0; };
    [['#4dff9a', 62, 40, 1], ['#ffd24d', 128, 22, 0.5], ['#5ad1ff', 186, 16, 0.25]].forEach(([col, y, a, v], i) => { c.strokeStyle = col; c.lineWidth = 3; c.beginPath(); for (let x = 0; x < 232; x += 2) { const q = (x / 232) * 2.6 * v - (t * bpm) / 60 * v; c.lineTo(x + 6, y - (i ? Math.sin(q * 6.283) * a * 0.5 + (i === 1 ? Math.max(0, Math.sin(q * 12.566)) * a * 0.3 : 0) : on(q) * a)); } c.stroke(); });
    c.font = '700 40px Avenir Next, Arial'; c.fillStyle = '#4dff9a'; c.fillText(Math.round(bpm), 246, 70); c.fillStyle = '#ffd24d'; c.fillText('98', 246, 136); c.fillStyle = '#5ad1ff'; c.fillText('14', 246, 198);
  });
  const torre = pantalla(384, 240, (c, w, h, t) => {
    const q = c.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, 190); q.addColorStop(0, '#0e4f78'); q.addColorStop(1, '#03101d'); c.fillStyle = q; c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(110,220,255,.85)'; c.lineWidth = 2.5; for (let k = 0; k < 6; k++) { c.beginPath(); for (let a = 0; a <= 6.3; a += 0.12) { const r = 24 + k * 17 + Math.sin(a * 3 + t * 0.7 + k) * 5 + Math.sin(a * 5 - t * 0.5) * 3; c.lineTo(w / 2 + Math.cos(a) * r * 1.35, h / 2 + Math.sin(a) * r); } c.globalAlpha = 1 - k * 0.14; c.stroke(); } c.globalAlpha = 1;
    c.fillStyle = '#bfeaff'; c.font = '600 18px Avenir Next, Arial'; c.fillText('ENDOSCOPIA', 16, 28);
  });
  const chica = pantalla(200, 140, (c, w, h) => { c.fillStyle = '#04141f'; c.fillRect(0, 0, w, h); c.fillStyle = '#7fe3ff'; c.font = '700 30px Avenir Next, Arial'; c.fillText('O₂ 40', 14, 44); c.fillText('PEEP 5', 14, 84); c.strokeStyle = '#4dff9a'; c.lineWidth = 3; c.beginPath(); for (let x = 0; x < w; x += 3) c.lineTo(x, 116 - Math.max(0, Math.sin(x / 11)) * 16); c.stroke(); });
  const led = pantalla(256, 256, (c) => { c.fillStyle = '#9fb6c6'; c.fillRect(0, 0, 256, 256); for (let k = 0; k < 7; k++) for (let i = 0; i < (k ? k * 7 : 1); i++) { const a = (i / (k * 7 || 1)) * 6.283 + k * 0.3, r = k * 17.5; c.fillStyle = '#fff'; c.beginPath(); c.arc(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 6.3, 0, 7); c.fill(); } });
  chica.pinta(); led.pinta(); ecg.pinta(0, 72); torre.pinta(0);
  const emi = (map, k) => ({ emissiveMap: map, emissiveIntensity: k });

  const L = [];
  // Maquina de anestesia con monitor
  const an = new Aparato('anestesia', [-2.0, 0, -2.75], 0.42); L.push(an);
  an.caja('blanco', 0.74, 0.62, 0.52, [0, 0.46, 0]).caja('gris', 0.8, 0.06, 0.6, [0, 0.13, 0]).ruedas(0.33, 0.24).caja('blanco', 0.8, 0.05, 0.6, [0, 0.82, 0.02]).caja('blanco', 0.7, 0.5, 0.24, [0, 1.1, -0.14]).caja('gris', 0.76, 0.04, 0.34, [0, 1.38, -0.1]);
  for (const y of [0.28, 0.46, 0.64]) an.caja('gris', 0.66, 0.155, 0.02, [0, y, 0.262]).caja('acero', 0.3, 0.018, 0.025, [0, y + 0.03, 0.285]);
  an.caja('gris', 0.2, 0.22, 0.05, [-0.2, 1.14, 0.0]).caja('azul', 0.09, 0.2, 0.1, [0.06, 1.1, 0.02]).caja('azul', 0.09, 0.2, 0.1, [0.18, 1.1, 0.02]).cil('vidrio', 0.055, 0.055, 0.24, [0.3, 1.0, 0.13]).barra('acero', [0, 1.4, -0.12], [0, 1.56, -0.12], 0.02).caja('negro', 0.52, 0.4, 0.05, [0, 1.76, -0.08], [-0.06, 0, 0]).caja('blanco', 0.55, 0.43, 0.035, [0, 1.76, -0.1], [-0.06, 0, 0]);
  an.tubo('blanco', [[0.36, 0.95, 0.2], [0.6, 0.86, 0.36], [0.56, 0.42, 0.44], [0.3, 0.5, 0.42], [0.12, 0.78, 0.33]], 0.022).tubo('vidrio', [[0.36, 0.88, 0.2], [0.68, 0.72, 0.4], [0.6, 0.3, 0.46], [0.2, 0.42, 0.44]], 0.02);
  an.luz(new THREE.PlaneGeometry(0.47, 0.35), [0, 1.762, -0.052], [-0.06, 0, 0], emi(ecg.t, 1.25)).luz(new THREE.PlaneGeometry(0.17, 0.15), [-0.2, 1.16, 0.027], [0, 0, 0], emi(chica.t, 1));
  // Ventilador
  const ve = new Aparato('ventilador', [-2.78, 0, -1.75], 0.75); L.push(ve);
  ve.caja('gris', 0.42, 0.05, 0.42, [0, 0.12, 0]).ruedas(0.18, 0.18, 0.04).caja('blanco', 0.16, 0.66, 0.16, [0, 0.46, -0.03]).caja('blanco', 0.42, 0.26, 0.32, [0, 0.92, 0]).caja('negro', 0.42, 0.28, 0.04, [0, 1.18, 0.02], [-0.35, 0, 0]).tubo('blanco', [[0.17, 0.86, 0.16], [0.34, 0.76, 0.3], [0.3, 0.36, 0.34], [0.1, 0.4, 0.28], [0.08, 0.8, 0.18]], 0.02).luz(new THREE.PlaneGeometry(0.37, 0.23), [0, 1.188, 0.043], [-0.35, 0, 0], emi(chica.t, 1));
  // Mesa de operaciones
  const me = new Aparato('mesa', [0.3, 0, -1.95], 0.1); L.push(me);
  me.caja('acero', 1.15, 0.09, 0.56, [0.1, 0.075, 0], undefined, 0.03).caja('gris', 0.95, 0.07, 0.44, [0.1, 0.15, 0], undefined, 0.03).caja('acero', 0.4, 0.52, 0.32, [0.1, 0.44, 0], undefined, 0.02);
  for (let k = 0; k < 5; k++) me.caja('negro', 0.45, 0.035, 0.37, [0.1, 0.56 + k * 0.045, 0], undefined, 0.012);
  me.caja('acero', 2.15, 0.05, 0.56, [0, 0.8, 0]).caja('negro', 0.6, 0.09, 0.55, [0.8, 0.875, 0], undefined, 0.04).caja('negro', 1.55, 0.08, 0.55, [-0.33, 0.87, 0], undefined, 0.035).barra('acero', [-1, 0.78, 0.31], [1, 0.78, 0.31], 0.014).barra('acero', [-1, 0.78, -0.31], [1, 0.78, -0.31], 0.014);
  { const s = new THREE.PlaneGeometry(1.66, 1.12, 70, 60), p = s.attributes.position, r = azar(4), f = r() * 9; for (let i = 0; i < p.count; i++) { const x = p.getX(i), v = p.getY(i), a = Math.abs(v), cae = Math.max(0, a - 0.3), on = Math.sin(x * 9 + f) * 0.5 + Math.sin(x * 21 + 2) * 0.3 + Math.sin(x * 5.3) * 0.6; const y = 0.925 + (a < 0.3 ? Math.sin(x * 7 + v * 8) * 0.006 + Math.sin(x * 17 - v * 5) * 0.003 : -cae * (1 + 0.14 * Math.sin(x * 4 + 1))) - Math.pow(clamp((a - 0.24) / 0.07), 2) * 0.012; p.setXYZ(i, x - 0.3, y, -Math.sign(v) * (Math.min(a, 0.3) + cae * (0.05 + on * 0.17) + (a > 0.3 ? 0.014 : 0))); } s.computeVertexNormals(); me.mas('tela', s); }
  // Torre de video
  const to = new Aparato('torre', [2.12, 0, -2.75], -0.3); L.push(to);
  for (const x of [-0.29, 0.29]) to.barra('blanco', [x, 0.1, -0.2], [x, 1.5, -0.2], 0.022);
  for (const y of [0.13, 0.76, 1.08]) to.caja('blanco', 0.66, 0.035, 0.48, [0, y, 0]);
  to.ruedas(0.27, 0.2).caja('blanco', 0.58, 0.5, 0.42, [0, 0.41, 0]).caja('gris', 0.52, 0.2, 0.015, [0, 0.52, 0.215]).caja('gris', 0.52, 0.2, 0.015, [0, 0.29, 0.215]).caja('acero', 0.22, 0.016, 0.025, [0, 0.55, 0.232]).caja('acero', 0.22, 0.016, 0.025, [0, 0.32, 0.232]).caja('azul', 0.5, 0.17, 0.38, [0, 0.87, 0.01]).caja('gris', 0.5, 0.15, 0.38, [0, 1.18, 0.01]).caja('negro', 0.86, 0.53, 0.05, [0, 1.76, -0.1]).barra('gris', [0, 1.45, -0.18], [0, 1.72, -0.15], 0.03);
  for (const x of [-0.16, -0.08, 0]) to.cil('acero', 0.02, 0.02, 0.03, [x, 0.86, 0.21], [Math.PI / 2, 0, 0]).cil('acero', 0.017, 0.017, 0.03, [x, 1.17, 0.21], [Math.PI / 2, 0, 0]);
  to.luz(new THREE.PlaneGeometry(0.8, 0.47), [0, 1.76, -0.072], [0, 0, 0], emi(torre.t, 1.1)).luz(new THREE.PlaneGeometry(0.13, 0.07), [0.14, 0.88, 0.203], [0, 0, 0], { emissive: 0x7dffb0, emissiveIntensity: 1.2 }).luz(new THREE.PlaneGeometry(0.13, 0.05), [0.14, 1.18, 0.203], [0, 0, 0], { emissive: 0x64c8ff, emissiveIntensity: 1.2 });
  // Suero
  const su = new Aparato('suero', [2.78, 0, -2.2], 0); L.push(su);
  for (let k = 0; k < 5; k++) { const a = (k / 5) * 6.283; su.barra('acero', [0, 0.1, 0], [Math.cos(a) * 0.26, 0.07, Math.sin(a) * 0.26], 0.013).cil('negro', 0.03, 0.03, 0.02, [Math.cos(a) * 0.26, 0.03, Math.sin(a) * 0.26], [Math.PI / 2, 0, 0], 12); }
  su.barra('acero', [0, 0.1, 0], [0, 1.95, 0], 0.013).barra('acero', [-0.16, 1.93, 0], [0.16, 1.93, 0], 0.009).caja('blanco', 0.17, 0.25, 0.13, [0.02, 1.2, 0.05]).tubo('vidrio', [[-0.13, 1.6, 0], [-0.13, 1.42, 0.03], [-0.02, 1.36, 0.07], [0, 1.0, 0.08], [-0.16, 0.7, 0.1], [-0.6, 0.95, 0.15]], 0.006).caja('vidrio', 0.12, 0.23, 0.05, [-0.13, 1.76, 0], undefined, 0.025).caja('vidrio', 0.12, 0.23, 0.05, [0.13, 1.76, 0], undefined, 0.025).luz(new THREE.PlaneGeometry(0.11, 0.06), [0.02, 1.26, 0.117], [0, 0, 0], { emissive: 0x67ff9c, emissiveIntensity: 1.1 });
  // Carro con desfibrilador
  const ca = new Aparato('carro', [3.2, 0, -1.55], -0.5); L.push(ca);
  for (const x of [-0.3, 0.3]) for (const z of [-0.2, 0.2]) ca.barra('acero', [x, 0.08, z], [x, 0.86, z], 0.012); ca.ruedas(0.3, 0.2, 0.035).caja('acero', 0.66, 0.02, 0.46, [0, 0.86, 0]).caja('acero', 0.66, 0.02, 0.46, [0, 0.32, 0]).caja('blanco', 0.34, 0.23, 0.26, [0.06, 0.99, 0]).caja('negro', 0.3, 0.15, 0.02, [0.06, 1.0, 0.13]).cil('azul', 0.07, 0.08, 0.2, [-0.12, 0.43, 0.02]).cil('vidrio', 0.055, 0.055, 0.24, [0.1, 0.45, 0]).luz(new THREE.PlaneGeometry(0.17, 0.1), [0.02, 1.01, 0.142], [0, 0, 0], emi(ecg.t, 1.1));
  // Mesa de instrumental
  const im = new Aparato('instrumental', [-1.42, 0, -1.15], 0.28); L.push(im);
  for (const x of [-0.36, 0.36]) for (const z of [-0.22, 0.22]) im.barra('acero', [x, 0.07, z], [x, 0.83, z], 0.012); im.ruedas(0.36, 0.22, 0.035).caja('acero', 0.8, 0.018, 0.52, [0, 0.83, 0]).caja('acero', 0.76, 0.014, 0.46, [0, 0.24, 0]).caja('tela', 0.68, 0.012, 0.42, [0, 0.846, 0]);
  for (let k = 0; k < 8; k++) { const x = -0.26 + k * 0.074; im.caja('acero', 0.012, 0.01, 0.24, [x, 0.858, 0.01], [0, (k % 3 - 1) * 0.05, 0], 0.004); if (k % 2) im.mas('acero', new THREE.TorusGeometry(0.016, 0.004, 6, 14), [x - 0.012, 0.858, 0.14], [Math.PI / 2, 0, 0]).mas('acero', new THREE.TorusGeometry(0.016, 0.004, 6, 14), [x + 0.018, 0.858, 0.14], [Math.PI / 2, 0, 0]); }
  // Lamparas de techo
  const la = new Aparato('lamparas', [0.35, 0, -2.15], 0); L.push(la);
  la.cil('blanco', 0.42, 0.42, 0.1, [0, 4.86, 0]).cil('blanco', 0.09, 0.09, 0.62, [0, 4.55, 0]).cil('gris', 0.12, 0.12, 0.12, [0, 4.26, 0]);
  const focos = [[-1.28, 3.28, 0.15, 0.42], [1.42, 3.22, 0.1, -0.42]].map(([x, y, z, inc]) => {
    const s = Math.sign(x); la.barra('blanco', [0, 4.27, 0], [s * 0.72, 4.12, 0.02], 0.048).cil('gris', 0.07, 0.07, 0.16, [s * 0.72, 4.12, 0.02]).barra('blanco', [s * 0.72, 4.1, 0.02], [x + s * 0.44, y + 0.5, z - 0.02], 0.042).cil('gris', 0.055, 0.055, 0.13, [x + s * 0.44, y + 0.5, z - 0.02]).barra('blanco', [x + s * 0.44, y + 0.46, z], [x + s * 0.44, y + 0.0, z], 0.026).barra('blanco', [x + s * 0.44, y, z], [x + s * 0.2, y + 0.03, z], 0.026);
    const e = [-0.82, 0, inc * 0.8]; la.mas('blanco', new THREE.CylinderGeometry(0.4, 0.47, 0.09, 48), [x, y, z], e).mas('acero', new THREE.TorusGeometry(0.47, 0.022, 10, 60), [x, y - 0.04, z], [e[0] + Math.PI / 2, 0, 0].map((v, i) => (i === 1 ? -e[2] : v)));
    const cara = new THREE.CircleGeometry(0.425, 48); cara.rotateX(Math.PI / 2); const off = new THREE.Vector3(0, -0.052, 0).applyEuler(new THREE.Euler(...e)); la.luz(cara, [x + off.x, y + off.y, z + off.z], e, emi(led.t, 1)); return [x + 0.35, y, z - 2.15];
  });
  L.forEach((a) => a.armar(g, entorno));
  let ledM; g.traverse((o) => { if (o.material?.emissiveMap === led.t) ledM = o.material; }); const mats = []; g.traverse((o) => o.material?.envMap && mats.push(o.material));

  // Luz del quirofano
  const foco = new THREE.SpotLight(0xe9f6ff, 0, 10, 0.95, 1, 1.3); foco.position.set(-0.75, 4.2, -0.9); foco.target.position.set(0.35, 0.6, -2.0); foco.castShadow = true; foco.shadow.mapSize.set(1024, 1024); foco.shadow.bias = -0.0006; foco.shadow.normalBias = 0.02; foco.shadow.camera.near = 0.5; foco.shadow.camera.far = 8;
  const rel = new THREE.PointLight(0x5fc4ff, 0, 8, 1.6), rel2 = new THREE.PointLight(0xbfe2ff, 0, 8, 1.7); rel.position.set(2.2, 3.0, -1.2); rel2.position.set(-1.4, 2.9, -0.9); escena.add(foco, foco.target, rel, rel2);

  // Particulas doradas: salen de cada aparato y tejen el camino hacia la salida
  const r = azar(11), P = [], N = 34000, tot = L.length;
  L.forEach((a) => { a.g.updateMatrixWorld(true); P.push(...muestrear(a.geo, Math.round((N * 0.78) / tot), r, a.g.matrixWorld)); });
  for (let k = P.length / 3; k < N; k++) { const w = r(); w < 0.45 ? P.push(lerp(-3.4, 3.6, r()), r() * 4.8, -3.95) : w < 0.8 ? P.push(lerp(-3.4, 3.6, r()), 0.03, lerp(-3.8, 0.4, r())) : P.push(r() < 0.5 ? -3.45 : 3.7, r() * 4.6, lerp(-3.8, 0, r())); }
  const n = P.length / 3, D = new Float32Array(n * 3), S = new Float32Array(n * 4), v = new THREE.Vector3(), camino = new THREE.CatmullRomCurve3([new THREE.Vector3(-1.6, 0.05, 0.1), new THREE.Vector3(-0.3, 0.06, -0.25), ...SALIDA.points.map((p) => p.clone().setY(p.y + 0.05))]);
  const LUT = 256, tx = new Float32Array(LUT * 4); for (let k = 0; k < LUT; k++) { camino.getPointAt(k / (LUT - 1), v); tx.set([v.x, v.y, v.z, 1], k * 4); }
  const tex = new THREE.DataTexture(tx, LUT, 1, THREE.RGBAFormat, THREE.FloatType); tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.needsUpdate = true;
  for (let k = 0; k < n; k++) { const a = r() * 6.283, b = Math.pow(r(), 2.2); D.set([Math.cos(a) * b, Math.sin(a) * b, r()], k * 3); S.set([r(), r(), r(), r()], k * 4); }
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); pg.setAttribute('aD', new THREE.BufferAttribute(D, 3)); pg.setAttribute('aS', new THREE.BufferAttribute(S, 4));
  const pm = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uOff: comun.uOff, uT: comun.uT, uCam: { value: tex }, uPx: { value: 1 }, uVis: { value: 1 } },
    vertexShader: /* glsl */ `attribute vec3 aD; attribute vec4 aS; uniform float uOff,uT,uPx,uVis; uniform sampler2D uCam; varying float vA; varying vec3 vC; ${GLSL_RUIDO}
      void main(){ float dd=position.x+(fbm(position*5.)-.5)*1.7-uOff; float l=clamp((dd-aS.x*.7)/(4.2+aS.y*2.6),0.,1.); vA=0.; gl_Position=vec4(2.,2.,2.,1.);
        if(dd>0.){ float e=l*l*(3.-2.*l); float u=fract(aS.z*.92+uT*(.012+.02*aS.w)); u=mix(clamp((position.x+1.6)/7.,0.,1.),u,e);
          vec3 fin=textureLod(uCam,vec2(u,.5),0.).xyz; float anc=mix(.05,.34,step(.72,aS.w)); fin+=vec3(aD.x*anc,abs(aD.y)*anc*1.25+.02,aD.x*aD.y*anc)+vec3(0.,sin(u*26.-uT*1.6)*.025,0.);
          vec3 w=vec3(vn(position*1.3+uT*.25),vn(position*1.3+9.+uT*.25),vn(position*1.3+17.))-.5; vec3 p=mix(position,fin,e)+w*sin(l*3.14159)*vec3(1.7,1.5,1.3)+vec3(.55,.75,.5)*sin(l*3.14159)*(aS.y-.2)*.8;
          vec4 mv=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv; float tw=.6+.4*sin(uT*(2.+aS.x*5.)+aS.y*40.); gl_PointSize=min(uPx*(.011+.022*pow(aS.y,5.))/-mv.z*(1.+.5*sin(l*3.14159)),26.);
          vA=smoothstep(0.,.05,l+.02)*tw*mix(1.,.62,e)*uVis; vC=mix(vec3(1.,.55,.16),vec3(1.,.82,.45),aS.w); } }`,
    fragmentShader: 'varying float vA; varying vec3 vC; void main(){ float d=length(gl_PointCoord-.5)*2.; float a=exp(-d*d*4.5)*vA; if(a<.01) discard; gl_FragColor=vec4(vC*a*1.7,a); }',
  });
  const pts = new THREE.Points(pg, pm); pts.frustumCulled = false; pts.renderOrder = 6; escena.add(pts);

  const orden = ['anestesia', 'ventilador', 'lamparas', 'instrumental', 'mesa', 'torre', 'suero', 'carro'], porNombre = Object.fromEntries(L.map((a) => [a.nombre, a])); let tp = 0;
  return {
    aparatos: orden.map((k) => porNombre[k]), particulas: pm, camino, focos,
    /** avance 0 a 1: los aparatos se encienden uno a uno. Devuelve cuantos ya estan completos. */
    actualizar({ avance, t, dt, bpm, luz }) {
      let listos = 0; const off = comun.uOff.value; pts.visible = off < 6; g.visible = comun.uSala.value > -4 && off > -8.5;
      orden.forEach((k, i) => { const u = porNombre[k].u, a = clamp((avance * (orden.length + 1.4) - i) / 2.4); u.uHolo.value = suave(0, 0.5, a); u.uOn.value = suave(0.34, 1, a); if (a > 0.6) listos++; });
      const q = suave(-1.5, 3.2, off), l = luz * q; foco.intensity = 48 * porNombre.lamparas.u.uOn.value * l; foco.castShadow = l > 0.05; rel.intensity = 9 * suave(0.2, 0.9, avance) * l; ledM.emissiveIntensity = 0.55 + 1.0 * l; mats.forEach((m) => { m.envMapIntensity = 0.12 + 0.42 * l; }); rel2.intensity = 8 * suave(0.2, 0.7, avance) * l;
      tp += dt; if (tp > 0.05 && g.visible) { tp = 0; ecg.pinta(t, bpm); torre.pinta(t); } return listos;
    },
  };
}
