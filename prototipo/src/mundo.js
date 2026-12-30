import * as THREE from 'three';
import { ruido, crestas, suave, lerp, clamp } from './util.js';
import { roca, comun, GLSL_RUIDO } from './fx.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
/** Recorrido del alpinista: entrada a la cueva y salida hacia la luz. */
export const ENTRADA = new THREE.CatmullRomCurve3([V(-6.6, -0.5, 2.5), V(-5.2, -0.32, 2.35), V(-3.9, -0.12, 1.95), V(-2.75, 0, 1.2), V(-1.75, 0.02, 0.3), V(-1.05, 0.02, -0.45)]);
export const SALIDA = new THREE.CatmullRomCurve3([V(0.9, 0.02, -0.2), V(1.9, 0.02, 0.75), V(2.9, 0.1, 1.45), V(3.75, 0.3, 1.45), V(4.35, 0.5, 0.75), V(4.66, 0.62, -0.5), V(5.1, 0.55, -2.6)]);
export const EXIT = { x: 4.62, y: 1.62, rx: 1.32, ry: 1.12 };

const CENTRO = { x: 0.15, y: 2.15 };
const radio = (th) => { // contorno irregular de la boca de la cueva
  const c = Math.cos(th), s = Math.sin(th);
  let r = 1 / Math.pow(Math.pow(Math.abs(c) / 3.02, 2.5) + Math.pow(Math.abs(s) / (s > 0 ? 2.75 : 2.46), 2.5), 1 / 2.5);
  r *= 1 - 0.17 * Math.exp(-(((th - 2.45) / 0.55) ** 2));
  return r * (1 + ruido(c * 2.1 + 9, s * 2.1, 3) * 0.1 + ruido(c * 6 + 4, s * 6, 8) * 0.045 + ruido(c * 17, s * 17, 5) * 0.016);
};
const silueta = (x) => (x < -3.2 ? lerp(3.7, -0.1, suave(-3.2, -7.2, x)) : lerp(3.7, 7.4, suave(-3.2, -0.6, x))) + (crestas(x * 0.8, 4, 0, 5) - 0.55) * 1.0 + ruido(x * 5, 1) * 0.07;
const boca = (x, y) => { const dx = x - CENTRO.x, dy = y - CENTRO.y, r = Math.hypot(dx, dy); return r - radio(Math.atan2(dy, dx)); };

const puntosSuelo = [...ENTRADA.getSpacedPoints(60), ...new THREE.LineCurve3(V(-1.05, 0.02, -0.45), V(0.9, 0.02, -0.2)).getSpacedPoints(12), ...SALIDA.getSpacedPoints(60)];
function suelo(x, z) {
  let d = 1e9, y = 0; for (const p of puntosSuelo) { const q = (p.x - x) ** 2 + (p.z - z) ** 2; if (q < d) { d = q; y = p.y; } }
  d = Math.sqrt(d);
  const lomo = (crestas(x * 0.62 + 5, z * 0.62, 2, 5) - 0.5) * suave(0.2, 1.3, d) * 0.95;
  let h = y - 0.03 + lomo - d * 0.13 - Math.max(0, z - 2.7) * 0.42 + ruido(x * 5, z * 5) * 0.02;
  if (Math.abs(x) < 3.4) h = lerp(h, Math.min(h, -0.05 - Math.max(0, z - 0.7) * 0.16), suave(3.4, 2.5, Math.abs(x - 0.1)));
  if (Math.abs(x) < 3.6) h += 0.2 * Math.exp(-(((z - 0.78) / 0.2) ** 2)) * (0.35 + crestas(x * 1.5, z * 1.5, 3, 4)) * suave(0.2, 0.7, d);
  if (z < 0.1 && x < 3.5) h = Math.min(h, -0.4);
  return h;
}

function frente() {
  const nx = 330, ny = 150, g = new THREE.PlaneGeometry(28, 13, nx, ny); g.translate(0, 2.8, 0);
  const p = g.attributes.position, f = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), d = boca(x, y), ds2 = ((x - EXIT.x) / EXIT.rx) ** 2 + ((y - EXIT.y) / EXIT.ry) ** 2;
    const cr = crestas(x * 0.42 + 3, y * 0.42 - x * 0.12, 1.5, 6), fuera = Math.max(d, 0);
    let z = 0.55 + cr * 1.25 + ruido(x * 0.3, y * 0.3, 7) * 0.35;
    z *= 1 - Math.exp(-fuera * 1.9); z += Math.exp(-fuera * 6) * (cr - 0.5) * 0.35;
    z -= 2.5 * Math.exp(-ds2 * 1.05) * (0.85 + cr * 0.3);
    z += suave(-2.4, -7, x) * -0.4;
    p.setZ(i, z);
    f[i * 2] = d; f[i * 2 + 1] = x > 0 ? 5 : silueta(x) - y;
  }
  g.setAttribute('aF', new THREE.BufferAttribute(f, 2)); g.computeVertexNormals();
  return new THREE.Mesh(g, roca({ nieve: 1, frente: true, color: 0x5d6c8c }));
}

