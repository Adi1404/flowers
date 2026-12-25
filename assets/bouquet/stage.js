// A full-screen 3D stage for one bouquet: renderer, camera, lights, the look's
// finishing pass, the opening timeline and the camera moves. Her page, the
// studio preview and the gallery pictures all use it.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { clamp, lerp, easeInOutCubic } from './geo.js';
import { buildBouquet, buildFall } from './bouquet.js';
import { buildWords, loadWordsFont, wordsOf } from './words.js';
import { buildLetters, loadLettersFont } from './letters.js';
import { LOOK3D, MaterialBank, makeBackground, FinalShader, srgbVec } from './looks.js';
import { FLOWERS, backgroundOf, colourOf, mainFlower, is3d } from './catalog.js';

const TIERS = [
  { dpr: 2, samples: 4, bloom: true },
  { dpr: 1.5, samples: 4, bloom: true },
  { dpr: 1.25, samples: 2, bloom: true },
  { dpr: 1, samples: 0, bloom: false },
];
export const CARD_AT = 6.6; // when the message card comes in
export const DONE_AT = 9; // everything has opened by now
const ROTATE_AT = 8;
// a bouquet's timeline and camera move; "written in light" brings its own
const TIMES = { card: CARD_AT, done: DONE_AT, rotate: ROTATE_AT };
const INTRO = { az: -0.65, el: -0.13, d: 1.16, len: 4.6 };
const FOV = 32;
const NO_MARGIN = { top: 0.05, bottom: 0.05, left: 0.04, right: 0.04 };
const isWords = (spec) => spec?.arrangement === 'words';
const isLetters = (spec) => spec?.arrangement === 'letters';
// the look a spec is drawn in: written words and letters bring their own
const lookOf = (spec) => (isWords(spec) ? 'glow' : isLetters(spec) ? 'letters' : is3d(spec.look) ? spec.look : 'real');

export function canDo3D() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGL2RenderingContext && c.getContext('webgl2'));
  } catch (e) {
    return false;
  }
}

