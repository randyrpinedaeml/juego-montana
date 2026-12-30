import * as THREE from 'three';
import { comun } from './fx.js';

class Trenza extends THREE.Curve {
  constructor(c, fase, k) { super(); this.c = c; this.f = fase; this.k = k; }
  getPoint(t, o = new THREE.Vector3()) { this.c.getPointAt(Math.min(1, Math.max(0, t)), o); const a = t * this.k + this.f; o.y += 0.1 + Math.sin(a) * 0.065; o.z += Math.cos(a) * 0.055 + 0.02; return o; }
}
/** Linea de vida: dos hebras (dorada y violeta) que siguen al paciente. */
export function lineaDeVida(escena, curva, vueltas, soloOro = false) {
  const u = { uT: comun.uT, uHasta: { value: 0 }, uVer: { value: 1 } }, g = new THREE.Group();
  for (const [f, col] of [[0, [1.9, 1.05, 0.34]], [Math.PI, soloOro ? [1.7, 1.2, 0.6] : [0.85, 0.42, 2.0]]]) {
    const m = new THREE.Mesh(new THREE.TubeGeometry(new Trenza(curva, f, vueltas * Math.PI * 2), 320, 0.0105, 7), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...u, uC: { value: new THREE.Color(...col) } }, vertexShader: 'varying float vX; void main(){ vX=uv.x; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying float vX; uniform float uT,uHasta,uVer; uniform vec3 uC; void main(){ float a=smoothstep(uHasta,uHasta-.03,vX)*smoothstep(0.,.04,vX)*uVer; if(a<.01) discard; float p=.55+.45*sin(vX*46.-uT*4.); gl_FragColor=vec4(uC*(.45+p*.75+exp(-(uHasta-vX)*22.)*1.2)*a,1.); }' }));
    m.renderOrder = 7; g.add(m);
  }
  escena.add(g); return { u, g };
}
