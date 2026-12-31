import {
  ADAPTIVE_DOWNGRADE_P95_MS,
  ADAPTIVE_LADDER,
  ADAPTIVE_SEVERE_MS,
  ADAPTIVE_WINDOW_FRAMES,
  ADAPTIVE_WINDOW_MS,
  AdaptiveStep,
  BENCH_TARGET_MS,
  GraphicsPresetValues,
} from '../config/graphics';

/**
 * Pengendali kualitas adaptif satu arah (monoton turun).
 * Mengukur 90 frame (atau sekitar 3 detik di perangkat lambat) lalu menurunkan tingkat bila p95 melewati ambang.
 * Tidak pernah naik kembali sehingga dijamin berhenti dan tidak bolak-balik.
 */
export class AdaptiveQualityController {
  private stepIndex = 0;
  private count = 0;
  private elapsed = 0;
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
    this.elapsed = 0;
  }

  /**
   * Uji kecepatan saat memuat: dari waktu satu frame, pilih tingkat awal yang masuk akal.
   * Mengembalikan true bila tingkat berubah dan perlu diukur ulang.
   */
  calibrate(frameMs: number): boolean {
    if (this.isAtFloor || !(frameMs > BENCH_TARGET_MS)) return false;
    const over = frameMs / BENCH_TARGET_MS;
    const jump = over > 6 ? 5 : over > 3 ? 3 : over > 1.7 ? 2 : 1;
    this.stepIndex = Math.min(ADAPTIVE_LADDER.length - 1, this.stepIndex + jump);
    return true;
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
    this.elapsed += frameMs;
    if (this.count < ADAPTIVE_WINDOW_FRAMES && (this.count < 10 || this.elapsed < ADAPTIVE_WINDOW_MS)) return null;

    const used = this.count;
    this.sorted.fill(Infinity);
    for (let i = 0; i < used; i++) this.sorted[i] = this.samples[i]!;
    this.sorted.sort();
    const p95Index = Math.min(
      used - 1,
      Math.ceil(used * 0.95) - 1,
    );
    const p95 = this.sorted[p95Index]!;
    const median = this.sorted[used >> 1]!;
    this.count = 0;
    this.elapsed = 0;

    if (p95 > ADAPTIVE_DOWNGRADE_P95_MS) {
      this.stepIndex = Math.min(ADAPTIVE_LADDER.length - 1, this.stepIndex + (median > ADAPTIVE_SEVERE_MS ? 2 : 1));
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
