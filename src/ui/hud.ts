import { FLIGHT, SKILLS } from '../config/tuning';
import { HudCopy } from '../core/i18n';
import { InputDevice } from '../core/input';
import { Session } from '../game/session';
import { ResultsScreen } from './results';

const el = (cls: string, parent: HTMLElement, tag = 'div'): HTMLElement => {
  const e = document.createElement(tag);
  e.className = cls;
  parent.append(e);
  return e;
};

const FEATHER = '<svg viewBox="0 0 12 34" aria-hidden="true"><path d="M6 1C10 8 11 17 7 25L6.4 33H5.6L5 25C1 17 2 8 6 1Z"/></svg>';
const GUST_ICON = '<svg viewBox="0 0 36 36" aria-hidden="true"><circle class="skill-track" cx="18" cy="18" r="15"/><circle class="skill-arc" cx="18" cy="18" r="15"/><path class="skill-glyph" d="M10 15h11a3 3 0 1 0-3-3M9 20h14a3 3 0 1 1-3 3M12 24h6"/></svg>';
const BLAZE_ICON = '<svg viewBox="0 0 36 36" aria-hidden="true"><circle class="skill-track" cx="18" cy="18" r="15"/><circle class="skill-arc" cx="18" cy="18" r="15"/><path class="skill-glyph" d="M18 9c2.5 4.2 6 6.8 6 11a6 6 0 1 1-12 0c0-2.6 1.5-4.7 3-6.5.2 2 1.2 3 2.5 3.3-.6-2.8 0-5.4.5-7.8Z"/></svg>';
const ARC_LEN = 2 * Math.PI * 15;
const MAX_FEATHER_SLOTS = 8;

/** HUD tipis: bulu, kemampuan, Angin, ikatan, penunjuk arah, kata cepat, dan layar hasil. */
export class Hud {
  readonly element = document.createElement('div');
  readonly results: ResultsScreen;
  private readonly feathers: HTMLElement[] = [];
  private readonly skillsRow: HTMLElement;
  private readonly gustChip: HTMLElement;
  private readonly gustArc: SVGCircleElement;
  private readonly gustKey: HTMLElement;
  private readonly blazeChip: HTMLElement;
  private readonly blazeArc: SVGCircleElement;
  private readonly blazeKey: HTMLElement;
  private readonly wind: HTMLElement;
  private readonly windWrap: HTMLElement;
  private readonly knots: HTMLElement[] = [];
  private readonly lanternCounter: HTMLElement;
  private readonly hint: HTMLElement;
  private readonly banner: HTMLElement;
  private readonly actBanner: HTMLElement;
  private readonly actTitle: HTMLElement;
  private readonly actLine: HTMLElement;
  private readonly callout: HTMLElement;
  private readonly retryFade: HTMLElement;
  private readonly vignette: HTMLElement;
  private readonly lowHealth: HTMLElement;
  private readonly marker: HTMLElement;
  private readonly markerArrow: HTMLElement;
  private readonly markerDist: HTMLElement;
  private copy: HudCopy;
  private hintText = '';
  private activeHintKey = '';
  private readonly hintCounts = new Map<string, number>();
  private attackHintText = '';
  private attackHintUntil = 0;
  private bannerUntil = 0;
  private actBannerUntil = 0;
  private calloutUntil = 0;
  private calloutX = 0;
  private calloutY = 0;
  private hurt = 0;
  private lastDist = -1;
  private lastLanternLabel = '';
  private boosted = false;
  private guarded = false;
  private lastDevice: InputDevice = 'keyboard';

  constructor(copy: HudCopy, knotCount: number, onAgain: () => void, onToTitle: () => void = () => undefined) {
    this.copy = copy;
    this.element.className = 'hud';
    this.vignette = el('hud-hurt', this.element);
    this.lowHealth = el('hud-low-health', this.element);
    const left = el('hud-left', this.element);
    this.skillsRow = el('hud-skills', left);
    this.gustChip = el('hud-skill', this.skillsRow);
    this.gustChip.innerHTML = GUST_ICON;
    this.gustArc = this.gustChip.querySelector('.skill-arc') as SVGCircleElement;
    this.gustKey = el('hud-skill-key', this.gustChip, 'span');
    this.blazeChip = el('hud-skill', this.skillsRow);
    this.blazeChip.innerHTML = BLAZE_ICON;
    this.blazeArc = this.blazeChip.querySelector('.skill-arc') as SVGCircleElement;
    this.blazeKey = el('hud-skill-key', this.blazeChip, 'span');
    this.gustArc.style.strokeDasharray = this.blazeArc.style.strokeDasharray = `${ARC_LEN.toFixed(2)}`;
    const row = el('hud-feathers', left);
    for (let i = 0; i < MAX_FEATHER_SLOTS; i++) {
      const f = el('hud-feather', row, 'span');
      f.innerHTML = FEATHER;
      this.feathers.push(f);
    }
    this.windWrap = el('hud-wind', left);
    this.wind = el('hud-wind-fill', this.windWrap);
    const right = el('hud-knots', this.element);
    for (let i = 0; i < knotCount; i++) this.knots.push(el('hud-knot', right, 'span'));
    this.lanternCounter = el('hud-lanterns', right, 'span');
    this.lanternCounter.style.display = 'none';
    this.banner = el('hud-banner', this.element);
    this.actBanner = el('hud-act-banner', this.element);
    this.actTitle = el('hud-act-title', this.actBanner, 'h2');
    this.actLine = el('hud-act-line', this.actBanner, 'p');
    this.callout = el('hud-callout', this.element);
    this.retryFade = el('hud-retry-fade', this.element);
    this.marker = el('hud-marker', this.element);
    this.markerArrow = el('hud-marker-arrow', this.marker, 'span');
    el('hud-marker-diamond', this.marker, 'span');
    this.markerDist = el('hud-marker-dist', this.marker, 'span');
    this.hint = el('hud-hint', this.element);
    this.hint.setAttribute('role', 'status');
    this.results = new ResultsScreen(copy, onAgain, onToTitle);
    this.element.append(this.results.element);
    this.syncDeviceLabels();
  }

