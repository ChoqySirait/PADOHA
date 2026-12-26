import { Scene, Vector3, WebGLRenderer } from 'three';
import {
  DRAGON_DETAIL_CONFIG,
  GraphicsPresetValues,
  QualityPreset,
  WATER_DETAIL_CONFIG,
} from '../config/graphics';
import { AppSettings } from '../core/settings';
import { AdaptiveQualityController } from '../core/adaptive';
import { SharedUniforms } from './atmosphere';
import { SwallowAndRibbon } from './bird';
import { CalderaRing } from './caldera';
import { CameraMode, CameraRig } from './camera';
import { PadohaDragon } from './dragon';
import { HdrPipeline } from './post';
import { SkyDome } from './sky';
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
    if (ext) {
      const info = gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);
      if (typeof info === 'string' && info.length > 0) return info;
    }
    const fallback = gl.getParameter(gl.RENDERER);
    return typeof fallback === 'string' ? fallback : 'WebGL2';
  } catch {
    return 'WebGL2';
  }
}

export function isWebGL2Available(canvas: HTMLCanvasElement): boolean {
  try {
    const gl = canvas.getContext('webgl2', { antialias: false, powerPreference: 'high-performance' });
    return gl !== null;
  } catch {
    return false;
  }
}

export class RenderEngine {
  readonly cameraRig: CameraRig;
  readonly gpuName: string;

  private readonly renderer: WebGLRenderer;
  private readonly scene: Scene;
  private readonly shared: SharedUniforms;
  private readonly sky: SkyDome;
  private readonly caldera: CalderaRing;
  private readonly dragon: PadohaDragon;
  private readonly bird: SwallowAndRibbon;
  private readonly water: CalderaWater;
  private readonly post: HdrPipeline;
  private readonly adaptive = new AdaptiveQualityController();

