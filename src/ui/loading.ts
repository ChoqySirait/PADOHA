import { Copy } from '../core/i18n';

export class LoadingVeil {
  readonly element: HTMLDivElement;
  private readonly labelEl: HTMLDivElement;

  constructor(copy: Copy) {
    this.element = document.createElement('div');
    this.element.className = 'loading-veil';

    const wordmark = document.createElement('div');
    wordmark.className = 'loading-wordmark';
    wordmark.textContent = 'PADOHA';

    const track = document.createElement('div');
    track.className = 'loading-track';
    const bar = document.createElement('div');
    bar.className = 'loading-bar';
    track.append(bar);

    this.labelEl = document.createElement('div');
    this.labelEl.className = 'loading-label';
    this.labelEl.textContent = copy.loading;

    this.element.append(wordmark, track, this.labelEl);
  }

  setCopy(copy: Copy): void {
    this.labelEl.textContent = copy.loading;
  }

  hide(): void {
    this.element.classList.add('is-hidden');
    window.setTimeout(() => {
      this.element.remove();
    }, 620);
  }
}
