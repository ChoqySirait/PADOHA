import { Copy, getCopy } from '../core/i18n';
import { AppSettings, SettingsStore } from '../core/settings';
import { SETTINGS_ROWS, SettingRowSpec, SettingsTab } from './settings-rows';

const TABS: readonly SettingsTab[] = ['graphics', 'sound', 'controls', 'comfort', 'language'];

export class SettingsMenu {
  readonly element: HTMLElement;
  private readonly titleEl: HTMLHeadingElement;
  private readonly tabButtons = new Map<SettingsTab, HTMLButtonElement>();
  private readonly listEl: HTMLDivElement;
  private readonly detailHeadingEl: HTMLHeadingElement;
  private readonly detailCopyEl: HTMLParagraphElement;
  private readonly resetBtn: HTMLButtonElement;
  private readonly backBtn: HTMLButtonElement;
  private readonly legendEl: HTMLSpanElement;

  private activeTab: SettingsTab = 'graphics';
  private focusIndex = 0;
  private rowEls: HTMLDivElement[] = [];
  private valueUpdaters: Array<(s: AppSettings, c: Copy, fs: boolean) => void> = [];

  constructor(
    private readonly store: SettingsStore,
    private readonly onBack: () => void,
    private readonly onToggleFullscreen: () => void,
  ) {
    this.element = document.createElement('section');
    this.element.className = 'ui-screen settings-screen';
    this.element.setAttribute('role', 'dialog');
    this.element.setAttribute('aria-modal', 'true');

    const header = document.createElement('header');
    header.className = 'settings-header';
    this.titleEl = document.createElement('h2');
    this.titleEl.className = 'settings-title';

    const tabsWrap = document.createElement('div');
    tabsWrap.className = 'settings-tabs';
    tabsWrap.setAttribute('role', 'tablist');
    for (const tab of TABS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tab-btn';
      btn.setAttribute('role', 'tab');
      btn.addEventListener('click', () => this.selectTab(tab));
      this.tabButtons.set(tab, btn);
      tabsWrap.append(btn);
    }
    header.append(this.titleEl, tabsWrap);

    const body = document.createElement('div');
    body.className = 'settings-body';
    this.listEl = document.createElement('div');
    this.listEl.className = 'settings-list';

    const detail = document.createElement('aside');
    detail.className = 'settings-detail';
    this.detailHeadingEl = document.createElement('h3');
    this.detailHeadingEl.className = 'detail-heading';
    this.detailCopyEl = document.createElement('p');
    this.detailCopyEl.className = 'detail-copy';
    detail.append(this.detailHeadingEl, this.detailCopyEl);
    body.append(this.listEl, detail);

    const footer = document.createElement('footer');
    footer.className = 'settings-footer';
    this.legendEl = document.createElement('span');
    this.legendEl.className = 'key-legend';

    const actions = document.createElement('div');
    actions.className = 'footer-actions';
    this.resetBtn = document.createElement('button');
    this.resetBtn.type = 'button';
    this.resetBtn.className = 'ghost-btn';
    this.resetBtn.addEventListener('click', () => this.store.reset());

    this.backBtn = document.createElement('button');
    this.backBtn.type = 'button';
    this.backBtn.className = 'ghost-btn';
    this.backBtn.addEventListener('click', () => this.onBack());
    actions.append(this.resetBtn, this.backBtn);
    footer.append(this.legendEl, actions);

    this.element.append(header, body, footer);
    this.syncLabels();
    this.rebuildRows();
  }

  show(): void {
    this.element.classList.add('is-active');
    this.syncValues();
    this.applyFocus(this.focusIndex);
  }

  hide(): void {
    this.element.classList.remove('is-active');
  }

  sync(): void {
    this.syncLabels();
    this.syncValues();
    this.updateDetail();
  }

  handleKey(event: KeyboardEvent): boolean {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.onBack();
      return true;
    }
    if (event.key === 'Tab' || event.key === '[' || event.key === ']') {
      event.preventDefault();
      const idx = TABS.indexOf(this.activeTab);
      const dir = event.shiftKey || event.key === '[' ? -1 : 1;
      this.selectTab(TABS[(idx + TABS.length + dir) % TABS.length]!);
      return true;
    }