  private activeSettings: AppSettings;
  private effectiveValues: GraphicsPresetValues;
  private effectiveDpr = 1;
  private contextLost = false;
  private lastSimTime = 0;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    initialSettings: AppSettings,
    initialCameraMode: CameraMode,
    private readonly callbacks: EngineCallbacks = {},
  ) {
    this.activeSettings = initialSettings;
    this.effectiveValues = this.resolveValues(initialSettings);

    this.renderer = new WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    this.renderer.info.autoReset = false;
    this.gpuName = queryGpuName(this.renderer.getContext() as WebGL2RenderingContext);

    this.scene = new Scene();
    this.cameraRig = new CameraRig(initialCameraMode, initialSettings.fov);
    this.cameraRig.setReducedMotion(initialSettings.reducedMotion);

    const sun = new Vector3(0.28, 0.085, -1).normalize();
    this.shared = {
      uTime: { value: 0 },
      uSunDir: { value: sun },
      uStorm: { value: 1 },
    };

    const waterCfg = WATER_DETAIL_CONFIG[this.effectiveValues.waterDetail];
    const dragonCfg = DRAGON_DETAIL_CONFIG[this.effectiveValues.dragonDetail];

    this.sky = new SkyDome(this.scene, this.shared, waterCfg.fbmOctaves);
    this.caldera = new CalderaRing(this.scene, this.shared, dragonCfg.calderaSegments, waterCfg.fbmOctaves);
    this.bird = new SwallowAndRibbon(this.scene, this.shared);
    this.dragon = new PadohaDragon(this.scene, this.shared, this.bird.uBird, dragonCfg);
    this.water = new CalderaWater(
      this.scene,
      this.shared,
      this.bird.uBird,
      this.dragon.spineTexture,
      waterCfg,
    );

    this.post = new HdrPipeline(this.renderer, this.scene, this.cameraRig.camera, {
      bloom: this.effectiveValues.bloom,
      antialias: this.effectiveValues.antialias,
      brightness: initialSettings.brightness,
    });

    this.canvas.addEventListener('webglcontextlost', this.handleContextLost, false);
    this.canvas.addEventListener('webglcontextrestored', this.handleContextRestored, false);
    this.resize();
  }

  get isContextLost(): boolean {
    return this.contextLost;
  }

  async warmup(): Promise<void> {
    this.updateScene(0);
    if (typeof this.renderer.compileAsync === 'function') {
      await this.renderer.compileAsync(this.scene, this.cameraRig.camera);
    }
    this.renderFrame(0, 0);
  }

  applySettings(settings: AppSettings): void {
    const switchingToAuto = settings.preset === 'auto' && this.activeSettings.preset !== 'auto';
    if (switchingToAuto) {
      this.adaptive.reset();
    }
    this.activeSettings = settings;
    this.cameraRig.setFov(settings.fov);
    this.cameraRig.setReducedMotion(settings.reducedMotion);
    this.post.setBrightness(settings.brightness);

    const nextValues = this.resolveValues(settings);
    this.applyEffectiveValues(nextValues);
  }

  recordAdaptiveFrame(frameMs: number): void {
    if (this.activeSettings.preset !== 'auto' || this.contextLost) return;
    const downgraded = this.adaptive.recordFrame(frameMs);
    if (downgraded) {
      this.applyEffectiveValues(this.adaptive.applyToValues());
    }
  }

  step(dt: number): void {
    this.cameraRig.step(dt);
  }

  renderFrame(t: number, frameMs: number): void {
    if (this.contextLost) return;
    this.lastSimTime = t;
    if (frameMs > 0) this.recordAdaptiveFrame(frameMs);
    this.updateScene(t);
    this.renderer.info.reset();
    this.post.render();
  }

  renderStatic(t: number): void {
    if (this.contextLost) return;
    this.lastSimTime = t;
    this.updateScene(t);
    this.renderer.info.reset();
    this.post.render();
  }

  resize(): void {
    const width = Math.max(1, window.innerWidth);
    const height = Math.max(1, window.innerHeight);
    this.effectiveDpr = this.computeDpr(this.activeSettings, this.effectiveValues);
    this.renderer.setPixelRatio(this.effectiveDpr);
    this.renderer.setSize(width, height, false);
    this.cameraRig.setAspect(width / height);
    this.post.setSize(width, height);
    this.renderStatic(this.lastSimTime);
  }

  getStats(): RenderStats {
    const info = this.renderer.info;
    return {
      drawCalls: info.render.calls,
      triangles: info.render.triangles,
      preset: this.activeSettings.preset,
      effectiveTier: this.activeSettings.preset === 'auto'
        ? `auto:${this.adaptive.currentStep.label}`
        : this.activeSettings.preset,
      renderWidth: this.canvas.width,
      renderHeight: this.canvas.height,
      dpr: this.effectiveDpr,
      gpuName: this.gpuName,
    };
  }

  dispose(): void {
    this.canvas.removeEventListener('webglcontextlost', this.handleContextLost);
    this.canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);
    this.sky.dispose();
    this.caldera.dispose();
    this.dragon.dispose();
    this.bird.dispose();
    this.water.dispose();
    this.post.dispose();
    this.renderer.dispose();
  }

  private resolveValues(settings: AppSettings): GraphicsPresetValues {
    if (settings.preset === 'auto') {
      return this.adaptive.applyToValues();
    }
    return {
      renderScale: settings.renderScale,
      maxDpr: settings.maxDpr,
      waterDetail: settings.waterDetail,
      dragonDetail: settings.dragonDetail,
      bloom: settings.bloom,
      antialias: settings.antialias,
      shadows: settings.shadows,
    };
  }

  private applyEffectiveValues(values: GraphicsPresetValues): void {
    this.effectiveValues = values;
    const waterCfg = WATER_DETAIL_CONFIG[values.waterDetail];
    const dragonCfg = DRAGON_DETAIL_CONFIG[values.dragonDetail];
    this.sky.applyOctaves(waterCfg.fbmOctaves);
    this.caldera.applyDetail(dragonCfg.calderaSegments, waterCfg.fbmOctaves);
    this.dragon.applyDetail(dragonCfg);
    this.water.applyDetail(waterCfg);
    this.post.applySettings({
      bloom: values.bloom,
      antialias: values.antialias,
      brightness: this.activeSettings.brightness,
    });
    this.resize();
  }

  private computeDpr(settings: AppSettings, values: GraphicsPresetValues): number {
    const device = window.devicePixelRatio || 1;
    if (settings.preset === 'auto') {
      return Math.max(0.75, Math.min(device, values.maxDpr));
    }
    const base = Math.min(device, values.maxDpr);
    return Math.max(0.5, Math.min(2.0, base * values.renderScale));
  }

  private updateScene(t: number): void {
    this.shared.uTime.value = t;
    this.dragon.update(t);
    this.bird.update(t, this.dragon);
    this.cameraRig.update(t, this.bird, this.shared.uStorm.value);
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