  setCopy(copy: HudCopy): void {
    this.copy = copy;
    this.results.setCopy(copy);
  }

  setDevice(device: InputDevice): void {
    if (device === this.lastDevice) return;
    this.lastDevice = device;
    this.syncDeviceLabels();
  }

  setPhotoHidden(hidden: boolean): void {
    this.element.classList.toggle('is-photo-hidden', hidden);
  }

  show(on: boolean): void {
    this.element.classList.toggle('is-active', on);
    this.results.hide();
    if (!on) this.marker.classList.remove('is-active');
    this.boosted = this.guarded = false;
    this.hintCounts.clear();
    this.activeHintKey = '';
    this.hintText = '';
    this.hint.classList.remove('is-active');
    this.bannerUntil = 0;
    this.actBannerUntil = 0;
    this.calloutUntil = 0;
    this.callout.classList.remove('is-active');
    this.retryFade.style.opacity = '0';
    this.attackHintUntil = 0;
    this.lastDist = -1;
  }

  attackHint(kind: 'quake' | 'tail' | 'vortex' | 'geyser'): void {
    const count = this.hintCounts.get(kind) ?? 0;
    if (count >= 2) return;
    this.hintCounts.set(kind, count + 1);
    this.attackHintText = kind === 'quake'
      ? this.copy.quakeHint
      : kind === 'tail'
        ? this.copy.tailHint
        : kind === 'vortex'
          ? this.copy.vortexHint
          : this.copy.geyserHint;
    this.attackHintUntil = performance.now() + 3400;
  }

  showCallout(kind: 'perfect' | 'nearMiss' | 'slip', x: number, y: number): void {
    this.callout.textContent = kind === 'perfect' ? this.copy.calloutPerfect : kind === 'nearMiss' ? this.copy.calloutNearMiss : this.copy.calloutSlip;
    this.callout.classList.toggle('is-perfect', kind === 'perfect');
    this.callout.classList.toggle('is-slip', kind === 'slip');
    this.calloutX = x;
    this.calloutY = y;
    this.callout.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
    this.calloutUntil = performance.now() + 800;
    this.callout.classList.add('is-active');
  }

  setMarker(visible: boolean, x: number, y: number, dist: number, isKnot: boolean, offscreen: boolean, angle: number, danger = false): void {
    this.marker.classList.toggle('is-active', visible);
    if (!visible) return;
    const clampedY = Math.min(y, Math.max(48, window.innerHeight * 0.78));
    this.marker.classList.toggle('is-knot', isKnot && !danger);
    this.marker.classList.toggle('is-danger', danger);
    this.marker.classList.toggle('is-offscreen', offscreen);
    this.marker.style.transform = `translate3d(${x.toFixed(1)}px, ${clampedY.toFixed(1)}px, 0)`;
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
    this.retryFade.style.opacity = Math.max(0, Math.min(1, opacity)).toFixed(3);
  }

  bound(n: number, total = 3): void {
    const idx = n >= total ? this.copy.bound.length - 1 : Math.min(n - 1, this.copy.bound.length - 1);
    this.banner.textContent = this.copy.bound[Math.max(0, idx)] ?? '';
    this.bannerUntil = performance.now() + 2600;
  }

  finish(s: Session, reducedMotion = false): void {
    this.bannerUntil = 0;
    this.calloutUntil = 0;
    this.callout.classList.remove('is-active');
    this.marker.classList.remove('is-active');
    this.results.show(s, reducedMotion);
  }

