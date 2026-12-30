import * as THREE from 'three';
import { superficie, capsula, unir, ruido, lerp } from './util.js';
import { desvanecible, ORO } from './fx.js';

export function crearAlpinista() {
  const uDis = { value: 0 }, uFilo = { value: ORO.clone() }, raiz = new THREE.Group(), cuerpo = new THREE.Group(); raiz.add(cuerpo);
  const M = (color, r = 0.8, m = 0) => desvanecible(new THREE.MeshStandardMaterial({ color, roughness: r, metalness: m }), uDis, uFilo);
  const naranja = M(0xf0660f, 0.62), pant = M(0x1d2433, 0.85), bota = M(0x3a2a20, 0.8), mochi = M(0x28303f, 0.8), correa = M(0x10141c, 0.7), piel = M(0xc98d6a, 0.6), gorro = M(0xf07a1a, 0.95), guante = M(0x15181f, 0.8), metal = M(0xb8c0cc, 0.35, 0.8), pelo = M(0x2a1a12, 0.9);
  const pieza = (padre, mat, sdf, a, b, paso = 0.018) => { const m = new THREE.Mesh(superficie(sdf, a, b, paso), mat); m.castShadow = true; padre.add(m); return m; };
  const nudo = (padre, x, y, z) => { const o = new THREE.Group(); o.position.set(x, y, z); padre.add(o); return o; };
  const arruga = (x, y, z, k = 1) => (ruido(x * 13, y * 20, z * 13) * 0.0065 + ruido(x * 30, y * 38, z * 30) * 0.002) * k;

  const cadera = nudo(cuerpo, 0, 0.93, 0), torso = nudo(cadera, 0, 0, 0);
  // Chaqueta
  pieza(torso, naranja, (x, y, z) => {
    const zz = z * 1.28; let d = unir(capsula(x, y, zz, [0, 0.0, 0], [0, 0.4, 0.01], 0.172, 0.182), capsula(x, y, zz, [-0.13, 0.46, 0], [0.13, 0.46, 0], 0.105), 0.12);
    d = unir(d, capsula(x, y, zz, [0, 0.52, -0.01], [0, 0.585, 0.01], 0.085), 0.06); d = Math.max(d, -(y + 0.09)); return d - arruga(x, y, z, 1.5) + Math.max(0, 0.006 - Math.abs(y + 0.055) * 0.4) ;
  }, [-0.32, -0.13, -0.24], [0.32, 0.72, 0.24]);
  // Cabeza, gorro y barba
  const cab = nudo(torso, 0, 0.6, 0.015);
  pieza(cab, piel, (x, y, z) => unir(unir(capsula(x, y, z, [0, 0.12, 0.012], [0, 0.07, 0.03], 0.083, 0.066), capsula(x, y, z, [0, 0.1, 0.1], [0, 0.085, 0.113], 0.012, 0.017), 0.03), capsula(x, y, z, [0, 0, -0.01], [0, 0.07, 0], 0.052), 0.03), [-0.12, -0.06, -0.12], [0.12, 0.24, 0.15], 0.011);
  pieza(cab, pelo, (x, y, z) => { const d = capsula(x, y, z, [0, 0.12, 0.004], [0, 0.055, 0.034], 0.088, 0.072); return Math.max(d, -(0.075 - y) * 0.9 - Math.max(0, -z - 0.0) * 1.2, y - 0.075 + Math.max(0, z) * 0.35) + ruido(x * 50, y * 50, z * 50) * 0.002; }, [-0.12, -0.06, -0.12], [0.12, 0.2, 0.14], 0.0105);
  pieza(cab, gorro, (x, y, z) => { let d = capsula(x, y, z, [0, 0.128, -0.004], [0, 0.17, -0.02], 0.099, 0.085); d = Math.max(d, 0.118 - y - z * 0.12); const b = Math.abs(y - 0.135 - z * 0.12) - 0.022; d = Math.min(d, Math.max(capsula(x, y, z, [0, 0.1, 0], [0, 0.17, -0.005], 0.107), b)); return d + Math.sin(Math.atan2(x, z) * 34) * 0.0016; }, [-0.13, 0.07, -0.14], [0.13, 0.28, 0.13], 0.0105);
  // Mochila
  const mo = nudo(torso, 0, 0.27, -0.245);
  pieza(mo, mochi, (x, y, z) => { const q = [Math.abs(x) - 0.135, Math.abs(y) - 0.215, Math.abs(z) - 0.075], o = Math.hypot(Math.max(q[0], 0), Math.max(q[1], 0), Math.max(q[2], 0)) + Math.min(Math.max(...q), 0) - 0.055; return unir(unir(o, capsula(x, y, z, [-0.1, 0.27, -0.005], [0.1, 0.27, -0.005], 0.075), 0.05), capsula(x, y, z, [-0.07, -0.1, -0.13], [0.07, -0.1, -0.13], 0.062), 0.04) - arruga(x, y, z, 1.3); }, [-0.25, -0.34, -0.24], [0.25, 0.4, 0.17], 0.02);
  const cil = (padre, mat, r, l, p, rot) => { const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, l, 5, 12), mat); m.position.set(...p); m.rotation.set(...rot); m.castShadow = true; padre.add(m); return m; };
  cil(mo, M(0x26406e, 0.9), 0.055, 0.36, [0, -0.33, -0.01], [0, 0, Math.PI / 2]);
  for (const s of [-1, 1]) {
    cil(mo, correa, 0.008, 0.36, [s * 0.09, 0.02, -0.142], [0.02, 0, 0]);
    const t = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[s * 0.1, 0.52, -0.16], [s * 0.115, 0.575, -0.02], [s * 0.12, 0.5, 0.115], [s * 0.135, 0.3, 0.155], [s * 0.17, 0.12, 0.05], [s * 0.15, 0.06, -0.14]].map((p) => new THREE.Vector3(...p))), 30, 0.016, 6), correa); torso.add(t);
  }
  const cinto = new THREE.Mesh(new THREE.TorusGeometry(0.176, 0.016, 8, 40), correa); cinto.rotation.x = Math.PI / 2; cinto.scale.set(1, 0.82, 1.3); cinto.position.y = 0.045; torso.add(cinto);
  // Piernas
  const piernas = [-1, 1].map((s) => {
    const mus = nudo(cadera, s * 0.092, -0.02, 0);
    pieza(mus, pant, (x, y, z) => capsula(x, y, z, [0, 0.02, 0], [0, -0.42, 0.012], 0.098, 0.068) - arruga(x + s, y, z, 1.6), [-0.13, -0.51, -0.13], [0.13, 0.13, 0.13]);
    const esp = nudo(mus, 0, -0.42, 0.01);
    pieza(esp, pant, (x, y, z) => Math.max(unir(capsula(x, y, z, [0, 0, 0], [0, -0.18, -0.014], 0.069, 0.066), capsula(x, y, z, [0, -0.18, -0.014], [0, -0.38, 0], 0.066, 0.062), 0.03), -(y + 0.385)) - arruga(x, y + s, z, 1.8), [-0.1, -0.42, -0.1], [0.1, 0.09, 0.1], 0.016);
    const pie = nudo(esp, 0, -0.4, 0);
    pieza(pie, bota, (x, y, z) => Math.max(unir(capsula(x, y, z, [0, 0.05, -0.01], [0, -0.03, -0.01], 0.056), capsula(x, y, z, [0, -0.045, -0.02], [0, -0.052, 0.13], 0.046, 0.042), 0.05), -(y + 0.088)), [-0.08, -0.1, -0.1], [0.08, 0.13, 0.2], 0.013);
    return { mus, esp, pie };
  });
  // Brazos y bastones
  const brazos = [-1, 1].map((s) => {
    const hom = nudo(torso, s * 0.205, 0.455, 0);
    pieza(hom, naranja, (x, y, z) => capsula(x, y, z, [0, 0, 0], [s * 0.02, -0.27, 0], 0.077, 0.058) - arruga(x, y + s, z, 1.7), [-0.12, -0.35, -0.1], [0.12, 0.1, 0.1], 0.016);
    const cod = nudo(hom, s * 0.02, -0.27, 0);
    pieza(cod, naranja, (x, y, z) => Math.max(capsula(x, y, z, [0, 0, 0], [0, -0.23, 0], 0.058, 0.045), -(y + 0.235)) - arruga(x + s, y, z, 1.6), [-0.08, -0.29, -0.08], [0.08, 0.08, 0.08], 0.015);
    const man = nudo(cod, 0, -0.27, 0); pieza(man, guante, (x, y, z) => unir(capsula(x, y, z, [0, 0.03, 0], [0, -0.025, 0.01], 0.034, 0.038), capsula(x, y, z, [-s * 0.02, 0, 0.03], [-s * 0.01, -0.02, 0.055], 0.014), 0.02), [-0.06, -0.08, -0.06], [0.06, 0.08, 0.09], 0.011);
    const bas = nudo(man, 0, 0, 0.015); cil(bas, metal, 0.0085, 1.02, [0, -0.45, 0], [0, 0, 0]); cil(bas, correa, 0.017, 0.12, [0, 0.03, 0], [0, 0, 0]);
    const ro = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.008, 14), correa); ro.position.y = -0.9; bas.add(ro);
    return { hom, cod, man, bas };
  });

  let fase = 0, mov = 0;
  return {
    raiz, uDis, uFilo,
    /** avance: metros recorridos en este cuadro. */
    andar(avance, dt, t) {
      fase += (avance / 1.42) * Math.PI * 2; mov = lerp(mov, Math.min(1, avance / Math.max(dt, 1e-3) / 0.55), 1 - Math.exp(-7 * dt));
      const k = mov, resp = Math.sin(t * 1.6) * 0.012;
      [0, Math.PI].forEach((o, i) => {
        const a = fase + o, s = Math.sin(a), { mus, esp, pie } = piernas[i];
        const fl = Math.pow(Math.max(0, Math.cos(a)), 1.3); // vuelo de la pierna
        mus.rotation.x = -(s * 0.46 + 0.1 + fl * 0.22) * k; esp.rotation.x = (fl * 0.95 + Math.max(0, -s) * 0.2 + 0.1) * k + 0.03; pie.rotation.x = -(mus.rotation.x + esp.rotation.x) * 0.75 + Math.max(0, -s) * 0.3 * k;
        const b = -s, { hom, cod, bas } = brazos[i];
        hom.rotation.x = -(b * 0.4 + 0.24) * k - 0.32 * (1 - k); cod.rotation.x = -(0.95 - b * 0.12 * k); hom.rotation.z = (i ? 1 : -1) * 0.13;
        bas.rotation.x = -(hom.rotation.x + cod.rotation.x) - 0.16 + b * 0.22 * k + 0.32 * k;
      });
      cadera.position.y = 0.93 - 0.022 * k + Math.abs(Math.sin(fase)) * -0.03 * k + Math.abs(Math.cos(fase)) * 0.012 * k; cadera.rotation.y = Math.sin(fase) * 0.09 * k;
      torso.rotation.set(0.15 + resp, -Math.sin(fase) * 0.16 * k, Math.cos(fase) * 0.02 * k); cab.rotation.set(-0.1 - resp, Math.sin(fase) * 0.06 * k, 0);
      return Math.floor((fase / Math.PI) + 0.5);
    },
  };
}
