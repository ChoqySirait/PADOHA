import { Copy } from '../core/i18n';

export interface PhotoCallbacks {
  onOrbit: (dYaw: number, dPitch: number) => void;
  onZoom: (delta: number) => void;
  onPan: (right: number, forward: number, dt: number) => void;
  onCapture: (done: (blob: Blob | null) => void) => void;
  onClose: () => void;
}

function pad2(n: number): string {
  return n.toString().padStart(2, '0');
}

function makeFilename(date: Date): string {
  const y = date.getFullYear();
  const m = pad2(date.getMonth() + 1);
  const d = pad2(date.getDate());
  const hh = pad2(date.getHours());
  const mm = pad2(date.getMinutes());
  const ss = pad2(date.getSeconds());
  return `padoha-${y}${m}${d}-${hh}${mm}${ss}.png`;
}

/** Mode Foto saat permainan dijeda: orbit, zoom, geser WASD, sembunyikan baris, dan simpan PNG. */
export class PhotoMode {
  readonly element: HTMLElement;
  private readonly bar: HTMLDivElement;
  private readonly saveBtn: HTMLButtonElement;
  private readonly saveLabel: HTMLSpanElement;
  private readonly toggleBtn: HTMLButtonElement;
  private readonly toggleLabel: HTMLSpanElement;
  private readonly backBtn: HTMLButtonElement;
  private readonly backLabel: HTMLSpanElement;
  private readonly statusEl: HTMLSpanElement;
  private readonly pointers = new Map<number, { x: number; y: number }>();
  private readonly keys = new Set<string>();
  private lastPinchDist = 0;
  private barHidden = false;
  private active = false;
  private savedTimer: number | null = null;
  private copy: Copy;

