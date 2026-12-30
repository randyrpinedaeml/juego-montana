import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { CopyShader } from 'three/addons/shaders/CopyShader.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { hornearPiedra } from './piedra.js';
import { crearMundo, ENTRADA, SALIDA } from './mundo.js';
import { crearAlpinista } from './alpinista.js';
import { crearQuirofano } from './quirofano.js';
import { crearEstomago, TRAZOS, ZONA } from './estomago.js';
import { lineaDeVida } from './linea.js';
import { crearEntrada, Trazo } from './entrada.js';
import { crearSonido } from './sonido.js';
import { comun, ORO, CIAN } from './fx.js';
import { suave, lerp, clamp, acercar } from './util.js';

const $ = (i) => document.getElementById(i);
let gl; try { gl = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' }); } catch (e) { $('error').style.display = 'grid'; throw e; }
gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1.05; gl.shadowMap.enabled = true; document.body.prepend(gl.domElement); hornearPiedra(gl);
const esc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(34, 1, 0.1, 200), pm = new THREE.PMREMGenerator(gl), entorno = pm.fromScene(new RoomEnvironment(), 0.04).texture;
const mundo = crearMundo(esc), alp = crearAlpinista(), qui = crearQuirofano(esc, entorno), est = crearEstomago(esc), vida = lineaDeVida(esc, ENTRADA, 5), oroL = lineaDeVida(esc, qui.camino, 6, true), son = crearSonido(), ent = crearEntrada(gl.domElement);
esc.add(alp.raiz); const luzPac = new THREE.PointLight(0xffb45a, 2.2, 3.2, 1.6); esc.add(luzPac);

// La escena se suaviza una sola vez, antes de los efectos
class Escena extends Pass {
  constructor() { super(); this.needsSwap = false; this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }); this.q = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: THREE.UniformsUtils.clone(CopyShader.uniforms), vertexShader: CopyShader.vertexShader, fragmentShader: CopyShader.fragmentShader, depthTest: false, depthWrite: false })); }
  setSize(w, h) { this.rt.setSize(w, h); }
  render(r, _, destino) { r.setRenderTarget(this.rt); r.clear(); r.render(esc, cam); this.q.material.uniforms.tDiffuse.value = this.rt.texture; r.setRenderTarget(destino); this.q.render(r); }
}
// Imagen: resolucion que se adapta sola para mantener la fluidez
let pr = Math.min(devicePixelRatio, 1); const comp = new EffectComposer(gl, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType })), bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.32, 0.5, 1.0);
comp.addPass(new Escena()); comp.addPass(bloom); comp.addPass(new OutputPass());
function medir() {
  const w = innerWidth, h = innerHeight, a = w / h; cam.aspect = a; cam.fov = (2 * Math.atan(Math.tan((17 * Math.PI) / 180) * Math.max(1, 1.72 / a)) * 180) / Math.PI; cam.updateProjectionMatrix(); gl.setPixelRatio(pr); gl.setSize(w, h); comp.setPixelRatio(pr); comp.setSize(w, h);
  const px = (h * pr) / (2 * Math.tan((cam.fov * Math.PI) / 360)) * 2; qui.particulas.uniforms.uPx.value = px; est.u.uPx.value = px;
}
medir(); addEventListener('resize', medir);

