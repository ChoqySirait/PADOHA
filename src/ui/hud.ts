import { FLIGHT, MAX_FEATHERS } from '../config/tuning';
import { HudCopy } from '../core/i18n';
import { Session } from '../game/session';

const el = (cls: string, parent: HTMLElement, tag = 'div'): HTMLElement => {
  const e = document.createElement(tag);
  e.className = cls;
  parent.append(e);
  return e;
};

const FEATHER = '<svg viewBox="0 0 12 34" aria-hidden="true"><path d="M6 1C10 8 11 17 7 25L6.4 33H5.6L5 25C1 17 2 8 6 1Z"/></svg>';

/** HUD tipis: bulu, Angin, jumlah ikatan, satu petunjuk, dan layar akhir. */
export class Hud {
  readonly element = document.createElement('div');
  private readonly feathers: HTMLElement[] = [];
  private readonly wind: HTMLElement;
  private readonly windWrap: HTMLElement;
  private readonly knots: HTMLElement[] = [];
  private readonly hint: HTMLElement;
  private readonly banner: HTMLElement;
  private readonly actBanner: HTMLElement;
  private readonly actTitle: HTMLElement;
  private readonly actLine: HTMLElement;
  private readonly retryFade: HTMLElement;
  private readonly vignette: HTMLElement;
  private readonly marker: HTMLElement;
  private readonly markerArrow: HTMLElement;
  private readonly markerDist: HTMLElement;
  private readonly end: HTMLElement;
  private readonly endTitle: HTMLElement;
  private readonly endStats: HTMLElement;
  private readonly again: HTMLButtonElement;
  private copy: HudCopy;
  private hintText = '';
  private attackHintText = '';
  private attackHintUntil = 0;
  private readonly seenAttacks = new Set<string>();
  private bannerUntil = 0;
  private actBannerUntil = 0;
  private retryFadeVal = 0;
  private hurt = 0;
  private lastDist = -1;
  private boosted = false;
  private guarded = false;
  private seenKnot = 0;

  constructor(copy: HudCopy, knotCount: number, onAgain: () => void) {
    this.copy = copy;
    this.element.className = 'hud';
    this.vignette = el('hud-hurt', this.element);
    const left = el('hud-left', this.element);
    const row = el('hud-feathers', left);
    for (let i = 0; i < MAX_FEATHERS; i++) {
      const f = el('hud-feather', row, 'span');
      f.innerHTML = FEATHER;
      this.feathers.push(f);
    }
    this.windWrap = el('hud-wind', left);
    this.wind = el('hud-wind-fill', this.windWrap);
    const right = el('hud-knots', this.element);
    for (let i = 0; i < knotCount; i++) this.knots.push(el('hud-knot', right, 'span'));
    this.banner = el('hud-banner', this.element);
    this.actBanner = el('hud-act-banner', this.element);
    this.actTitle = el('hud-act-title', this.actBanner, 'h2');
    this.actLine = el('hud-act-line', this.actBanner, 'p');
    this.retryFade = el('hud-retry-fade', this.element);
    this.marker = el('hud-marker', this.element);
    this.markerArrow = el('hud-marker-arrow', this.marker, 'span');
    el('hud-marker-diamond', this.marker, 'span');
    this.markerDist = el('hud-marker-dist', this.marker, 'span');
    this.hint = el('hud-hint', this.element);
    this.hint.setAttribute('role', 'status');
    this.end = el('hud-end', this.element);
    this.endTitle = el('hud-end-title', this.end, 'h2');
    this.endStats = el('hud-end-stats', this.end, 'p');
    this.again = el('hud-again', this.end, 'button') as HTMLButtonElement;
    this.again.type = 'button';
    this.again.addEventListener('click', onAgain);
  }

  setCopy(copy: HudCopy): void {
    this.copy = copy;
    this.again.textContent = copy.again;
  }

  show(on: boolean): void {
    this.element.classList.toggle('is-active', on);
    this.end.classList.remove('is-active');
    if (!on) this.marker.classList.remove('is-active');
    this.boosted = this.guarded = false;
    this.seenKnot = 0;
    this.bannerUntil = 0;
    this.actBannerUntil = 0;
    this.retryFadeVal = 0;
    this.retryFade.style.opacity = '0';
    this.attackHintUntil = 0;
    this.seenAttacks.clear();
    this.lastDist = -1;
  }

  attackHint(kind: 'quake' | 'tail' | 'vortex'): void {
    if (this.seenAttacks.has(kind)) return;
    this.seenAttacks.add(kind);
    this.attackHintText = kind === 'quake' ? this.copy.quakeHint : kind === 'tail' ? this.copy.tailHint : this.copy.vortexHint;
    this.attackHintUntil = performance.now() + 3600;
  }

