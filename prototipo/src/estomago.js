import * as THREE from 'three';
import { superficie, capsula, unir, ruido, muestrear, azar } from './util.js';
import { comun, GLSL_RUIDO } from './fx.js';

const V2 = (x, y) => new THREE.Vector2(x, y), V3 = (x, y, z) => new THREE.Vector3(x, y, z);
export const ZONA = { x: 0.27, y: 0.09, giro: -0.3, rx: 0.32, ry: 0.45 };
const Z = 0.40; // plano donde se opera, justo delante del organo
const girar = (u, v) => { const c = Math.cos(ZONA.giro), s = Math.sin(ZONA.giro); return V3(ZONA.x + u * c - v * s, ZONA.y + u * s + v * c, Z); };

/** Trayectorias de los tres gestos. */
export const TRAZOS = {
  abrir: new THREE.CatmullRomCurve3([girar(0.05, 0.56), girar(-0.02, 0.28), girar(0.02, 0), girar(-0.02, -0.28), girar(0.03, -0.54)]),
  operar: new THREE.CatmullRomCurve3(Array.from({ length: 40 }, (_, i) => { const a = Math.PI * 1.12 - (i / 40) * Math.PI * 2, k = 1 + 0.06 * Math.sin(a * 3 + 1) + 0.035 * Math.sin(a * 5); return girar(Math.cos(a) * 0.225 * k, Math.sin(a) * 0.335 * k); }), true),
};
export const PUNTOS = Array.from({ length: 7 }, (_, k) => { const t = 1 - k / 3; return { t, lado: k % 2 ? 1 : -1, ancho: ZONA.rx * Math.sqrt(Math.max(0, 1 - t * t * 0.86)) + 0.05 }; });
const puntoSutura = (p, tension) => girar(p.lado * p.ancho * tension, p.t * 0.43);
TRAZOS.cerrar = new THREE.CurvePath(); for (let k = 0; k < 6; k++) TRAZOS.cerrar.add(new THREE.LineCurve3(puntoSutura(PUNTOS[k], 1), puntoSutura(PUNTOS[k + 1], 1)));

const VENT = /* glsl */ `uniform vec2 uVen; uniform float uCorte;
float vent(vec3 p){ vec2 d=p.xy-vec2(${ZONA.x},${ZONA.y}); float c=${Math.cos(ZONA.giro).toFixed(5)},s=${Math.sin(ZONA.giro).toFixed(5)}; vec2 q=vec2(d.x*c+d.y*s,-d.x*s+d.y*c); float a=atan(q.y,q.x); return length(q/max(uVen,vec2(.0005)))*(1.+.05*sin(a*4.+1.)+.03*sin(a*9.)); }`;

