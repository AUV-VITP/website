import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { FullScreenQuad, Pass } from 'three/addons/postprocessing/Pass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { PLAN, PLAN_BLUE, REAL, planPx } from './kit';
import { water, waterFn } from './water';

const full = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';

/** The sea with light shafts marched through it, then the inside of the lab drawn over the top, so every window looks out at the real water. */
class WorldPass extends Pass {
  sea = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(4, 4) });
  rays = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
  showSea = true; showLab = false;
  march = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { ...water, tD: { value: null }, uInv: { value: new THREE.Matrix4() }, uCam: { value: new THREE.Matrix4() }, uK: { value: 1 } }, vertexShader: full,
    fragmentShader: waterFn + `varying vec2 vUv; uniform sampler2D tD; uniform mat4 uInv,uCam; uniform float uK;
    void main(){ float z=texture2D(tD,vUv).r; vec4 v=uInv*vec4(vUv*2.-1.,z*2.-1.,1.); v.xyz/=v.w; vec3 ro=cameraPosition, rd=mat3(uCam)*v.xyz; float L=length(rd); rd/=L; L=min(L,36.);
      float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); float acc=0.; const int N=16;
      for(int i=0;i<N;i++){ float a=(float(i)+j)/float(N); a=a*a; float t=a*L; float w=2.*(float(i)+j)/float(N)/float(N)*L; vec3 p=ro+rd*t; float c=causticAt(vec3(p.x*.42,p.y*.42,p.z*.42),3.2); acc+=max(c-.8,0.)*exp(-t*.062)*smoothstep(-1.,7.,p.y)*w; }
      float ph=.35+1.5*pow(max(dot(rd,uSun),0.),2.); gl_FragColor=vec4(vec3(acc*ph*.115*uK),1.); }` });
  join = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { tS: { value: null }, tR: { value: null }, uPx: { value: new THREE.Vector2() }, uTop: water.uTop, uGain: { value: 1 } }, vertexShader: full,
    fragmentShader: `varying vec2 vUv; uniform sampler2D tS,tR; uniform vec2 uPx; uniform vec3 uTop; uniform float uGain;
    void main(){ float r=0.; for(int i=-1;i<2;i++)for(int k=-1;k<2;k++) r+=texture2D(tR,vUv+vec2(float(i),float(k))*uPx*1.3).r; gl_FragColor=vec4((texture2D(tS,vUv).rgb+(uTop+vec3(.02,.05,.05))*r/9.)*uGain,1.); }` });
  quad = new FullScreenQuad(this.march);
  constructor(public seaScene: THREE.Scene, public labScene: THREE.Scene | null, public camera: THREE.PerspectiveCamera) { super(); this.needsSwap = false; }
  setSize(w: number, h: number) { this.sea.setSize(w, h); this.rays.setSize(Math.ceil(w / 2), Math.ceil(h / 2)); this.join.uniforms.uPx.value.set(2 / w, 2 / h); }
  render(r: THREE.WebGLRenderer, _w: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget) {
    const auto = r.autoClear; r.autoClear = false;
    if (this.showSea) {
      r.setRenderTarget(this.sea); r.clear(); r.render(this.seaScene, this.camera);
      this.march.uniforms.tD.value = this.sea.depthTexture; this.march.uniforms.uInv.value.copy(this.camera.projectionMatrixInverse); this.march.uniforms.uCam.value.copy(this.camera.matrixWorld); this.march.uniforms.cameraPosition = { value: this.camera.position };
      this.quad.material = this.march; r.setRenderTarget(this.rays); this.quad.render(r);
      this.join.uniforms.tS.value = this.sea.texture; this.join.uniforms.tR.value = this.rays.texture; this.quad.material = this.join; r.setRenderTarget(read); r.clear(); this.quad.render(r);
    } else { r.setRenderTarget(read); r.clear(); }
    if (this.showLab && this.labScene) { r.clearDepth(); const s = r.shadowMap.autoUpdate; r.render(this.labScene, this.camera); r.shadowMap.autoUpdate = s; }
    r.autoClear = auto;
  }
}

