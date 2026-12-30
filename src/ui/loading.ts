import { Copy } from '../core/i18n';

export class LoadingVeil {
  readonly element: HTMLDivElement;
  private readonly barEl: HTMLDivElement;
  private readonly labelEl: HTMLDivElement;
  private fraction = 0;
  private stageText: string;

  constructor(copy: Copy) {
    this.stageText = copy.loadingStages.init;
    this.element = document.createElement('div');
    this.element.className = 'loading-veil';

    const wordmark = document.createElement('div');
    wordmark.className = 'loading-wordmark';
    wordmark.textContent = 'PADOHA';

    const track = document.createElement('div');
    track.className = 'loading-track';
    this.barEl = document.createElement('div');
    this.barEl.className = 'loading-bar';
    track.append(this.barEl);

    this.labelEl = document.createElement('div');
    this.labelEl.className = 'loading-label';

    this.element.append(wordmark, track, this.labelEl);
    this.setProgress(0, this.stageText);
  }

  setCopy(copy: Copy): void {
    this.stageText = copy.loading;
    this.labelEl.textContent = `${this.stageText} ${Math.round(this.fraction * 100)}%`;
  }

  setProgress(fraction: number, stageText: string): void {
    this.fraction = Math.max(0, Math.min(1, fraction));
    this.stageText = stageText;
    this.barEl.style.transform = `scaleX(${this.fraction.toFixed(3)})`;
    this.labelEl.textContent = `${stageText} ${Math.round(this.fraction * 100)}%`;
  }

  hide(): void {
    this.element.classList.add('is-hidden');
    window.setTimeout(() => {
      this.element.remove();
    }, 620);
  }
}
