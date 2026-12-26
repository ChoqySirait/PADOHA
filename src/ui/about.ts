import { Copy } from '../core/i18n';
import { createOrnamentRule } from './ornament';

export class AboutScreen {
  readonly element: HTMLElement;
  private readonly titleEl: HTMLHeadingElement;
  private readonly bodyWrap: HTMLDivElement;
  private readonly creditLabelEl: HTMLDivElement;
  private readonly backBtn: HTMLButtonElement;

  constructor(copy: Copy, private readonly onBack: () => void) {
    this.element = document.createElement('section');
    this.element.className = 'ui-screen about-screen';
    this.element.setAttribute('role', 'dialog');
    this.element.setAttribute('aria-modal', 'true');

    const panel = document.createElement('div');
    panel.className = 'about-panel';

    this.titleEl = document.createElement('h2');
    this.titleEl.className = 'about-title';

    this.bodyWrap = document.createElement('div');

    const credit = document.createElement('div');
    credit.className = 'about-credit';
    this.creditLabelEl = document.createElement('div');
    this.creditLabelEl.className = 'credit-label';
    const creditName = document.createElement('div');
    creditName.className = 'credit-name';
    creditName.textContent = 'Immanuel Tambunan';
    credit.append(this.creditLabelEl, creditName);

    this.backBtn = document.createElement('button');
    this.backBtn.type = 'button';
    this.backBtn.className = 'ghost-btn';
    this.backBtn.addEventListener('click', () => this.onBack());

    panel.append(this.titleEl, createOrnamentRule(), this.bodyWrap, credit, this.backBtn);
    this.element.append(panel);
    this.setCopy(copy);
  }

  setCopy(copy: Copy): void {
    this.titleEl.textContent = copy.aboutTitle;
    this.bodyWrap.replaceChildren();
    for (const paragraph of copy.aboutBody) {
      const p = document.createElement('p');
      p.className = 'about-text';
      p.textContent = paragraph;
      this.bodyWrap.append(p);
    }
    this.creditLabelEl.textContent = copy.aboutCreditLabel;
    this.backBtn.innerHTML = `<span class="keycap">Esc</span><span>${copy.back}</span>`;
  }

  show(): void {
    this.element.classList.add('is-active');
    this.backBtn.focus();
  }

  hide(): void {
    this.element.classList.remove('is-active');
  }

  handleKey(event: KeyboardEvent): boolean {
    if (event.key === 'Escape' || event.key === 'Backspace') {
      event.preventDefault();
      this.onBack();
      return true;
    }
    return false;
  }
}