// Dedo: bisturi de luz, chispas y guia
const plano = (w, h, frag, u = {}) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, uniforms: { uT: comun.uT, uV: { value: 0 }, ...u }, vertexShader: 'varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: `varying vec2 vU; uniform float uT,uV,uA; void main(){ ${frag} }` })); m.renderOrder = 30; m.visible = false; esc.add(m); return m; };
const bist = plano(0.92, 0.17, 'float x=vU.x,y=abs(vU.y-.5)*2.; float an=.30*smoothstep(1.,.80,x)*smoothstep(.02,.30,x)*(x>.62?1.:.62); float hoja=smoothstep(an,an*.45,y); float al=exp(-y*y*9.)*smoothstep(0.,.5,x)*smoothstep(1.,.9,x)*.45; float pu=exp(-pow(length(vec2((x-.985)*5.4,vU.y-.5))*7.,2.))*2.6; vec3 c=mix(vec3(1.,.70,.30),vec3(1.,.93,.78),hoja)*(hoja*1.25+al)+vec3(1.,.80,.45)*pu; c=mix(c,vec3(1.,.2,.1)*(hoja+al+pu),uA); gl_FragColor=vec4(c*uV,1.);', { uA: { value: 0 } });
bist.geometry.translate(-0.445, 0, 0); bist.rotation.z = 0.62;
const guia = plano(0.42, 0.42, 'float d=length(vU-.5)*2.; float f=fract(uT*.8); float a=smoothstep(.05,0.,abs(d-.30))*.9+smoothstep(.04,0.,abs(d-.30-f*.6))*(1.-f)*.7+exp(-d*d*30.)*.9; gl_FragColor=vec4(vec3(1.,.95,.85)*a*uV,1.);');
const NC = 220, cp = new Float32Array(NC * 3), cv = Array.from({ length: NC }, () => new THREE.Vector3()), ca = new Float32Array(NC); let ci = 0; const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.BufferAttribute(cp, 3)); cg.setAttribute('aA', new THREE.BufferAttribute(ca, 1));
const chis = new THREE.Points(cg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, uniforms: { uPx: est.u.uPx }, vertexShader: 'attribute float aA; varying float vA; uniform float uPx; void main(){ vA=aA; vec4 mv=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mv; gl_PointSize=uPx*.018*(.4+aA)/-mv.z; }', fragmentShader: 'varying float vA; void main(){ float d=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(vec3(1.,.68,.28)*exp(-d*d*5.)*vA*1.5,1.); }' })); chis.frustumCulled = false; chis.renderOrder = 31; esc.add(chis);
const chispa = (p, n) => { for (let k = 0; k < n; k++) { cp.set([p.x, p.y, p.z], ci * 3); cv[ci].set((Math.random() - 0.5) * 0.8, Math.random() * 0.7 - 0.1, (Math.random() - 0.3) * 0.5); ca[ci] = 1; ci = (ci + 1) % NC; } };

// Trayectorias que sigue el dedo
const muestras = (c, n) => Array.from({ length: n + 1 }, (_, i) => { const p = c.getPointAt(i / n); return { x: p.x, y: p.y, s: i / n }; });
const costura = []; TRAZOS.cerrar.curves.forEach((c, i) => { for (let k = 0; k < 16; k++) { const p = c.getPoint(k / 16); costura.push({ x: p.x, y: p.y, s: (i + k / 16) / 6 }); } }); { const p = TRAZOS.cerrar.curves[5].getPoint(1); costura.push({ x: p.x, y: p.y, s: 1 }); }
const T = { abrir: new Trazo(muestras(TRAZOS.abrir, 60), 0.12), operar: new Trazo(muestras(TRAZOS.operar, 120), 0.1, { cerrada: true }), cerrar: new Trazo(costura, 0.1, { nodos: 6, tolAviso: 0.24 }) };
est.gAbrir.material.uniforms.uM.value = T.abrir.tex; est.gOperar.material.uniforms.uM.value = T.operar.tex;

const CAM = { inicio: [-2.6, 2.4, 9.6, -2.3, 1.7, 0], portada: [-6.9, 1.75, 8.7, -7.0, 1.28, 2.4], camino: [-0.2, 2.85, 10.4, -0.05, 1.78, 0], cirugia: [0.2, 2.45, 6.7, 0.24, 1.98, -1.5], mensaje: [-0.35, 2.5, 7.5, -0.42, 1.95, -1.5], luz: [0.9, 2.8, 10.1, 0.95, 1.8, 0], salida: [2.5, 2.3, 7.9, 2.95, 1.85, 0] };
const CIENCIA = ['La cirugía es un componente fundamental del tratamiento con intención curativa del cáncer gástrico resecable.¹', 'El objetivo de la cirugía con intención curativa es lograr la resección completa del tumor, con márgenes libres de enfermedad y la extirpación de los ganglios linfáticos regionales.¹'];
const ORDEN = ['portada', 'camino', 'aparece', 'abrir', 'operar', 'retira', 'cerrar', 'onda', 'luz', 'salida', 'fin'];
const E = { fase: 'portada', t: 0, total: 0, k: 0, uP: 0.12, uS: 0.02, pasos: 0, noche: 0, oro: 0, luz: 1, avance: 0, listos: 0, aviso: 0, tAviso: 0, quieto: 0, marca: 0, tiempos: {} };
const pos = new THREE.Vector3(...CAM.portada.slice(0, 3)), mira = new THREE.Vector3(...CAM.portada.slice(3)), tmp = new THREE.Vector3(), ray = new THREE.Raycaster(), pl = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), dedoW = new THREE.Vector3(), par = new THREE.Vector2();
const decir = (t) => { if ($('ins').dataset.t !== t) { $('ins').dataset.t = t; $('ins').style.opacity = 0; setTimeout(() => { $('ins').textContent = $('ins').dataset.t; $('ins').style.opacity = 1; }, 260); } };
const ciencia = (i) => { if (i >= 0) $('ciencia').firstElementChild.textContent = CIENCIA[i]; $('ciencia').classList.toggle('ver', i >= 0); };
const u = est.u;

