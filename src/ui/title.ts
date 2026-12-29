import { ActId } from '../config/acts';
import { Copy } from '../core/i18n';
import { createOrnamentRule } from './ornament';

export interface TitleCallbacks {
  onContinue: (act: ActId) => void;
  onStart: () => void;
  onOpenSettings: () => void;
  onOpenAbout: () => void;
  onToggleFullscreen: () => void;
}

export class TitleScreen {
  readonly element: HTMLElement;
  private readonly subtitleEl: HTMLParagraphElement;
  private readonly continueBtn: HTMLButtonElement;
  private readonly menuButtons: HTMLButtonElement[];
  private readonly fsBtn: HTMLButtonElement;
  private readonly fsTextEl: HTMLSpanElement;
  private readonly legendEl: HTMLSpanElement;
  private savedAct: ActId | null = null;
  private focusIndex = 0;

  constructor(copy: Copy, private readonly callbacks: TitleCallbacks) {
    this.element = document.createElement('section');
    this.element.className = 'ui-screen title-screen';

    const top = document.createElement('div');
    top.className = 'title-top';

    const wordmark = document.createElement('h1');
    wordmark.className = 'title-wordmark';
    wordmark.textContent = 'PADOHA';

    this.subtitleEl = document.createElement('p');
    this.subtitleEl.className = 'title-subtitle';

    const menu = document.createElement('nav');
    menu.className = 'title-menu';
    menu.setAttribute('aria-label', 'Menu utama');

    this.continueBtn = this.makeMenuBtn(0, () => {
      if (this.savedAct) this.callbacks.onContinue(this.savedAct);
    });
    const startBtn = this.makeMenuBtn(1, () => this.callbacks.onStart());
    const settingsBtn = this.makeMenuBtn(2, () => this.callbacks.onOpenSettings());
    const aboutBtn = this.makeMenuBtn(3, () => this.callbacks.onOpenAbout());
    this.menuButtons = [this.continueBtn, startBtn, settingsBtn, aboutBtn];
    menu.append(this.continueBtn, startBtn, settingsBtn, aboutBtn);

    top.append(wordmark, createOrnamentRule(), this.subtitleEl, menu);

    const footer = document.createElement('div');
    footer.className = 'title-footer';

    this.fsBtn = document.createElement('button');
    this.fsBtn.type = 'button';
    this.fsBtn.className = 'ghost-btn';
    const keycap = document.createElement('span');
    keycap.className = 'keycap';
    keycap.textContent = 'F';
    this.fsTextEl = document.createElement('span');
    this.fsBtn.append(keycap, this.fsTextEl);
    this.fsBtn.addEventListener('click', () => this.callbacks.onToggleFullscreen());

    this.legendEl = document.createElement('span');
    this.legendEl.className = 'key-legend';
    footer.append(this.fsBtn, this.legendEl);

    this.element.append(top, footer);
    this.setCopy(copy, Boolean(document.fullscreenElement));
    this.applyFocus(0);
  }

  setSavedAct(act: ActId | null, copy: Copy): void {
    this.savedAct = act && act >= 2 ? act : null;
    this.continueBtn.style.display = this.savedAct ? '' : 'none';
    this.setCopy(copy, Boolean(document.fullscreenElement));
  }

  setCopy(copy: Copy, isFullscreen: boolean): void {
    this.subtitleEl.textContent = copy.subtitle;
    if (this.savedAct) {
      this.continueBtn.textContent = copy.continueAct(copy.acts[this.savedAct].name);
      this.menuButtons[1]!.textContent = copy.newGame;
    } else {
      this.menuButtons[1]!.textContent = copy.start;
    }
    this.menuButtons[2]!.textContent = copy.settings;
    this.menuButtons[3]!.textContent = copy.about;
    this.fsTextEl.textContent = isFullscreen ? copy.exitFullscreen : copy.fullscreen;
    this.legendEl.textContent = copy.keyHintsTitle;
  }

  setFullscreen(isFullscreen: boolean, copy: Copy): void {
    this.fsTextEl.textContent = isFullscreen ? copy.exitFullscreen : copy.fullscreen;
  }

  show(): void {
    this.element.classList.add('is-active');
    const visible = this.visibleButtons();
    if (!visible.includes(this.menuButtons[this.focusIndex]!)) this.focusIndex = this.savedAct ? 0 : 1;
    this.applyFocus(this.focusIndex);
  }

  hide(): void {
    this.element.classList.remove('is-active');
  }

  handleKey(event: KeyboardEvent): boolean {
    const visible = this.visibleButtons();
    if (event.key === 'ArrowDown' || event.key === 's' || event.key === 'S') {
      event.preventDefault();
      const cur = Math.max(0, visible.indexOf(this.menuButtons[this.focusIndex]!));
      const next = visible[(cur + 1) % visible.length]!;
      this.applyFocus(this.menuButtons.indexOf(next));
      return true;
    }
    if (event.key === 'ArrowUp' || event.key === 'w' || event.key === 'W') {
      event.preventDefault();
      const cur = Math.max(0, visible.indexOf(this.menuButtons[this.focusIndex]!));
      const next = visible[(cur + visible.length - 1) % visible.length]!;
      this.applyFocus(this.menuButtons.indexOf(next));
      return true;
    }
    if (event.key === 'Enter' || event.key === ' ') {
      const target = document.activeElement;
      if (target === this.fsBtn) return false;
      event.preventDefault();
      this.menuButtons[this.focusIndex]?.click();
      return true;
    }
    return false;
  }

  private visibleButtons(): HTMLButtonElement[] {
    return this.menuButtons.filter((b) => b.style.display !== 'none');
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