/** Line drawing of the rooms: an ink line wherever the surface turns or the depth jumps. */
const facing = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: 'varying vec3 n; varying float d; void main(){ n=normalMatrix*normal; vec4 p=modelViewMatrix*vec4(position,1.); d=-p.z; gl_Position=projectionMatrix*p; }', fragmentShader: 'varying vec3 n; varying float d; void main(){ vec3 k=normalize(n)*(gl_FrontFacing?1.:-1.); gl_FragColor=vec4(k,d); }', blending: THREE.NoBlending });
const inkLines = () => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { tN: { value: null }, uPx: { value: new THREE.Vector2() } }, vertexShader: full, fragmentShader: `varying vec2 vUv; uniform sampler2D tN; uniform vec2 uPx;
  void main(){ vec4 c=texture2D(tN,vUv),a=texture2D(tN,vUv+vec2(uPx.x,0.)),b=texture2D(tN,vUv-vec2(uPx.x,0.)),e=texture2D(tN,vUv+vec2(0.,uPx.y)),f=texture2D(tN,vUv-vec2(0.,uPx.y));
   float n=max(max(1.-dot(c.xyz,a.xyz),1.-dot(c.xyz,e.xyz)),max(1.-dot(c.xyz,b.xyz),1.-dot(c.xyz,f.xyz))); float z=max(abs(a.w+b.w-2.*c.w),abs(e.w+f.w-2.*c.w))/max(c.w,.2);
   float fade=mix(1.,.25,smoothstep(6.,30.,c.w)); float l=max(smoothstep(.12,.5,n)*.8,smoothstep(.012,.05,z))*step(.01,c.w)*fade; float tone=.5+.5*c.z; vec3 base=vec3(.003,.0513,.2158)*(1.+.35*tone*step(.01,c.w)); gl_FragColor=vec4(mix(base,vec3(.72,.86,1.),l*.95),1.); }` });