function interior() {
  const nt = 220, ns = 60, pos = [], ind = [];
  for (let j = 0; j <= ns; j++) for (let i = 0; i <= nt; i++) {
    const th = (i / nt) * Math.PI * 2, s = j / ns, z = 0.12 - 6.6 * s;
    const ab = 1 + 0.3 * suave(0, 0.22, s), cierre = Math.sqrt(Math.max(0, 1 - Math.pow(clamp((s - 0.62) / 0.38), 2)));
    const r = radio(th) * ab * cierre * (1 + (crestas(Math.cos(th) * 1.7, Math.sin(th) * 1.7, z * 0.7, 5) - 0.5) * 0.24 * suave(0, 0.12, s));
    let x = CENTRO.x + Math.cos(th) * r, y = CENTRO.y + Math.sin(th) * r; const piso = -0.05 + ruido(x * 2, z * 2) * 0.035;
    if (y < piso) y = piso; if (x < -0.5) y = Math.min(y, silueta(x) - 0.3); if (x > 3.35 && s > 0.02) x = 3.35 + (x - 3.35) * 0.35;
    pos.push(x, y, z);
  }
  for (let j = 0; j < ns; j++) for (let i = 0; i < nt; i++) { const a = i + j * (nt + 1), b = a + 1, c = a + nt + 1, d = c + 1; ind.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ind); g.computeVertexNormals();
  return new THREE.Mesh(g, roca({ color: 0x4c5b80, relieve: 1.1 }));
}

function terreno() {
  const g = new THREE.PlaneGeometry(28, 12, 300, 130); g.rotateX(-Math.PI / 2); g.translate(0, 0, 2.3);
  const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, suelo(p.getX(i), p.getZ(i)));
  g.computeVertexNormals(); const m = new THREE.Mesh(g, roca({ nieve: 1, color: 0x5a6888 })); m.receiveShadow = true; return m;
}

/** Cordillera lejana del lado izquierdo (atardecer azul). */
function cordillera(z, alto, base, semilla, color, x0 = -38) {
  const g = new THREE.PlaneGeometry(76, 26, 260, 90); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getZ(i), borde = 1 - Math.pow(Math.abs(y) / 13, 1.5); p.setY(i, (crestas(x * 0.085 + semilla, y * 0.085, semilla, 7) * alto) * Math.max(0, borde) * suave(38, 26, Math.abs(x))); }
  g.translate(x0, base, z); g.computeVertexNormals();
  return new THREE.Mesh(g, roca({ nieve: 1.1, color, escala: 0.42, relieve: 0.8, lejos: true }));
}

/** La cara dorada del Matterhorn, detras de la salida. */
function matterhorn() {
  const cx = 13.0, cz = -31, g = new THREE.PlaneGeometry(27, 20, 330, 240); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position, caras = [[0.95, 0.32, 1.0], [-0.55, 0.84, 0.98], [-0.9, -0.42, 1.12], [0.35, -0.94, 1.0]];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), wx = x + ruido(x * 0.7, z * 0.7, 2) * 0.35, wz = z + ruido(x * 0.7, z * 0.7, 9) * 0.35; let m = 0;
    for (const [a, b, s] of caras) m = Math.max(m, (wx * a + wz * b) * s);
    const r = Math.hypot(x, z); let h = 8.1 * Math.pow(Math.max(0, 1 - m / 6.4), 1.5) + 0.75 * suave(1.5, 0, m) * (1 - m * 0.4);
    h += (crestas(x * 0.5 + 2, z * 0.5, 4, 6) - 0.55) * 1.15 * suave(0.1, 2.2, r) + (crestas(x * 1.6, z * 1.6, 8, 4) - 0.5) * 0.22 * suave(0, 0.8, r);
    h += crestas(x * 0.16 + 11, z * 0.16, 6, 6) * 2.4 * suave(4, 8, r); p.setY(i, h);
  }
  g.translate(cx, -6.1, cz); g.computeVertexNormals();
  return new THREE.Mesh(g, roca({ nieve: 1, color: 0x7a6557, escala: 0.85, relieve: 0.62, lejos: true, sol: true }));
}