    const rows = SETTINGS_ROWS[this.activeTab];
    if (event.key === 'ArrowDown' || event.key === 's' || event.key === 'S') {
      event.preventDefault();
      this.applyFocus((this.focusIndex + 1) % rows.length);
      return true;
    }
    if (event.key === 'ArrowUp' || event.key === 'w' || event.key === 'W') {
      event.preventDefault();
      this.applyFocus((this.focusIndex + rows.length - 1) % rows.length);
      return true;
    }
    if (event.key === 'ArrowLeft' || event.key === 'a' || event.key === 'A') {
      event.preventDefault();
      this.adjustCurrent(-1);
      return true;
    }
    if (event.key === 'ArrowRight' || event.key === 'd' || event.key === 'D') {
      event.preventDefault();
      this.adjustCurrent(1);
      return true;
    }
    if (event.key === 'Enter' || event.key === ' ') {
      const target = document.activeElement;
      if (target === this.resetBtn || target === this.backBtn || target?.classList.contains('tab-btn')) {
        return false;
      }
      event.preventDefault();
      const row = rows[this.focusIndex];
      if (row && row.kind === 'step') {
        row.step(1, this.store, this.onToggleFullscreen);
      }
      return true;
    }
    return false;
  }

  private selectTab(tab: SettingsTab): void {
    this.activeTab = tab;
    this.focusIndex = 0;
    this.syncLabels();
    this.rebuildRows();
    this.applyFocus(0);
  }

  private adjustCurrent(dir: -1 | 1): void {
    const spec = SETTINGS_ROWS[this.activeTab][this.focusIndex];
    if (!spec) return;
    if (spec.kind === 'step') {
      spec.step(dir, this.store, this.onToggleFullscreen);
      return;
    }
    const next = spec.getValue(this.store.current) + spec.stepSize * dir;
    spec.setValue(Math.min(spec.max, Math.max(spec.min, next)), this.store);
  }

  private syncLabels(): void {
    const copy = getCopy(this.store.current.locale);
    this.titleEl.textContent = copy.settings;
    this.tabButtons.get('graphics')!.textContent = copy.tabGraphics;
    this.tabButtons.get('sound')!.textContent = copy.tabSound;
    this.tabButtons.get('controls')!.textContent = copy.tabControls;
    this.tabButtons.get('comfort')!.textContent = copy.tabComfort;
    this.tabButtons.get('language')!.textContent = copy.tabLanguage;
    for (const [tab, btn] of this.tabButtons) {
      const active = tab === this.activeTab;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    }
    this.resetBtn.textContent = copy.resetDefaults;
    this.backBtn.innerHTML = `<span class="keycap">Esc</span><span>${copy.back}</span>`;
    this.legendEl.textContent = copy.keyHintsSettings;
  }

  private rebuildRows(): void {
    this.listEl.replaceChildren();
    this.rowEls = [];
    this.valueUpdaters = [];
    const specs = SETTINGS_ROWS[this.activeTab];
    specs.forEach((spec, index) => {
      const row = this.createRow(spec, index);
      this.rowEls.push(row);
      this.listEl.append(row);
    });
    this.syncValues();
    this.updateDetail();
  }

  private createRow(spec: SettingRowSpec, index: number): HTMLDivElement {
    const row = document.createElement('div');
    row.className = 'setting-row';
    row.addEventListener('pointerenter', () => this.applyFocus(index, false));

    const label = document.createElement('span');
    label.className = 'setting-label';

    if (spec.kind === 'step') {
      const stepper = document.createElement('div');
      stepper.className = 'stepper';

      const prev = document.createElement('button');
      prev.type = 'button';
      prev.className = 'step-btn';
      prev.textContent = '‹';
      prev.setAttribute('aria-label', 'Previous');
      prev.addEventListener('click', () => {
        this.applyFocus(index, false);
        spec.step(-1, this.store, this.onToggleFullscreen);
      });

      const val = document.createElement('span');
      val.className = 'step-value';

      const next = document.createElement('button');
      next.type = 'button';
      next.className = 'step-btn';
      next.textContent = '›';
      next.setAttribute('aria-label', 'Next');
      next.addEventListener('click', () => {
        this.applyFocus(index, false);
        spec.step(1, this.store, this.onToggleFullscreen);
      });

      stepper.append(prev, val, next);
      row.append(label, stepper);
      this.valueUpdaters.push((s, c, fs) => {
        label.textContent = c.options[spec.id]?.label ?? spec.id;
        val.textContent = spec.getValueText(s, c, fs);
      });
      return row;
    }

    const wrap = document.createElement('div');
    wrap.className = 'slider-control';

    const input = document.createElement('input');
    input.type = 'range';
    input.min = String(spec.min);
    input.max = String(spec.max);
    input.step = String(spec.stepSize);
    input.addEventListener('focus', () => this.applyFocus(index, false));
    input.addEventListener('input', () => {
      this.applyFocus(index, false);
      spec.setValue(Number(input.value), this.store);
    });

    const val = document.createElement('span');
    val.className = 'slider-value';
    wrap.append(input, val);
    row.append(label, wrap);
    this.valueUpdaters.push((s, c) => {
      label.textContent = c.options[spec.id]?.label ?? spec.id;
      const num = spec.getValue(s);
      input.value = String(num);
      input.setAttribute('aria-label', label.textContent);
      val.textContent = spec.format(num);
    });
    return row;
  }

  private syncValues(): void {
    const settings = this.store.current;
    const copy = getCopy(settings.locale);
    const fs = Boolean(document.fullscreenElement);
    for (const update of this.valueUpdaters) {
      update(settings, copy, fs);
    }
  }

  private applyFocus(index: number, scroll = true): void {
    const clamped = Math.max(0, Math.min(this.rowEls.length - 1, index));
    this.focusIndex = clamped;
    for (let i = 0; i < this.rowEls.length; i++) {
      this.rowEls[i]!.classList.toggle('is-focused', i === clamped);
    }
    if (scroll) {
      this.rowEls[clamped]?.scrollIntoView({ block: 'nearest' });
    }
    this.updateDetail();
  }

  private updateDetail(): void {
    const copy = getCopy(this.store.current.locale);
    const spec = SETTINGS_ROWS[this.activeTab][this.focusIndex];
    if (!spec) return;
    const entry = copy.options[spec.id];
    this.detailHeadingEl.textContent = entry?.label ?? spec.id;
    this.detailCopyEl.textContent = entry?.desc ?? '';
  }
}
