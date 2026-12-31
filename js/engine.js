// Motore grafico: texture generate su GPU, cielo, nebbia, riflessi, bloom, raggi di luce, color grading.
import * as THREE from 'three';
export const SUN = new THREE.Vector3(0, 0.27, 1).normalize();
const sunG = `vec3(${SUN.x.toFixed(5)},${SUN.y.toFixed(5)},${SUN.z.toFixed(5)})`;

// ---------- nebbia atmosferica (vale per ogni materiale)
THREE.ShaderChunk.fog_pars_vertex = `#ifdef USE_FOG
varying float vFogDepth; varying vec3 vFW;
#endif`;
THREE.ShaderChunk.fog_vertex = `#ifdef USE_FOG
vFogDepth = -mvPosition.z; vFW = cameraPosition + (mvPosition.xyz * mat3(viewMatrix));
#endif`;
THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG
uniform vec3 fogColor; varying float vFogDepth; varying vec3 vFW;
#ifdef FOG_EXP2
uniform float fogDensity;
#else
uniform float fogNear; uniform float fogFar;
#endif
#endif`;
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
{ vec3 fr = normalize(vFW - cameraPosition); float sd = max(dot(fr, ${sunG}), 0.);
float ff = 1. - exp(-vFogDepth * fogDensity); float lo = exp(-max(vFW.y, 0.) * .10);
ff = clamp(ff * mix(.45, 1.15, lo), 0., 1.);
vec3 fc = fogColor * (1. + 1.1 * pow(sd, 5.) + .8 * pow(sd, 40.));
gl_FragColor.rgb = mix(gl_FragColor.rgb, fc, ff); }
#endif`;

export const NOISE = `
float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec2 h2(vec2 p){return vec2(h1(p),h1(p+17.7));}
float vn(vec2 p,float P){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(h1(mod(i,P)),h1(mod(i+vec2(1,0),P)),f.x),mix(h1(mod(i+vec2(0,1),P)),h1(mod(i+vec2(1,1),P)),f.x),f.y);}
float fbm(vec2 p,float P){float a=.5,s=0.;for(int i=0;i<6;i++){s+=a*vn(p,P);p=p*2.+vec2(7,3);P*=2.;a*=.5;}return s;}
vec3 vor(vec2 p,float P){vec2 i=floor(p),f=fract(p);float a=9.,b=9.;vec2 id=vec2(0);for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y);vec2 q=mod(i+g,P);vec2 r=g+h2(q)*.8+.1-f;float d=dot(r,r);if(d<a){b=a;a=d;id=q;}else if(d<b)b=d;}return vec3(sqrt(a),sqrt(b),h1(id+3.));}
`;
// ogni superficie: p in 0..1, restituisce colore, altezza, ruvidita', metallo
const SURF = {
  cobble: `vec2 q=p*vec2(10.,10.);q.x+=.0;vec3 v=vor(q,10.);float e=smoothstep(.04,.34,v.y-v.x);float n=fbm(p*24.,24.),w=fbm(p*4.+3.,4.);h=e*(.72+.28*v.z)+n*.22;c=mix(vec3(.018,.017,.02),mix(vec3(.10,.095,.10),vec3(.19,.165,.15),v.z)*(.65+.7*n),e);r=mix(.95,.52+.3*n,e)-.28*w*e;m=0.;`,
  stone: `vec2 q=p*vec2(5.,10.);float row=floor(q.y);q.x+=mod(row,2.)*.5+h1(vec2(row,2.))*.0;vec2 i=floor(q),f=fract(q);i.x=mod(i.x,5.);float n=fbm(p*20.,20.),g=fbm(p*5.,5.);vec2 b=min(f,1.-f)*vec2(2.,1.);float e=smoothstep(.02,.11,min(b.x,b.y)+n*.05-.02);h=e*(.75+.25*h1(i))+n*.3;c=mix(vec3(.05,.045,.045),mix(vec3(.16,.14,.14),vec3(.27,.23,.20),h1(i+4.))*(.55+.85*n),e)*(.6+.7*g);r=.86-.12*g;m=0.;`,
  plaster: `float n=fbm(p*8.,8.),g=fbm(p*32.,32.);float cr=smoothstep(.02,.0,abs(fbm(p*6.+9.,6.)-.5)-.002);h=n*.5+g*.25-cr*.4;c=mix(vec3(.20,.165,.14),vec3(.36,.31,.26),n)*(.7+.5*g);float st=fbm(vec2(p.x*20.,p.y*3.),20.);c*=mix(.5,1.,smoothstep(.3,.62,st));r=.92;m=0.;`,
  wood: `float g=fbm(vec2(p.x*40.,p.y*3.),40.);float pl=abs(fract(p.x*4.)-.5)*2.;float e=smoothstep(1.,.93,pl);h=g*.5+e*.5;c=mix(vec3(.028,.018,.015),vec3(.12,.072,.045),g*g*1.6)*e;r=.8-.2*g;m=0.;`,
  roof: `vec2 q=p*vec2(8.,8.);float row=floor(q.y);q.x+=mod(row,2.)*.5;vec2 i=vec2(mod(floor(q.x),8.),row),f=fract(q);float n=fbm(p*24.,24.);float cy=1.-pow(abs(f.x-.5)*2.,3.);float lip=smoothstep(0.,.16,f.y);h=(1.-f.y)*.75*lip*cy+n*.12;c=mix(vec3(.055,.05,.07),vec3(.12,.085,.09),h1(i))*(.5+.9*n)*(.35+.65*lip)*(.5+.5*cy);r=.55+.25*n;m=0.;`,
  leather: `vec3 v=vor(p*130.,130.);float n=fbm(p*10.,10.),k=fbm(vec2(p.x*9.,p.y*26.)+n*2.,9.);h=smoothstep(0.,.5,v.y-v.x)*.10+k*.8;c=mix(vec3(.012,.012,.016),vec3(.055,.052,.062),n*k*1.8);r=.36+.32*n+.1*v.z;m=0.;`,
  metal: `float n=fbm(p*9.,9.),g=fbm(p*40.,40.),sc=smoothstep(.985,1.,vn(vec2(p.x*220.+p.y*70.,p.y*9.),220.));float rust=smoothstep(.52,.72,n);h=g*.18-rust*.25+n*.2-sc*.3;c=mix(vec3(.62,.60,.60),vec3(.20,.10,.06),rust*.8)*(.75+.4*g);r=mix(.26,.78,rust)+.12*g;m=1.-rust*.7;`,
  shark: `float n=fbm(p*6.,6.),g=fbm(p*60.,60.);vec3 v=vor(p*160.,160.);float w=fbm(vec2(p.x*5.,p.y*30.),5.);h=v.x*.09+n*.5+smoothstep(.45,.62,w)*.14;c=vec3(.6+.75*n-.1*v.x);float sc=smoothstep(.012,.0,abs(fbm(p*3.+5.,3.)-.52));c=mix(c,vec3(1.25,1.1,1.1),sc*.5);h-=sc*.4;r=.16+.3*g*n+.12*n;m=0.;`,
  obsidian: `vec3 v=vor(p*5.,5.),u=vor(p*13.+2.,13.);float n=fbm(p*16.,16.);h=v.z*.55+v.x*.7+u.z*.22+u.x*.2+n*.06;c=vec3(.014,.012,.018)*(1.+n);r=.12+.35*u.z*n;m=.1;`,
  cloth: `float a=sin(p.x*6.2831*170.)*.5+.5,b=sin(p.y*6.2831*170.)*.5+.5;float n=fbm(p*7.,7.),g=fbm(p*50.,50.);h=(a*b)*.07+n*.75;c=vec3(.75+.35*n)*(.85+.2*g);r=.86;m=0.;`,
  marble: `float n=fbm(p*4.,4.);float vv=1.-smoothstep(0.,.05,abs(fbm(p*5.+n*2.,5.)-.5));vec2 f=abs(fract(p*4.)-.5)*2.;float e=smoothstep(.985,.965,max(f.x,f.y));c=mix(vec3(.05,.045,.055),vec3(.09,.08,.09),n);c=mix(c,vec3(.55,.40,.17),vv*.65);h=e;r=mix(.7,.13+.12*n,e);m=vv*.7;c*=mix(.3,1.,e);`,
  soil: `float n=fbm(p*8.,8.),g=fbm(p*40.,40.);h=n+g*.4;c=mix(vec3(.05,.045,.04),vec3(.13,.13,.10),n)*(.6+.7*g);r=.95-.3*smoothstep(.5,.2,n);m=0.;`,
  skin: `vec3 v=vor(p*60.,60.);float n=fbm(p*5.,5.);h=smoothstep(0.,.4,v.x)*.4+n*.4;c=vec3(.92+.14*n);r=.5+.12*n;m=0.;`,
};

