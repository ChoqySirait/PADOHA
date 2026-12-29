export type InputDevice = 'keyboard' | 'gamepad' | 'touch';

export interface ControlState {
  /** -1 kiri .. 1 kanan */
  x: number;
  /** -1 turun .. 1 naik */
  y: number;
  boost: boolean;
  dash: boolean;
  guard: boolean;
  gust?: boolean;
  blaze?: boolean;
}

const DEAD = 0.05;
const curve = (v: number): number => {
  const a = Math.abs(v);
  if (a < DEAD) return 0;
  return Math.sign(v) * Math.pow(Math.min(1, (a - DEAD) / (1 - DEAD)), 1.35);
};

/** Menyatukan mouse, keyboard, sentuh, dan gamepad menjadi satu keadaan. */
export class InputController {
  enabled = false;
  sensitivity = 1;
  invertY = false;
  lastDevice: InputDevice = 'keyboard';
  onStickChange?: (active: boolean, ox: number, oy: number, dx: number, dy: number) => void;
  readonly state: ControlState = { x: 0, y: 0, boost: false, dash: false, guard: false };

  private readonly keys = new Set<string>();
  private mouseX = 0;
  private mouseY = 0;
  private mouseBoost = false;
  private dashQueued = false;
  private guardQueued = false;
  private gustQueued = false;
  private blazeQueued = false;
  private stickId = -1;
  private stickX = 0;
  private stickY = 0;
  private stickStartX = 0;
  private stickStartY = 0;
  private touchBoost = false;
  private padDash = false;
  private padGuard = false;
  private padGust = false;
  private padBlaze = false;
  private padStart = false;