  setMarker(visible: boolean, x: number, y: number, dist: number, isKnot: boolean, offscreen: boolean, angle: number): void {
    this.marker.classList.toggle('is-active', visible);
    if (!visible) return;
    this.marker.classList.toggle('is-knot', isKnot);
    this.marker.classList.toggle('is-offscreen', offscreen);
    this.marker.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
    if (offscreen) this.markerArrow.style.transform = `rotate(${angle.toFixed(3)}rad)`;
    const rounded = Math.max(0, Math.round(dist));
    if (rounded !== this.lastDist) {
      this.lastDist = rounded;
      this.markerDist.textContent = `${rounded} m`;
    }
  }

  hurtFlash(): void {
    this.hurt = 1;
  }

  showActBanner(name: string, line: string): void {
    this.actTitle.textContent = name;
    this.actLine.textContent = line;
    this.actBanner.classList.add('is-active');
    this.actBannerUntil = performance.now() + 3000;
  }

  setRetryFade(opacity: number): void {
    this.retryFadeVal = Math.max(0, Math.min(1, opacity));
    this.retryFade.style.opacity = this.retryFadeVal.toFixed(3);
  }

  bound(n: number, total = 3): void {
    const idx = n >= total ? this.copy.bound.length - 1 : Math.min(n - 1, this.copy.bound.length - 1);
    this.banner.textContent = this.copy.bound[Math.max(0, idx)] ?? '';
    this.bannerUntil = performance.now() + 2600;
  }

  finish(s: Session): void {
    this.bannerUntil = 0;
    const won = s.phase === 'won';
    const m = Math.floor(s.playTime / 60);
    const sec = Math.floor(s.playTime % 60).toString().padStart(2, '0');
    this.endTitle.textContent = won ? this.copy.won : this.copy.lost;
    this.endStats.textContent = `${this.copy.time} ${m}:${sec}  ·  ${this.copy.knots} ${s.boundCount}/${s.enabledKnotCount}  ·  ${this.copy.feathers} ${Math.max(0, s.feathers)}`;
    this.again.textContent = this.copy.again;
    this.end.classList.add('is-active');
    this.again.focus({ preventScroll: true });
  }

  update(s: Session, dt: number): void {
    const f = s.flight;
    this.feathers.forEach((e, i) => {
      e.style.display = i < s.maxFeathers ? '' : 'none';
      e.classList.toggle('is-lost', i >= s.feathers);
    });
    this.wind.style.transform = `scaleX(${(f.wind / FLIGHT.windMax).toFixed(3)})`;
    this.windWrap.classList.toggle('is-busy', f.wind < FLIGHT.windMax - 1);
    this.windWrap.classList.toggle('is-fast', f.skimming);
    this.knots.forEach((e, i) => {
      const k = s.knots[i]!;
      e.style.display = k.enabled ? '' : 'none';
      e.style.setProperty('--p', k.bound ? '1' : k.progress.toFixed(3));
      e.classList.toggle('is-bound', k.bound);
      e.classList.toggle('is-open', k.active);
    });
    this.hurt = Math.max(0, this.hurt - dt * 1.6);
    this.vignette.style.opacity = this.hurt.toFixed(3);
    const now = performance.now();
    this.banner.classList.toggle('is-active', now < this.bannerUntil);
    this.actBanner.classList.toggle('is-active', now < this.actBannerUntil);

    this.boosted ||= f.boosting;
    this.guarded ||= f.guarding;
    if (s.active) this.seenKnot += dt;
    const fire = s.fireballs.items.some((b) => b.active && !b.returned);
    let text = '';
    if (s.phase === 'playing') {
      if (s.campaign.stage === 'gates') text = this.copy.gateHint;
      else if (s.campaign.stage === 'hornFinale') text = this.copy.hornHint;
      else if (s.campaign.stage === 'island' || s.campaign.stage === 'roar') text = '';
      else if (now < this.attackHintUntil) text = this.attackHintText;
      else if (s.playTime < 4) text = this.copy.steer;
      else if (!this.boosted) text = this.copy.boost;
      else if (fire && !this.guarded) text = this.copy.guard;
      else if (s.boundCount === 0 && s.active) text = this.copy.knot;
      else if (f.wind < 18) text = this.copy.wind;
    }
    if (text !== this.hintText) {
      this.hintText = text;
      if (text) this.hint.textContent = text;
      this.hint.classList.toggle('is-active', text !== '');
    }
  }
}