/** Deja la escena tal como debe estar al comenzar una fase (sirve para reiniciar y para saltar). */
function fijar(f) {
  const n = ORDEN.indexOf(f), d = (x) => n >= ORDEN.indexOf(x); Object.values(T).forEach((t) => t.reiniciar());
  E.k = d('aparece') ? 1 : 0; E.uP = d('aparece') ? 1 : 0.12; E.uS = 0.02; E.avance = d('aparece') ? 1 : 0; E.listos = d('aparece') ? 8 : 0; E.noche = d('aparece') ? 1 : 0; E.oro = d('salida') ? 1 : 0; E.luz = !d('aparece') ? 0.85 : d('onda') && !d('luz') ? 0.3 : d('luz') ? 0.5 : 0.3; E.pasos = 0; E.marca = 0; E.aviso = 0;
  comun.uSala.value = d('aparece') ? 9 : -5; comun.uOff.value = d('salida') ? -9 : 12; comun.uSalida.value = d('salida') ? 1 : 0.3; comun.uOro.value = E.oro; comun.uBorde.value = d('abrir') && !d('luz') ? 1 : 0;
  alp.uDis.value = d('abrir') && !d('salida') ? 1 : 0; u.uForma.value = d('abrir') ? 1 : 0; u.uVen.value.set(d('operar') && !d('onda') ? ZONA.rx : 0, d('operar') && !d('onda') ? ZONA.ry : 0); u.uCorte.value = d('cerrar') ? 1 : 0; u.uOnda.value = -2; u.uDorado.value = d('luz') ? 1 : 0; u.uFin.value = d('salida') ? 1 : 0; u.uAviso.value = 0;
  est.separar(0, d('cerrar') ? 2 : 0); est.uTu.uLuz.value = 0; est.sutura(0, T.cerrar, 1); est.gAbrir.material.uniforms.uVer.value = est.gOperar.material.uniforms.uVer.value = 0; vida.u.uVer.value = d('salida') ? 0 : 1; oroL.u.uHasta.value = d('salida') ? 1.05 : 0; Object.assign(son.e, { latido: d('aparece') && !d('luz') ? 1 : 0, bpm: 66, viento: d('salida') ? 0.4 : 0.6, cueva: d('aparece') ? 1 : 0, calido: d('salida') ? 1 : 0 });
}
function ir(f, saltar = false) {
  if (saltar) fijar(f); E.tiempos[E.fase] = E.t; E.fase = f; E.t = 0; E.quieto = 0; ent.metros = 0; ent.rastro.length = 0;
  if (f === 'camino' || f === 'portada') { E.total = 0; E.tiempos = {}; }
  decir({ camino: 'Camina junto al paciente', abrir: 'Desliza el dedo por la línea punteada', operar: 'Desliza el dedo por el contorno iluminado', cerrar: 'Une los puntos luminosos' }[f] || '');
  ciencia({ aparece: 0, onda: 1 }[f] ?? -1); $('portada').classList.toggle('fuera', f !== 'portada'); $('emo').classList.toggle('ver', f === 'salida' || f === 'fin'); $('fin').classList.toggle('ver', f === 'fin'); $('medico').style.opacity = f === 'camino' ? 1 : 0; $('tit').style.visibility = f === 'portada' ? 'hidden' : 'visible';
  if (f === 'aparece') est.nacerDe(alp.raiz); if (f === 'retira') { son.corte(); } if (f === 'onda') { T.cerrar.llenar(); son.onda(); }
  $('ayuda').textContent = { camino: 'Con el mouse: muévelo de un lado a otro.', abrir: 'Con el mouse: pasa la punta de la aguja sobre la línea. No hace falta hacer clic.', operar: 'Con el mouse: da toda la vuelta con la punta de la aguja.', cerrar: 'Con el mouse: lleva la punta de la aguja de un punto al siguiente.' }[f] || '';
}

