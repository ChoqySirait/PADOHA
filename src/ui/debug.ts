import { FrameMetrics } from '../core/loop';
import { RenderStats } from '../render/engine';

const WINDOW_CAPACITY = 4096;
const WINDOW_MS = 20_000;

/** Hamparan diagnostik ringan dengan laporan 20 detik terakhir; hanya dipasang bila ?debug=1. */
export class DebugOverlay {
  private readonly el: HTMLDivElement;
  private readonly rows: Record<string, HTMLSpanElement> = {};
  private readonly copyBtn: HTMLButtonElement;
  private readonly sampleTimes = new Float64Array(WINDOW_CAPACITY);
  private readonly sampleFrameMs = new Float32Array(WINDOW_CAPACITY);
  private readonly sampleDraws = new Uint32Array(WINDOW_CAPACITY);
  private readonly sampleTris = new Uint32Array(WINDOW_CAPACITY);
  private readonly scratchMs = new Float32Array(WINDOW_CAPACITY);
  private cursor = 0;
  private count = 0;
  private lastStats: RenderStats | null = null;
  private lastAct = '-';
  private lastUpdateMs = 0;
  private copyLabel = 'Salin laporan';
  private copiedLabel = 'Tersalin';
  private copiedTimer: number | null = null;

  constructor(parent: HTMLElement, copyLabel = 'Salin laporan', copiedLabel = 'Tersalin') {
    this.copyLabel = copyLabel;
    this.copiedLabel = copiedLabel;

    this.el = document.createElement('div');
    this.el.setAttribute('data-debug-overlay', 'true');
    Object.assign(this.el.style, {
      position: 'fixed',
      top: '12px',
      right: '12px',
      zIndex: '900',
      padding: '10px 12px',
      background: 'rgba(10, 13, 20, 0.88)',
      border: '1px solid rgba(201, 138, 91, 0.45)',
      color: '#EDE3D0',
      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
      fontSize: '12px',
      lineHeight: '1.45',
      pointerEvents: 'auto',
      minWidth: '230px',
      maxWidth: '360px',
    });
    this.el.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.el.addEventListener('click', (e) => e.stopPropagation());

    const fields: readonly [string, string][] = [
      ['fps', 'FPS'],
      ['p95', 'p95'],
      ['sim', 'Sim'],
      ['calls', 'Draw'],
      ['tris', 'Segitiga'],
      ['particles', 'Partikel'],
      ['act', 'Babak'],
      ['attack', 'Serangan'],
      ['preset', 'Preset'],
      ['res', 'Resolusi'],
      ['gpu', 'GPU'],
    ];
    for (const [key, label] of fields) {
      const line = document.createElement('div');
      line.style.display = 'flex';
      line.style.justifyContent = 'space-between';
      line.style.gap = '12px';

      const lbl = document.createElement('span');
      lbl.textContent = label;
      lbl.style.color = '#C98A5B';

      const val = document.createElement('span');
      val.textContent = '-';
      val.style.textAlign = 'right';
      val.style.maxWidth = '270px';
      val.style.overflowWrap = 'anywhere';

      line.append(lbl, val);
      this.el.append(line);
      this.rows[key] = val;
    }

    this.copyBtn = document.createElement('button');
    this.copyBtn.type = 'button';
    this.copyBtn.textContent = this.copyLabel;
    Object.assign(this.copyBtn.style, {
      marginTop: '8px',
      width: '100%',
      padding: '5px 8px',
      background: 'rgba(242, 165, 65, 0.14)',
      border: '1px solid rgba(242, 165, 65, 0.55)',
      color: '#F2A541',
      fontFamily: 'inherit',
      fontSize: '12px',
      cursor: 'pointer',
    });
    this.copyBtn.addEventListener('click', () => {
      void this.copyReport();
    });
    this.el.append(this.copyBtn);

    parent.append(this.el);
  }

  setCopy(copyLabel: string, copiedLabel: string): void {
    this.copyLabel = copyLabel;
    this.copiedLabel = copiedLabel;
    if (this.copiedTimer === null) this.copyBtn.textContent = copyLabel;
  }

  record(frameMs: number, stats: RenderStats, actLabel: string): void {
    const i = this.cursor;
    this.sampleTimes[i] = performance.now();
    this.sampleFrameMs[i] = frameMs;
    this.sampleDraws[i] = stats.drawCalls;
    this.sampleTris[i] = stats.triangles;
    this.cursor = (i + 1) % WINDOW_CAPACITY;
    if (this.count < WINDOW_CAPACITY) this.count += 1;
    this.lastStats = stats;
    this.lastAct = actLabel;
  }

