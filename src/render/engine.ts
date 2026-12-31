import { Object3D, Scene, Vector3, WebGLRenderer } from 'three';
import { DRAGON_DETAIL_CONFIG, GraphicsPresetValues, QualityPreset, WATER_DETAIL_CONFIG } from '../config/graphics';
import { ATTACKS } from '../config/tuning';
import { AdaptiveQualityController } from '../core/adaptive';
import { AppSettings } from '../core/settings';
import { Session } from '../game/session';
import { SharedUniforms, createSharedUniforms } from './atmosphere';
import { SwallowAndRibbon } from './bird';
import { CalderaRing } from './caldera';
import { CameraRig } from './camera';
import { PadohaDragon } from './dragon';
import { Effects } from './effects';
import { CampaignGates } from './gates';
import { KnotRings } from './knots';
import { Flock, Land } from './land';
import { ShoreLife } from './life';
import { MoodBlender, MoodName } from './moods';
import { ParticleField } from './particles';
import { HdrPipeline } from './post';
import { Rain } from './rain';
import { PlanarReflection } from './reflection';
import { Rocks } from './rocks';
import { SkyDome } from './sky';
import { createPuffTexture, createWaterTexture } from './textures';
import { CalderaWater } from './water';

export interface RenderStats {
  readonly drawCalls: number;
  readonly triangles: number;
  readonly particleCount: number;
  readonly preset: QualityPreset;
  readonly effectiveTier: string;
  readonly renderWidth: number;
  readonly renderHeight: number;
  readonly dpr: number;
  readonly gpuName: string;
}

export interface EngineCallbacks {
  onContextLost?: () => void;
  onContextRestored?: () => void;
}

function queryGpuName(gl: WebGL2RenderingContext): string {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const info: unknown = gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
    return typeof info === 'string' && info.length > 0 ? info : 'WebGL2';
  } catch {
    return 'WebGL2';
  }
}

export function isWebGL2Available(canvas: HTMLCanvasElement): boolean {
  try {
    return canvas.getContext('webgl2', { antialias: false, powerPreference: 'high-performance' }) !== null;
  } catch {
    return false;
  }
}