function cielo() {
  const mat = new THREE.ShaderMaterial({
    depthWrite: false, uniforms: { uT: comun.uT, uOro: comun.uOro, uNoche: { value: 0 }, uLado: { value: 1 } },
    vertexShader: 'varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: /* glsl */ `varying vec3 vP; uniform float uT,uOro,uNoche,uLado; ${GLSL_RUIDO}
      void main(){ vec3 d=normalize(vP); float y=d.y, h=y+.02;
        vec3 az=mix(vec3(.20,.17,.46),vec3(.018,.055,.26),smoothstep(-.02,.34,h)); az=mix(vec3(.86,.36,.38),az,smoothstep(-.10,.14,h+.03*vn(d*6.)));
        float nb=fbm(vec3(d.x*4.+uT*.004,d.y*17.,2.)); az+=vec3(.75,.3,.42)*smoothstep(.55,.78,nb)*smoothstep(.36,.02,abs(h-.09))*.5;
        vec3 ce=d*150.,st=floor(ce); float e=step(.985,h31(st))*smoothstep(.16,.03,length(fract(ce)-.5))*smoothstep(.06,.3,h); az+=e*(.6+.4*sin(uT*2.+h31(st+3.)*40.))*vec3(.7,.8,1.);
        az*=1.-uNoche*.72;
        vec3 sol=normalize(vec3(34.5,-.9,-79.)); float a=max(0.,dot(d,sol));
        vec3 or=mix(vec3(1.,.40,.10),vec3(.30,.36,.66),smoothstep(-.09,.15,h)); or=mix(or,vec3(1.,.78,.42),smoothstep(.55,.8,fbm(vec3(d.x*7.-uT*.006,d.y*26.,7.)))*.55);
        or+=vec3(1.,.66,.28)*(pow(a,3200.)*7.+pow(a,420.)*.8+pow(a,50.)*.22); or*=.40+.14*uOro;
        gl_FragColor=vec4(mix(az,or,smoothstep(-.03,.05,d.x)*uLado),1.); }`,
    side: THREE.BackSide,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(90, 48, 32), mat); m.renderOrder = -10; m.frustumCulled = false; return m;
}

/** Mar de nubes a los pies de las montanas. */
function nubes(x, y, z, ancho, alto, color, u) {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uT: comun.uT, uC: { value: new THREE.Color(color) }, uK: u, uS: { value: x } },
    vertexShader: 'varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec2 vU; uniform float uT,uK,uS; uniform vec3 uC; ${GLSL_RUIDO}
      void main(){ float n=fbm(vec3(vU.x*9.+uT*.02+uS,vU.y*4.5,uT*.015)); float a=smoothstep(.32,.72,n+(.55-vU.y)*.75)*smoothstep(0.,.12,vU.x)*smoothstep(1.,.88,vU.x)*smoothstep(1.,.6,vU.y);
        gl_FragColor=vec4(uC*(.55+n*.9)*uK,a*.92); }`,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(ancho, alto), mat); m.position.set(x, y, z); return m;
}

export function crearMundo(escena) {
  const g = new THREE.Group(), kAz = { value: 1 }, kOr = { value: 1 };
  const cie = cielo(), relleno = cordillera(-46, 13, -4.5, 9, 0x5a6a92, 22);
  relleno.renderOrder = 6; g.add(relleno); const capas = [frente(), terreno(), interior(), matterhorn(), cordillera(-27, 9.5, -6.2, 21, 0x46567e), cordillera(-46, 15, -4.5, 3, 0x5a6a92)];
  capas.forEach((m, i) => { m.renderOrder = [0, 1, 4, 5, 5, 6][i]; }); cie.renderOrder = 7; g.add(cie, ...capas); // de cerca a lejos: no se pinta lo tapado
  g.add(nubes(-24, -1.4, -24, 46, 7, 0x3a56a8, kAz), nubes(-16, -3.0, -14, 30, 5, 0x24408c, kAz), nubes(12, -4.9, -25, 30, 5.2, 0xffb476, kOr), nubes(8, -3.6, -15, 20, 3.2, 0xd98a5e, kOr));
  escena.add(g);
  const cieloLuz = new THREE.HemisphereLight(0x7d95dc, 0x141a34, 0.85), luna = new THREE.DirectionalLight(0xa9bbff, 2.1); luna.position.set(-7, 6.5, 7);
  const rosa = new THREE.DirectionalLight(0xff8a7a, 0.55); rosa.position.set(-12, 1.6, -4);
    const boq = new THREE.PointLight(0xffa552, 5, 9, 1.7); boq.position.set(4.35, 1.75, 0.35);
  const raso = new THREE.PointLight(0xffb060, 0, 14, 1.5); raso.position.set(3.7, 2.2, 1.9);
  escena.add(cieloLuz, luna, rosa, boq, raso);
  return {
    actualizar({ noche, oro }, x = 0) {
      relleno.visible = x < -3.4; cie.material.uniforms.uLado.value = suave(-4.2, -3.0, x);
      cie.material.uniforms.uNoche.value = noche; kAz.value = lerp(0.75, 0.2, noche); kOr.value = lerp(0.55, 1.25, oro);
      cieloLuz.intensity = lerp(lerp(0.85, 0.36, noche), 0.5, oro); luna.intensity = lerp(2.1, 0.62, noche); rosa.intensity = lerp(0.55, 0.12, noche);
      boq.intensity = lerp(5, 13, oro); raso.intensity = 5 * oro;
    },
  };
}