  update(metrics: FrameMetrics, stats: RenderStats, actLabel = '-', attackLabel = '-', force = false): void {
    const now = performance.now();
    if (!force && now - this.lastUpdateMs < 200) return;
    this.lastUpdateMs = now;

    this.rows.fps!.textContent = metrics.fps > 0 ? metrics.fps.toFixed(1) : '-';
    this.rows.p95!.textContent = metrics.p95Ms > 0 ? `${metrics.p95Ms.toFixed(1)} ms` : '-';
    this.rows.sim!.textContent = `${metrics.stepMs.toFixed(2)} ms`;
    this.rows.calls!.textContent = `${stats.drawCalls}`;
    this.rows.tris!.textContent = stats.triangles.toLocaleString('id-ID');
    this.rows.particles!.textContent = `${stats.particleCount}`;
    this.rows.act!.textContent = actLabel;
    this.rows.attack!.textContent = attackLabel;
    this.rows.preset!.textContent = stats.effectiveTier;
    this.rows.res!.textContent = `${stats.renderWidth}x${stats.renderHeight} @ ${stats.dpr.toFixed(2)}x`;
    this.rows.gpu!.textContent = stats.gpuName;
  }

  buildReport(): string {
    const now = performance.now();
    let n = 0;
    let sumMs = 0;
    let sumDraws = 0;
    let sumTris = 0;

    for (let k = 0; k < this.count; k++) {
      const idx = (this.cursor - 1 - k + WINDOW_CAPACITY) % WINDOW_CAPACITY;
      if (now - this.sampleTimes[idx]! > WINDOW_MS) break;
      const ms = this.sampleFrameMs[idx]!;
      this.scratchMs[n] = ms;
      sumMs += ms;
      sumDraws += this.sampleDraws[idx]!;
      sumTris += this.sampleTris[idx]!;
      n += 1;
    }

    const avgMs = n > 0 ? sumMs / n : 0;
    const avgFps = avgMs > 0 ? 1000 / avgMs : 0;
    let p95 = 0;
    if (n > 0) {
      const slice = this.scratchMs.subarray(0, n);
      slice.sort();
      p95 = slice[Math.min(n - 1, Math.ceil(n * 0.95) - 1)]!;
    }
    const avgDraws = n > 0 ? sumDraws / n : 0;
    const avgTris = n > 0 ? sumTris / n : 0;
    const s = this.lastStats;
    const lines = [
      'PADOHA — Laporan Performa (20 detik terakhir)',
      `Sampel: ${n} frame`,
      `GPU: ${s?.gpuName ?? '-'}`,
      `Layar: ${window.innerWidth}x${window.innerHeight} | Render: ${s ? `${s.renderWidth}x${s.renderHeight}` : '-'}`,
      `DPR: ${s ? s.dpr.toFixed(2) : '-'}`,
      `Preset: ${s?.preset ?? '-'} | Efektif: ${s?.effectiveTier ?? '-'}`,
      `Rata-rata FPS: ${avgFps.toFixed(1)}`,
      `p95 waktu frame: ${p95.toFixed(1)} ms`,
      `Draw call (rata-rata): ${avgDraws.toFixed(1)}`,
      `Segitiga (rata-rata): ${Math.round(avgTris).toLocaleString('id-ID')}`,
      `Babak: ${this.lastAct}`,
      `Browser: ${navigator.userAgent}`,
    ];
    return lines.join('\n');
  }

  dispose(): void {
    if (this.copiedTimer !== null) window.clearTimeout(this.copiedTimer);
    this.el.remove();
  }

  private async copyReport(): Promise<void> {
    const text = this.buildReport();
    let ok = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        ok = true;
      }
    } catch {
      ok = false;
    }
    if (!ok) {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.append(ta);
      ta.select();
      try {
        document.execCommand('copy');
        ok = true;
      } catch {
        ok = false;
      }
      ta.remove();
    }
    if (!ok) return;
    this.copyBtn.textContent = this.copiedLabel;
    if (this.copiedTimer !== null) window.clearTimeout(this.copiedTimer);
    this.copiedTimer = window.setTimeout(() => {
      this.copyBtn.textContent = this.copyLabel;
      this.copiedTimer = null;
    }, 2000);
  }
}