/** Gesto con el dedo: devuelve cuanto se avanzo (0 a 1). */
function gesto(t, dt) {
  const antes = t.p, estabaFuera = t.fuera; let L = null; pl.constant = -(est.g.position.z + est.Z * est.g.scale.z);
  const pts = ent.rastro.length ? ent.rastro.splice(0) : [par.set(ent.x, ent.y)];
  for (const q of pts) { ray.setFromCamera(tmp.set(q.x * 2 - 1, 1 - q.y * 2, 0.5), cam); if (!ray.ray.intersectPlane(pl, dedoW)) continue; L = est.g.worldToLocal(tmp.copy(dedoW)); t.tocar(L.x, L.y, ent.abajo || ent.raton); }
  if (t.fuera && (!estabaFuera || (ent.abajo && E.t - E.tAviso > 1.1))) { son.aviso(); navigator.vibrate?.(60); E.tAviso = E.t; E.aviso = 1; decir('Vuelve a la línea y continúa'); $('ins').classList.add('aviso'); }
  if (!t.fuera && $('ins').classList.contains('aviso') && t.p > antes) { $('ins').classList.remove('aviso'); decir({ abrir: 'Desliza el dedo por la línea punteada', operar: 'Desliza el dedo por el contorno iluminado', cerrar: 'Une los puntos luminosos' }[E.fase]); }
  if (t.p > antes) { E.quieto = 0; chispa(dedoW, 2); if (E.fase !== 'cerrar' && Math.floor(t.p * 24) > Math.floor(antes * 24)) son.trazo(t.p); } else E.quieto += dt;
  // Mano guia si nadie toca
  const v = E.t > 0.6 && (t.p === 0 || E.quieto > 1.5), s = (E.t * 0.42) % 1.35, q = t.punto(t.falta() + Math.min(1, s) * 0.3); guia.material.uniforms.uV.value = acercar(guia.material.uniforms.uV.value, v ? 0.95 * suave(0, 0.15, s) * suave(1.35, 1.1, s) : 0, 12, dt); guia.position.copy(est.g.localToWorld(tmp.set(q.x, q.y, est.Z + 0.02)));
  return t.p;
}

