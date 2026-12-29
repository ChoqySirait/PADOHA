import { FrameMetrics } from '../core/loop';
import { RenderStats } from '../render/engine';

/** Hamparan diagnostik ringan; hanya dipasang bila URL memuat ?debug=1. */
export class DebugOverlay {
  private readonly el: HTMLDivElement;
  private readonly rows: Record<string, HTMLSpanElement> = {};
  private lastUpdateMs = 0;

  constructor(parent: HTMLElement) {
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
      pointerEvents: 'none',
      minWidth: '230px',
      maxWidth: '360px',
    });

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

    parent.append(this.el);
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

  dispose(): void {
    this.el.remove();
  }
}