export class Stage3D {
  // opts: interactive (drag to turn), frame(cardShown, w, h) -> margins as parts
  // of the screen, onCard(), onTouch(), onLost(), lite (cheaper glass), still
  // (no animation loop: for pictures)
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    this.opts = { interactive: true, ...opts };
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.coarse = matchMedia('(pointer: coarse)').matches;
    this.lite = opts.lite ?? this.coarse;
    this.tier = opts.tier ?? (this.coarse ? 1 : 0);
    this.T = 0;
    this.time = 0;
    this.cardShown = false;
    this.glide = 1; // 0 -> 1 while the picture moves to new margins
    this.from = null; // the margins it moves from
    this.cur = null; // the margins used last
    this.touched = false;
    this.lastTouch = -1e9;
    this.running = false;
    this.spec = null;
    this.her = ''; // her name, for {her} in written words
    this.drag = null; // the finger or mouse button that is down
    this.swayT = 0;

    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, powerPreference: 'high-performance' }));
    r.outputColorSpace = THREE.SRGBColorSpace;
    this.size = new THREE.Vector2();
    this.measureCanvas();
    r.setPixelRatio(this.pr());
    r.setSize(this.w, this.h, false);

    const scene = (this.scene = new THREE.Scene());
    const camera = (this.camera = new THREE.PerspectiveCamera(FOV, this.w / this.h, 0.1, 60));
    camera.position.set(0, 0.5, 5);
    scene.add(camera);
    // the lights ride with the camera, so the side you look at is always lit
    this.hemi = new THREE.HemisphereLight();
    this.key = new THREE.DirectionalLight();
    this.rim = new THREE.DirectionalLight();
    this.fill = new THREE.DirectionalLight();
    this.key.position.set(2.4, 3.4, 1.2);
    this.fill.position.set(-2.8, -0.4, 1.4);
    scene.add(this.hemi);
    camera.add(this.key, this.rim, this.fill);

    const pmrem = new THREE.PMREMGenerator(r);
    this.envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.bg = makeBackground();
    scene.add(this.bg.mesh);
    this.bank = new MaterialBank();
    this.normalMat = new THREE.MeshNormalMaterial({ side: THREE.DoubleSide });

    this.renderPass = new RenderPass(scene, camera);
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.16, 0.5, 0.9);
    this.outputPass = new OutputPass();
    this.finalPass = new ShaderPass(FinalShader);
    this.buildPost();

    this.fit = { d: 4, box: new THREE.Box3(new THREE.Vector3(-0.9, -1.2, -0.9), new THREE.Vector3(0.9, 0.9, 0.9)), tall: 2.1, centre: new THREE.Vector3(0, -0.15, 0), target: new THREE.Vector3() };
    if (this.opts.interactive) {
      const c = (this.controls = new OrbitControls(camera, canvas));
      c.enableDamping = true;
      c.dampingFactor = 0.08;
      c.enablePan = false;
      c.rotateSpeed = 0.75;
      c.zoomSpeed = 0.8;
      c.minPolarAngle = 0.45;
      c.maxPolarAngle = 1.95;
      c.autoRotateSpeed = 1.2;
      c.addEventListener('start', () => {
        // a drag (or the wheel) takes the camera over; a tap alone does not
        if (!this.drag) this.touched = true;
        this.lastTouch = performance.now();
        this.opts.onTouch?.();
      });
      c.addEventListener('end', () => (this.lastTouch = performance.now()));
      const ndc = (e) => {
        const r = canvas.getBoundingClientRect();
        return { x: ((e.clientX - r.left) / Math.max(1, r.width)) * 2 - 1, y: -((e.clientY - r.top) / Math.max(1, r.height)) * 2 + 1 };
      };
      this.onDown = (e) => { this.drag = { x: e.clientX, y: e.clientY, moved: false }; };
      this.onMove = (e) => {
        const d = this.drag;
        if (d && !d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8) {
          d.moved = true;
          this.touched = true;
        }
        this.bouquet?.hover?.(ndc(e), this.camera, this.time);
      };
      this.onUp = (e) => {
        const d = this.drag;
        this.drag = null;
        if (d && !d.moved) this.bouquet?.tap?.(ndc(e), this.camera, this.time);
      };
      this.onLeave = () => this.bouquet?.hover?.(null);
      canvas.addEventListener('pointerdown', this.onDown);
      canvas.addEventListener('pointermove', this.onMove);
      canvas.addEventListener('pointerup', this.onUp);
      canvas.addEventListener('pointercancel', this.onLeave);
      canvas.addEventListener('pointerleave', this.onLeave);
    }

    this.meter = { t0: 0, n: 0 };
    this.frame = this.frame.bind(this);
    this.onVis = () => {
      if (!this.running) return;
      if (document.hidden) this.renderer.setAnimationLoop(null);
      else {
        this.last = performance.now();
        this.renderer.setAnimationLoop(this.frame);
      }
    };
    document.addEventListener('visibilitychange', this.onVis);
    this.onLost = (e) => {
      e.preventDefault();
      this.stop();
      this.opts.onLost?.();
    };
    canvas.addEventListener('webglcontextlost', this.onLost);
    if (!this.opts.still && window.ResizeObserver) {
      let queued = false;
      this.ro = new ResizeObserver(() => {
        if (queued) return;
        queued = true;
        requestAnimationFrame(() => {
          queued = false;
          this.resize();
        });
      });
      this.ro.observe(canvas);
    }
  }

  pr() {
    return Math.min(window.devicePixelRatio || 1, TIERS[this.tier].dpr);
  }
  measureCanvas() {
    this.w = Math.max(1, Math.round(this.canvas.clientWidth || innerWidth));
    this.h = Math.max(1, Math.round(this.canvas.clientHeight || innerHeight));
  }

  // post-processing: scene -> (bloom) -> tone map -> ink / halftone / paint / grain
  buildPost() {
    const r = this.renderer;
    this.composer?.dispose();
    this.normalRT?.dispose();
    r.getDrawingBufferSize(this.size);
    const { x, y } = this.size;
    this.composer = new EffectComposer(r, new THREE.WebGLRenderTarget(x, y, { type: THREE.HalfFloatType, samples: TIERS[this.tier].samples }));
    this.composer.setPixelRatio(r.getPixelRatio());
    this.composer.setSize(this.w, this.h);
    this.normalRT = new THREE.WebGLRenderTarget(x, y, { depthTexture: new THREE.DepthTexture(x, y) });
    this.finalPass.uniforms.tNormal.value = this.normalRT.texture;
    this.finalPass.uniforms.tDepth.value = this.normalRT.depthTexture;
    this.setPasses();
    this.sizeUniforms();
  }
  setPasses() {
    const c = this.composer, L = LOOK3D[this.look || 'real'];
    c.passes.length = 0;
    c.addPass(this.renderPass);
    if (L.bloom && TIERS[this.tier].bloom) {
      this.bloomPass.strength = L.bloom;
      this.bloomPass.radius = L.bloomRadius ?? 0.5;
      this.bloomPass.threshold = L.bloomThreshold ?? 0.9;
      c.addPass(this.bloomPass);
    }
    c.addPass(this.outputPass);
    c.addPass(this.finalPass);
  }
  sizeUniforms() {
    this.renderer.getDrawingBufferSize(this.size);
    const L = LOOK3D[this.look || 'real'], dpr = this.renderer.getPixelRatio(), u = this.finalPass.uniforms;
    u.uRes.value.copy(this.size);
    u.uInkW.value = (L.inkW || 1) * dpr;
    u.uDot.value = (L.dot || 6) * dpr;
    u.uDpr.value = dpr;
    u.uNear.value = this.camera.near;
    u.uFar.value = this.camera.far;
  }

  setLook(id) {
    if (!LOOK3D[id]) id = 'real';
    this.look = id;
    const L = LOOK3D[id], r = this.renderer;
    r.toneMapping = L.tone;
    r.toneMappingExposure = L.exposure;
    this.scene.environment = L.env ? this.envTex : null;
    this.scene.environmentIntensity = L.env || 0;
    const { hemi: h, key: k, rim: m, fill: f } = L.lights;
    this.hemi.color.set(h[0]);
    this.hemi.groundColor.set(h[1]);
    this.hemi.intensity = h[2];
    this.key.color.set(k[0]);
    this.key.intensity = k[1];
    this.rim.color.set(m[0]);
    this.rim.intensity = m[1];
    this.fill.color.set(f[0]);
    this.fill.intensity = f[1];
    const u = this.finalPass.uniforms;
    u.uInk.value = L.ink ? 1 : 0;
    u.uInkColor.value.copy(srgbVec(L.inkColor || '#000000'));
    u.uHalf.value = L.half ? 1 : 0;
    u.uVig.value = L.vignette;
    u.uGrain.value = L.grain;
    u.uSat.value = L.sat;
    u.uMode.value = L.mode || 0;
    this.sizeUniforms();
    this.setPasses();
  }

  // the timeline of what is on the stage (seconds)
  get times() {
    return this.bouquet?.times || TIMES;
  }

  // Build the bouquet for a spec. With play false it shows the finished bouquet;
  // with hold it gets ready and draws the first moment, then waits for start().
  async show(spec, { play = true, hold = false } = {}) {
    this.spec = spec;
    const words = isWords(spec), letters = isLetters(spec);
    if (words || letters) {
      await (words ? loadWordsFont(wordsOf(spec, this.her)) : loadLettersFont(spec, this.her));
      if (this.spec !== spec) return; // a newer one came in meanwhile
    }
    const look = lookOf(spec);
    this.disposeBouquet();
    const detail = this.tier >= 3 ? 1 : 2;
    this.bouquet = words ? this.buildWords(spec) : letters ? this.buildLetters(spec) : buildBouquet(spec, { detail });
    this.scene.add(this.bouquet.root);
    if (!words && !letters && spec.petals !== false) {
      this.fall = buildFall({ count: this.reduced ? 10 : this.coarse ? 24 : 34, seed: 5 });
      this.scene.add(this.fall.mesh);
    }
    this.setLook(look);
    this.applyMaterials();
    this.setBackground(spec);
    this.limitControls();
    this.elev = this.bouquet.elevation;
    this.measure();
    // the first frame past the card's time calls onCard; starting there, the card is in at once
    this.T = play && !this.reduced ? 0 : this.times.done;
    this.cardShown = this.T >= this.times.card;
    this.glide = 1;
    this.from = null;
    this.refit(true);
    this.introCam = play && !this.reduced && !this.touched;
    this.fall?.reset();
    this.pose();
    if (this.cardShown) this.opts.onCard?.();
    if (!this.opts.still) {
      try {
        await this.renderer.compileAsync(this.scene, this.camera);
      } catch (e) {
        /* compiles on first draw instead */
      }
      if (this.spec !== spec) return; // a newer one came in while compiling
      if (hold) this.draw(0);
      else this.start();
    }
  }

  applyMaterials() {
    const { bank, look, lite } = this;
    this.bouquet.setMaterials((d) => bank.get(look, d, lite));
    if (this.fall) this.fall.mesh.material = bank.get(look, { role: 'fall', kind: this.bouquet.main.kind, ci: this.bouquet.main.ci }, lite);
  }

  // written words, laid out for the shape of the screen
  buildWords(spec, aspect = this.w / this.h) {
    const b = buildWords(spec, { aspect, coarse: this.coarse || this.tier >= 2, her: this.her });
    b.setTier?.(this.tier);
    b.aspect = aspect;
    return b;
  }

  // a bouquet of letters, its letters sized for this screen
  buildLetters(spec) {
    const b = buildLetters(spec, { view: { w: this.w, h: this.h }, coarse: this.coarse || this.tier >= 2, her: this.her });
    b.setTier?.(this.tier);
    return b;
  }

  // The phone turned (or the window changed shape a lot): lay the words out
  // again for the new shape, carrying on from the same moment.
  relayout() {
    clearTimeout(this.relayT);
    this.relayT = setTimeout(() => {
      const b = this.bouquet;
      if (!b?.aspect || !isWords(this.spec) || Math.abs(Math.log(this.w / this.h / b.aspect)) < 0.3) return;
      this.scene.remove(b.root);
      b.dispose();
      this.bouquet = this.buildWords(this.spec);
      this.scene.add(this.bouquet.root);
      this.measure();
      this.glide = 1;
      this.refit(true);
      this.pose();
      if (!this.running) this.draw(0);
    }, 300);
  }

  setBackground(spec) {
    if (isWords(spec) || isLetters(spec)) return this.bg.set('void', this.bouquet.tint);
    const main = mainFlower(spec);
    this.bg.set(backgroundOf(spec), colourOf(main.kind, main.colour).mid);
  }

  // Written words are read from the front: she can look round them, not behind.
  limitControls() {
    const c = this.controls;
    if (!c) return;
    const front = this.bouquet?.spin === false;
    c.minAzimuthAngle = front ? -0.9 : -Infinity;
    c.maxAzimuthAngle = front ? 0.9 : Infinity;
    c.minPolarAngle = front ? 0.9 : 0.45;
    c.maxPolarAngle = front ? 2.1 : 1.95;
    if (front) c.autoRotate = false;
  }

  replay() {
    if (!this.bouquet) return;
    this.T = this.reduced ? this.times.done : 0;
    this.fall?.reset();
    this.cardShown = this.T >= this.times.card;
    this.introCam = !this.reduced && !this.touched;
    if (this.introCam || this.reduced) {
      this.glide = 1;
      this.refit(this.introCam);
    } else {
      this.from = { ...(this.cur || this.margins()) };
      this.glide = 0;
    }
    this.start();
  }

  // The margins changed (the card folded away or came back): glide there.
  reframe() {
    if (!this.bouquet) return;
    this.from = { ...(this.cur || this.margins()) };
    this.glide = 0;
    if (this.reduced || !this.running) {
      this.glide = 1;
      this.refit();
      if (!this.running) this.draw(0);
    }
  }

  start() {
    if (this.running || this.opts.still) return;
    this.running = true;
    this.last = performance.now();
    if (!document.hidden) this.renderer.setAnimationLoop(this.frame);
  }
  stop() {
    this.running = false;
    this.renderer.setAnimationLoop(null);
  }

  // Margins round the bouquet (parts of the screen). While gliding they move
  // from where they were to what frame() gives now.
  margins() {
    const f = this.opts.frame;
    if (!f) return NO_MARGIN;
    const to = f(this.cardShown, this.w, this.h) || NO_MARGIN;
    if (this.glide >= 1 || !this.from) return to;
    const a = this.from, k = easeInOutCubic(clamp(this.glide, 0, 1));
    return { top: lerp(a.top, to.top, k), bottom: lerp(a.bottom, to.bottom, k), left: lerp(a.left, to.left, k), right: lerp(a.right, to.right, k) };
  }

  // How big the finished bouquet looks from the camera's height, and the point
  // to turn round: the middle of the box, moved so the bouquet sits centred.
  measure() {
    const el = this.elev ?? 0.17, { box, seen } = this.bouquet.measure(el);
    const c = box.getCenter(new THREE.Vector3()), up = new THREE.Vector3(0, Math.cos(el), -Math.sin(el));
    this.fit.box = box;
    this.fit.tall = seen.max.y - seen.min.y;
    this.fit.centre = c.addScaledVector(up, (seen.min.y + seen.max.y) / 2 - c.dot(up));
  }

  // Keep the whole bouquet inside its part of the screen.
  refit(jump = false, m = this.margins()) {
    this.cur = m;
    const cam = this.camera, W = this.w, H = this.h, a = W / H, t = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    const box = this.fit.box, el = this.elev ?? 0.17, tall = this.fit.tall;
    // a bouquet turns, so use the widest side (the tips of side sprigs may
    // leave the screen); written words stay facing her
    const front = this.bouquet?.spin === false;
    const half = front ? Math.max(-box.min.x, box.max.x) : Math.max(-box.min.x, box.max.x, -box.min.z, box.max.z) * 0.8;
    const hf = Math.max(0.25, 1 - m.top - m.bottom), wf = Math.max(0.25, 1 - m.left - m.right);
    const old = this.fit.d;
    this.fit.d = Math.max((tall / (2 * t * hf)) * 1.06, (half / (t * a * wf)) * (front ? 1.05 : 1.02));
    this.fit.target.copy(this.fit.centre);
    // move the picture so the bouquet sits in the middle of its part of the screen
    cam.aspect = a;
    cam.setViewOffset(W, H, -((m.left - m.right) / 2) * W, -((m.top - m.bottom) / 2) * H, W, H);
    cam.updateProjectionMatrix();
    this.rim.position.set(-2.4, 2.2, -(this.fit.d + 3));
    const c = this.controls;
    if (c) {
      c.target.copy(this.fit.target);
      c.minDistance = this.fit.d * 0.45;
      c.maxDistance = this.fit.d * 1.6;
    }
    if (jump || !old) this.placeCamera(0, el, this.fit.d);
    else {
      const off = cam.position.clone().sub(this.fit.target), len = off.length() || 1;
      cam.position.copy(this.fit.target).addScaledVector(off.divideScalar(len), len * (this.fit.d / old));
      cam.lookAt(this.fit.target);
    }
  }
  placeCamera(az, el, dist) {
    this.camera.position.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(dist).add(this.fit.target);
    this.camera.lookAt(this.fit.target);
  }

  // the camera swings round to the front while the flowers open
  introCamera() {
    if (!this.introCam) return;
    if (this.touched) {
      this.introCam = false;
      return;
    }
    const I = this.bouquet?.intro || INTRO;
    if (this.T >= I.len) this.introCam = false; // land exactly on the front view
    const e = easeInOutCubic(clamp(this.T / I.len, 0, 1)), el = this.elev ?? 0.17;
    this.placeCamera(lerp(I.az, 0, e), lerp(el + I.el, el, e), this.fit.d * lerp(I.d, 1, e));
  }

  // Written words: when she leaves them alone, look slowly from side to side.
  sway(dt) {
    const c = this.controls;
    this.swayT += dt;
    const off = this._off || (this._off = new THREE.Vector3()), sph = this._sph || (this._sph = new THREE.Spherical());
    off.copy(this.camera.position).sub(c.target);
    sph.setFromVector3(off);
    sph.theta += (0.2 * Math.sin(this.swayT * 0.3) - sph.theta) * Math.min(1, dt * 0.7);
    off.setFromSpherical(sph);
    this.camera.position.copy(c.target).add(off);
    this.camera.lookAt(c.target);
  }

  pose() {
    this.bouquet.update(this.T, this.time, this);
    this.fall?.update(this.T, this.time);
  }

  drawNormals() {
    const b = this.bouquet, L = LOOK3D[this.look];
    this.bg.mesh.visible = false;
    if (this.fall) this.fall.mesh.visible = L.inkW <= 1.4;
    const skip = L.inkW > 1.4 ? [...b.noInk, ...b.thin] : b.noInk;
    for (const m of skip) m.visible = false;
    const r = this.renderer;
    this.scene.overrideMaterial = this.normalMat;
    r.setRenderTarget(this.normalRT);
    r.setClearColor(0x000000, 0);
    r.clear();
    r.render(this.scene, this.camera);
    r.setRenderTarget(null);
    r.setClearColor(0x000000, 1);
    this.scene.overrideMaterial = null;
    this.bg.mesh.visible = true;
    if (this.fall) this.fall.mesh.visible = true;
    for (const m of skip) m.visible = true;
  }

  draw(dt) {
    this.renderer.getDrawingBufferSize(this.size);
    this.bg.update(this.time, this.controls ? this.controls.getAzimuthalAngle() : 0, this.size.x, this.size.y, this.renderer.getPixelRatio());
    this.finalPass.uniforms.uTime.value = this.time;
    if (LOOK3D[this.look].ink) this.drawNormals();
    this.composer.render(dt);
  }

  frame(now) {
    let dt = (now - this.last) / 1000;
    this.last = now;
    // a hidden tab stops the loop (onVis), so a long frame is a slow phone or a
    // hitch: it still counts, but never more than a tenth of a second
    const gap = dt > 1;
    dt = Math.min(Math.max(dt, 0), 0.1);
    this.T += dt;
    this.time += dt;
    this.introCamera();
    this.pose();
    const at = this.times;
    if (!this.cardShown && this.T >= at.card) {
      this.from = { ...(this.cur || this.margins()) };
      this.cardShown = true;
      this.glide = 0;
      this.opts.onCard?.();
    }
    if (this.glide < 1) {
      this.glide = Math.min(1, this.glide + dt / 1.1);
      this.refit();
    }
    const c = this.controls;
    if (c) {
      const idle = !this.reduced && this.T > at.rotate && now - this.lastTouch > 7000 && !this.drag && !this.introCam;
      if (this.bouquet?.spin === false) {
        c.autoRotate = false;
        if (idle) this.sway(dt);
      } else c.autoRotate = idle;
      c.update(dt);
    }
    this.draw(dt);
    this.watch(now, gap);
  }

  // drop quality if the device struggles (only ever downwards)
  watch(now, gap) {
    const m = this.meter;
    if (this.T < 2.5 || document.hidden || gap) {
      m.t0 = now;
      m.n = 0;
      return;
    }
    m.n++;
    if (now - m.t0 < 2500) return;
    const fps = (m.n * 1000) / (now - m.t0);
    m.t0 = now;
    m.n = 0;
    this.fps = fps;
    // below 26 fps only: phones in battery saver hold a steady 30 and look fine there
    if (fps < 26 && this.tier < TIERS.length - 1) {
      this.tier++;
      this.renderer.setPixelRatio(this.pr());
      this.renderer.setSize(this.w, this.h, false);
      this.buildPost();
      this.bouquet?.setTier?.(this.tier);
    }
  }

  resize() {
    const w0 = this.w, h0 = this.h;
    this.measureCanvas();
    if (w0 === this.w && h0 === this.h) return;
    this.renderer.setPixelRatio(this.pr());
    this.renderer.setSize(this.w, this.h, false);
    this.renderer.getDrawingBufferSize(this.size);
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.setSize(this.w, this.h);
    this.normalRT.setSize(this.size.x, this.size.y);
    this.sizeUniforms();
    if (this.bouquet) this.refit();
    if (!this.running && this.bouquet && !this.opts.still) this.draw(0);
    if (this.bouquet?.aspect && !this.opts.still) this.relayout();
  }

  // The finished bouquet as a picture, w x h pixels (a phone wallpaper, a card).
  // margins: room to leave round it; front: turn to the front view.
  capture(w, h, { margins = { top: 0.2, bottom: 0.08, left: 0.06, right: 0.06 }, type = 'image/jpeg', quality = 0.92, front = false } = {}) {
    if (!this.bouquet) return null;
    const r = this.renderer, saved = { dpr: r.getPixelRatio(), w: this.w, h: this.h, T: this.T, pos: this.camera.position.clone(), d: this.fit.d };
    const loop = this.running;
    this.stop();
    r.setPixelRatio(1);
    r.setSize(w, h, false);
    this.w = w;
    this.h = h;
    this.composer.setPixelRatio(1);
    this.composer.setSize(w, h);
    this.normalRT.setSize(w, h);
    this.sizeUniforms();
    // written words are laid out for the screen's shape: for a picture of
    // another shape (a phone wallpaper from a laptop) they are laid out again
    let kept = null;
    if (isWords(this.spec) && !this.opts.still && Math.abs(Math.log(w / h / (saved.w / saved.h))) > 0.3) {
      kept = this.bouquet;
      this.scene.remove(kept.root);
      this.bouquet = this.buildWords(this.spec, w / h);
      this.scene.add(this.bouquet.root);
      this.measure();
    }
    this.T = Math.max(this.T, this.times.done);
    this.pose();
    const dir = this.camera.position.clone().sub(this.fit.target).normalize();
    this.refit(true, margins);
    if (!front) this.camera.position.copy(this.fit.target).addScaledVector(dir, this.fit.d);
    this.camera.lookAt(this.fit.target);
    this.draw(0);
    let url = null;
    try {
      url = this.canvas.toDataURL(type, quality);
    } catch (e) {
      /* a lost context gives nothing */
    }
    if (this.opts.still) return url;
    // put everything back
    if (kept) {
      this.scene.remove(this.bouquet.root);
      this.bouquet.dispose();
      this.bouquet = kept;
      this.scene.add(kept.root);
      this.measure();
    }
    r.setPixelRatio(saved.dpr);
    this.w = saved.w;
    this.h = saved.h;
    r.setSize(this.w, this.h, false);
    r.getDrawingBufferSize(this.size);
    this.composer.setPixelRatio(saved.dpr);
    this.composer.setSize(this.w, this.h);
    this.normalRT.setSize(this.size.x, this.size.y);
    this.sizeUniforms();
    this.T = saved.T;
    this.fit.d = saved.d;
    this.refit(true);
    this.camera.position.copy(saved.pos);
    this.controls?.update();
    this.pose();
    if (loop) this.start();
    else this.draw(0);
    return url;
  }

  // For pictures without an animation loop (the gallery): build, draw, return.
  picture(spec, w, h, opts = {}) {
    this.spec = spec;
    this.disposeBouquet();
    if (isWords(spec)) this.bouquet = buildWords(spec, { aspect: w / h, small: true, her: this.her });
    else if (isLetters(spec)) this.bouquet = buildLetters(spec, { view: { w, h }, small: true, her: this.her });
    else this.bouquet = buildBouquet(spec, { detail: 1 });
    this.scene.add(this.bouquet.root);
    this.fall = null;
    this.setLook(lookOf(spec));
    this.applyMaterials();
    this.setBackground(spec);
    this.elev = this.bouquet.elevation;
    this.measure();
    this.T = this.times.done;
    this.time = 2;
    this.pose();
    return this.capture(w, h, { margins: { top: 0.06, bottom: 0.05, left: 0.06, right: 0.06 }, quality: 0.85, front: true, ...opts });
  }

  // what picture() needs first: written words and letters wait for their fonts
  async prepare(spec) {
    if (isWords(spec)) await loadWordsFont(wordsOf(spec, this.her));
    else if (isLetters(spec)) await loadLettersFont(spec, this.her);
  }

  disposeBouquet() {
    if (this.bouquet) {
      this.scene.remove(this.bouquet.root);
      this.bouquet.dispose();
      this.bouquet = null;
    }
    if (this.fall) {
      this.scene.remove(this.fall.mesh);
      this.fall.dispose();
      this.fall = null;
    }
  }

  dispose() {
    this.stop();
    clearTimeout(this.relayT);
    document.removeEventListener('visibilitychange', this.onVis);
    this.canvas.removeEventListener('webglcontextlost', this.onLost);
    if (this.onDown) {
      this.canvas.removeEventListener('pointerdown', this.onDown);
      this.canvas.removeEventListener('pointermove', this.onMove);
      this.canvas.removeEventListener('pointerup', this.onUp);
      this.canvas.removeEventListener('pointercancel', this.onLeave);
      this.canvas.removeEventListener('pointerleave', this.onLeave);
    }
    this.ro?.disconnect();
    this.controls?.dispose();
    this.disposeBouquet();
    this.bank.dispose();
    this.bg.dispose();
    this.normalMat.dispose();
    this.envTex.dispose();
    this.composer.dispose();
    this.normalRT.dispose();
    this.bloomPass.dispose();
    this.renderer.dispose();
  }
}

export { FLOWERS };
