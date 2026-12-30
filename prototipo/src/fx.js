import * as THREE from 'three';
import { uPiedra } from './piedra.js';

export const GLSL_RUIDO = /* glsl */ `
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){return vn(p)*.55+vn(p*2.1)*.29+vn(p*4.3)*.16;}
`;
export const ORO = new THREE.Color(1.0, 0.62, 0.2), CIAN = new THREE.Color(0.16, 0.8, 0.95);

/** Valores compartidos por toda la escena. */
export const comun = {
  uT: { value: 0 },
  uSala: { value: -9 },   // frente que convierte la roca en quirofano (izquierda a derecha)
  uOff: { value: 12 },    // frente que lo deshace en particulas (derecha a izquierda)
  uSalida: { value: 0.3 }, // abertura de la salida hacia la luz
  uOro: { value: 0 },     // luz dorada que entra desde la salida
  uBorde: { value: 0 },   // contorno dorado de la cueva
};

const VERT = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPW;').replace('#include <project_vertex>', '#include <project_vertex>\nvPW=(modelMatrix*vec4(transformed,1.)).xyz;'); };

/** Material que aparece (uOn) y se deshace en oro (uOff). tipo: 'aparato' sube desde el piso; 'sala' avanza en x. */
export function materializable(mat, tipo, propios = {}) {
  mat.userData.u = propios;
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uT: comun.uT, uOff: comun.uOff, uSala: comun.uSala }, propios); VERT(s);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vPW; uniform float uT,uOff,uSala; ${tipo === 'aparato' ? 'uniform float uOn; uniform vec2 uY; uniform vec3 uFilo;' : ''} ${GLSL_RUIDO}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      vec3 brillo=vec3(0.); float rn=fbm(vPW*5.);
      ${tipo === 'aparato' ? `float hh=(vPW.y-uY.x)/(uY.y-uY.x)+(rn-.5)*.22, lim=uOn*1.3-.15; if(hh>lim) discard; brillo+=uFilo*smoothstep(.13,0.,lim-hh)*step(uOn,.995)*1.6;`
      : `float hs=vPW.x+(rn-.5)*1.5-vPW.y*.22; if(hs>uSala||vPW.y>4.05+(vPW.x+3.5)*.95) discard; brillo+=vec3(.2,.8,1.)*smoothstep(.13,0.,uSala-hs)*.9;`}
      float dd=vPW.x+(rn-.5)*1.7-uOff; if(dd>0.) discard; brillo+=vec3(1.,.5,.12)*(pow(smoothstep(-.42,0.,dd),2.5)*1.25+smoothstep(-1.5,0.,dd)*.10);`)
      .replace('#include <opaque_fragment>', 'outgoingLight+=brillo;\n#include <opaque_fragment>');
  };
  mat.customProgramCacheKey = () => 'mz-' + tipo;
  return mat;
}

/** Roca con relieve, nieve y la abertura de la salida. */
export function roca({ nieve = 0, frente = false, color = 0x2a4274, relieve = 1, escala = 1, lejos = false, sol = false } = {}) {
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.93, metalness: 0, side: THREE.DoubleSide });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uSalida: comun.uSalida, uOro: comun.uOro, uBorde: comun.uBorde, uNieve: { value: nieve }, uRel: { value: relieve }, uEsc: { value: escala }, uPiedra }); VERT(s);
    if (frente) s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aF; varying vec2 vF;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvF=aF;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vPW; uniform float uSalida,uOro,uBorde,uNieve,uRel,uEsc; ${frente ? 'varying vec2 vF;' : ''} vec3 vNW; ${GLSL_RUIDO}
      uniform sampler2D uPiedra;
      void piedra(vec3 p,vec3 n,float k,inout vec3 s,inout float h){ vec3 w=pow(abs(n),vec3(5.)); w/=w.x+w.y+w.z; vec4 a=texture(uPiedra,p.zy*k+.31),b=texture(uPiedra,p.xz*k+.67),c=texture(uPiedra,p.xy*k);
        a.xy=a.xy*2.-1.; b.xy=b.xy*2.-1.; c.xy=c.xy*2.-1.; s=vec3(0.,a.y,a.x)*w.x+vec3(b.x,0.,b.y)*w.y+vec3(c.xy,0.)*w.z; h=a.a*w.x+b.a*w.y+c.a*w.z; }`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      vec3 brillo=vec3(0.);
      ${frente ? `if(vF.y<0.) discard; if(vF.x<0.) discard;
      brillo+=vec3(1.,.66,.24)*uBorde*(smoothstep(.035,0.,vF.x)*2.2+smoothstep(.4,0.,vF.x)*.16);
      vec2 qs=(vPW.xy-vec2(4.62,1.62))/vec2(1.32,1.12); float ds=length(qs)+(vn(vec3(vPW.xy*2.3,4.))-.5)*.26+(vn(vec3(vPW.xy*7.,9.))-.5)*.07; if(ds<uSalida) discard;
      brillo+=vec3(1.,.6,.24)*(.25+uOro)*exp(-max(0.,ds-uSalida)*mix(9.,4.6,uOro))*.5;` : ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 pr=vPW*uEsc; pr.xy=mat2(.94,.34,-.34,.94)*pr.xy; vec3 ng=inverseTransformDirection(normal,viewMatrix),s1,s2; float h1,h2; piedra(pr,ng,.21,s1,h1); piedra(pr.yzx,ng.yzx,.83,s2,h2); s2=s2.zxy;
        float zona=vn(pr*.7+2.); vec3 nw=normalize(ng+(s1*.95+s2*.55)*uRel); float cav=smoothstep(.12,.72,h1*.62+h2*.38);
        diffuseColor.rgb*=mix(.22,1.35,cav)*(.72+.56*zona)*mix(vec3(.90,.96,1.1),vec3(1.12,1.,.88),vn(pr*.5+4.));
        float sn=uNieve*${lejos ? '1.' : 'smoothstep(-1.0,-3.4,vPW.x)'}*smoothstep(${lejos ? '.44,.60' : '.55,.72'},ng.y*.74+nw.y*.26+(h1-.45)*.34+(zona-.5)*.2);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.70,.77,.94)*(.86+.28*h2),clamp(sn,0.,1.)); nw=normalize(mix(nw,ng+s2*.12+s1*.12,clamp(sn,0.,1.)*.85)); normal=normalize((viewMatrix*vec4(nw,0.)).xyz); vNW=nw; brillo*=mix(.45,1.15,cav); }`)
      .replace('#include <opaque_fragment>', 'outgoingLight+=brillo;\n' + (sol ? 'outgoingLight=diffuseColor.rgb*(vec3(3.6,1.75,.62)*pow(max(0.,dot(vNW,normalize(vec3(.86,.30,.42)))),1.15)*(.45+.65*uOro)+vec3(.17,.23,.47)*(.75+.5*vNW.y));' : '') + (lejos ? 'outgoingLight=mix(outgoingLight,' + (sol ? 'vec3(.62,.30,.15)*(.45+uOro*.5)' : 'vec3(.10,.13,.36)') + ',clamp((-vPW.z-14.)/110.,0.,.5)+.35*smoothstep(-2.,-7.,vPW.y));' : '') + '\n#include <opaque_fragment>');
  };
  mat.customProgramCacheKey = () => 'roca-' + frente + lejos + sol;
  return mat;
}

/** Material que se deshace en luz segun uDis (0 entero, 1 desaparecido). */
export function desvanecible(mat, uDis, uFilo) {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uDis, uFilo }); VERT(s);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vPW; uniform float uDis; uniform vec3 uFilo; ${GLSL_RUIDO}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      vec3 brillo=vec3(0.); float dn=fbm(vPW*9.)*.75+.12-uDis; if(uDis>.001&&dn<0.) discard; brillo+=uFilo*smoothstep(.14,0.,dn)*smoothstep(0.,.08,uDis)*3.;`)
      .replace('#include <opaque_fragment>', 'outgoingLight+=brillo;\n#include <opaque_fragment>');
  };
  mat.customProgramCacheKey = () => 'desv';
  return mat;
}
