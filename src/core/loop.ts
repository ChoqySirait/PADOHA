export const FIXED_DT = 1 / 60;
export const MAX_STEPS_PER_FRAME = 5;

export interface FrameMetrics {
  readonly fps: number;
  readonly p95Ms: number;
  readonly lastFrameMs: number;
  readonly stepMs: number;
}

export interface LoopCallbacks {
  step: (dt: number) => void;
  render: (alpha: number, simTime: number, frameMs: number) => void;
}

/**
 * Loop simulasi langkah tetap 1/60 detik dengan akumulator dan interpolasi.
 * Otomatis dijeda saat tab tersembunyi dan mengukur fps serta p95 frame time.
 */
export class GameLoop {
  private rafId: number | null = null;
  private running = false;
  private paused = false;
  private lastTimeMs = 0;
  private accumulator = 0;
  private simTime = 0;
  private readonly frameWindow = new Float64Array(120);
  private readonly sortedWindow = new Float64Array(120);
  private frameCursor = 0;
  private frameCount = 0;
  private lastFrameMs = 16.67;
  private stepMs = 0;

  constructor(private readonly callbacks: LoopCallbacks) {
    document.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTimeMs = performance.now();
    this.rafId = requestAnimationFrame(this.tick);
  }

  stop(): void {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    if (!paused) {
      this.lastTimeMs = performance.now();
      this.accumulator = 0;
    }
  }

  getMetrics(): FrameMetrics {
    if (this.frameCount === 0) {
      return { fps: 0, p95Ms: 0, lastFrameMs: this.lastFrameMs, stepMs: this.stepMs };
    }
    let sum = 0;
    for (let i = 0; i < this.frameCount; i++) {
      const value = this.frameWindow[i]!;
      sum += value;
      this.sortedWindow[i] = value;
    }
    const slice = this.sortedWindow.subarray(0, this.frameCount);
    slice.sort();
    const avg = sum / this.frameCount;
    const p95Index = Math.min(this.frameCount - 1, Math.ceil(this.frameCount * 0.95) - 1);
    return {
      fps: avg > 0 ? 1000 / avg : 0,
      p95Ms: slice[p95Index]!,
      lastFrameMs: this.lastFrameMs,
      stepMs: this.stepMs,
    };
  }

  dispose(): void {
    this.stop();
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
  }

  private readonly onVisibilityChange = (): void => {
    if (document.hidden) {
      this.accumulator = 0;
    } else {
      this.lastTimeMs = performance.now();
    }
  };

  private readonly tick = (nowMs: number): void => {
    if (!this.running) return;
    this.rafId = requestAnimationFrame(this.tick);

    if (document.hidden || this.paused) {
      this.lastTimeMs = nowMs;
      return;
    }

    const rawFrameMs = nowMs - this.lastTimeMs;
    this.lastTimeMs = nowMs;
    const clampedFrameMs = Math.min(Math.max(rawFrameMs, 0.1), 250);
    this.lastFrameMs = clampedFrameMs;

    this.frameWindow[this.frameCursor] = clampedFrameMs;
    this.frameCursor = (this.frameCursor + 1) % this.frameWindow.length;
    if (this.frameCount < this.frameWindow.length) this.frameCount += 1;

    this.accumulator += clampedFrameMs / 1000;
    let steps = 0;
    while (this.accumulator >= FIXED_DT && steps < MAX_STEPS_PER_FRAME) {
      const t0 = performance.now();
      this.callbacks.step(FIXED_DT);
      const dtMs = performance.now() - t0;
      this.stepMs = this.stepMs === 0 ? dtMs : this.stepMs * 0.9 + dtMs * 0.1;
      this.simTime += FIXED_DT;
      this.accumulator -= FIXED_DT;
      steps += 1;
    }
    if (steps >= MAX_STEPS_PER_FRAME) {
      this.accumulator = 0;
    }
    this.callbacks.render(this.accumulator / FIXED_DT, this.simTime, clampedFrameMs);
  };
}
