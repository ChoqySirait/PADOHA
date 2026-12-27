import {
  ADAPTIVE_DOWNGRADE_P95_MS,
  ADAPTIVE_LADDER,
  ADAPTIVE_WINDOW_FRAMES,
  AdaptiveStep,
  GraphicsPresetValues,
} from '../config/graphics';

/**
 * Pengendali kualitas adaptif satu arah (monoton turun).
 * Mengukur 90 frame lalu menurunkan satu tingkat bila p95 melebihi ambang 20 ms.
 * Tidak pernah naik kembali sehingga dijamin berhenti dan tidak bolak-balik.
 */
export class AdaptiveQualityController {
  private stepIndex = 0;
  private count = 0;
  private readonly samples = new Float64Array(ADAPTIVE_WINDOW_FRAMES);
  private readonly sorted = new Float64Array(ADAPTIVE_WINDOW_FRAMES);

  get currentIndex(): number {
    return this.stepIndex;
  }

  get currentStep(): AdaptiveStep {
    return ADAPTIVE_LADDER[this.stepIndex]!;
  }

  get isAtFloor(): boolean {
    return this.stepIndex >= ADAPTIVE_LADDER.length - 1;
  }

  reset(): void {
    this.stepIndex = 0;
    this.count = 0;
  }

  /**
   * Catat durasi satu frame dalam milidetik.
   * Mengembalikan langkah baru bila terjadi penurunan tingkat, atau null bila tetap.
   */
  recordFrame(frameMs: number): AdaptiveStep | null {
    if (this.isAtFloor) return null;
    if (!Number.isFinite(frameMs) || frameMs <= 0) return null;

    this.samples[this.count] = Math.min(frameMs, 250);
    this.count += 1;
    if (this.count < ADAPTIVE_WINDOW_FRAMES) return null;

    this.sorted.set(this.samples);
    this.sorted.sort();
    const p95Index = Math.min(
      ADAPTIVE_WINDOW_FRAMES - 1,
      Math.ceil(ADAPTIVE_WINDOW_FRAMES * 0.95) - 1,
    );
    const p95 = this.sorted[p95Index]!;
    this.count = 0;

    if (p95 > ADAPTIVE_DOWNGRADE_P95_MS) {
      this.stepIndex += 1;
      return this.currentStep;
    }
    return null;
  }

  applyToValues(): GraphicsPresetValues {
    const step = this.currentStep;
    return {
      maxDpr: step.maxDpr,
      renderScale: step.renderScale,
      waterDetail: step.waterDetail,
      dragonDetail: step.dragonDetail,
      bloom: step.bloom,
      antialias: step.antialias,
      reflections: step.reflections,
    };
  }
}
