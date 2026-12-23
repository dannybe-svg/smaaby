// Renderer, lys, himmel, vand, bjergpanorama og det fælles materiale.
import * as THREE from 'three';
import { N, CS, toGrid, hash, noise } from './world.js';
import { buildChunk, CH, NC, Geo, col } from './mesher.js';

export const TIMES = ['Morgen', 'Dag', 'Aften', 'Nat'];
export const SEASONS = ['Forår', 'Sommer', 'Efterår', 'Vinter'];
const ENV = [
  { sun: [0.75, 0.42, 0.45], sc: '#ffd9b0', si: 2.5, hs: '#cfe0f0', hg: '#b9a58c', hi: 1.55, top: '#7fb4d8', hor: '#ffe0c4', sea: '#4f9aa8', shal: '#9fd6cb', mt: '#8fa9c2', n: 0 },
  { sun: [0.45, 0.85, 0.35], sc: '#fff3dc', si: 2.8, hs: '#d8ecfa', hg: '#b8b08e', hi: 1.6, top: '#5aa7dc', hor: '#d9eef2', sea: '#3d8fa8', shal: '#8fd6cd', mt: '#8bb0c6', n: 0 },
  { sun: [-0.8, 0.26, -0.4], sc: '#ffae70', si: 2.7, hs: '#c9b4cf', hg: '#a88672', hi: 1.25, top: '#5c6fa8', hor: '#ffbd8a', sea: '#4a6f92', shal: '#d6a79c', mt: '#80749f', n: 0.62 },
  { sun: [-0.35, 0.7, 0.5], sc: '#9db8ee', si: 0.95, hs: '#8297cc', hg: '#565a80', hi: 1.45, top: '#131d3f', hor: '#415583', sea: '#203b62', shal: '#3f6888', mt: '#2f416b', n: 1 },
];
const C = (h) => new THREE.Color(h);
const lerp = THREE.MathUtils.lerp;

