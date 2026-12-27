import { Scene, Vector3, WebGLRenderer } from 'three';
import { DRAGON_DETAIL_CONFIG, GraphicsPresetValues, QualityPreset, WATER_DETAIL_CONFIG } from '../config/graphics';
import { AdaptiveQualityController } from '../core/adaptive';
import { AppSettings } from '../core/settings';
import { Session } from '../game/session';
import { SharedUniforms } from './atmosphere';
import { SwallowAndRibbon } from './bird';
import { CalderaRing } from './caldera';
import { CameraRig } from './camera';
import { PadohaDragon } from './dragon';
import { Effects } from './effects';
import { KnotRings } from './knots';
import { ParticleField } from './particles';
import { HdrPipeline } from './post';
import { PlanarReflection } from './reflection';
import { SkyDome } from './sky';
import { createPuffTexture, createWaterTexture } from './textures';
import { CalderaWater } from './water';

export interface RenderStats {
  readonly drawCalls: number;
  readonly triangles: number;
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
  private readonly mirror = new PlanarReflection();
  private readonly post: HdrPipeline;
  private readonly adaptive = new AdaptiveQualityController();
  private readonly birdPos = new Vector3();
  private readonly ripple = createWaterTexture();
  private readonly puff = createPuffTexture();
  private settings: AppSettings;
  private values: GraphicsPresetValues;
  private dpr = 1;
  private contextLost = false;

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
    this.shared = {
      uTime: { value: 0 }, uSunDir: { value: new Vector3(0.28, 0.085, -1).normalize() },
      uStorm: { value: 1 }, uClip: { value: 0 }, uFlash: { value: 0 },
    };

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
    this.particles = new ParticleField(this.scene, this.shared, this.puff, 1500);
    this.effects = new Effects(this.particles);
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

  async warmup(): Promise<void> {
    this.bird.setVisible(true);
    await this.renderer.compileAsync(this.scene, this.cameraRig.camera);
    this.render(1, 1 / 60);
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

  render(alpha: number, dt: number): void {
    if (this.contextLost) return;
    const s = this.session;
    const flying = s.phase !== 'idle';
    this.shared.uTime.value = s.time;
    this.shared.uStorm.value = s.storm;
    this.birdPos.lerpVectors(s.flight.previous, s.flight.position, alpha);
    this.bird.setVisible(flying && s.phase !== 'lost');
    if (this.bird.update(s, dt, this.birdPos) && flying) this.onFlap();
    if (!flying) this.bird.uBird.value.set(0, -500, 0);
    this.dragon.update(s.dragon, s.time, dt);
    this.updateFireLights();
    this.knots.update(s, dt);
    this.cameraRig.update(dt, s, this.birdPos, s.time, this.effects.shake);
    this.effects.update(dt, s, this.dragon, this.cameraRig.camera.position, s.phase === 'playing' || s.phase === 'won');

    this.renderer.info.reset();
    if (this.values.reflections) {
      this.mirror.render(this.renderer, this.scene, this.cameraRig.camera, [this.water.mesh, this.particles.mesh], this.shared);
    }
    this.post.render(dt);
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
      drawCalls: info.render.calls, triangles: info.render.triangles, preset: this.settings.preset,
      effectiveTier: auto ? `auto:${this.adaptive.currentStep.label}` : this.settings.preset,
      renderWidth: this.canvas.width, renderHeight: this.canvas.height, dpr: this.dpr, gpuName: this.gpuName,
    };
  }

  dispose(): void {
    this.canvas.removeEventListener('webglcontextlost', this.handleContextLost);
    this.canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);
    for (const part of [this.sky, this.caldera, this.dragon, this.bird, this.water, this.knots, this.particles, this.mirror, this.post, this.ripple, this.puff, this.renderer]) {
      part.dispose();
    }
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
    this.water.applyDetail(w, v.reflections);
    this.particles.setBudget(w.particles);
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