  constructor(target: HTMLElement) {
    addEventListener('keydown', this.onKeyDown);
    addEventListener('keyup', this.onKeyUp);
    addEventListener('blur', this.release);
    target.addEventListener('pointerdown', this.onPointerDown);
    addEventListener('pointermove', this.onPointerMove);
    addEventListener('pointerup', this.onPointerUp);
    addEventListener('pointercancel', this.onPointerUp);
    target.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  readonly release = (): void => {
    this.keys.clear();
    this.mouseBoost = false;
    this.touchBoost = false;
    this.stickId = -1;
    this.stickX = this.stickY = this.mouseX = this.mouseY = 0;
    this.dashQueued = this.guardQueued = this.gustQueued = this.blazeQueued = false;
    this.onStickChange?.(false, 0, 0, 0, 0);
  };

  setTouchBoost(down: boolean): void {
    this.touchBoost = down;
    if (down) this.lastDevice = 'touch';
  }

  triggerTouchAction(action: 'dash' | 'guard' | 'gust' | 'blaze'): void {
    if (!this.enabled) return;
    this.lastDevice = 'touch';
    if (action === 'dash') this.dashQueued = true;
    else if (action === 'guard') this.guardQueued = true;
    else if (action === 'gust') this.gustQueued = true;
    else this.blazeQueued = true;
  }

  /** Mendeteksi tekan baru tombol Start gamepad (tetap aktif saat jeda). */
  pollStart(): boolean {
    const pad = typeof navigator.getGamepads === 'function' ? navigator.getGamepads().find((p) => p?.connected) : null;
    const pressed = pad?.buttons[9]?.pressed ?? false;
    const edge = pressed && !this.padStart;
    this.padStart = pressed;
    return edge;
  }

  /** Dipanggil sekali per langkah simulasi. Dash dan guard hanya aktif satu langkah. */
  sample(): ControlState {
    const s = this.state;
    if (!this.enabled) {
      s.x = s.y = 0;
      s.boost = s.dash = s.guard = s.gust = s.blaze = false;
      return s;
    }
    const k = (a: string, b: string): number => (this.keys.has(a) || this.keys.has(b) ? 1 : 0);
    let x = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft');
    let y = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown');
    if (x === 0 && y === 0) {
      x = this.stickId >= 0 ? this.stickX : curve(this.mouseX);
      y = this.stickId >= 0 ? this.stickY : curve(this.mouseY);
    }
    let boost = this.mouseBoost || this.touchBoost || k('ShiftLeft', 'ShiftRight') > 0;

    const pad = typeof navigator.getGamepads === 'function' ? navigator.getGamepads().find((p) => p?.connected) : null;
    if (pad) {
      const px = curve(pad.axes[0] ?? 0);
      const py = curve(-(pad.axes[1] ?? 0));
      if (px !== 0 || py !== 0) {
        x = px;
        y = py;
        this.lastDevice = 'gamepad';
      }
      const rt = (pad.buttons[7]?.value ?? 0) > 0.3;
      boost ||= rt;
      const dash = pad.buttons[0]?.pressed ?? false;
      const blaze = pad.buttons[1]?.pressed ?? false;
      const guard = pad.buttons[2]?.pressed ?? false;
      const gust = pad.buttons[3]?.pressed ?? false;
      if (rt || dash || blaze || guard || gust) this.lastDevice = 'gamepad';
      this.dashQueued ||= dash && !this.padDash;
      this.guardQueued ||= guard && !this.padGuard;
      this.gustQueued ||= gust && !this.padGust;
      this.blazeQueued ||= blaze && !this.padBlaze;
      this.padDash = dash;
      this.padGuard = guard;
      this.padGust = gust;
      this.padBlaze = blaze;
    }
    s.x = Math.max(-1, Math.min(1, x * this.sensitivity));
    s.y = Math.max(-1, Math.min(1, y * this.sensitivity)) * (this.invertY ? -1 : 1);
    s.boost = boost;
    s.dash = this.dashQueued;
    s.guard = this.guardQueued;
    s.gust = this.gustQueued;
    s.blaze = this.blazeQueued;
    this.dashQueued = this.guardQueued = this.gustQueued = this.blazeQueued = false;
    return s;
  }

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (!this.enabled) return;
    this.lastDevice = 'keyboard';
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    if (e.repeat) return;
    this.keys.add(e.code);
    if (e.code === 'Space') this.dashQueued = true;
    if (e.code === 'KeyE') this.guardQueued = true;
    if (e.code === 'KeyQ') this.gustQueued = true;
    if (e.code === 'KeyR') this.blazeQueued = true;
  };

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private readonly onPointerDown = (e: PointerEvent): void => {
    if (!this.enabled) return;
    if (e.pointerType !== 'touch') {
      this.lastDevice = 'keyboard';
      if (e.button === 0) this.mouseBoost = true;
      if (e.button === 2) this.guardQueued = true;
      return;
    }
    this.lastDevice = 'touch';
    if (e.clientX < innerWidth * 0.55) {
      this.stickId = e.pointerId;
      this.stickStartX = e.clientX;
      this.stickStartY = e.clientY;
      this.stickX = this.stickY = 0;
      this.onStickChange?.(true, e.clientX, e.clientY, 0, 0);
    }
  };

  private readonly onPointerMove = (e: PointerEvent): void => {
    if (e.pointerType !== 'touch') {
      const r = Math.min(innerWidth, innerHeight) * 0.42;
      this.mouseX = Math.max(-1, Math.min(1, (e.clientX - innerWidth / 2) / r));
      this.mouseY = Math.max(-1, Math.min(1, (innerHeight / 2 - e.clientY) / r));
    } else if (e.pointerId === this.stickId) {
      const dx = Math.max(-64, Math.min(64, e.clientX - this.stickStartX));
      const dy = Math.max(-64, Math.min(64, e.clientY - this.stickStartY));
      this.stickX = curve(dx / 64);
      this.stickY = curve(-dy / 64);
      this.onStickChange?.(true, this.stickStartX, this.stickStartY, dx, dy);
    }
  };

  private readonly onPointerUp = (e: PointerEvent): void => {
    if (e.pointerType !== 'touch') {
      if (e.button === 0) this.mouseBoost = false;
      return;
    }
    if (e.pointerId === this.stickId) {
      this.stickId = -1;
      this.stickX = this.stickY = 0;
      this.onStickChange?.(false, 0, 0, 0, 0);
    }
  };
}