const FASES = {
  portada() { E.k = 0; },
  camino(dt) {
    E.k = Math.min(1, E.k + Math.min(ent.metros / 6.6, dt / 4.2)); ent.metros = Math.max(0, ent.metros - dt * 1.6 - 0.0); if (ent.metros > 0.9) ent.metros = 0.9;
    const k = E.k; E.noche = suave(0.12, 0.95, k); comun.uSala.value = lerp(-4.6, 6.2, suave(0.16, 1, k)); son.e.latido = suave(0.45, 0.95, k); son.e.viento = 0.6 * (1 - suave(0.25, 1, k)); son.e.cueva = suave(0.3, 1, k); comun.uBorde.value = suave(0.7, 1, k) * 0.7;
    if (k >= 1 && E.avance > 0.995) ir('aparece'); E.meta = suave(0.2, 0.96, k);
  },
  aparece(dt) { const t = E.t; son.e.bpm = 82; alp.uDis.value = suave(0.25, 1.7, t); u.uForma.value = suave(0.3, 3.3, t) * 1; E.luz = lerp(0.85, 0.3, suave(0.4, 2.4, t)); comun.uBorde.value = lerp(0.7, 1, suave(0, 2, t)); vida.u.uVer.value = 1 - suave(1, 2.6, t) * 0.75; if (t > 5.2) ir('abrir'); },
  abrir(dt) { const p = gesto(T.abrir, dt); est.gAbrir.material.uniforms.uVer.value = suave(0, 0.6, E.t); est.gAbrir.material.uniforms.uCab.value = T.abrir.cabeza; u.uVen.value.set(0.045 * suave(0, 0.2, p), ZONA.ry * 1.05 * p * suave(0, 0.3, p)); if (p >= 1) { son.logro(); ir('operar'); } },
  operar(dt) {
    const a = suave(0, 1.0, E.t); est.gAbrir.material.uniforms.uVer.value = 1 - suave(0, 0.5, E.t); u.uVen.value.set(lerp(0.045, ZONA.rx, a), ZONA.ry); est.gOperar.material.uniforms.uVer.value = suave(0.6, 1.2, E.t); if (E.t < 0.7) { ent.rastro.length = 0; return; }
    const p = gesto(T.operar, dt); est.gOperar.material.uniforms.uCab.value = T.operar.cabeza; est.uTu.uLuz.value = p * 0.8; if (p >= 1) ir('retira');
  },
  retira() { const t = E.t; est.separar(suave(0.1, 1.5, t), suave(1.0, 2.25, t) * 1.05); u.uCorte.value = suave(0, 0.6, t); est.gOperar.material.uniforms.uVer.value = 1 - suave(0.7, 1.7, t); if (t > 0.05 && E.marca < 1) { E.marca = 1; TRAZOS.operar.getSpacedPoints(26).forEach((p) => chispa(est.g.localToWorld(p.clone()), 3)); } if (t > 2.3) { est.separar(1, 2); ir('cerrar'); E.marca = 0; } },
  cerrar(dt) { const p = gesto(T.cerrar, dt), n = [0, 1, 2, 3, 4, 5, 6].filter((i) => T.cerrar.hecho(i / 6)).length; if (n > E.marca) { son.punto(n - 1); E.marca = n; chispa(dedoW, 10); } est.sutura(suave(0, 0.6, E.t), T.cerrar, 1); u.uVen.value.set(ZONA.rx * (1 - p * 0.72), ZONA.ry * (1 - p * 0.06)); son.e.bpm = lerp(82, 64, p); if (p >= 1) ir('onda'); },
  onda() { const t = E.t, c = suave(0, 0.8, t); est.sutura(1 - suave(1.6, 2.8, t), T.cerrar, lerp(1, 0.3, c)); u.uVen.value.set(ZONA.rx * 0.28 * (1 - c), ZONA.ry * 0.94 * (1 - suave(0.3, 1, t))); if (t > 1) u.uVen.value.set(0, 0); u.uCorte.value = 1; u.uOnda.value = lerp(-1.3, 1.9, suave(0.5, 3.1, t)); u.uDorado.value = suave(2.2, 4.2, t); E.luz = lerp(0.3, 0.5, suave(0.5, 3, t)); son.e.calido = suave(1, 5, t) * 0.4; if (t > 5) ir('luz'); },
  luz(dt) {
    const t = E.t; u.uFin.value = clamp(t / 3.4); comun.uOff.value = lerp(5.4, -9, clamp((t - 0.2) / 5.2)); E.oro = suave(0.8, 5, t); comun.uOro.value = E.oro; comun.uSalida.value = lerp(0.3, 1, suave(0.6, 4.6, t)); comun.uBorde.value = 1 - suave(0.4, 2.2, t); oroL.u.uHasta.value = suave(1.2, 5, t) * 1.05; vida.u.uVer.value = 0;
    son.e.latido = 1 - suave(0.5, 3, t); son.e.calido = lerp(0.4, 1, suave(0, 4, t)); son.e.viento = 0.4 * suave(2, 6, t); son.e.cueva = 1 - suave(1, 5, t); alp.uDis.value = 1 - suave(2.7, 4.3, t); alp.uFilo.value.copy(ORO); if (t > 4) E.uS += (dt * 1.05 * suave(4, 4.8, t)) / LS; if (t > 5.6) ir('salida');
  },
  salida(dt) { E.uS = Math.min(0.41, E.uS + (dt * 1.05 * suave(0.415, 0.35, E.uS)) / LS); if (E.t > 9) ir('fin'); },
  fin(dt) { E.uS = Math.min(0.41, E.uS + (dt * 1.05 * suave(0.415, 0.35, E.uS)) / LS); if (E.t > 25) ir('portada', true); },
};
const LS = SALIDA.getLength(), LE = ENTRADA.getLength(), VISTA = { portada: 'portada', camino: 'camino', aparece: 'mensaje', abrir: 'cirugia', operar: 'cirugia', retira: 'cirugia', cerrar: 'cirugia', onda: 'mensaje', luz: 'luz', salida: 'salida', fin: 'salida' };