  update(s: Session, dt: number): void {
    const f = s.flight;
    this.feathers.forEach((e, i) => {
      e.style.display = i < s.maxFeathers ? '' : 'none';
      e.classList.toggle('is-lost', i >= s.feathers);
    });
    this.skillsRow.style.display = this.lastDevice === 'touch' ? 'none' : '';
    this.gustChip.style.display = s.skills.gustUnlocked ? '' : 'none';
    this.blazeChip.style.display = s.skills.blazeUnlocked ? '' : 'none';
    if (s.skills.gustUnlocked) {
      const ready = s.skills.gustCooldown <= 0 && f.wind >= SKILLS.gustWindCost;
      const frac = 1 - s.skills.gustCooldown / SKILLS.gustCooldown;
      this.gustArc.style.strokeDashoffset = `${(ARC_LEN * (1 - Math.max(0, Math.min(1, frac)))).toFixed(2)}`;
      this.gustChip.classList.toggle('is-ready', ready);
    }
    if (s.skills.blazeUnlocked) {
      const frac = s.skills.blazeActive ? s.skills.blazeLeft / SKILLS.blazeDuration : s.skills.blaze / SKILLS.blazeMax;
      this.blazeArc.style.strokeDashoffset = `${(ARC_LEN * (1 - Math.max(0, Math.min(1, frac)))).toFixed(2)}`;
      this.blazeChip.classList.toggle('is-ready', s.skills.blazeReady);
      this.blazeChip.classList.toggle('is-active', s.skills.blazeActive);
    }
    this.wind.style.transform = `scaleX(${(f.wind / FLIGHT.windMax).toFixed(3)})`;
    this.windWrap.classList.toggle('is-busy', f.wind < FLIGHT.windMax - 1);
    this.windWrap.classList.toggle('is-fast', f.skimming);
    const isIsland = s.campaign.stage === 'island';
    if (isIsland) {
      this.knots.forEach((e) => { e.style.display = 'none'; });
      this.lanternCounter.style.display = '';
      const label = `${s.campaign.lanternLitCount} / ${s.campaign.lanternTotal}`;
      if (label !== this.lastLanternLabel) {
        this.lastLanternLabel = label;
        this.lanternCounter.textContent = label;
      }
    } else {
      this.lanternCounter.style.display = 'none';
      this.knots.forEach((e, i) => {
        const k = s.knots[i]!;
        e.style.display = k.enabled ? '' : 'none';
        e.style.setProperty('--p', k.bound ? '1' : k.progress.toFixed(3));
        e.classList.toggle('is-bound', k.bound);
        e.classList.toggle('is-open', k.active);
      });
    }
    this.hurt = Math.max(0, this.hurt - dt * 1.6);
    this.vignette.style.opacity = this.hurt.toFixed(3);
    this.lowHealth.classList.toggle('is-active', s.phase === 'playing' && s.feathers === 1);
    const now = performance.now();
    this.banner.classList.toggle('is-active', now < this.bannerUntil);
    this.actBanner.classList.toggle('is-active', now < this.actBannerUntil);
    if (now < this.calloutUntil) {
      const lift = (1 - (this.calloutUntil - now) / 800) * 26;
      this.callout.style.transform = `translate3d(${this.calloutX.toFixed(1)}px, ${(this.calloutY - lift).toFixed(1)}px, 0)`;
    } else {
      this.callout.classList.remove('is-active');
    }

    this.boosted ||= f.boosting;
    this.guarded ||= f.guarding;
    const fire = s.fireballs.items.some((b) => b.active && !b.returned);
    let key = '';
    let text = '';
    if (s.phase === 'playing') {
      if (s.campaign.stage === 'gates') { key = 'gate'; text = this.copy.gateHint; }
      else if (s.campaign.stage === 'hornFinale') { key = 'horn'; text = this.copy.hornHint; }
      else if (s.campaign.stage === 'island' || s.campaign.stage === 'roar') { key = ''; text = ''; }
      else if (now < this.attackHintUntil) { key = 'attack'; text = this.attackHintText; }
      else if (s.playTime < 4) {
        key = 'steer';
        text = this.lastDevice === 'gamepad' ? this.copy.steerPad : this.lastDevice === 'touch' ? this.copy.steerTouch : this.copy.steer;
      } else if (!this.boosted) {
        key = 'boost';
        text = this.lastDevice === 'gamepad' ? this.copy.boostPad : this.lastDevice === 'touch' ? this.copy.boostTouch : this.copy.boost;
      } else if (fire && !this.guarded) {
        key = 'guard';
        text = this.lastDevice === 'gamepad' ? this.copy.guardPad : this.lastDevice === 'touch' ? this.copy.guardTouch : this.copy.guard;
      } else if (s.boundCount === 0 && s.active) { key = 'knot'; text = this.copy.knot; }
      else if (f.wind < 18) { key = 'wind'; text = this.copy.wind; }
    }
    if (key !== this.activeHintKey) {
      if (key && key !== 'attack' && key !== 'gate' && key !== 'horn') {
        const count = this.hintCounts.get(key) ?? 0;
        if (count >= 2) {
          text = '';
        } else {
          this.hintCounts.set(key, count + 1);
        }
      }
      this.activeHintKey = key;
    }
    if (text !== this.hintText) {
      this.hintText = text;
      if (text) this.hint.textContent = text;
      this.hint.classList.toggle('is-active', text !== '');
    }
  }

  private syncDeviceLabels(): void {
    this.gustKey.textContent = this.lastDevice === 'gamepad' ? 'Y' : 'Q';
    this.blazeKey.textContent = this.lastDevice === 'gamepad' ? 'B' : 'R';
  }
}
