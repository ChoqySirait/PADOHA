import { HalfFloatType, NoToneMapping, PerspectiveCamera, Scene, Uniform, WebGLRenderer } from 'three';
import {
  BloomEffect,
  Effect,
  EffectAttribute,
  EffectComposer,
  EffectPass,
  RenderPass,
  SMAAEffect,
  SMAAPreset,
  ToneMappingEffect,
  ToneMappingMode,
  VignetteEffect,
} from 'postprocessing';
import { AntiAliasLevel, BLOOM_CONFIG, BloomLevel } from '../config/graphics';

const EXPOSURE_FRAGMENT = /* glsl */ `
uniform float uExposure;
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  outputColor = vec4(inputColor.rgb * uExposure, inputColor.a);
}`;

class ExposureEffect extends Effect {
  private readonly exposureUniform: Uniform<number>;

  constructor(exposure = 1.0) {
    const exposureUniform = new Uniform<number>(exposure);
    super('ExposureEffect', EXPOSURE_FRAGMENT, {
      attributes: EffectAttribute.NONE,
      uniforms: new Map<string, Uniform<number>>([['uExposure', exposureUniform]]),
    });
    this.exposureUniform = exposureUniform;
  }

  setExposure(exposure: number): void {
    this.exposureUniform.value = exposure;
  }
}

export interface PostSettings {
  readonly bloom: BloomLevel;
  readonly antialias: AntiAliasLevel;
  readonly brightness: number;
}

function mapSmaaPreset(level: Exclude<AntiAliasLevel, 'off'>): SMAAPreset {
  switch (level) {
    case 'smaa-low':
      return SMAAPreset.LOW;
    case 'smaa-medium':
      return SMAAPreset.MEDIUM;
    case 'smaa-high':
      return SMAAPreset.HIGH;
  }
}

/**
 * Pipeline HDR: buffer HalfFloat 16-bit -> (Bloom) -> (SMAA) -> Vignette
 * -> Exposure (Kecerahan) -> ACES Filmic -> Dithering.
 */
export class HdrPipeline {
  private readonly composer: EffectComposer;
  private readonly renderPass: RenderPass;
  private effectPass: EffectPass | null = null;
  private exposureEffect: ExposureEffect | null = null;
  private activeEffects: Effect[] = [];
  private activeBloom: BloomLevel | null = null;
  private activeAntialias: AntiAliasLevel | null = null;
  private brightness = 1.0;

  constructor(
    renderer: WebGLRenderer,
    scene: Scene,
    private readonly camera: PerspectiveCamera,
    initial: PostSettings,
  ) {
    renderer.toneMapping = NoToneMapping;
    this.composer = new EffectComposer(renderer, { frameBufferType: HalfFloatType });
    this.renderPass = new RenderPass(scene, camera);
    this.composer.addPass(this.renderPass);
    this.applySettings(initial);
  }

  applySettings(settings: PostSettings): void {
    this.brightness = settings.brightness;
    if (this.exposureEffect) {
      this.exposureEffect.setExposure(this.computeExposure(settings.brightness));
    }

    if (this.activeBloom === settings.bloom && this.activeAntialias === settings.antialias && this.effectPass) {
      return;
    }

    this.disposeEffectPass();

    const effects: Effect[] = [];
    const bloomCfg = BLOOM_CONFIG[settings.bloom];
    if (bloomCfg.enabled) {
      effects.push(
        new BloomEffect({
          mipmapBlur: true,
          intensity: bloomCfg.intensity,
          luminanceThreshold: bloomCfg.luminanceThreshold,
          luminanceSmoothing: bloomCfg.luminanceSmoothing,
        }),
      );
    }

    if (settings.antialias !== 'off') {
      effects.push(new SMAAEffect({ preset: mapSmaaPreset(settings.antialias) }));
    }

    const vignette = new VignetteEffect({ darkness: 0.5, offset: 0.28 });
    const exposure = new ExposureEffect(this.computeExposure(this.brightness));
    const toneMapping = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC });
    effects.push(vignette, exposure, toneMapping);

    const pass = new EffectPass(this.camera, ...effects);
    pass.dithering = true;

    this.composer.addPass(pass);
    this.effectPass = pass;
    this.exposureEffect = exposure;
    this.activeEffects = effects;
    this.activeBloom = settings.bloom;
    this.activeAntialias = settings.antialias;
  }

  setBrightness(brightness: number): void {
    this.brightness = brightness;
    if (this.exposureEffect) {
      this.exposureEffect.setExposure(this.computeExposure(brightness));
    }
  }

  setSize(width: number, height: number): void {
    this.composer.setSize(width, height, false);
  }

  render(dt?: number): void {
    this.composer.render(dt);
  }

  dispose(): void {
    this.disposeEffectPass();
    this.composer.dispose();
  }

  private computeExposure(brightness: number): number {
    // Nilai 1.0 harus tepat netral (1.0) agar sesuai dengan adegan bukti konsep.
    if (Math.abs(brightness - 1.0) < 1e-4) return 1.0;
    return Math.pow(2, (brightness - 1.0) * 1.4);
  }

  private disposeEffectPass(): void {
    if (this.effectPass) {
      this.composer.removePass(this.effectPass);
      this.effectPass.dispose();
      this.effectPass = null;
    }
    for (const effect of this.activeEffects) {
      effect.dispose();
    }
    this.activeEffects = [];
    this.exposureEffect = null;
  }
}