let previo = 0, reloj = 0, cuadros = 0, suma = 0, fps = 60, buenos = 0, prueba = null, tope = false;
function cuadro(ms) {
  const real = Math.min(0.25, (ms - previo) / 1000) || 0.016; previo = ms; const dt = Math.min(0.05, real); reloj += dt; E.t += dt; if (E.fase !== 'portada' && E.fase !== 'fin') E.total += dt; comun.uT.value = reloj;
  FASES[E.fase](dt);
  // Paciente
  const enSalida = ORDEN.indexOf(E.fase) >= 8, antesX = E.uP; let av = 0; if (!enSalida) { E.uP = acercar(E.uP, lerp(0.12, 1, E.k), 9, dt); av = Math.max(0, E.uP - antesX) * LE; } else { av = Math.max(0, E.uS - (E.uSp ?? E.uS)) * LS; } E.uSp = E.uS;
  const cu = enSalida ? SALIDA : ENTRADA, up = enSalida ? E.uS : E.uP; cu.getPointAt(up, alp.raiz.position); cu.getTangentAt(up, tmp); alp.raiz.rotation.y = Math.atan2(tmp.x, tmp.z); const pa = alp.andar(av, dt, reloj); if (pa !== E.pasos) { E.pasos = pa; if (av > 0.001) son.paso(); }
  alp.raiz.visible = alp.uDis.value < 0.99; luzPac.position.copy(alp.raiz.position).add(tmp.set(0.35, 0.35, 0.55)); luzPac.intensity = (enSalida ? 1.1 : 2.4) * (1 - alp.uDis.value); bloom.strength = lerp(0.32, 0.2, E.oro); vida.u.uHasta.value = E.uP;
  // Quirofano: los aparatos se encienden uno a uno
  if (E.fase === 'camino') E.avance = Math.min(E.k >= 1 ? 1 : E.meta, E.avance + dt * 0.36); const lat = son.actualizar(reloj); const li = qui.actualizar({ avance: E.avance, t: reloj, dt, bpm: son.e.bpm, luz: E.luz }); if (li > E.listos && E.fase === 'camino') son.aparato(li - 1); E.listos = li; mundo.actualizar(E, cam.position.x);
  // Estomago
  u.uLatido.value = lat; est.g.scale.setScalar(1.14 * (1 + lat * 0.014)); est.g.rotation.y = E.fase === 'aparece' ? Math.sin(Math.max(0, 5.2 - E.t) * 0.9) * 0.4 * suave(5.2, 3.4, E.t) + 0 : E.fase === 'onda' ? Math.sin(E.t * 0.9) * 0.16 * suave(1.2, 2.4, E.t) : acercar(est.g.rotation.y, 0, 5, dt); est.g.position.y = 2.02 + (['onda', 'aparece'].includes(E.fase) ? Math.sin(reloj * 1.1) * 0.012 : 0); est.g.visible = u.uForma.value > 0.001 && u.uFin.value < 1;
  E.aviso = Math.max(0, E.aviso - dt * 1.6); u.uAviso.value = E.aviso;
  // Dedo
  const op = ['abrir', 'operar', 'cerrar'].includes(E.fase); bist.material.uniforms.uV.value = acercar(bist.material.uniforms.uV.value, op ? (ent.abajo || ent.raton ? 1 : 0.55) : 0, 10, dt); bist.material.uniforms.uA.value = E.aviso; bist.visible = bist.material.uniforms.uV.value > 0.02; if (op) bist.position.copy(dedoW).setZ(dedoW.z + 0.03); if (!op) guia.material.uniforms.uV.value = acercar(guia.material.uniforms.uV.value, 0, 10, dt); guia.visible = guia.material.uniforms.uV.value > 0.02; gl.domElement.style.cursor = op || E.fase === 'camino' ? 'none' : 'default';
  for (let k = 0; k < NC; k++) if (ca[k] > 0) { ca[k] = Math.max(0, ca[k] - dt * 1.5); cv[k].y -= dt * 0.7; cp[k * 3] += cv[k].x * dt; cp[k * 3 + 1] += cv[k].y * dt; cp[k * 3 + 2] += cv[k].z * dt; } cg.attributes.position.needsUpdate = cg.attributes.aA.needsUpdate = true;
  // Camara, con profundidad segun donde esta el medico
  const c = [...CAM[VISTA[E.fase]]]; if (E.fase === 'camino') { const q = suave(0.05, 0.9, E.k); for (let i = 0; i < 6; i++) c[i] = lerp(CAM.inicio[i], CAM.camino[i], q); } const ra = { luz: 0.9, salida: 0.75, aparece: 1.3 }[E.fase] || 2.2; par.x = acercar(par.x, (ent.x - 0.5) * (op ? 0.12 : 0.55), 3, dt); par.y = acercar(par.y, (0.5 - ent.y) * (op ? 0.05 : 0.18), 3, dt);
  E.cx ??= [...CAM.portada]; for (let i = 0; i < 6; i++) E.cx[i] = acercar(E.cx[i], c[i], ra, dt); pos.set(E.cx[0] + par.x, E.cx[1] + par.y, E.cx[2]); mira.set(E.cx[3], E.cx[4], E.cx[5]); cam.position.copy(pos); cam.lookAt(mira); $('medico').style.transform = `translateX(${ent.x * innerWidth}px)`;
  gl.shadowMap.autoUpdate = false; if (['camino', 'luz'].includes(E.fase) || E.t < 0.3) gl.shadowMap.needsUpdate = true;
  comp.render(dt);
  // Si nadie participa, vuelve a la portada
  if (['camino', 'abrir', 'operar', 'cerrar'].includes(E.fase) && performance.now() - ent.ultima > 60000) ir('portada', true);
  cuadros++; suma += real; if (cuadros >= 45) { fps = cuadros / suma; cuadros = suma = 0; if (document.visibilityState === 'visible') { if (prueba && fps < prueba.fps * 1.1) { pr = prueba.pr; tope = true; prueba = null; medir(); } else if (fps < 42 && pr > 0.72 && !tope) { prueba = { fps, pr }; pr = Math.max(0.7, pr * 0.8); buenos = -99; medir(); } else if (fps > 58 && ++buenos > 6 && pr < Math.min(devicePixelRatio, 1.5)) { pr = Math.min(1.5, devicePixelRatio, pr * 1.12); buenos = 0; medir(); } } if ($('diag').style.display === 'block') $('diag').textContent = `fase      ${E.fase}\ntiempo    ${E.total.toFixed(1)} s\ncuadros   ${fps.toFixed(0)} por segundo\ndetalle   ${pr.toFixed(2)}`; }
}
fijar('portada'); ir('portada'); E.meta = 0; gl.compile(esc, cam); gl.setAnimationLoop(cuadro);