  constructor(copy: Copy, private readonly callbacks: PhotoCallbacks) {
    this.copy = copy;
    this.element = document.createElement('section');
    this.element.className = 'ui-screen photo-screen';
    this.element.setAttribute('aria-label', copy.photoMode);

    this.bar = document.createElement('div');
    this.bar.className = 'photo-bar';

    const savePair = this.makeBtn('Enter', () => this.savePng());
    this.saveBtn = savePair.btn;
    this.saveLabel = savePair.label;

    const togglePair = this.makeBtn('H', () => this.toggleBar());
    this.toggleBtn = togglePair.btn;
    this.toggleLabel = togglePair.label;

    const backPair = this.makeBtn('Esc', () => this.callbacks.onClose());
    this.backBtn = backPair.btn;
    this.backLabel = backPair.label;

    this.statusEl = document.createElement('span');
    this.statusEl.className = 'photo-status';

    this.bar.append(this.saveBtn, this.toggleBtn, this.backBtn, this.statusEl);
    this.element.append(this.bar);
    this.setCopy(copy);

    this.element.addEventListener('pointerdown', this.onPointerDown);
    this.element.addEventListener('pointermove', this.onPointerMove);
    this.element.addEventListener('pointerup', this.onPointerUp);
    this.element.addEventListener('pointercancel', this.onPointerUp);
    this.element.addEventListener('wheel', this.onWheel, { passive: false });
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.clearInputs);
  }

  setCopy(copy: Copy): void {
    this.copy = copy;
    this.element.setAttribute('aria-label', copy.photoMode);
    this.saveLabel.textContent = copy.photoSave;
    this.toggleLabel.textContent = copy.photoToggleBar;
    this.backLabel.textContent = copy.photoBack;
  }

  show(): void {
    this.active = true;
    this.barHidden = false;
    this.bar.classList.remove('is-bar-hidden');
    this.statusEl.classList.remove('is-visible');
    this.clearInputs();
    this.element.classList.add('is-active');
  }

  hide(): void {
    this.active = false;
    this.clearInputs();
    this.element.classList.remove('is-active');
  }

  update(dt: number): void {
    if (!this.active) return;
    let right = 0;
    let forward = 0;
    if (this.keys.has('KeyD')) right += 1;
    if (this.keys.has('KeyA')) right -= 1;
    if (this.keys.has('KeyW')) forward += 1;
    if (this.keys.has('KeyS')) forward -= 1;
    if (right !== 0 || forward !== 0) {
      const len = Math.hypot(right, forward);
      this.callbacks.onPan(right / len, forward / len, dt);
    }
  }

  handleKey(event: KeyboardEvent): boolean {
    if (!this.active) return false;
    if (event.code === 'KeyW' || event.code === 'KeyA' || event.code === 'KeyS' || event.code === 'KeyD') {
      this.keys.add(event.code);
      return true;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      this.callbacks.onClose();
      return true;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      this.savePng();
      return true;
    }
    if (event.key === 'h' || event.key === 'H') {
      event.preventDefault();
      this.toggleBar();
      return true;
    }
    return false;
  }

  dispose(): void {
    if (this.savedTimer !== null) window.clearTimeout(this.savedTimer);
    this.element.removeEventListener('pointerdown', this.onPointerDown);
    this.element.removeEventListener('pointermove', this.onPointerMove);
    this.element.removeEventListener('pointerup', this.onPointerUp);
    this.element.removeEventListener('pointercancel', this.onPointerUp);
    this.element.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.clearInputs);
  }

  private toggleBar(): void {
    this.barHidden = !this.barHidden;
    this.bar.classList.toggle('is-bar-hidden', this.barHidden);
  }

  private savePng(): void {
    this.callbacks.onCapture((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = makeFilename(new Date());
      a.style.display = 'none';
      document.body.append(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 5000);
      this.showSaved();
    });
  }

  private showSaved(): void {
    this.statusEl.textContent = this.copy.photoSaved;
    this.statusEl.classList.add('is-visible');
    if (this.savedTimer !== null) window.clearTimeout(this.savedTimer);
    this.savedTimer = window.setTimeout(() => {
      this.statusEl.classList.remove('is-visible');
      this.savedTimer = null;
    }, 1500);
  }

  private makeBtn(key: string, onClick: () => void): { btn: HTMLButtonElement; label: HTMLSpanElement } {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'photo-btn';
    const cap = document.createElement('span');
    cap.className = 'keycap';
    cap.textContent = key;
    const label = document.createElement('span');
    btn.append(cap, label);
    btn.addEventListener('pointerdown', (e) => e.stopPropagation());
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      onClick();
    });
    return { btn, label };
  }

  private pinchDistance(): number {
    if (this.pointers.size < 2) return 0;
    const iter = this.pointers.values();
    const a = iter.next().value!;
    const b = iter.next().value!;
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  private readonly onPointerDown = (e: PointerEvent): void => {
    if (!this.active) return;
    this.element.setPointerCapture(e.pointerId);
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pointers.size === 2) {
      this.lastPinchDist = this.pinchDistance();
    }
  };

  private readonly onPointerMove = (e: PointerEvent): void => {
    if (!this.active) return;
    const prev = this.pointers.get(e.pointerId);
    if (!prev) return;
    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    prev.x = e.clientX;
    prev.y = e.clientY;
    if (this.pointers.size === 1) {
      this.callbacks.onOrbit(-dx * 0.0055, dy * 0.0045);
    } else if (this.pointers.size === 2) {
      const dist = this.pinchDistance();
      if (this.lastPinchDist > 0) {
        this.callbacks.onZoom((this.lastPinchDist - dist) * 0.08);
      }
      this.lastPinchDist = dist;
    }
  };

  private readonly onPointerUp = (e: PointerEvent): void => {
    this.pointers.delete(e.pointerId);
    if (this.pointers.size < 2) this.lastPinchDist = 0;
  };

  private readonly onWheel = (e: WheelEvent): void => {
    if (!this.active) return;
    e.preventDefault();
    this.callbacks.onZoom(e.deltaY * 0.025);
  };

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private readonly clearInputs = (): void => {
    this.keys.clear();
    this.pointers.clear();
    this.lastPinchDist = 0;
  };
}
