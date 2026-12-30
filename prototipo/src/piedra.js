import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

/** Relieve de piedra repetible: normal (rgb) y altura (a). Se calcula una sola vez en la tarjeta grafica. */
export const uPiedra = { value: null };
export function hornearPiedra(renderer, lado = 1024) {
  const vs = 'varying vec2 vU; void main(){ vU=uv; gl_Position=vec4(position.xy,0.,1.); }';
  const alto = new THREE.WebGLRenderTarget(lado, lado, { type: THREE.HalfFloatType, depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping });
  const fin = new THREE.WebGLRenderTarget(lado, lado, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 8 });
  const m1 = new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: /* glsl */ `varying vec2 vU;
    vec3 h3(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yxz+33.33); return fract((q.xxy+q.yzz)*q.zyx); }
    float n2(vec2 p,float P){ vec2 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.); 
      #define G(o) dot(normalize(h3(mod(i+o,P)+P*.37).xy-.5),fract(p)-o)
      return mix(mix(G(vec2(0,0)),G(vec2(1,0)),f.x),mix(G(vec2(0,1)),G(vec2(1,1)),f.x),f.y)*1.4; }
    float lasca(vec2 p,float P,float s){ vec2 i=floor(p),f=fract(p); float a=9.,b=9.,h=0.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y); vec3 o=h3(mod(i+g,P)+s); vec2 r=g+.15+o.xy*.7-f; float d=dot(r,r); if(d<a){ b=a;a=d; vec3 k=h3(mod(i+g,P)+s+51.); h=o.z*.55+dot(r,k.xy-.5)*1.1; } else if(d<b) b=d; } return h-.45*smoothstep(.16,0.,sqrt(b)-sqrt(a)); }
    void main(){ vec2 u=vU; vec2 w=vec2(n2(u*5.,5.),n2(u*5.+2.5,5.))*.045+vec2(n2(u*14.,14.),n2(u*14.+7.,14.))*.012; vec2 q=u+w;
      float cr=0.,am=.5; float P=4.; for(int i=0;i<5;i++){ float n=1.-abs(n2(q*P+float(i),P)); cr+=n*n*am; am*=.5; P*=2.; }
      float h=lasca(q*vec2(5.,4.)*1.,20.,0.)*.0; h+=lasca(q*4.,4.,3.)*.62+lasca(q*9.,9.,17.)*.30+lasca(q*21.,21.,29.)*.135+cr*.62+n2(u*64.,64.)*.030+n2(u*150.,150.)*.022;
      gl_FragColor=vec4(h,0.,0.,1.); }` });
  const m2 = new THREE.ShaderMaterial({ uniforms: { t: { value: alto.texture }, e: { value: 1 / lado } }, vertexShader: vs, fragmentShader: /* glsl */ `varying vec2 vU; uniform sampler2D t; uniform float e;
    float H(vec2 o){ return texture(t,vU+o*e).r; } void main(){ vec3 n=normalize(vec3((H(vec2(-1,0))-H(vec2(1,0)))*30.,(H(vec2(0,-1))-H(vec2(0,1)))*30.,1.)); gl_FragColor=vec4(n*.5+.5,clamp((H(vec2(0))-.2)*.72,0.,1.)); }` });
  const q = new FullScreenQuad(m1); renderer.setRenderTarget(alto); q.render(renderer); q.material = m2; renderer.setRenderTarget(fin); q.render(renderer); renderer.setRenderTarget(null);
  alto.dispose(); m1.dispose(); m2.dispose(); q.dispose(); uPiedra.value = fin.texture;
}