export class Engine {
  constructor(canvas) {
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', alpha: false, stencil: false });
    r.autoClear = false; r.toneMapping = THREE.NoToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.aniso = Math.min(8, r.capabilities.getMaxAnisotropy()); this.tex = {}; this.time = 0;
    this.fsq = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)).setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2))); this.fsq.frustumCulled = false; this.fsS = new THREE.Scene(); this.fsS.add(this.fsq); this.oc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.look = { sun: 1, bloom: .9, rays: .55, exp: 1, tint: [1, 1, 1], lift: [0, 0, 0], sat: 1.05, con: 1.06, vig: .85 }; this.fx = { ca: 0, blur: 0, flash: 0, inv: 0, gray: 0, dark: 0, slow: 0 }; this.initPost();
  }
  pass(mat, target) { this.fsq.material = mat; this.r.setRenderTarget(target); this.r.render(this.fsS, this.oc); }
  fs(frag, uniforms = {}, extra = {}) { return new THREE.ShaderMaterial({ uniforms, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'varying vec2 u;\n' + frag, depthTest: false, depthWrite: false, fog: false, ...extra }); }
  surface(name, size = 1024) { // texture PBR: colore, normale, ruvidita'/metallo, altezza
    if (this.tex[name]) return this.tex[name]; const T = {}, k = name === 'cobble' || name === 'roof' ? 9 : name === 'stone' ? 7 : 5;
    ['map', 'normalMap', 'rm'].forEach((w, mode) => {
      const rt = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: this.aniso, colorSpace: mode === 0 ? THREE.SRGBColorSpace : THREE.NoColorSpace });
      const m = this.fs(NOISE + `void S(vec2 p,out vec3 c,out float h,out float r,out float m){${SURF[name]}}
      void main(){vec3 c;float h,r,m,a,b,d,x,y;vec3 z;S(u,c,h,r,m);${mode === 0 ? 'gl_FragColor=vec4(c,1.);' : mode === 1 ? `float e=1./${size}.;S(fract(u+vec2(e,0)),z,a,d,x);S(fract(u+vec2(0,e)),z,b,d,x);vec3 n=normalize(vec3((h-a)*${k}.*${(size / 512).toFixed(1)},(h-b)*${k}.*${(size / 512).toFixed(1)},1.));gl_FragColor=vec4(n*.5+.5,1.);` : 'gl_FragColor=vec4(clamp(h*.6,0.,1.),clamp(r,.04,1.),m,1.);'}}`);
      this.pass(m, rt); T[w] = rt.texture; m.dispose();
    }); this.r.setRenderTarget(null); return this.tex[name] = T;
  }
  std(name, o = {}) { const t = this.surface(name), { ns = 1, ...p } = o; return new THREE.MeshStandardMaterial({ map: t.map, normalMap: t.normalMap, roughnessMap: t.rm, metalnessMap: t.rm, roughness: 1, metalness: 1, normalScale: new THREE.Vector2(ns, ns), vertexColors: true, ...p }); }
  // materiale per corpi scolpiti: proiezione triplanare sulla posa a riposo, luce radente
  body(name, o = {}) {
    const t = this.surface(name), { scale = 1.6, bump = 1, rim = .5, rimCol = [1, .5, .4], face, sss = 0, lava, ...p } = o;
    const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1, vertexColors: true, ...p }), U = m.U = { tA: { value: t.map }, tR: { value: t.rm }, uSc: { value: scale }, uBu: { value: bump }, uRim: { value: rim }, uRC: { value: new THREE.Color(...rimCol) }, uHit: { value: 0 }, uFace: { value: face?.tex || null }, uF: { value: new THREE.Vector4(...(face?.map || [0, 0, 1, 1])) }, uDis: { value: 0 }, uSSS: { value: sss }, uLava: { value: new THREE.Vector4(...(lava || [0, 0, 0, 1])) } };
    m.customProgramCacheKey = () => 'body' + (face ? 1 : 0) + (lava ? 'l' : ''); m.onBeforeCompile = s => {
      Object.assign(s.uniforms, U);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRP;varying vec3 vRN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRP=position;vRN=normal;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vRP;varying vec3 vRN;uniform sampler2D tA,tR,uFace;uniform float uSc,uBu,uRim,uHit,uDis,uSSS;uniform vec3 uRC;uniform vec4 uF;
vec4 tri(sampler2D t,vec3 p,vec3 w){return texture2D(t,p.zy)*w.x+texture2D(t,p.xz)*w.y+texture2D(t,p.xy)*w.z;}
uniform vec4 uLava;float h3(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float hd(vec3 p){p=floor(p);return fract(sin(dot(p,vec3(12.98,78.2,37.7)))*43758.5);}`)
        .replace('#include <map_fragment>', `vec3 tw=pow(abs(normalize(vRN)),vec3(5.));tw/=tw.x+tw.y+tw.z;vec3 tp=vRP*uSc;
if(uDis>0.){float dn=hd(vRP*34.)*.6+hd(vRP*11.)*.4;if(dn<uDis)discard;}
vec4 tR0=tri(tR,tp,tw);diffuseColor.rgb*=tri(tA,tp,tw).rgb;` + (face ? `
{vec2 fu=vec2(uF.x+vRP.x*uF.z,uF.y+vRP.y*uF.w);float fm=smoothstep(.12,.42,vRN.z)*step(0.,vRP.z);vec4 fc=texture2D(uFace,fu);fm*=smoothstep(.0,.06,fu.x)*smoothstep(1.,.94,fu.x);diffuseColor.rgb=mix(diffuseColor.rgb,fc.rgb*1.15,fm*fc.a);}` : ''))
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(roughness*tR0.g,.05,1.);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=metalness*tR0.b;')
        .replace('#include <normal_fragment_maps>', `vec3 gN=normal;{vec3 dx=dFdx(tp),dy=dFdy(tp);float h0=tR0.r;vec2 dH=vec2(tri(tR,tp+dx,tw).r-h0,tri(tR,tp+dy,tw).r-h0)*uBu*.035;
vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition);vec3 R1=cross(sy,normal),R2=cross(normal,sx);float det=dot(sx,R1);vec3 g=sign(det)*(dH.x*R1+dH.y*R2);normal=normalize(abs(det)*normal-g);}`)
        .replace('#include <opaque_fragment>', `{vec3 vv=normalize(vViewPosition);vec3 rn=normalize(mix(gN,normal,.35));float fr=pow(1.-clamp(dot(rn,vv),0.,1.),3.2);outgoingLight+=uRC*fr*uRim*(.35+.65*smoothstep(-.4,.7,normal.y+normal.x*.3))+diffuseColor.rgb*uSSS*pow(1.-clamp(dot(normal,vv),0.,1.),2.)*vec3(1.,.3,.2);${lava ? 'vec3 lp=vRP*uLava.a;float ln=n3(lp)*.65+n3(lp*2.3+4.)*.35;float lv=smoothstep(.016,.0,abs(ln-.5));outgoingLight+=uLava.rgb*(lv*(.5+.9*n3(lp*.6+9.))+.045*smoothstep(.12,.0,abs(ln-.5)));' : ''}outgoingLight=mix(outgoingLight,vec3(3.2,2.6,2.4),uHit);
if(uDis>0.){float dn=hd(vRP*34.)*.6+hd(vRP*11.)*.4;outgoingLight+=uRC*4.*smoothstep(uDis+.1,uDis,dn);}}
#include <opaque_fragment>`);
    }; return m;
  }
  // materiale per le persone: pelle con luce che passa sotto, capelli con riflesso lungo la ciocca, occhi vivi, stoffe
  person(o) {
    const k = o.k, hair = k === 'hair' || o.hair, m = new THREE.MeshStandardMaterial({ map: o.map, normalMap: o.nm || null, normalScale: new THREE.Vector2(1, 1).multiplyScalar(k === 'skin' ? .55 : 1), roughness: o.rough ?? (k === 'skin' ? .52 : k === 'eye' ? .06 : hair ? (o.rope ? .95 : .5) : .85), metalness: o.metal ?? 0, side: o.ds || k === 'lash' ? THREE.DoubleSide : THREE.FrontSide, alphaTest: k === 'lash' ? (o.hair ? .42 : .3) : o.carte ? .38 : o.fili ? .30 : 0, alphaToCoverage: !!(o.carte || o.fili || k === 'lash') });
    const U = m.U = { uRim: { value: k === 'eye' ? 0 : hair ? .22 : k === 'skin' ? .22 : .13 }, uRC: { value: new THREE.Color(1, .6, .4) }, uHit: { value: 0 }, uDis: { value: 0 }, uEm: { value: o.em || 0 }, uLook: { value: new THREE.Vector2() }, uLk: { value: o.occhio || 0 }, uEM: { value: o.emap || null }, uEC: { value: new THREE.Color(...(o.emc || [0, 0, 0])) } }, key = 'per' + (k === 'skin' ? 's' : hair ? (o.rope ? 'r' : 'h') : k === 'eye' ? 'e' : 'c') + (o.emap ? 'm' : '') + (o.luce ? 'l' + o.luce : '');
    m.customProgramCacheKey = () => key; m.onBeforeCompile = s => { Object.assign(s.uniforms, U);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRP;attribute float ao;varying float vAo;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRP=position;vAo=ao;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying float vAo;varying vec3 vRP;uniform float uRim,uHit,uDis,uEm;uniform vec3 uRC,uEC;uniform sampler2D uEM;uniform vec2 uLook;uniform float uLk;float hd(vec3 p){p=floor(p);return fract(sin(dot(p,vec3(12.98,78.2,37.7)))*43758.5);}`)
        .replace('#include <map_fragment>', `if(uDis>0.){float dn=hd(vRP*34.)*.6+hd(vRP*11.)*.4;if(dn<uDis)discard;}\n${k === 'eye' ? 'diffuseColor*=texture2D(map,vMapUv-uLook*vec2(uLk,-uLk));' : '#include <map_fragment>'}${k === 'cloth' ? '\nif(!gl_FrontFacing)diffuseColor.rgb*=.22;' : ''}`)
        .replace('#include <opaque_fragment>', `{outgoingLight*=pow(vec3(clamp(vAo,.04,1.)),vec3(${k === 'skin' ? '.85,1.15,1.2' : k === 'eye' ? '.5' : hair ? '.75' : '1.15'}));vec3 vv=normalize(vViewPosition);outgoingLight+=vAo*diffuseColor.rgb*(.10+.16*clamp(dot(normal,vv),0.,1.));float fr=pow(1.-clamp(dot(normal,vv),0.,1.),3.4);outgoingLight+=uRC*fr*uRim*(.35+.65*smoothstep(-.4,.7,normal.y+normal.x*.3));
${k === 'skin' ? `#if NUM_DIR_LIGHTS>0
for(int i=0;i<NUM_DIR_LIGHTS;i++){float nl=dot(normal,directionalLights[i].direction);float w=max(0.,(nl+.45)/1.45)-max(0.,nl);outgoingLight+=diffuseColor.rgb*vec3(1.,.32,.2)*directionalLights[i].color*w*.10;}
#endif
outgoingLight+=diffuseColor.rgb*vec3(1.,.35,.25)*pow(1.-clamp(dot(normal,vv),0.,1.),2.)*.12;` : ''}${hair && !o.rope ? `vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);vec3 Th=normalize(dy*dFdx(vMapUv.x)-dx*dFdy(vMapUv.x)+1e-5);float sh=(texture2D(map,vMapUv*vec2(2.,.3)).g-.1)*.8;Th=normalize(Th+normal*sh*.25);
#if NUM_DIR_LIGHTS>0
for(int i=0;i<NUM_DIR_LIGHTS;i++){vec3 H=normalize(directionalLights[i].direction+vv);float th=dot(Th,H);float sp=pow(sqrt(max(0.,1.-th*th)),90.)*smoothstep(-.3,.5,dot(normal,directionalLights[i].direction));outgoingLight+=directionalLights[i].color*sp*(.05+diffuseColor.rgb*.45);}
#endif
{vec3 upV=normalize((viewMatrix*vec4(.15,1.,-.1,0.)).xyz);vec3 H=normalize(upV+vv*.9);float th=dot(Th,H);float s1=pow(sqrt(max(0.,1.-th*th)),34.);float wr=.55+.45*dot(normal,upV);vec3 amb=vec3(.42,.44,.52);outgoingLight+=vAo*amb*(diffuseColor.rgb*(.34+.5*wr)+s1*(.075+diffuseColor.rgb*.30)*(.45+.55*wr));}` : ''}${k === 'eye' ? `float mx=max(max(diffuseColor.r,diffuseColor.g),diffuseColor.b),mn=min(min(diffuseColor.r,diffuseColor.g),diffuseColor.b);outgoingLight+=diffuseColor.rgb*smoothstep(.25,.6,(mx-mn)/(mx+.001))*uEm;` : ''}${o.luce ? 'outgoingLight+=diffuseColor.rgb*' + o.luce.toFixed(2) + ';' : ''}${o.emap ? 'outgoingLight+=texture2D(uEM,vMapUv).rgb*uEC;' : ''}
outgoingLight=mix(outgoingLight,vec3(3.2,2.6,2.4),uHit);if(uDis>0.){float dn=hd(vRP*34.)*.6+hd(vRP*11.)*.4;outgoingLight+=uRC*4.*smoothstep(uDis+.1,uDis,dn);}}
#include <opaque_fragment>`); }; return m;
  }
  sky(o) {
    const u = this.skyU = { t: { value: 0 }, a: { value: new THREE.Color(...o.top) }, b: { value: new THREE.Color(...o.mid) }, c: { value: new THREE.Color(...o.hor) }, s: { value: new THREE.Color(...o.sun) }, k: { value: o.eclipse ?? 1 }, cl: { value: o.clouds ?? 1 }, day: { value: 0 }, uS: { value: (this.luna = SUN.clone()) }, fo: { value: o.forza ?? 1 } };
    const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: u, vertexShader: 'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);gl_Position=p.xyww;}', fragmentShader: NOISE + `varying vec3 d;uniform float t,k,cl,day,fo;uniform vec3 a,b,c,s;
uniform vec3 uS;void main(){vec3 r=normalize(d);float y=r.y;vec3 S=uS;float sd=dot(r,S);vec3 X=normalize(cross(vec3(0,1,0),S)),Y=cross(S,X);vec2 q=vec2(dot(r,X),dot(r,Y));float R=.105,l=length(q)/R,an=atan(q.y,q.x);
vec3 col=mix(c,b,smoothstep(-.02,.28,y));col=mix(col,a,smoothstep(.2,.85,y));
vec2 cp=r.xz/(abs(y)+.16);float n1=fbm(cp*1.1+vec2(t*.012,t*.004),64.),n2=fbm(cp*2.6-vec2(t*.02,0.)+n1*2.2,64.);float cd=smoothstep(.42,.86,n1*.55+n2*.6)*cl*smoothstep(-.05,.12,y);
float hal=exp(-max(l-1.,0.)*.55);vec3 cc=mix(a*.35,b*1.1+s*.12,n2);cc+=s*pow(max(sd,0.),18.)*.9*(1.-n2*.6);col+=s*(pow(max(sd,0.),6.)*.16+pow(max(sd,0.),60.)*.45);col=mix(col,cc,cd*.85);
float st=smoothstep(.9975,1.,h1(floor(r.xy*420.+r.z*170.)))*smoothstep(.1,.5,y)*(1.-cd);col+=st*.8;
if(k>0.&&sd>0.){float ray=fbm(vec2(an*2.2+3.,l*.35-t*.05)+20.,64.);float cor=exp(-(l-1.)*2.1)*(.55+1.5*pow(ray,1.6))*step(1.,l);cor+=exp(-(l-1.)*14.)*3.5*step(1.,l);vec3 cr=s*cor*2.6*k*fo;cr+=vec3(1.,.9,.8)*exp(-length(q/R-vec2(.72,.69))*mix(5.,1.4,day))*mix(3.5,16.,day);col+=cr*(1.-cd*.5);float dk=smoothstep(1.01,.985,l);col=mix(col,mix(vec3(.004,.001,.004),s*7.,day),dk);}
col=mix(col,c*.55,smoothstep(.0,-.25,y));gl_FragColor=vec4(max(col,0.),1.);}` });
    const g = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), m); g.frustumCulled = false; g.renderOrder = -10; return g;
  }
  env(scene, sky, intensity = 1) { const pm = new THREE.PMREMGenerator(this.r), s = new THREE.Scene(), m = new THREE.Mesh(sky.geometry, sky.material.clone()); m.material.uniforms = sky.material.uniforms; m.material.vertexShader = 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}'; s.add(m); this.envRT?.dispose(); this.envRT = pm.fromScene(s, .02, .1, 50); scene.environment = this.ambiente = this.envRT.texture; scene.environmentIntensity = intensity; pm.dispose(); }

  // ---------- riflesso planare per strade bagnate e acqua
  mirror(scene, cam, y, hide) {
    if (!this.refOn) return; const c = this.mc ||= new THREE.PerspectiveCamera(); const p = new THREE.Vector3().setFromMatrixPosition(cam.matrixWorld), d = new THREE.Vector3(); cam.getWorldDirection(d); const up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
    c.fov = cam.fov; c.aspect = cam.aspect; c.near = cam.near; c.far = 220; c.position.set(p.x, 2 * y - p.y, p.z); c.up.set(up.x, -up.y, up.z); c.lookAt(p.x + d.x, 2 * y - (p.y + d.y), p.z + d.z); c.updateProjectionMatrix(); c.updateMatrixWorld(); c.matrixWorldInverse.copy(c.matrixWorld).invert();
    this.refU.uRM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    const clip = c.projectionMatrix, pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), -y + .03).applyMatrix4(c.matrixWorldInverse), cp = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), e = clip.elements, q = new THREE.Vector4((Math.sign(cp.x) + e[8]) / e[0], (Math.sign(cp.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); cp.multiplyScalar(2 / cp.dot(q)); e[2] = cp.x; e[6] = cp.y; e[10] = cp.z + 1; e[14] = cp.w;
    hide.forEach(o => o.visible = false); const sh = this.r.shadowMap.autoUpdate; this.r.shadowMap.autoUpdate = false; this.r.setRenderTarget(this.refRT); this.r.clear(); const ch = this.chiome || [], cd = ch.map(g => g.drawRange.count); ch.forEach(g => { g.drawRange.count = Math.min(g.drawRange.count, Math.floor(g.index.count * .25 / 96) * 96); }); this.r.render(scene, c); ch.forEach((g, i) => { g.drawRange.count = cd[i]; }); this.r.shadowMap.autoUpdate = sh; hide.forEach(o => o.visible = true);
  }
  wet(mat, amt = .75, water = 0) { // pozzanghere riflettenti
    mat.customProgramCacheKey = () => 'wet' + water; mat.onBeforeCompile = s => {
      Object.assign(s.uniforms, this.refU, { uWet: { value: amt } }); mat.userData.s = s;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <fog_vertex>', '#include <fog_vertex>\nvWP=(modelMatrix*vec4(transformed,1.)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + NOISE + 'varying vec3 vWP;uniform sampler2D tRef;uniform mat4 uRM;uniform float uWet,uT,uOn;uniform sampler2D tOnde;uniform vec2 uOc;uniform float uOa;float ohg(vec2 q){vec4 o=texture2D(tOnde,q);return o.r-o.b*.85+o.a*.30;}').replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
float pud=${water ? '1.' : 'smoothstep(.44,.60,fbm(vWP.xz*.13+5.,256.)*.8+fbm(vWP.xz*.6,256.)*.25)*uWet'};float hgt=texture2D(roughnessMap,vRoughnessMapUv).r;vec2 oq=(vWP.xz-uOc)/12.+.5;float oin=uOa*step(0.,oq.x)*step(oq.x,1.)*step(0.,oq.y)*step(oq.y,1.);vec4 onda=texture2D(tOnde,oq)*oin;pud=clamp(pud*1.25-hgt*.55*${water ? '0.' : '1.'},0.,1.);roughnessFactor=mix(roughnessFactor*mix(1.,.72,uWet),.05,pud);pud*=1.-.40*clamp(onda.b,0.,1.);diffuseColor.rgb*=mix(1.,.45,pud);`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
vec3 upN=normalize((viewMatrix*vec4(0,1,0,0)).xyz);vec2 rp=vec2(fbm(vWP.xz*1.7+uT*vec2(.6,.4),256.)-.5,fbm(vWP.xz*1.7+9.-uT*vec2(.5,.7),256.)-.5)*${water ? '.55' : '.05'};if(oin>.5){float oe=1.4/320.;vec2 og=vec2(ohg(oq+vec2(oe,0.))-ohg(oq-vec2(oe,0.)),ohg(oq+vec2(0.,oe))-ohg(oq-vec2(0.,oe)));rp-=clamp(og*2.6,-1.3,1.3);}vec3 wn=normalize((viewMatrix*vec4(rp.x,1.,rp.y,0)).xyz);normal=normalize(mix(normal,wn,pud));`)
        .replace('#include <opaque_fragment>', `{vec4 pc=uRM*vec4(vWP,1.);vec2 ru=pc.xy/pc.w+(normal.xz-upN.xz)*.11;vec3 rc=texture2D(tRef,clamp(ru,.002,.998)).rgb;float F=.06+.94*pow(1.-clamp(dot(normalize(vViewPosition),normal),0.,1.),4.);outgoingLight+=rc*F*mix(.10,1.05,pud)*uOn;float cr=clamp(onda.a*.9+max(onda.r,0.)*.8,0.,1.)*pud;outgoingLight+=(rc*.55+vec3(.030,.034,.042))*cr;}
outgoingLight=mix(outgoingLight,outgoingLight*(1.7/max(1.7,max(outgoingLight.r,outgoingLight.g))),.85);
#include <opaque_fragment>`);
    }; return mat;
  }

  // ---------- catena di post-produzione
  initPost() {
    this.refU = { tRef: { value: null }, uRM: { value: new THREE.Matrix4() }, uT: { value: 0 }, uOn: { value: 1 } }; const t = () => ({ value: null });
    this.mBright = this.fs(`uniform sampler2D t;uniform vec2 px;void main(){vec3 c=vec3(0);for(int y=0;y<2;y++)for(int x=0;x<2;x++){vec3 s=texture2D(t,u+(vec2(x,y)-.5)*px*2.).rgb;s=min(s,vec3(24.));c+=s/(1.+max(s.r,max(s.g,s.b)));}c*=.25;c=c/max(1.-max(c.r,max(c.g,c.b)),.04);float l=max(c.r,max(c.g,c.b));c*=smoothstep(.75,2.2,l);gl_FragColor=vec4(c,1.);}`, { t: t(), px: { value: new THREE.Vector2() } });
    this.mDown = this.fs(`uniform sampler2D t;uniform vec2 px;void main(){vec3 c=texture2D(t,u).rgb*4.;for(int i=0;i<4;i++){vec2 o=vec2(i<2?-1.:1.,(i==0||i==2)?-1.:1.);c+=texture2D(t,u+o*px).rgb;}gl_FragColor=vec4(c/8.,1.);}`, { t: t(), px: { value: new THREE.Vector2() } });
    this.mUp = this.fs(`uniform sampler2D t,b;uniform vec2 px;uniform float k;void main(){vec3 c=vec3(0);for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){float w=float((2-abs(x))*(2-abs(y)));c+=texture2D(t,u+vec2(x,y)*px).rgb*w;}gl_FragColor=vec4(c/16.*k+texture2D(b,u).rgb,1.);}`, { t: t(), b: t(), px: { value: new THREE.Vector2() }, k: { value: .85 } });
    this.mRays = this.fs(`uniform sampler2D t;uniform vec2 s;uniform float k;float h(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);}void main(){vec2 d=(s-u)/28.;vec2 p=u+d*h(gl_FragCoord.xy);vec3 c=vec3(0);float w=1.;for(int i=0;i<28;i++){c+=min(texture2D(t,clamp(p,0.,1.)).rgb,vec3(5.))*w;w*=.955;p+=d;}gl_FragColor=vec4(c/28.*k,1.);}`, { t: t(), s: { value: new THREE.Vector2() }, k: { value: 1 } });
    this.mFinal = this.fs(`uniform sampler2D t,b,r;uniform vec2 px,c0;uniform float time,ca,blur,flash,inv,gray,dark,bloom,rays,ex,sat,con,vig,slow;uniform vec3 tint,lift,fc;
float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
vec3 aces(vec3 x){mat3 a=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777),o=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);x=a*x;vec3 p=x*(x+.0245786)-.000090537,q=x*(.983729*x+.432951)+.238081;return clamp(o*(p/q),0.,1.);}
void main(){vec2 d=u-.5;float R=dot(d,d);vec3 c;if(blur>.001){c=vec3(0);vec2 e=(c0-u)*blur*.16;float j=h(u*917.);for(int i=0;i<12;i++)c+=texture2D(t,u+e*(float(i)+j)/12.).rgb;c/=12.;}else{float k=ca*.012+.0006;c=vec3(texture2D(t,u+d*k*(1.+R*3.)).r,texture2D(t,u).g,texture2D(t,u-d*k*(1.+R*3.)).b);
 vec3 n=(texture2D(t,u+vec2(px.x,0)).rgb+texture2D(t,u-vec2(px.x,0)).rgb+texture2D(t,u+vec2(0,px.y)).rgb+texture2D(t,u-vec2(0,px.y)).rgb)*.25;c=max(c+clamp((c-n)*.35,-.06,.06),0.);}
c+=texture2D(b,u).rgb*bloom*.16+texture2D(r,u).rgb*rays;c*=ex*tint;c=aces(c*1.15)+lift*(1.-c);float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,sat*(1.-gray)*(1.-slow*.75));c=mix(c,c*vec3(.75,.9,1.25),slow*.8);c=clamp((c-.5)*con+.5,0.,1.);
c*=1.-vig*smoothstep(.12,.62,R);c=mix(pow(c,vec3(1./2.2)),fc,flash);if(inv>.5){float q=step(.34,dot(c,vec3(.33)));c=mix(vec3(.9,.03,.08),vec3(0),q);if(inv>1.5)c=vec3(1.-q);}
c+=(h(u*vec2(1511.,977.)+fract(time)*7.)-.5)*.014;c*=1.-dark;gl_FragColor=vec4(c,1.);}`, { t: t(), b: t(), r: t(), px: { value: new THREE.Vector2() }, c0: { value: new THREE.Vector2(.5, .5) }, ...Object.fromEntries(['time', 'ca', 'blur', 'flash', 'inv', 'gray', 'dark', 'bloom', 'rays', 'ex', 'sat', 'con', 'vig', 'slow'].map(k => [k, { value: 0 }])), tint: { value: new THREE.Vector3(1, 1, 1) }, lift: { value: new THREE.Vector3() }, fc: { value: new THREE.Vector3(1, 1, 1) } });
  }
  luna_() { return this.luna || SUN; }
  size(cssW, cssH, q) { // q: moltiplicatore interno, ms: campioni MSAA
    this.cw = cssW; this.ch = cssH; const dpr = Math.min(window.devicePixelRatio || 1, 3.5), ow = Math.round(cssW * dpr), oh = Math.round(cssH * dpr); this.r.setPixelRatio(1); const cap = Math.min(1, 1440 / oh); this.r.setSize(Math.round(ow * cap), Math.round(oh * cap), false);
    let h = q.h ? q.h : oh * q.k; h = Math.min(h, q.h || 1440); const w = Math.round(h * cssW / cssH); h = Math.round(h); this.iw = w; this.ih = h; const mk = (a, b, o = {}) => new THREE.WebGLRenderTarget(Math.max(2, a | 0), Math.max(2, b | 0), { type: THREE.HalfFloatType, depthBuffer: false, ...o });
    this.rt?.dispose(); this.refRT?.dispose(); this.dn?.forEach(x => x.dispose()); this.up?.forEach(x => x.dispose()); this.rayRT?.dispose(); this.rayR2?.dispose();
    this.rt = mk(w, h, { depthBuffer: true, samples: q.ms }); this.refRT = mk(w * q.ref, h * q.ref, { depthBuffer: true }); this.dn = []; this.up = []; let a = w / 2, b = h / 2; for (let i = 0; i < 6; i++) { this.dn.push(mk(a, b)); if (i < 5) this.up.push(mk(a, b)); a /= 2; b /= 2; } this.rayRT = mk(w / 4, h / 4); this.rayR2 = mk(w / 4, h / 4);
    this.refU.tRef.value = this.refRT.texture; this.refOn = q.ref > .05; this.refU.uOn.value = this.refOn ? 1 : 0; this.q = q;
  }
  render(scene, cam, sunVis = 1) {
    const r = this.r, L = this.look, X = this.fx; if (this.skyU) this.skyU.t.value = this.time; this.refU.uT.value = this.time; r.setRenderTarget(this.rt); r.setClearColor(0, 1); r.clear(); r.render(scene, cam);
    const set = (m, t, w, h) => { m.uniforms.t.value = t; m.uniforms.px.value.set(1 / w, 1 / h); }; set(this.mBright, this.rt.texture, this.iw, this.ih); this.pass(this.mBright, this.dn[0]);
    for (let i = 1; i < 6; i++) { set(this.mDown, this.dn[i - 1].texture, this.dn[i - 1].width, this.dn[i - 1].height); this.pass(this.mDown, this.dn[i]); }
    let s = this.dn[5]; for (let i = 4; i >= 0; i--) { set(this.mUp, s.texture, s.width, s.height); this.mUp.uniforms.b.value = this.dn[i].texture; this.mUp.uniforms.k.value = 1; this.pass(this.mUp, this.up[i]); s = this.up[i]; }
    const sp = this.luna_().clone().multiplyScalar(500).add(cam.position).project(cam), f = sp.z < 1 ? Math.max(0, 1 - Math.max(0, Math.max(Math.abs(sp.x), Math.abs(sp.y)) - 1) * 1.2) : 0; this.mRays.uniforms.t.value = this.dn[1].texture; this.mRays.uniforms.s.value.set(sp.x * .5 + .5, sp.y * .5 + .5); this.mRays.uniforms.k.value = f * sunVis; this.pass(this.mRays, this.rayRT); set(this.mDown, this.rayRT.texture, this.rayRT.width / 2, this.rayRT.height / 2); this.pass(this.mDown, this.rayR2);
    const u = this.mFinal.uniforms; u.t.value = this.rt.texture; u.b.value = this.up[0].texture; u.r.value = this.rayR2.texture; u.px.value.set(1 / this.iw, 1 / this.ih); u.time.value = this.time; for (const k of ['ca', 'blur', 'flash', 'inv', 'gray', 'dark', 'slow']) u[k].value = X[k]; u.bloom.value = L.bloom; u.rays.value = L.rays; u.ex.value = L.exp; u.sat.value = L.sat; u.con.value = L.con; u.vig.value = L.vig; u.tint.value.set(...L.tint); u.lift.value.set(...L.lift); this.pass(this.mFinal, null);
  }
}