/** Menggambar keadaan Session. Tidak mengubah aturan permainan. */
export class RenderEngine {
  readonly cameraRig: CameraRig;
  readonly effects: Effects;
  readonly bird: SwallowAndRibbon;
  readonly gpuName: string;
  onFlap: () => void = () => undefined;

  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly shared: SharedUniforms;
  private readonly sky: SkyDome;
  private readonly caldera: CalderaRing;
  private readonly dragon: PadohaDragon;
  private readonly water: CalderaWater;
  private readonly particles: ParticleField;
  private readonly knots: KnotRings;
  private readonly gates: CampaignGates;
  private readonly land: Land;
  private readonly flock: Flock;
  private readonly rocks: Rocks;
  private readonly life: ShoreLife;
  private readonly rain: Rain;
  private readonly moods: MoodBlender;
  private readonly mirror = new PlanarReflection();
  private readonly post: HdrPipeline;
  private readonly adaptive = new AdaptiveQualityController();
  private readonly birdPos = new Vector3();
  private readonly knotSegs = [0, 0, 0, 0];
  private readonly ripple = createWaterTexture();
  private readonly puff = createPuffTexture();
  /** Tidak ikut dipantulkan air. */
  private hidden: Object3D[] = [];
  private settings: AppSettings;
  private values: GraphicsPresetValues;
  private dpr = 1;
  private contextLost = false;
  private frameIndex = 0;
  private effectiveWaterRefl = true;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    initial: AppSettings,
    private readonly session: Session,
    private readonly callbacks: EngineCallbacks = {},
  ) {
    this.settings = initial;
    this.values = this.resolveValues(initial);
    this.renderer = new WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.info.autoReset = false;
    this.gpuName = queryGpuName(this.renderer.getContext() as WebGL2RenderingContext);
    this.cameraRig = new CameraRig('title', initial.fov);
    this.cameraRig.setReducedMotion(initial.reducedMotion);
    this.shared = createSharedUniforms();
    this.moods = new MoodBlender(this.shared);

    const w = WATER_DETAIL_CONFIG[this.values.waterDetail];
    const d = DRAGON_DETAIL_CONFIG[this.values.dragonDetail];
    this.sky = new SkyDome(this.scene, this.shared, w.fbmOctaves);
    this.caldera = new CalderaRing(this.scene, this.shared, d.calderaSegments, w.fbmOctaves);
    this.bird = new SwallowAndRibbon(this.scene, this.shared);
    this.dragon = new PadohaDragon(this.scene, this.shared, this.bird.uBird, d);
    this.water = new CalderaWater(this.scene, this.shared, {
      ripple: this.ripple, mirror: this.mirror.target.texture, mirrorMatrix: this.mirror.matrix,
      uBird: this.bird.uBird, uFire: this.dragon.uFire, crossings: this.dragon.crossings,
    }, w, this.values.reflections);
    this.knots = new KnotRings(this.scene, session);
    this.gates = new CampaignGates(this.scene);
    this.land = new Land(this.scene, this.shared);
    this.flock = new Flock(this.scene, this.shared);
    this.rocks = new Rocks(this.scene, this.shared);
    this.life = new ShoreLife(this.scene, this.shared);
    this.rain = new Rain(this.scene, this.shared);
    this.particles = new ParticleField(this.scene, this.shared, this.puff, 1500);
    this.effects = new Effects(this.particles);
    this.hidden = [this.water.mesh, this.particles.mesh, this.rain.mesh];
    this.post = new HdrPipeline(this.renderer, this.scene, this.cameraRig.camera, {
      bloom: this.values.bloom, antialias: this.values.antialias, brightness: initial.brightness,
    });
    this.applyValues(this.values);

    canvas.addEventListener('webglcontextlost', this.handleContextLost);
    canvas.addEventListener('webglcontextrestored', this.handleContextRestored);
  }

  /** Terang kilat 0..1. */
  set flash(v: number) {
    this.shared.uFlash.value = v;
  }

  get flash(): number {
    return this.shared.uFlash.value;
  }

  /** Memindahkan suasana babak secara halus. */
  setMood(name: MoodName, seconds: number): void {
    this.moods.set(name, seconds);
  }

  /** Kederasan hujan saat ini, untuk suara. */
  get rainAmount(): number {
    return this.moods.rain;
  }

  /** Pulau penutup: 0 di dasar danau, 1 bangkit penuh. */
  setIslandRise(v: number): void {
    this.land.setRise(v);
    this.water.setIslandRadius(this.land.shore);
    this.life.setIsland(v, this.land.level);
  }

  /** Lentera perahu ke-i di danau: 0 padam, 1 menyala. Letaknya dari boatPosition(). */
  setLantern(i: number, lit: number): void {
    this.life.setLantern(i, lit);
  }

  async warmup(onProgress?: (stage: 'shaders' | 'frame' | 'done') => Promise<void> | void): Promise<void> {
    this.bird.setVisible(true);
    this.gates.setWarmup(true);
    this.shared.uMagma.value = 1;
    this.rain.update(1);
    this.land.setRise(0.5);
    await onProgress?.('shaders');
    await this.renderer.compileAsync(this.scene, this.cameraRig.camera);
    await onProgress?.('frame');
    this.render(1, 1 / 60);
    this.calibrate();
    this.shared.uMagma.value = 0;
    this.rain.update(0);
    this.land.setRise(0);
    this.gates.setWarmup(false);
    await onProgress?.('done');
  }

  /**
   * Preset Otomatis: ukur beberapa frame sungguhan pada adegan terberat, lalu pilih tingkat awal.
   * readPixels memaksa GPU selesai, jadi waktunya nyata dan bukan sekadar waktu mengirim perintah.
   */
  private calibrate(): void {
    if (this.settings.preset !== 'auto') return;
    const gl = this.renderer.getContext();
    const px = new Uint8Array(4);
    const timed = (): number => {
      const t = performance.now();
      this.render(1, 0);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      return performance.now() - t;
    };
    for (let pass = 0; pass < 6; pass++) {
      timed();
      if (!this.adaptive.calibrate(Math.min(timed(), timed(), timed()))) break;
      this.applyValues(this.adaptive.applyToValues());
    }
  }

  applySettings(settings: AppSettings): void {
    if (settings.preset === 'auto' && this.settings.preset !== 'auto') this.adaptive.reset();
    this.settings = settings;
    this.cameraRig.setFov(settings.fov);
    this.cameraRig.setReducedMotion(settings.reducedMotion);
    this.post.setBrightness(settings.brightness);
    this.applyValues(this.resolveValues(settings));
  }

  /** Mengukur beban hanya saat simulasi berjalan normal. */
  measure(frameMs: number): void {
    if (this.settings.preset !== 'auto' || this.contextLost) return;
    if (this.adaptive.recordFrame(frameMs)) this.applyValues(this.adaptive.applyToValues());
  }

  render(alpha: number, dt: number, cameraDt = dt): void {
    if (this.contextLost) return;
    const s = this.session;
    const flying = s.phase !== 'idle';
    this.shared.uTime.value = s.time;
    this.shared.uStorm.value = s.storm;
    this.moods.update(dt);
    this.rain.update(this.moods.rain);
    this.updateSurge(dt);
    this.life.update(s.time, s.storm);
    const useAct4Lanterns = s.campaign.stage === 'island' || (s.campaign.act === 4 && s.campaign.stage === 'done');
    for (let i = 0; i < s.campaign.lanterns.length; i++) {
      this.setLantern(i, useAct4Lanterns ? s.campaign.lanterns[i]! : 1);
    }
    this.birdPos.lerpVectors(s.flight.previous, s.flight.position, alpha);
    this.bird.setVisible(flying && s.phase !== 'lost');
    if (this.bird.update(s, dt, this.birdPos, this.cameraRig.camera.position) && flying) this.onFlap();
    if (!flying) this.bird.uBird.value.set(0, -500, 0);
    for (let i = 0; i < 4; i++) this.knotSegs[i] = s.knots[i]?.segment ?? 0;
    this.dragon.update(s.dragon, s.time, dt, this.knotSegs, alpha);
    this.updateFireLights();
    this.knots.update(s, dt, alpha);
    this.gates.update(s, this.cameraRig.camera.position, dt);
    const rise = s.campaign.islandRise;
    if (s.campaign.stage === 'island') {
      this.setIslandRise(rise);
      if (rise > 0.01 && rise < 0.99) {
        this.effects.shake = Math.max(this.effects.shake, 0.14);
        this.effects.islandShore(dt, this.land.shore);
      }
    } else if (this.land.shore > 0) {
      this.setIslandRise(0);
    }
    this.cameraRig.update(cameraDt, s, this.birdPos, s.time, dt > 0 ? this.effects.shake : 0, dt > 0);
    this.effects.update(dt, s, this.dragon, this.cameraRig.camera.position, s.phase === 'playing' || s.phase === 'won');

    this.renderer.info.reset();
    this.frameIndex += 1;
    const isLow = this.values.waterDetail === 'low';
    const isMed = this.values.waterDetail === 'medium';
    const wantRefl = this.values.reflections && !(isLow && this.moods.rain > 0.5);
    if (wantRefl !== this.effectiveWaterRefl) {
      this.effectiveWaterRefl = wantRefl;
      this.water.applyDetail(WATER_DETAIL_CONFIG[this.values.waterDetail], wantRefl);
    }
    // Kerak lava hampir tidak memantul, jadi pantulan tidak perlu digambar ulang di Babak 3.
    const skipMirror = this.shared.uMagma.value > 0.97 || ((isLow || isMed) && this.frameIndex % 2 === 1);
    if (wantRefl && !skipMirror) {
      this.mirror.render(this.renderer, this.scene, this.cameraRig.camera, this.hidden, this.shared);
    }
    this.post.render(dt);
  }

  capturePng(onBlob: (blob: Blob | null) => void): void {
    if (this.contextLost) {
      onBlob(null);
      return;
    }
    this.render(1, 0, 0);
    this.canvas.toBlob(onBlob, 'image/png');
  }

  resize(): void {
    const width = Math.max(1, window.innerWidth);
    const height = Math.max(1, window.innerHeight);
    const base = Math.min(window.devicePixelRatio || 1, this.values.maxDpr);
    this.dpr = Math.max(0.5, Math.min(2, base * this.values.renderScale));
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(width, height, false);
    this.cameraRig.setAspect(width / height);
    this.post.setSize(width, height);
    this.mirror.setSize(width * this.dpr, height * this.dpr, WATER_DETAIL_CONFIG[this.values.waterDetail].mirrorScale);
  }

  getStats(): RenderStats {
    const info = this.renderer.info;
    const auto = this.settings.preset === 'auto';
    return {
      drawCalls: info.render.calls, triangles: info.render.triangles, particleCount: this.particles.activeCount,
      preset: this.settings.preset,
      effectiveTier: auto ? `auto:${this.adaptive.currentStep.label}` : this.settings.preset,
      renderWidth: this.canvas.width, renderHeight: this.canvas.height, dpr: this.dpr, gpuName: this.gpuName,
    };
  }

  dispose(): void {
    this.canvas.removeEventListener('webglcontextlost', this.handleContextLost);
    this.canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);
    for (const part of [this.sky, this.caldera, this.dragon, this.bird, this.water, this.knots, this.gates, this.land, this.flock, this.rocks, this.life, this.rain, this.particles, this.mirror, this.post, this.ripple, this.puff, this.renderer]) {
      part.dispose();
    }
  }

  /** Meneruskan gempa dan pusaran ke permukaan air. */
  private updateSurge(dt: number): void {
    const { quake, vortex } = this.session.attacks;
    const q = this.shared.uQuake.value;
    const fade = quake.active ? Math.min(1, quake.radius / 14) * Math.min(1, (ATTACKS.quakeMaxRadius - quake.radius) / 45) : 0;
    if (quake.active) q.set(quake.x, quake.z, quake.radius, Math.max(0, fade));
    else q.w = Math.max(0, q.w - dt * 3);
    const v = this.shared.uVortex.value;
    if (vortex.phase !== 'idle') {
      v.x = vortex.x;
      v.y = vortex.z;
    }
    const want = vortex.phase === 'active' ? 1 : vortex.phase === 'telegraph' ? 0.35 : 0;
    v.z += (want - v.z) * (1 - Math.exp(-(want > v.z ? 2.2 : 1.4) * dt));
    if (want === 0 && v.z < 0.002) v.z = 0;
  }

  private updateFireLights(): void {
    const lights = this.dragon.uFire.value;
    let n = 0;
    for (const f of this.session.fireballs.items) {
      if (f.active && n < 3) lights[n++]!.set(f.position.x, f.position.y, f.position.z, 1);
    }
    const m = this.session.dragon.mouth;
    if (n < 4) lights[n++]!.set(m.x, m.y, m.z, this.session.dragon.charge * 0.6);
    for (; n < 4; n++) lights[n]!.w = 0;
  }

  private resolveValues(s: AppSettings): GraphicsPresetValues {
    return s.preset === 'auto' ? this.adaptive.applyToValues() : s;
  }

  private applyValues(v: GraphicsPresetValues): void {
    this.values = v;
    const w = WATER_DETAIL_CONFIG[v.waterDetail];
    const d = DRAGON_DETAIL_CONFIG[v.dragonDetail];
    this.sky.applyOctaves(w.fbmOctaves);
    this.caldera.applyDetail(d.calderaSegments, w.fbmOctaves);
    this.dragon.applyDetail(d);
    this.effectiveWaterRefl = v.reflections;
    this.water.applyDetail(w, v.reflections);
    this.particles.setBudget(w.particles);
    this.rain.setBudget(w.particles);
    this.life.setBudget(w.particles);
    this.post.applySettings({ bloom: v.bloom, antialias: v.antialias, brightness: this.settings.brightness });
    this.resize();
  }

  private readonly handleContextLost = (event: Event): void => {
    event.preventDefault();
    this.contextLost = true;
    this.callbacks.onContextLost?.();
  };

  private readonly handleContextRestored = (): void => {
    this.contextLost = false;
    this.resize();
    this.callbacks.onContextRestored?.();
  };
}