/** Draws the world twice, as built and as drawn, and blends the two along a moving scan line or a lens. */
export function compositor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, lab: THREE.Scene | null = null) {
  const opt = { type: THREE.HalfFloatType, samples: 4 };
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, opt));
  const plan = new THREE.WebGLRenderTarget(4, 4, { samples: 4 });
  const world = new WorldPass(scene, lab, camera); composer.addPass(world);
  const turn = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), lines = inkLines(), sheet = new FullScreenQuad(lines);
  // one bad pixel would spread through the bloom
  composer.addPass(new ShaderPass({ uniforms: { tDiffuse: { value: null } }, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'varying vec2 vUv; uniform sampler2D tDiffuse; void main(){ vec3 c=texture2D(tDiffuse,vUv).rgb; bvec3 ok=bvec3(c.r>=0.,c.g>=0.,c.b>=0.); gl_FragColor=vec4(all(ok)?min(c,vec3(30.)):vec3(0.,.06,.14),1.); }' }));
  const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.3, 0.5, 1.0); composer.addPass(bloom);
  const pass = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, tPlan: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uDpr: { value: 1 }, uIn: { value: 1 }, uOut: { value: 0 }, uLens: { value: new THREE.Vector3(0, 0, 0) }, uShade: { value: 0 }, uTall: { value: 0 }, uExp: { value: 1 }, uInk: { value: 1 }, uFloor: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: /* glsl */ `
      varying vec2 vUv; uniform sampler2D tDiffuse,tPlan; uniform vec2 uRes; uniform float uDpr,uIn,uOut,uShade,uTall,uExp,uInk,uFloor; uniform vec3 uLens;
      vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
      vec3 srgb(vec3 c){ return mix(c*12.92,1.055*pow(max(c,0.),vec3(1./2.4))-.055,step(.0031308,c)); }
      float line(float v,float s){ float f=mod(v,s); return step(f,1.); }
      void main(){
        vec3 c=srgb(aces(texture2D(tDiffuse,vUv).rgb*uExp));
        vec2 q=vUv-.5; c*=1.-dot(q,q)*.45;
        // quiet water behind the copy
        float sh=mix(smoothstep(.62,.0,vUv.x)*.8, smoothstep(.62,.36,vUv.y)*.92, uTall); sh=max(sh,smoothstep(.84,1.,vUv.y)*.5);
        c=mix(c,vec3(.01,.10,.19),sh*uShade); c=mix(c,vec3(.01,.06,.10),smoothstep(.55,0.,vUv.y)*uFloor);
        vec2 px=gl_FragCoord.xy/uDpr;
        vec3 p=mix(vec3(.039,.251,.502),srgb(texture2D(tPlan,vUv).rgb),uInk);
        float minor=max(line(px.x,24.),line(px.y,24.)),major=max(line(px.x,120.),line(px.y,120.));
        p+=vec3(.55,.75,1.)*(minor*.045+major*.07);
        float a=uRes.x/uRes.y;
        float s1=vUv.x*.9+(1.-vUv.y)*.1;
        float o=step(vUv.y,uOut); float m=max(smoothstep(uIn-.001,uIn+.001,s1),o);
        float d=distance(vec2(vUv.x*a,vUv.y),vec2(uLens.x*a,uLens.y)); float l=1.-smoothstep(uLens.z-.002,uLens.z,d); m=max(m,l*step(.001,uLens.z));
        c=mix(c,p,m);
        // the scan line itself
        float g=0.; if(uIn<.999&&uIn>.001) g+=exp(-abs(s1-uIn)*900.)+exp(-abs(s1-uIn)*70.)*.3; if(uOut>.001&&uOut<.999) g+=exp(-abs(vUv.y-uOut)*700.)+exp(-abs(vUv.y-uOut)*60.)*.3;
        if(uLens.z>.001) g+=exp(-abs(d-uLens.z)*uRes.y*.55/uDpr)*.95;
        c+=vec3(1.,.5,.14)*g;
        c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/(70.+60.*dot(c,vec3(.33)));
        gl_FragColor=vec4(c,1.);
      }`,
  });
  composer.addPass(pass);
  const u = pass.uniforms, blue = new THREE.Color(PLAN_BLUE), keep = new THREE.Color();
  u.tPlan.value = plan.texture; // ShaderPass clones its uniforms
  return {
    u, bloom, world, drawing: 'sea' as 'sea' | 'lab',
    size(w: number, h: number, dpr: number) { composer.setPixelRatio(dpr); composer.setSize(w, h); plan.setSize(w * dpr, h * dpr); turn.setSize(w * dpr, h * dpr); lines.uniforms.uPx.value.set(1 / (w * dpr), 1 / (h * dpr)); u.uRes.value.set(w * dpr, h * dpr); u.uDpr.value = dpr; planPx.value.set(1 / w, 1 / h); },
    render() {
      const needPlan = u.uIn.value < 0.9995 || u.uOut.value > 0.0005 || u.uLens.value.z > 0.001;
      if (needPlan) {
        renderer.getClearColor(keep); const sh = renderer.shadowMap.autoUpdate, auto = renderer.autoClear, alpha = renderer.getClearAlpha(); renderer.shadowMap.autoUpdate = false; renderer.autoClear = false;
        if (this.drawing === 'lab' && lab) {
          const vis = lab.background; lab.background = null; camera.layers.set(2); lab.overrideMaterial = facing; renderer.setRenderTarget(turn); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(lab, camera); lab.overrideMaterial = null; lab.background = vis;
          lines.uniforms.tN.value = turn.texture; renderer.setRenderTarget(plan); sheet.render(renderer);
        } else { camera.layers.set(PLAN); renderer.setRenderTarget(plan); renderer.setClearColor(blue, 1); renderer.clear(); renderer.render(scene, camera); }
        renderer.setRenderTarget(null); renderer.setClearColor(keep, alpha); camera.layers.set(REAL); renderer.shadowMap.autoUpdate = sh; renderer.autoClear = auto;
      }
      composer.render();
    },
  };
}