export class Scene {
  constructor(canvas) {
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.maxPR = Math.min(window.devicePixelRatio || 1, 2); this.pr = this.maxPR;
    r.setPixelRatio(this.pr);
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.shadowMap.autoUpdate = false;
    this.scene = new THREE.Scene(); this.scene.fog = new THREE.Fog('#fff', 170, 760);
    this.camera = new THREE.PerspectiveCamera(45, 1, 0.3, 1600);
    this.u = {
      uTime: { value: 0 }, uNight: { value: 0 }, uSnow: { value: 0 }, uAutumn: { value: 0 }, uSpring: { value: 0 },
      uPops: { value: Array.from({ length: 6 }, () => new THREE.Vector4(1e6, 1e6, -99, 0)) }, uPopK: { value: [0, 0, 0, 0, 0, 0] },
    };
    this.popI = 0;
    this.sun = new THREE.DirectionalLight('#fff', 2);
    this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048);
    const s = this.sun.shadow.camera; s.left = s.bottom = -118; s.right = s.top = 118; s.near = 10; s.far = 480;
    this.sun.shadow.normalBias = 0.12; this.sun.shadow.bias = -0.0004;
    this.hemi = new THREE.HemisphereLight('#fff', '#888', 1);
    this.scene.add(this.sun, this.sun.target, this.hemi);
    this.material = this.makeMaterial();
    this.chunks = new Array(NC * NC).fill(null);
    this.world3 = new THREE.Group(); this.scene.add(this.world3);
    this.makeSky(); this.makeWater(); this.makeMountains(); this.makeClouds();
    this.env = null; this.time = 1; this.season = 1; this.seasonV = [0, 0, 0];
    this.fxDirty = true;
  }

  makeMaterial() {
    const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.u);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
        attribute float aMat; attribute vec2 aCell; uniform float uTime; uniform vec4 uPops[6]; uniform float uPopK[6];
        varying float vMat; varying vec3 vW; varying vec3 vWN;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
        for (int i = 0; i < 6; i++) {
          float t = uTime - uPops[i].z;
          if (t >= 0. && t < 1. && abs(aCell.x - uPops[i].x) + abs(aCell.y - uPops[i].y) < .02) {
            float s = uPopK[i] < .5 ? 1. - exp(-7. * t) * cos(17. * t) : 1. + exp(-6. * t) * sin(20. * t) * .16;
            transformed.y = uPops[i].w + (transformed.y - uPops[i].w) * s;
            transformed.xz = aCell + (transformed.xz - aCell) * mix(1., 2. - s, .55) * (uPopK[i] < .5 ? min(1., t * 9.) : 1.);
          }
        }
        vMat = aMat; vW = (modelMatrix * vec4(transformed, 1.)).xyz; vWN = normalize(mat3(modelMatrix) * normal);`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        uniform float uNight, uSnow, uAutumn, uSpring; varying float vMat; varying vec3 vW; varying vec3 vWN;
        float h21(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
        float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
        bool isM(float k) { return abs(vMat - k) < .05; }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 dc = diffuseColor.rgb; float dist = length(vW - cameraPosition), near = 1. - smoothstep(35., 130., dist);
        float along = abs(vWN.x) > abs(vWN.z) ? vW.z : vW.x; float snowAmt = 1.;
        if (isM(2.)) { float y = vW.y * 3.1, row = floor(y); float a = along * 2.6 + mod(row, 2.) * .5;
          dc *= mix(1., (.8 + .24 * smoothstep(0., .4, fract(y))) * (.93 + .13 * h21(vec2(floor(a), row))), .35 + .65 * near); }
        else if (isM(1.)) { dc *= .965 + .07 * vn(vec2(along, vW.y) * 1.3); }
        else if (isM(3.)) { vec2 p = vW.xz * 1.55; p.x += .5 * mod(floor(p.y), 2.); vec2 f = abs(fract(p) - .5); float gap = smoothstep(.5, .4, max(f.x, f.y));
          dc *= mix(1., (.74 + .26 * gap) * (.9 + .2 * h21(floor(p))), near); snowAmt = .42; }
        else if (isM(4.)) { float n = vn(vW.xz * .9) * .6 + vn(vW.xz * 3.7) * .4; dc *= .9 + .2 * n;
          dc = mix(dc, dc * vec3(1.16, .98, .62), uAutumn * (.45 + .4 * n)); dc = mix(dc, dc * vec3(.97, 1.1, .86), uSpring); }
        else if (isM(6.)) { float q = h21(floor(vW.xz / 3.3)); vec3 a = mix(vec3(.78, .24, .06), vec3(.86, .5, .08), q); dc = mix(dc, a * (.55 + dc.g * 1.6), uAutumn * .9);
          vec3 b = mix(vec3(.96, .55, .66), vec3(.62, .8, .32), step(.4, q)); dc = mix(dc, b * (.45 + dc.g * 1.7), uSpring * .8); dc = mix(dc, vec3(.42, .33, .27), uSnow * .55); }
        else if (isM(7.)) { float y = fract((vW.x + vW.z * .35) * 2.2); dc *= mix(1., .78 + .22 * smoothstep(0., .12, y), near) * (.94 + .1 * h21(vec2(floor((vW.x + vW.z * .35) * 2.2), 2.))); }
        else if (isM(8.)) { vec2 p = vec2(along * .95, vW.y * 2.1); p.x += .5 * mod(floor(p.y), 2.); vec2 f = abs(fract(p) - .5); dc *= mix(1., (.8 + .2 * smoothstep(.5, .42, max(f.x, f.y))) * (.92 + .16 * h21(floor(p))), near); }
        else if (isM(9.)) { dc *= .85 + .3 * vn(vW.xz * 5.); }
        float glass = step(4.95, vMat) * step(vMat, 5.95) * (1. - step(5.96, vMat)); float lit = glass > .5 ? clamp((vMat - 5.) / .9, 0., 1.) : 0.;
        if (glass > .5) { dc = mix(dc, dc * vec3(.35, .4, .6), uNight * (1. - lit)); snowAmt = 0.; }
        float sn = uSnow * snowAmt * smoothstep(.42, .72, vWN.y + (vn(vW.xz * 1.7) - .5) * .25) * step(.25, vW.y);
        diffuseColor.rgb = mix(dc, vec3(.9, .94, 1.), sn * .94);`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += vec3(1., .58, .2) * lit * uNight * 1.15;`);
    };
    return m;
  }

  makeSky() {
    this.skyU = { top: { value: C('#5af') }, hor: { value: C('#def') }, sunD: { value: new THREE.Vector3(0, 1, 0) }, sunC: { value: C('#fff') }, night: { value: 0 }, uTime: this.u.uTime };
    const m = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.skyU,
      vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader: `varying vec3 d; uniform vec3 top, hor, sunD, sunC; uniform float night, uTime;
      float h(vec3 p){ return fract(sin(dot(p, vec3(12.99,78.23,37.7)))*43758.5); }
      void main(){ vec3 n = normalize(d); float y = max(n.y, 0.);
        vec3 c = mix(hor, top, 1. - pow(1. - y, 3.2)); float s = max(dot(n, sunD), 0.);
        c += sunC * (pow(s, 14.) * .22 + pow(s, 90.) * .2) * (1. - night * .75);
        c = mix(c, mix(vec3(1.,.97,.88), vec3(.93,.95,1.), night), smoothstep(.9986, .9990, s));
        vec3 g = n * 150.; float st = h(floor(g)); vec3 f = fract(g) - .5;
        c += vec3(.9,.95,1.) * step(.9965, st) * smoothstep(.36, .05, length(f)) * smoothstep(.05, .35, n.y) * smoothstep(.7, 1., night) * (.65 + .35 * sin(uTime * 1.5 + st * 9000.));
        gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
      }`,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1300, 32, 20), m); this.sky.renderOrder = -10; this.sky.frustumCulled = false; this.scene.add(this.sky);
  }

  makeWater() {
    const R = this.HR = 180, half = this.HH = N * CS / 2 + 12;
    this.hData = new Uint8Array(R * R * 4);
    this.hTex = new THREE.DataTexture(this.hData, R, R); this.hTex.magFilter = this.hTex.minFilter = THREE.LinearFilter;
    // Forudberegn gitterkoordinat for hver texel; det dyre er omregningen, ikke højden.
    this.hGrid = new Float32Array(R * R * 2);
    for (let y = 0; y < R; y++) for (let x = 0; x < R; x++) { const g = toGrid(((x + 0.5) / R * 2 - 1) * half, ((y + 0.5) / R * 2 - 1) * half); this.hGrid.set(g, (y * R + x) * 2); }
    this.wU = { hT: { value: this.hTex }, hw: { value: half }, uTime: this.u.uTime, deep: { value: C('#38a') }, shal: { value: C('#8dc') }, hor: { value: C('#fff') }, sunD: this.skyU.sunD, sunC: { value: C('#fff') }, night: this.u.uNight, snow: this.u.uSnow };
    const m = new THREE.ShaderMaterial({
      transparent: true, uniforms: this.wU,
      vertexShader: 'varying vec3 w; void main(){ vec4 p = modelMatrix * vec4(position,1.); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
      fragmentShader: `varying vec3 w; uniform sampler2D hT; uniform float hw, uTime, night, snow; uniform vec3 deep, shal, hor, sunD, sunC;
      float h(vec2 p){ p = fract(p*vec2(123.34,345.45)); p += dot(p,p+34.345); return fract(p.x*p.y); }
      float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){ vec2 uv = w.xz / hw * .5 + .5; float inb = step(0., uv.x) * step(uv.x, 1.) * step(0., uv.y) * step(uv.y, 1.);
        float bed = inb > .5 ? texture2D(hT, uv).r * 3. - 2. : -2.; float dep = clamp(-bed, 0., 1.7);
        float a = n(w.xz * .55 + vec2(uTime * .25, uTime * .17)), b = n(w.xz * 1.4 - vec2(uTime * .3, uTime * .1));
        vec3 V = normalize(cameraPosition - w); float dist = length(cameraPosition - w), nr = 1. - smoothstep(50., 260., dist);
        vec3 c = mix(shal, deep, smoothstep(.05, 1.5, dep)); c *= 1. + (a * .6 + b * .4 - .5) * .13 * nr;
        float fr = pow(1. - max(V.y, 0.), 4.); c = mix(c, hor, fr * .62);
        float edge = dep + (a - .5) * .22; float foam = smoothstep(.17, .09, edge);
        float ring = smoothstep(.07, .0, abs(fract(dep * 1.25 - uTime * .1) - .5) - .015) * smoothstep(1.05, .35, dep) * smoothstep(.45, .62, a);
        c = mix(c, mix(vec3(1.), vec3(.6,.7,.9), night), clamp(foam * .85 + ring * .4, 0., 1.) * inb);
        vec3 nn = normalize(vec3((a - .5) * .5, 1., (b - .5) * .5)); vec3 H = normalize(V + sunD); float sp = pow(max(dot(nn, H), 0.), 160.);
        c += sunC * smoothstep(.35, .8, sp) * .5 * smoothstep(420., 60., dist);
        float path = pow(max(dot(normalize(vec2(-V.x, -V.z)), normalize(sunD.xz + 1e-4)), 0.), 60.) * fr * step(.55, b) * (1. - smoothstep(.3, .8, sunD.y)); c += sunC * path * .35;
        c = mix(c, hor, smoothstep(230., 900., dist));
        gl_FragColor = vec4(c, inb > .5 ? mix(.62, .97, smoothstep(.1, 1.2, dep)) : 1.);
        #include <colorspace_fragment>
      }`,
    });
    this.water = new THREE.Mesh(new THREE.CircleGeometry(1250, 48).rotateX(-Math.PI / 2), m); this.water.renderOrder = 1; this.scene.add(this.water);
  }
  bakeHeights(w) {
    const R = this.HR, g = this.hGrid, d = this.hData;
    for (let k = 0; k < R * R; k++) {
      const gx = g[k * 2], gy = g[k * 2 + 1], h = gx < 0 || gy < 0 || gx > N || gy > N ? -2 : w.height(gx, gy);
      d[k * 4] = Math.max(0, Math.min(255, (h + 2) / 3 * 255)); d[k * 4 + 3] = 255;
    }
    this.hTex.needsUpdate = true;
  }

  makeMountains() {
    this.mts = [];
    for (let q = 0; q < 4; q++) {
      const R = 420 + q * 150, seg = 220, pos = [], idx = [], H = 26 + q * 34;
      for (let k = 0; k <= seg; k++) {
        const a = k / seg * Math.PI * 2, X = Math.cos(a) * 3, Y = Math.sin(a) * 3;
        const ridge = 1 - Math.abs(noise(X * (1.5 + q * 0.4) + 50, Y * (1.5 + q * 0.4) + 50, q + 5) * 2 - 1);
        const gap = noise(X * 0.55 + 20, Y * 0.55 + 20, q + 30);
        const h = Math.max(-3, H * (ridge * 0.85 + noise(X * 7 + 90, Y * 7 + 90, q) * 0.28) * Math.max(0, Math.min(1.35, (gap - 0.22) * 2.7)) - 2);
        pos.push(Math.cos(a) * R, -4, Math.sin(a) * R, Math.cos(a) * R, h, Math.sin(a) * R);
        if (k < seg) idx.push(k * 2, k * 2 + 1, k * 2 + 2, k * 2 + 1, k * 2 + 3, k * 2 + 2);
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
      const u = { c: { value: C('#89a') }, hor: { value: C('#fff') }, H: { value: H }, snow: this.u.uSnow };
      const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: u, vertexShader: 'varying float y; varying vec3 w; void main(){ y = position.y; w = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: `varying float y; varying vec3 w; uniform vec3 c, hor; uniform float H, snow; void main(){ vec3 k = mix(hor, c, smoothstep(-6., H * .6, y));
          float cap = smoothstep(H * .52, H * .56, y + (sin(w.x * .031 + w.z * .043) + sin(w.x * .083 - w.z * .061) * .5) * H * .05); k = mix(k, mix(k, hor * 1.12, .7), cap * (step(50., H) * .35 + .5 * snow)); gl_FragColor = vec4(k, 1.);
          #include <colorspace_fragment>
        }` });
      const mesh = new THREE.Mesh(g, m); mesh.renderOrder = -9 + (3 - q); mesh.frustumCulled = false; this.scene.add(mesh); this.mts.push({ u, q });
    }
  }
  makeClouds() {
    this.clouds = new THREE.Group(); this.cloudMat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, transparent: true, opacity: 0.92 });
    for (let k = 0; k < 11; k++) {
      const g = new Geo(), n = 4 + Math.floor(hash(k, 1) * 4);
      for (let q = 0; q < n; q++) { const r = 7 + hash(k, q, 2) * 8; g.blob((q - n / 2) * 10, r * 0.25, (hash(k, q, 3) - 0.5) * 9, r, r * 0.55, [1, 1, 1], 0, q + k, 9); }
      const m = new THREE.Mesh(g.build(), this.cloudMat), a = k / 11 * 6.283 + hash(k, 4), R = 210 + hash(k, 5) * 300;
      m.position.set(Math.cos(a) * R, 74 + hash(k, 6) * 75, Math.sin(a) * R); m.scale.setScalar(0.8 + hash(k, 7) * 0.9); m.rotation.y = -a + Math.PI / 2; this.clouds.add(m);
    }
    this.scene.add(this.clouds);
  }

  setEnv(time, season, instant) { this.time = time; this.season = season; if (instant) this.env = null; this.envT = 0; this.envActive = true; }
  stepEnv(dt) {
    if (!this.envActive) return;
    const t = ENV[this.time], first = !this.env, k = first ? 1 : Math.min(1, dt * 2.2);
    if (first) this.env = { sun: new THREE.Vector3(...t.sun).normalize(), sc: C(t.sc), si: t.si, hs: C(t.hs), hg: C(t.hg), hi: t.hi, top: C(t.top), hor: C(t.hor), sea: C(t.sea), shal: C(t.shal), mt: C(t.mt), n: t.n };
    const e = this.env;
    e.sun.lerp(new THREE.Vector3(...t.sun).normalize(), k).normalize();
    for (const q of ['sc', 'hs', 'hg', 'top', 'hor', 'sea', 'shal', 'mt']) e[q].lerp(C(t[q]), k);
    for (const q of ['si', 'hi', 'n']) e[q] = lerp(e[q], t[q], k);
    const S = [this.season === 0 ? 1 : 0, this.season === 2 ? 1 : 0, this.season === 3 ? 1 : 0];
    this.seasonV = this.seasonV.map((v, i) => lerp(v, S[i], k));
    this.u.uSpring.value = this.seasonV[0]; this.u.uAutumn.value = this.seasonV[1]; this.u.uSnow.value = this.seasonV[2]; this.u.uNight.value = e.n;
    this.sun.position.copy(e.sun).multiplyScalar(240); this.sun.color.copy(e.sc); this.sun.intensity = e.si;
    this.hemi.color.copy(e.hs); this.hemi.groundColor.copy(e.hg); this.hemi.intensity = e.hi;
    this.scene.fog.color.copy(e.hor); const s = this.skyU; s.top.value.copy(e.top); s.hor.value.copy(e.hor); s.sunD.value.copy(e.sun); s.sunC.value.copy(e.sc); s.night.value = e.n;
    this.wU.deep.value.copy(e.sea); this.wU.shal.value.copy(e.shal); this.wU.hor.value.copy(e.hor); this.wU.sunC.value.copy(e.sc);
    for (const m of this.mts) { m.u.c.value.copy(e.mt).lerp(e.hor, m.q * 0.2); m.u.hor.value.copy(e.hor); }
    this.cloudMat.color.copy(e.hor).lerp(C('#ffffff'), 0.55 * (1 - e.n)); this.cloudMat.opacity = 0.92 - e.n * 0.35;
    this.renderer.shadowMap.needsUpdate = true;
    this.envT += dt; if (this.envT > 2.6 || first) { this.envActive = this.envT < 2.6 && !first; }
  }

  rebuild(w, dirty) {
    for (const id of dirty) {
      const cx = id % NC, cy = Math.floor(id / NC), { geometry, fx } = buildChunk(w, cx, cy);
      let c = this.chunks[id];
      if (!c) { const mesh = new THREE.Mesh(geometry, this.material); mesh.castShadow = mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; this.world3.add(mesh); c = this.chunks[id] = { mesh, fx }; }
      else { c.mesh.geometry.dispose(); c.mesh.geometry = geometry; c.fx = fx; }
    }
    this.renderer.shadowMap.needsUpdate = true; this.fxDirty = true;
  }
  allFx() { return this.chunks.flatMap((c) => (c ? c.fx : [])); }
  pop(x, z, y, wobble) { const k = this.popI++ % 6; this.u.uPops.value[k].set(x, z, this.u.uTime.value, y); this.u.uPopK.value[k] = wobble ? 1 : 0; }

  resize(w, h) {
    this.w = w; this.h = h; this.renderer.setPixelRatio(this.pr); this.renderer.setSize(w, h, false); this.camera.aspect = w / h;
  }
  // Panorama-brændvidde: hold en bred vandret synsvinkel, også i højformat.
  setFov(hdeg, vmax = 64) {
    const a = this.camera.aspect, v = 2 * Math.atan(Math.tan(hdeg * Math.PI / 360) / a) * 180 / Math.PI;
    const f = Math.max(28, Math.min(vmax, v)); if (Math.abs(this.camera.fov - f) > 0.01 || this.lastA !== a) { this.camera.fov = f; this.lastA = a; this.camera.updateProjectionMatrix(); }
  }
  render(dt) {
    this.u.uTime.value += dt; this.stepEnv(dt);
    this.clouds.rotation.y += dt * 0.0022; this.sky.position.copy(this.camera.position); this.water.position.set(0, 0, 0);
    this.renderer.render(this.scene, this.camera);
  }
  thumb() {
    this.renderer.render(this.scene, this.camera);
    const c = document.createElement('canvas'), s = this.renderer.domElement; c.width = 360; c.height = 220;
    const k = Math.max(360 / s.width, 220 / s.height), sw = 360 / k, sh = 220 / k;
    c.getContext('2d').drawImage(s, (s.width - sw) / 2, Math.max(0, (s.height - sh) * 0.45), sw, sh, 0, 0, 360, 220);
    return c.toDataURL('image/jpeg', 0.72);
  }
  photo() {
    this.renderer.render(this.scene, this.camera);
    const s = this.renderer.domElement, c = document.createElement('canvas'); c.width = s.width; c.height = s.height; c.getContext('2d').drawImage(s, 0, 0); return c;
  }
  // 360° cylindrisk panorama syet af smalle lodrette strimler.
  panorama(pos) {
    const n = 32, sw = 150, H = 900, step = Math.PI * 2 / n, f = sw / 2 / Math.tan(step / 2);
    const out = document.createElement('canvas'); out.width = n * sw; out.height = H; const x = out.getContext('2d');
    const cam = new THREE.PerspectiveCamera(2 * Math.atan(H / 2 / f) * 180 / Math.PI, sw / H, 0.3, 1600); cam.position.copy(pos);
    this.sky.position.copy(pos); this.renderer.setPixelRatio(1); this.renderer.setSize(sw, H, false);
    for (let k = 0; k < n; k++) { cam.rotation.set(0, -k * step, 0, 'YXZ'); cam.updateMatrixWorld(); this.renderer.render(this.scene, cam); x.drawImage(this.renderer.domElement, k * sw, 0); }
    this.resize(this.w, this.h); return out;
  }
}
export { col };