// ---------- costruttore di geometrie statiche: accumula pezzi per materiale
export class Mesher {
  constructor() { this.b = {}; }
  g(m) { return this.b[m] ||= { p: [], n: [], u: [], c: [], i: [] }; }
  quad(m, a, b, c, d, uw, uh, col = [1, 1, 1], u0 = 0, v0 = 0, col2) { const g = this.g(m), i = g.p.length / 3, e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [d[0] - a[0], d[1] - a[1], d[2] - a[2]]; let n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; const l = Math.hypot(...n) || 1; n = n.map(x => x / l); g.p.push(...a, ...b, ...c, ...d); const t = col2 || col; g.c.push(...col, ...col, ...t, ...t); for (let k = 0; k < 4; k++) g.n.push(...n); g.u.push(u0, v0, u0 + uw, v0, u0 + uw, v0 + uh, u0, v0 + uh); g.i.push(i, i + 1, i + 2, i, i + 2, i + 3); }
  tri(m, a, b, c, uv, col = [1, 1, 1]) { const g = this.g(m), i = g.p.length / 3, e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; let n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; const l = Math.hypot(...n) || 1; n = n.map(x => x / l); g.p.push(...a, ...b, ...c); g.c.push(...col, ...col, ...col); g.n.push(...n, ...n, ...n); g.u.push(...uv); g.i.push(i, i + 1, i + 2); }
  // M: funzione di trasformazione locale->mondo
  box(m, x, y, z, w, h, d, o = {}) { const { col = [1, 1, 1], s = .4, M = q => q, top = 1, bot = 0, ao = 0 } = o, X = w / 2, Z = d / 2, P = (i, j, k) => M([x + i * X, y + j * h, z + k * Z]), r = (x * 3.7 + z * 1.3 + y) % 1, dk = col.map(c => c * (1 - ao));
    this.quad(m, P(-1, 0, 1), P(1, 0, 1), P(1, 1, 1), P(-1, 1, 1), w * s, h * s, dk, r, y * s, col); this.quad(m, P(1, 0, -1), P(-1, 0, -1), P(-1, 1, -1), P(1, 1, -1), w * s, h * s, dk, r, y * s, col); this.quad(m, P(1, 0, 1), P(1, 0, -1), P(1, 1, -1), P(1, 1, 1), d * s, h * s, dk, r, y * s, col); this.quad(m, P(-1, 0, -1), P(-1, 0, 1), P(-1, 1, 1), P(-1, 1, -1), d * s, h * s, dk, r, y * s, col); if (top) this.quad(m, P(-1, 1, 1), P(1, 1, 1), P(1, 1, -1), P(-1, 1, -1), w * s, d * s, col); if (bot) this.quad(m, P(-1, 0, -1), P(1, 0, -1), P(1, 0, 1), P(-1, 0, 1), w * s, d * s, dk); }
  cyl(m, x, y, z, r0, r1, h, n = 8, o = {}) { const { col = [1, 1, 1], s = .4, M = q => q, cap = 1, a0 = Math.PI / n } = o; for (let i = 0; i < n; i++) { const a = a0 + i / n * 6.28318, b = a0 + (i + 1) / n * 6.28318, P = (g, r, yy) => M([x + Math.sin(g) * r, yy, z + Math.cos(g) * r]), w = 6.283 * r0 / n * s; if (r1 > .001) this.quad(m, P(a, r0, y), P(b, r0, y), P(b, r1, y + h), P(a, r1, y + h), w, h * s, col, i * w, y * s); else this.tri(m, P(a, r0, y), P(b, r0, y), P(0, 0, y + h), [i * w, 0, i * w + w, 0, i * w + w / 2, h * s], col); if (cap && r1 > .001) this.tri(m, P(a, r1, y + h), P(b, r1, y + h), P(0, 0, y + h), [0, 0, r1 * s, 0, 0, r1 * s], col); } }
  // divide ogni materiale in zone: la scheda grafica disegna solo quelle davanti alla telecamera
  zone(l = 26) { const N = {}; for (const k in this.b) { const g = this.b[k], ce = {}; for (let t = 0; t < g.i.length; t += 3) { const a = g.i[t], x = g.p[a * 3], z = g.p[a * 3 + 2], q = Math.hypot(x, z - 60) > 150 ? 'L' + Math.floor(Math.atan2(x, z - 60) / .7) : Math.floor(x / l + .5) + ',' + Math.floor(z / l); (ce[q] ||= []).push(a, g.i[t + 1], g.i[t + 2]); } for (const q in ce) { const m = new Map(), n = N[k + '|' + q] = { p: [], n: [], u: [], c: [], i: [] }; for (const v of ce[q]) { let w = m.get(v); if (w === undefined) { w = m.size; m.set(v, w); n.p.push(g.p[v * 3], g.p[v * 3 + 1], g.p[v * 3 + 2]); n.n.push(g.n[v * 3], g.n[v * 3 + 1], g.n[v * 3 + 2]); n.c.push(g.c[v * 3], g.c[v * 3 + 1], g.c[v * 3 + 2]); n.u.push(g.u[v * 2], g.u[v * 2 + 1]); } n.i.push(w); } } } this.b = N; return this; }
  build(mats, grp, o = {}) { if (o.zona) this.zone(o.zona); for (const kz in this.b) { const [k, zn] = kz.split('|'), g = this.b[kz]; const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(g.p, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(g.n, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(g.u, 2)); G.setAttribute('color', new THREE.Float32BufferAttribute(g.c, 3)); G.setIndex(g.i); const m = new THREE.Mesh(G, mats[k]); m.castShadow = o.shadow !== false && !mats[k].emissiveMap; m.receiveShadow = true; m.name = k; if (zn) { G.computeBoundingSphere(); m.userData.zona = G.boundingSphere; m.userData.lon = zn[0] === 'L'; o.lista?.push(m); } grp.add(m); } this.b = {}; return grp; }
}