$('empezar').onclick = () => { son.iniciar(); ir('camino', true); }; $('otra').onclick = $('brei').onclick = () => { ir('portada', true); };
$('bson').onclick = () => { son.silenciar(!son.mudo); $('bson').textContent = son.mudo ? 'Activar sonido' : 'Silenciar'; };
$('bpan').onclick = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.()); document.addEventListener('fullscreenchange', () => { $('bpan').textContent = document.fullscreenElement ? 'Salir de pantalla completa' : 'Pantalla completa'; });
let tc; addEventListener('pointermove', () => { if (['abrir', 'operar', 'cerrar'].includes(E.fase) && ent.y > 0.16) return; $('ctl').classList.add('ver'); clearTimeout(tc); tc = setTimeout(() => $('ctl').classList.remove('ver'), 2200); });
addEventListener('keydown', (e) => { const k = e.key.toLowerCase(), n = { 1: 'camino', 2: 'aparece', 3: 'operar', 4: 'cerrar', 5: 'luz', 6: 'salida' }[k]; if (n) ir(n, true); if (k === 'd') $('diag').style.display = $('diag').style.display === 'block' ? 'none' : 'block'; if (k === 'm') $('bson').click(); if (k === 'f') $('bpan').click(); if (k === 'r') $('brei').click(); });
window.estacion = { son, comp, gl, esc, cam, bloom, ir: (f) => ir(f, true), E, T, pantalla: (f, s) => { const q = T[f].punto(s), v = est.g.localToWorld(new THREE.Vector3(q.x, q.y, est.Z)).project(cam); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; }, get fps() { return fps; }, get detalle() { return pr; } };