export function crearEstomago(escena) {
  const g = new THREE.Group(); g.position.set(0.32, 2.02, -1.55); g.scale.setScalar(1.14); escena.add(g);
  const sdf = (x, y, z) => {
    const q = z / 0.8; let d = capsula(x, y, q, [0.36, 0.66, 0], [0.45, 0.28, 0], 0.4, 0.45); d = unir(d, capsula(x, y, q, [0.45, 0.28, 0], [0.24, -0.26, 0], 0.45, 0.4), 0.12); d = unir(d, capsula(x, y, q, [0.24, -0.26, 0], [-0.3, -0.47, 0], 0.39, 0.26), 0.14);
    d = unir(d, capsula(x, y, q, [-0.3, -0.47, 0], [-0.72, -0.34, 0], 0.25, 0.165), 0.12); d = unir(d, capsula(x, y, q, [-0.72, -0.34, 0], [-0.99, -0.46, 0], 0.15, 0.165), 0.05); d = unir(d, capsula(x, y, q, [-0.99, -0.46, 0], [-1.06, -0.86, 0], 0.165, 0.15), 0.08);
    d = unir(d, capsula(x, y, q, [-0.3, 1.32, 0], [-0.2, 0.84, 0], 0.115, 0.12), 0.05); d = unir(d, capsula(x, y, q, [-0.2, 0.84, 0], [0.12, 0.52, 0], 0.12, 0.2), 0.16);
    d = Math.max(d, y - 1.3, -0.84 - y); return (d + ruido(x * 3, y * 3, z * 3) * 0.012) * 0.8;
  };
  const geo = superficie(sdf, [-1.35, -1.0, -0.55], [1.08, 1.45, 0.55], 0.034);
  const u = { uT: comun.uT, uVen: { value: V2(0, 0) }, uCorte: { value: 0 }, uForma: { value: 0 }, uLatido: { value: 0 }, uOnda: { value: -2 }, uDorado: { value: 0 }, uFin: { value: 0 }, uPx: { value: 1 }, uFoco: { value: 0 }, uAviso: { value: 0 } };
  const base = { transparent: true, depthWrite: false };

  const piel = (lado) => new THREE.ShaderMaterial({
    ...base, side: lado, uniforms: u,
    vertexShader: 'varying vec3 vP,vN,vV; void main(){ vP=position; vec4 mv=modelViewMatrix*vec4(position,1.); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }',
    fragmentShader: /* glsl */ `varying vec3 vP,vN,vV; uniform float uT,uForma,uLatido,uOnda,uDorado,uFin,uFoco,uAviso; ${VENT} ${GLSL_RUIDO}
      void main(){ float f=1.-abs(dot(normalize(vN),normalize(vV))); float n=fbm(vP*5.); float ap=smoothstep(.62,1.,uForma)*(1.-smoothstep(0.,.32,uFin)); if(ap<.01||n>ap*1.25) discard;
        float pl=sin((vP.x*.9-vP.y)*26.+vn(vP*4.)*7.)*.5+.5; float r=pow(f,2.2);
        vec3 c=mix(vec3(.004,.055,.15),vec3(.07,.55,1.),r)+vec3(.008,.085,.17)*pl*.5+vec3(.05,.3,.45)*uLatido*(r+.12); float a=${lado === THREE.BackSide ? '.62' : '.42+.5*r'};
        float e=vent(vP); ${lado === THREE.FrontSide ? `if(vP.z>.02){ if(e<1.) discard; float b=step(.004,uVen.y); c+=mix(vec3(.12,.75,1.),vec3(1.,.62,.22),uCorte)*smoothstep(1.10,1.,e)*b*1.25; a=max(a,smoothstep(1.16,1.,e)*b); }
          float tu=smoothstep(1.35,.4,length((vP.xy-vec2(${ZONA.x},${ZONA.y}))/vec2(.24,.33)))*step(.02,vP.z)*(1.-uCorte); c+=vec3(.42,.10,.95)*tu*(.75+.35*sin(uT*3.)); a=max(a,tu*.7);` : 'c*=.8; float hu=smoothstep(1.2,.2,e)*uCorte; c=mix(c,vec3(.004,.02,.05),hu*.6);'}
        float on=exp(-pow((vP.y-uOnda)*4.2,2.)); c+=vec3(1.,.62,.2)*on*(.55+r*1.5); a=max(a,on*.6); c=mix(c,vec3(1.,.58,.18)*(r*1.35+.10+pl*.12),uDorado); c+=vec3(1.,.25,.1)*uAviso*r*.8;
        c+=smoothstep(.12,0.,ap*1.25-n)*vec3(.3,.9,1.)*step(ap,.98); gl_FragColor=vec4(c,a*ap); }`,
  });
  const atras = new THREE.Mesh(geo, piel(THREE.BackSide)), frente = new THREE.Mesh(geo, piel(THREE.FrontSide)); atras.renderOrder = 10; frente.renderOrder = 14; g.add(atras, frente);

  // Nodos luminosos y sus conexiones
  const r = azar(23), cand = muestrear(geo, 2600, r), nc = cand.length / 3, NN = 330, el = [0], dist = new Float32Array(nc).fill(9);
  for (let k = 1; k < NN; k++) { const j = el[k - 1] * 3; let m = -1, b = 0; for (let i = 0; i < nc; i++) { const d = (cand[i * 3] - cand[j]) ** 2 + (cand[i * 3 + 1] - cand[j + 1]) ** 2 + (cand[i * 3 + 2] - cand[j + 2]) ** 2; if (d < dist[i]) dist[i] = d; if (dist[i] > m) { m = dist[i]; b = i; } } el.push(b); }
  const nod = el.map((i) => V3(cand[i * 3], cand[i * 3 + 1], cand[i * 3 + 2])), seg = [], vis = new Set();
  nod.forEach((p, i) => { nod.map((q, j) => [p.distanceTo(q), j]).sort((a, b) => a[0] - b[0]).slice(1, 6).forEach(([d, j]) => { const k = i < j ? i * 1000 + j : j * 1000 + i; if (d < 0.34 && !vis.has(k)) { vis.add(k); seg.push(p.x, p.y, p.z, nod[j].x, nod[j].y, nod[j].z); } }); });
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(seg, 3));
  const lin = new THREE.LineSegments(lg, new THREE.ShaderMaterial({ ...base, blending: THREE.AdditiveBlending, uniforms: u, vertexShader: 'varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 vP; uniform float uForma,uOnda,uDorado,uFin,uLatido; ${VENT} void main(){ if(vP.z>.02&&vent(vP)<1.05) discard; float a=smoothstep(.8,1.,uForma)*(1.-smoothstep(0.,.25,uFin))*(vP.z>0.?.34:.09); float on=exp(-pow((vP.y-uOnda)*4.2,2.)); gl_FragColor=vec4(mix(vec3(.10,.62,1.)*(.8+uLatido*.7),vec3(1.,.6,.2),clamp(uDorado+on,0.,1.))*a*(1.+on*2.),1.); }` })); lin.renderOrder = 15; g.add(lin);

  const extra = muestrear(geo, 2700, r), pos = [...nod.flatMap((p) => [p.x, p.y, p.z]), ...extra], np = pos.length / 3, S = new Float32Array(np * 4), Dd = new Float32Array(np * 3); for (let k = 0; k < np; k++) S.set([k < NN ? 1 : 0, r(), r(), r()], k * 4);
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); pg.setAttribute('aS', new THREE.BufferAttribute(S, 4)); pg.setAttribute('aDesde', new THREE.BufferAttribute(Dd, 3));
  const pts = new THREE.Points(pg, new THREE.ShaderMaterial({ ...base, blending: THREE.AdditiveBlending, uniforms: u, vertexShader: /* glsl */ `attribute vec4 aS; attribute vec3 aDesde; uniform float uT,uForma,uOnda,uDorado,uFin,uPx,uLatido; varying vec3 vC; varying float vA; ${VENT} ${GLSL_RUIDO}
      void main(){ float l=clamp(uForma*1.75-aS.y*.75,0.,1.),e=l*l*(3.-2.*l),vu=sin(l*3.14159); vec3 w=vec3(vn(position*2.+uT*.4),vn(position*2.+9.+uT*.4),vn(position*2.+5.))-.5;
        vec3 p=mix(aDesde,position,e)+w*vu*vec3(1.1,1.4,1.)+vec3(0.,.55,.3)*vu*(aS.z-.1); float q=clamp(uFin*1.8-aS.y*.8,0.,1.); float qe=q*q; p+=qe*(vec3(2.3+aS.z*1.8,-1.15+aS.w*.9,1.3+aS.y)+w*3.)+vec3(0.,.8,0.)*sin(q*3.14159)*aS.w;
        vec4 mv=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv; float on=exp(-pow((position.y-uOnda)*4.2,2.)); float oro=clamp(uDorado+on+(1.-e)*.8,0.,1.);
        vC=mix(mix(vec3(.10,.62,1.),vec3(.42,.86,1.),aS.x),vec3(1.,.68,.28),oro)*(1.+on*1.6+uLatido*.35); vA=(aS.x>.5?1.:.42)*smoothstep(0.,.04,uForma)*(1.-smoothstep(.7,1.,q)); if(position.z<0.) vA*=.45;
        if(position.z>.02&&vent(position)<1.04&&uFin<.01) vA=0.; gl_PointSize=min(uPx*(aS.x>.5?.030:.012)*(.8+.4*sin(uT*2.+aS.z*30.)*.5+on*.5)/-mv.z,30.); }`,
    fragmentShader: 'varying vec3 vC; varying float vA; void main(){ float d=length(gl_PointCoord-.5)*2.; float a=(exp(-d*d*6.)+exp(-d*d*40.)*.9)*vA; if(a<.01) discard; gl_FragColor=vec4(vC*a,a); }' })); pts.frustumCulled = false; pts.renderOrder = 16; g.add(pts);

  // Tumor
  const tum = new THREE.Group(), tb = V3(ZONA.x, ZONA.y, 0.17); tum.position.copy(tb); g.add(tum); const uTu = { ...u, uDis: { value: 0 }, uLuz: { value: 0 } };
  const tg = superficie((x, y, z) => { const c = Math.cos(-ZONA.giro), s = Math.sin(-ZONA.giro), a = x * c - y * s, b = x * s + y * c; let d = capsula(a, b, z / 0.75, [0.02, 0.13, 0], [-0.02, -0.12, 0.01], 0.128, 0.142); d = unir(d, capsula(a, b, z, [-0.075, 0.02, 0.03], [-0.07, -0.05, 0.03], 0.09), 0.06); d = unir(d, capsula(a, b, z, [0.075, 0.12, 0.03], [0.08, 0.02, 0.03], 0.085), 0.06); return (d + ruido(x * 11, y * 11, z * 11) * 0.016 + ruido(x * 24, y * 24, z * 24) * 0.006) * 0.75; }, [-0.32, -0.42, -0.25], [0.32, 0.42, 0.25], 0.021);
  const tm = new THREE.Mesh(tg, new THREE.ShaderMaterial({ transparent: true, uniforms: uTu, vertexShader: 'varying vec3 vP,vN,vV; void main(){ vP=position; vec4 mv=modelViewMatrix*vec4(position,1.); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }',
    fragmentShader: `varying vec3 vP,vN,vV; uniform float uT,uDis,uLuz,uForma; ${GLSL_RUIDO} void main(){ float n=fbm(vP*11.)*.8+.1; if(n<uDis) discard; float f=pow(1.-abs(dot(normalize(vN),normalize(vV))),1.8); float ve=smoothstep(.055,0.,abs(vn(vP*13.+uT*.12)-.5)); vec3 c=mix(vec3(.075,.010,.26),vec3(.50,.16,1.),f)+vec3(.50,.22,1.)*ve*.6+vec3(.3,.08,.6)*(.5+.5*sin(uT*3.))*.2; c+=vec3(1.,.66,.25)*uLuz*(f*1.2+.08); c+=vec3(1.,.6,.9)*smoothstep(.12,0.,n-uDis)*step(.01,uDis)*1.6; gl_FragColor=vec4(c,smoothstep(.85,1.,uForma)); }` })); tm.renderOrder = 11; tum.add(tm);
  const tp = muestrear(tg, 1500, r), ts = new Float32Array(tp.length); for (let k = 0; k < ts.length; k++) ts[k] = r(); const tpg = new THREE.BufferGeometry(); tpg.setAttribute('position', new THREE.Float32BufferAttribute(tp, 3)); tpg.setAttribute('aS', new THREE.BufferAttribute(ts, 3));
  const tpp = new THREE.Points(tpg, new THREE.ShaderMaterial({ ...base, blending: THREE.AdditiveBlending, uniforms: uTu, vertexShader: `attribute vec3 aS; uniform float uDis,uPx,uT; varying float vA; ${GLSL_RUIDO} void main(){ float l=clamp((uDis-(fbm(position*11.)*.8+.1))*2.2+.02,0.,1.); vec3 p=position+normalize(position+.001)*l*.4*aS.x+vec3(.25,.75,.1)*l*l*aS.y+(vec3(vn(position*9.+uT),vn(position*9.+7.+uT),.5)-.5)*l*.6; vec4 mv=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv; vA=step(.021,l)*(1.-l); gl_PointSize=min(uPx*(.008+.016*aS.z)/-mv.z,20.); }`,
    fragmentShader: 'varying float vA; void main(){ float d=length(gl_PointCoord-.5)*2.; float a=exp(-d*d*5.)*vA; if(a<.01) discard; gl_FragColor=vec4(vec3(.68,.34,1.)*a*1.6,a); }' })); tpp.frustumCulled = false; tpp.renderOrder = 17; tum.add(tpp);

  // Lineas guia: punteado por hacer, oro lo recorrido
  const guia = (curva, cerrada, rayas, radio = 0.0085) => {
    const largo = curva.getLength(), m = new THREE.Mesh(new THREE.TubeGeometry(curva, Math.round(largo * 110), radio, 8, cerrada), new THREE.ShaderMaterial({ ...base, uniforms: { uT: comun.uT, uM: { value: null }, uCab: { value: 0 }, uVer: { value: 0 }, uAviso: u.uAviso, uN: { value: rayas } }, vertexShader: 'varying float vX; void main(){ vX=uv.x; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'varying float vX; uniform sampler2D uM; uniform float uT,uCab,uVer,uAviso,uN; void main(){ float h=step(.5,texture(uM,vec2(vX,.5)).r); float d=uN>0.?smoothstep(.5,.38,abs(fract(vX*uN)-.5)*1.45):.0; float pul=exp(-pow((fract(vX-uT*.22)-.5)*9.,2.)); vec3 c=mix(vec3(.95,.97,1.)*(.75+pul*1.1),vec3(1.,.62,.2)*(1.7+.8*exp(-abs(uCab-vX)*12.)),h); c=mix(c,vec3(1.,.24,.12)*1.7,uAviso*(1.-h)); float a=max(h,d*(.75+pul*.25))*uVer; if(a<.02) discard; gl_FragColor=vec4(c,a); }' })); m.renderOrder = 20; g.add(m); return m;
  };
  const gAbrir = guia(TRAZOS.abrir, false, 30), gOperar = guia(TRAZOS.operar, true, 44);
  // Sutura: puntos que se unen
  const sut = new THREE.Group(); g.add(sut); const matP = () => new THREE.ShaderMaterial({ ...base, blending: THREE.AdditiveBlending, uniforms: { uK: { value: 0 }, uV: { value: 0 }, uT: comun.uT }, vertexShader: 'varying vec2 vU; void main(){ vU=uv-.5; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 vU; uniform float uK,uV,uT; void main(){ float d=length(vU)*2.; float n=exp(-d*d*38.)*1.5+exp(-d*d*7.)*.35; float an=smoothstep(.05,0.,abs(d-(.42+.10*sin(uT*4.))))*(1.-step(.5,uK))*.8; vec3 c=mix(vec3(.55,.92,1.),vec3(1.,.68,.26),step(.5,uK)); gl_FragColor=vec4(c*(n+an)*uV,1.); }' });
  const bol = PUNTOS.map(() => { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.2), matP()); m.renderOrder = 22; sut.add(m); return m; });
  const hilo = PUNTOS.slice(1).map((_, i) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.0075, 0.0075, 1, 8).translate(0, 0.5, 0), new THREE.ShaderMaterial({ ...base, uniforms: { uV: { value: 0 }, uM: { value: null }, uI: { value: i } }, vertexShader: 'varying float vY; void main(){ vY=uv.y; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying float vY; uniform sampler2D uM; uniform float uV,uI; void main(){ float h=step(.5,texture(uM,vec2((uI+vY)/6.,.5)).r),d=step(.5,fract(vY*9.))*.35; gl_FragColor=vec4(mix(vec3(.8,.95,1.),vec3(1.9,1.15,.4),h),max(h,d)*uV); }' })); m.renderOrder = 21; sut.add(m); return m; });
  const eje = V3(0, 1, 0), dir = V3();
  const acomodar = (tension) => { const p = PUNTOS.map((q) => puntoSutura(q, tension)); p.forEach((q, i) => bol[i].position.copy(q)); hilo.forEach((m, i) => { m.position.copy(p[i]); dir.subVectors(p[i + 1], p[i]); m.scale.y = dir.length(); m.quaternion.setFromUnitVectors(eje, dir.normalize()); }); };
  acomodar(1);

  return {
    g, u, Z, gAbrir, gOperar, tum, uTu,
    /** Los nodos nacen de la silueta del alpinista: el paciente se convierte en el organo que se opera. */
    nacerDe(raiz) {
      raiz.updateMatrixWorld(true); g.updateMatrixWorld(true); const inv = g.matrixWorld.clone().invert(), ms = []; raiz.traverse((o) => o.isMesh && ms.push(o)); const tot = ms.reduce((s, m) => s + m.geometry.attributes.position.count, 0), out = [];
      for (const m of ms) out.push(...muestrear(m.geometry, Math.ceil((np * m.geometry.attributes.position.count) / tot) + 1, r, inv.clone().multiply(m.matrixWorld)));
      const n = out.length / 3; for (let k = 0; k < np; k++) { const j = Math.floor(((k * 7919) % np) / np * n) * 3; Dd[k * 3] = out[j]; Dd[k * 3 + 1] = out[j + 1]; Dd[k * 3 + 2] = out[j + 2]; } pg.attributes.aDesde.needsUpdate = true;
    },
    sutura(ver, trazo, tension) { acomodar(tension); bol.forEach((m, i) => { m.material.uniforms.uV.value = ver; m.material.uniforms.uK.value = trazo.hecho(i / 6) ? 1 : 0; }); hilo.forEach((m) => { m.material.uniforms.uV.value = ver; m.material.uniforms.uM.value = trazo.tex; }); sut.visible = ver > 0.01; },
    separar(k, dis) { const e = 1 - Math.pow(1 - k, 3); tum.position.set(tb.x + e * 0.72, tb.y + e * 0.78 , tb.z + e * 0.55); tum.rotation.set(e * 0.25, e * 0.7, -e * 0.5); uTu.uDis.value = dis; tum.visible = dis < 1.2; },
  };
}
