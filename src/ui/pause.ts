import { Copy } from '../core/i18n';
import { createOrnamentRule } from './ornament';

export interface PauseCallbacks {
  onResume: () => void;
  onOpenPhoto: () => void;
  onRestart: () => void;
  onOpenSettings: () => void;
  onQuitToTitle: () => void;
}

/** Menu jeda bergaya layar judul: teks tipis langsung di atas dunia yang dibekukan. */
export class PauseScreen {
  readonly element: HTMLElement;
  private readonly titleEl: HTMLHeadingElement;
  private readonly menuButtons: HTMLButtonElement[];
  private readonly legendEl: HTMLSpanElement;
  private focusIndex = 0;

  constructor(copy: Copy, private readonly callbacks: PauseCallbacks) {
    this.element = document.createElement('section');
    this.element.className = 'ui-screen pause-screen';
    this.element.setAttribute('role', 'dialog');
    this.element.setAttribute('aria-modal', 'true');

    const top = document.createElement('div');
    top.className = 'title-top';

    this.titleEl = document.createElement('h2');
    this.titleEl.className = 'pause-title';

    const menu = document.createElement('nav');
    menu.className = 'title-menu';
    menu.setAttribute('aria-label', copy.pauseTitle);

    this.menuButtons = [
      this.makeMenuBtn(0, () => this.callbacks.onResume()),
      this.makeMenuBtn(1, () => this.callbacks.onOpenPhoto()),
      this.makeMenuBtn(2, () => this.callbacks.onRestart()),
      this.makeMenuBtn(3, () => this.callbacks.onOpenSettings()),
      this.makeMenuBtn(4, () => this.callbacks.onQuitToTitle()),
    ];
    menu.append(...this.menuButtons);
    top.append(this.titleEl, createOrnamentRule(), menu);

    const footer = document.createElement('div');
    footer.className = 'title-footer';
    this.legendEl = document.createElement('span');
    this.legendEl.className = 'key-legend';
    footer.append(this.legendEl);

    this.element.append(top, footer);
    this.setCopy(copy);
    this.applyFocus(0);
  }

  setCopy(copy: Copy): void {
    this.titleEl.textContent = copy.pauseTitle;
    this.menuButtons[0]!.textContent = copy.resume;
    this.menuButtons[1]!.textContent = copy.photoMode;
    this.menuButtons[2]!.textContent = copy.restart;
    this.menuButtons[3]!.textContent = copy.settings;
    this.menuButtons[4]!.textContent = copy.quitToTitle;
    this.legendEl.textContent = copy.keyHintsTitle;
  }

  show(): void {
    this.element.classList.add('is-active');
    this.applyFocus(0);
  }

  hide(): void {
    this.element.classList.remove('is-active');
  }

  handleKey(event: KeyboardEvent): boolean {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.callbacks.onResume();
      return true;
    }
    if (event.key === 'ArrowDown' || event.key === 's' || event.key === 'S') {
      event.preventDefault();
      this.applyFocus((this.focusIndex + 1) % this.menuButtons.length);
      return true;
    }
    if (event.key === 'ArrowUp' || event.key === 'w' || event.key === 'W') {
      event.preventDefault();
      this.applyFocus((this.focusIndex + this.menuButtons.length - 1) % this.menuButtons.length);
      return true;
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      this.menuButtons[this.focusIndex]?.click();
      return true;
    }
    return false;
  }

  private makeMenuBtn(index: number, onClick: () => void): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'menu-btn';
    btn.addEventListener('pointerenter', () => this.applyFocus(index));
    btn.addEventListener('focus', () => this.applyFocus(index));
    btn.addEventListener('click', onClick);
    return btn;
  }

  private applyFocus(index: number): void {
    this.focusIndex = index;
    for (let i = 0; i < this.menuButtons.length; i++) {
      this.menuButtons[i]!.classList.toggle('is-focused', i === index);
    }
    this.menuButtons[index]?.focus({ preventScroll: true });
  }
}
