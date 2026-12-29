import { ActId, Difficulty } from '../config/acts';
import { Copy } from '../core/i18n';
import { createOrnamentRule } from './ornament';

export interface TitleCallbacks {
  onContinue: (act: ActId) => void;
  onStartDifficulty: (difficulty: Difficulty) => void;
  onOpenSettings: () => void;
  onOpenAbout: () => void;
  onToggleFullscreen: () => void;
}

export class TitleScreen {
  readonly element: HTMLElement;
  private readonly subtitleEl: HTMLParagraphElement;
  private readonly continueBtn: HTMLButtonElement;
  private readonly diffRow: HTMLDivElement;
  private readonly diffButtons: Record<Difficulty, HTMLButtonElement>;
  private readonly diffNote: HTMLParagraphElement;
  private readonly menuButtons: HTMLButtonElement[];
  private readonly fsBtn: HTMLButtonElement;
  private readonly fsTextEl: HTMLSpanElement;
  private readonly legendEl: HTMLSpanElement;
  private savedAct: ActId | null = null;
  private wrathUnlocked = false;
  private diffOpen = false;
  private focusIndex = 1;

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
    const startBtn = this.makeMenuBtn(1, () => {
      this.diffOpen = !this.diffOpen;
      this.syncDiffPanel();
    });

    this.diffRow = document.createElement('div');
    this.diffRow.className = 'title-diffs';
    this.diffRow.style.display = 'none';
    const makeDiff = (diff: Difficulty): HTMLButtonElement => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'diff-btn';
      b.addEventListener('click', () => {
        if (diff === 'wrath' && !this.wrathUnlocked) return;
        this.diffOpen = false;
        this.syncDiffPanel();
        this.callbacks.onStartDifficulty(diff);
      });
      this.diffRow.append(b);
      return b;
    };
    this.diffButtons = {
      relaxed: makeDiff('relaxed'),
      normal: makeDiff('normal'),
      wrath: makeDiff('wrath'),
    };
    this.diffNote = document.createElement('p');
    this.diffNote.className = 'diff-note';
    this.diffRow.append(this.diffNote);

    const settingsBtn = this.makeMenuBtn(2, () => this.callbacks.onOpenSettings());
    const aboutBtn = this.makeMenuBtn(3, () => this.callbacks.onOpenAbout());
    this.menuButtons = [this.continueBtn, startBtn, settingsBtn, aboutBtn];
    menu.append(this.continueBtn, startBtn, this.diffRow, settingsBtn, aboutBtn);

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
    this.applyFocus(1);
  }

  setSavedState(act: ActId | null, completed: boolean, copy: Copy): void {
    this.savedAct = act && act >= 2 ? act : null;
    this.wrathUnlocked = completed;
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
    for (const d of ['relaxed', 'normal', 'wrath'] as const) {
      const btn = this.diffButtons[d];
      const info = copy.difficulties[d];
      btn.textContent = `${info.name} · ${info.desc}`;
      const locked = d === 'wrath' && !this.wrathUnlocked;
      btn.disabled = locked;
      btn.classList.toggle('is-locked', locked);
    }
    this.diffNote.textContent = this.wrathUnlocked ? '' : copy.difficulties.wrath.locked;
    this.diffNote.style.display = this.wrathUnlocked ? 'none' : '';
    this.fsTextEl.textContent = isFullscreen ? copy.exitFullscreen : copy.fullscreen;
    this.legendEl.textContent = copy.keyHintsTitle;
  }

  setFullscreen(isFullscreen: boolean, copy: Copy): void {
    this.fsTextEl.textContent = isFullscreen ? copy.exitFullscreen : copy.fullscreen;
  }

  show(): void {
    this.diffOpen = false;
    this.syncDiffPanel();
    this.element.classList.add('is-active');
    const visible = this.visibleButtons();
    if (!visible.includes(this.menuButtons[this.focusIndex]!)) this.focusIndex = this.savedAct ? 0 : 1;
    this.applyFocus(this.focusIndex);
  }

  hide(): void {
    this.element.classList.remove('is-active');
  }

  handleKey(event: KeyboardEvent): boolean {
    if (event.key === 'Escape' && this.diffOpen) {
      event.preventDefault();
      this.diffOpen = false;
      this.syncDiffPanel();
      return true;
    }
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
      if (target === this.fsBtn || target === this.diffButtons.relaxed || target === this.diffButtons.normal || target === this.diffButtons.wrath) {
        return false;
      }
      event.preventDefault();
      this.menuButtons[this.focusIndex]?.click();
      return true;
    }
    return false;
  }

  private syncDiffPanel(): void {
    this.diffRow.style.display = this.diffOpen ? 'flex' : 'none';
    if (this.diffOpen) this.diffButtons.normal.focus({ preventScroll: true });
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
