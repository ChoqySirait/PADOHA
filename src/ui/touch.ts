import { SKILLS } from '../config/tuning';
import { Copy } from '../core/i18n';
import { InputController } from '../core/input';
import { Session } from '../game/session';

export function isTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return 'ontouchstart' in window
    || (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0)
    || (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches);
}

/** Kendali sentuh terlihat + ajakan memutar ponsel ke posisi mendatar. */
export class TouchControls {
  readonly element = document.createElement('div');
  readonly rotateVeil = document.createElement('div');
  readonly active: boolean;
  private readonly stickRing: HTMLDivElement;
  private readonly stickKnob: HTMLDivElement;
  private readonly boostBtn: HTMLButtonElement;
  private readonly dashBtn: HTMLButtonElement;
  private readonly guardBtn: HTMLButtonElement;
  private readonly gustBtn: HTMLButtonElement;
  private readonly blazeBtn: HTMLButtonElement;
  private readonly rotateText: HTMLParagraphElement;
  private isPortrait = false;
  private boostPointerId = -1;

  constructor(
    private readonly input: InputController,
    copy: Copy,
    private readonly onOrientationChange: (portrait: boolean) => void,
  ) {
    this.active = isTouchDevice();
    this.element.className = 'touch-ui';
    this.rotateVeil.className = 'rotate-veil';
    this.rotateText = document.createElement('p');
    this.rotateText.className = 'rotate-text';
    this.rotateVeil.append(this.rotateText);

    this.stickRing = document.createElement('div');
    this.stickRing.className = 'touch-stick';
    this.stickKnob = document.createElement('div');
    this.stickKnob.className = 'touch-stick-knob';
    this.stickRing.append(this.stickKnob);

    const cluster = document.createElement('div');
    cluster.className = 'touch-cluster';

    const makeAction = (cls: string, action: 'dash' | 'guard' | 'gust' | 'blaze'): HTMLButtonElement => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `touch-btn ${cls}`;
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.input.triggerTouchAction(action);
      });
      b.addEventListener('contextmenu', (e) => e.preventDefault());
      cluster.append(b);
      return b;
    };

    this.boostBtn = document.createElement('button');
    this.boostBtn.type = 'button';
    this.boostBtn.className = 'touch-btn touch-boost';
    this.boostBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.boostPointerId = e.pointerId;
      this.boostBtn.classList.add('is-pressed');
      this.input.setTouchBoost(true);
    });
    const endBoost = (e: PointerEvent): void => {
      if (e.pointerId !== this.boostPointerId) return;
      this.boostPointerId = -1;
      this.boostBtn.classList.remove('is-pressed');
      this.input.setTouchBoost(false);
    };
    this.boostBtn.addEventListener('pointerup', endBoost);
    this.boostBtn.addEventListener('pointercancel', endBoost);
    this.boostBtn.addEventListener('pointerleave', endBoost);
    this.boostBtn.addEventListener('contextmenu', (e) => e.preventDefault());
    cluster.append(this.boostBtn);

    this.dashBtn = makeAction('touch-dash', 'dash');
    this.guardBtn = makeAction('touch-guard', 'guard');
    this.gustBtn = makeAction('touch-gust', 'gust');
    this.blazeBtn = makeAction('touch-blaze', 'blaze');

    this.element.append(this.stickRing, cluster);
    this.setCopy(copy);

    if (this.active) {
      this.input.onStickChange = (on, ox, oy, dx, dy) => {
        this.stickRing.classList.toggle('is-active', on);
        if (!on) return;
        this.stickRing.style.transform = `translate3d(${ox.toFixed(1)}px, ${oy.toFixed(1)}px, 0)`;
        this.stickKnob.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
      };
      window.addEventListener('resize', this.checkOrientation);
      window.addEventListener('orientationchange', this.checkOrientation);
      this.checkOrientation();
    } else {
      this.element.style.display = 'none';
      this.rotateVeil.style.display = 'none';
    }
  }

  get portrait(): boolean {
    return this.active && this.isPortrait;
  }

  setCopy(copy: Copy): void {
    this.boostBtn.textContent = copy.touchBoost;
    this.dashBtn.textContent = copy.touchDash;
    this.guardBtn.textContent = copy.touchGuard;
    this.gustBtn.textContent = copy.touchGust;
    this.blazeBtn.textContent = copy.touchBlaze;
    this.rotateText.textContent = copy.rotatePrompt;
  }

  setVisible(playing: boolean): void {
    if (!this.active) return;
    this.element.classList.toggle('is-active', playing && !this.isPortrait);
    if (!playing) {
      this.boostPointerId = -1;
      this.boostBtn.classList.remove('is-pressed');
      this.input.setTouchBoost(false);
    }
  }

  update(s: Session): void {
    if (!this.active) return;
    this.gustBtn.style.display = s.skills.gustUnlocked ? '' : 'none';
    this.blazeBtn.style.display = s.skills.blazeUnlocked ? '' : 'none';
    if (s.skills.gustUnlocked) {
      const ready = s.skills.gustCooldown <= 0 && s.flight.wind >= SKILLS.gustWindCost;
      this.gustBtn.classList.toggle('is-ready', ready);
      this.gustBtn.classList.toggle('is-cool', !ready);
    }
    if (s.skills.blazeUnlocked) {
      this.blazeBtn.classList.toggle('is-ready', s.skills.blazeReady);
      this.blazeBtn.classList.toggle('is-active', s.skills.blazeActive);
    }
  }

  dispose(): void {
    if (!this.active) return;
    window.removeEventListener('resize', this.checkOrientation);
    window.removeEventListener('orientationchange', this.checkOrientation);
    this.element.remove();
    this.rotateVeil.remove();
  }

  private readonly checkOrientation = (): void => {
    const portrait = window.innerHeight > window.innerWidth;
    if (portrait !== this.isPortrait) {
      this.isPortrait = portrait;
      this.rotateVeil.classList.toggle('is-active', portrait);
      this.onOrientationChange(portrait);
    } else {
      this.rotateVeil.classList.toggle('is-active', portrait);
    }
  };
}
