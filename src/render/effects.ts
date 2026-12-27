import { Vector3 } from 'three';
import { createRng } from '../core/rng';
import { FireballHit } from '../game/fireballs';
import { Session, bodyRadius } from '../game/session';
import { waveHeight } from '../game/waves';
import { PadohaDragon } from './dragon';
import { ParticleField, ParticleSpec } from './particles';

/** Semua sumber partikel: percikan, kabut, abu, bara, api, ledakan, dan jejak burung. */
export class Effects {
  shake = 0;
  private readonly rnd = createRng(5);
  private readonly p: ParticleSpec = {
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 1, size: 1, grow: 0, r: 1, g: 1, b: 1,
    alpha: 1, glow: 0, gravity: 0, drag: 0, streak: 0, round: 0,
  };
  private readonly timers: Record<string, number> = {};
  private readonly right = new Vector3();

  constructor(private readonly field: ParticleField) {}

  update(dt: number, s: Session, dragon: PadohaDragon, camera: Vector3, flying: boolean): void {
    this.shake = Math.max(0, this.shake - dt * 1.7);
    this.air(dt, camera, s);
    this.dragonWater(dt, s, dragon);
    this.dragonBody(dt, s);
    this.fire(dt, s);
    if (flying) this.bird(dt, s);
    this.field.update(dt, 3.2 * s.storm, 1.4 * s.storm);
  }

  fireballHit(kind: FireballHit, at: Vector3): void {
    if (kind === 'fade') return;
    if (kind === 'water') {
      this.splash(at.x, at.z, 2.4);
      this.burst(at, 12, 9, 0.8);
      this.steam(at, 9);
      this.shake = Math.max(this.shake, 0.3);
    } else if (kind === 'guard') {
      this.sparks(at, 60, 34, 3.2, 1.7, 0.55);
      this.shake = Math.max(this.shake, 0.35);
    } else {
      this.burst(at, kind === 'player' ? 12 : 34, 20, kind === 'player' ? 0.8 : 1.7);
      this.sparks(at, 46, 40, 4, 1.3, 0.22);
      this.shake = Math.max(this.shake, kind === 'player' ? 1 : 0.7);
    }
  }

  bound(at: Vector3): void {
    for (let i = 0; i < 140; i++) {
      const a = (i / 140) * Math.PI * 2;
      const v = 14 + this.r() * 20;
      this.put(at.x, at.y, at.z, Math.cos(a) * v, (this.r() - 0.3) * 14, Math.sin(a) * v, {
        life: 1.2 + this.r() * 1.3, size: 0.3 + this.r() * 0.4, r: 4.5, g: 2.3, b: 0.65, glow: 1, drag: 1.7, streak: 0.8, round: 1, gravity: 4,
      });
    }
    this.shake = Math.max(this.shake, 0.8);
  }

  roar(at: Vector3, look: Vector3): void {
    for (let i = 0; i < this.field.scaled(26); i++) {
      this.put(at.x, at.y, at.z, look.x * 22 + this.s() * 8, look.y * 22 + this.s() * 6, look.z * 22 + this.s() * 8, {
        life: 1.4 + this.r(), size: 1.5, grow: 5, r: 0.2, g: 0.17, b: 0.16, alpha: 0.32, drag: 1.4,
      });
    }
    this.shake = Math.max(this.shake, 0.55);
  }

  splash(x: number, z: number, power: number): void {
    for (let i = 0; i < this.field.scaled(46 * power); i++) {
      const a = this.r() * Math.PI * 2;
      const o = 1 + this.r() * 3;
      this.put(x + Math.cos(a) * o, 0.5, z + Math.sin(a) * o, Math.cos(a) * (3 + this.r() * 7), (8 + this.r() * 15) * Math.sqrt(power), Math.sin(a) * (3 + this.r() * 7), {
        life: 1.1 + this.r() * 0.9, size: 0.6 + this.r() * 1.7, grow: 1.6, r: 0.55, g: 0.56, b: 0.6, alpha: 0.6, gravity: 19, drag: 0.35, streak: this.r() < 0.5 ? 0.55 : 0,
      });
    }
  }

  /** Debu dan abu melayang di sekitar kamera, ditambah kabut rendah di atas air. */
  private air(dt: number, c: Vector3, s: Session): void {
    this.every('debu', 1 / this.field.scaled(70), dt, () => {
      const a = this.r() * Math.PI * 2;
      const d = 5 + this.r() * 48;
      const ember = this.r() < 0.22;
      this.put(c.x + Math.cos(a) * d, Math.max(0.6, c.y + this.s() * 20), c.z + Math.sin(a) * d, this.s() * 2, ember ? 1.5 + this.r() * 2 : -0.4 - this.r(), this.s() * 2, {
        life: 3.5 + this.r() * 3, size: ember ? 0.12 : 0.07 + this.r() * 0.16, r: ember ? 5 : 0.62, g: ember ? 1.2 : 0.5, b: ember ? 0.18 : 0.42,
        alpha: ember ? 0.9 : 0.75, glow: ember ? 1 : 0.25, drag: 0.5, round: 1,
      });
    });
    this.every('kabut', 0.5 / this.field.scaled(2), dt, () => {
      const a = this.r() * Math.PI * 2;
      const d = 35 + this.r() * 150;
      this.put(c.x + Math.cos(a) * d, 2.5 + this.r() * 4, c.z + Math.sin(a) * d, 0, 0.12, 0, {
        life: 11 + this.r() * 6, size: 26 + this.r() * 26, grow: 1.6, r: 0.42, g: 0.31, b: 0.27, alpha: 0.13 * Math.min(1.3, s.storm), drag: 0.25,
      });
    });
  }

  private dragonWater(dt: number, s: Session, dragon: PadohaDragon): void {
    const energy = 0.35 + Math.min(1, s.dragon.speed / 8);
    dragon.crossings.forEach((k, i) => {
      if (k.w < 0.5) return;
      this.every(`sembur${i}`, 0.022 / (energy * this.field.scaled(10) * 0.1), dt, () => {
        const a = this.r() * Math.PI * 2;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const y = waveHeight(k.x, k.y, s.time, s.storm);
        const mist = this.r() < 0.4;
        this.put(k.x + ca * k.z, y + 0.3, k.y + sa * k.z, ca * (2 + this.r() * 4), (mist ? 1.5 : 4 + this.r() * 8) * energy, sa * (2 + this.r() * 4), {
          life: mist ? 2.2 + this.r() : 0.7 + this.r() * 0.7, size: mist ? 2.2 : 0.45 + this.r() * 0.9, grow: mist ? 2.6 : 1.1,
          r: 0.5, g: 0.48, b: 0.5, alpha: mist ? 0.16 : 0.5, gravity: mist ? 0 : 15, drag: mist ? 0.8 : 0.4, streak: mist || this.r() < 0.4 ? 0 : 0.5,
        });
      });
    });
  }

  private dragonBody(dt: number, s: Session): void {
    const pts = s.dragon.points;
    this.every('tetes', 0.02 / (0.1 * this.field.scaled(10)), dt, () => {
      const i = 2 + Math.floor(this.r() * (pts.length - 4));
      const p = pts[i]!;
      if (p.y < 3) return;
      const r = bodyRadius(i / (pts.length - 1));
      this.put(p.x + this.s() * r * 0.7, p.y - r * 0.85, p.z + this.s() * r * 0.7, 0, -1, 0, {
        life: 1.5, size: 0.16 + this.r() * 0.2, r: 0.55, g: 0.52, b: 0.52, alpha: 0.65, gravity: 16, streak: 0.8, round: 1,
      });
    });
    if (s.dragon.state === 'calm') return;
    this.every('bara', 0.05 / (0.1 * this.field.scaled(10)), dt, () => {
      const i = Math.floor(this.r() * (pts.length - 1));
      const p = pts[i]!;
      if (p.y < 1) return;
      const r = bodyRadius(i / (pts.length - 1));
      const a = this.r() * 6.28;
      this.put(p.x + Math.cos(a) * r, p.y + this.r() * r, p.z + Math.sin(a) * r, this.s() * 2, 2 + this.r() * 4, this.s() * 2, {
        life: 1.6 + this.r() * 2, size: 0.13 + this.r() * 0.17, r: 6, g: 1.5, b: 0.2, glow: 1, drag: 0.7, round: 1, gravity: -0.8,
      });
    });
    const m = s.dragon.mouth;
    this.every('mulut', 0.03, dt, () => {
      if (this.r() > s.dragon.charge) return;
      this.put(m.x + this.s(), m.y + this.s() * 0.6, m.z + this.s(), this.s() * 3, 3 + this.r() * 4, this.s() * 3, {
        life: 0.5 + this.r() * 0.5, size: 1.2, grow: 2.2, r: 1.5, g: 0.36, b: 0.05, alpha: 0.45, glow: 1, drag: 1,
      });
    });
  }

  private fire(dt: number, s: Session): void {
    this.every('api', 1 / 60, dt, () => {
      for (const f of s.fireballs.items) {
        if (!f.active) continue;
        const gold = f.returned;
        for (let i = 0; i < 3; i++) {
          this.put(f.position.x + this.s() * 0.9, f.position.y + this.s() * 0.9, f.position.z + this.s() * 0.9, f.velocity.x * 0.35 + this.s() * 3, f.velocity.y * 0.35 + 1 + this.s() * 3, f.velocity.z * 0.35 + this.s() * 3, {
            life: 0.28 + this.r() * 0.35, size: 1.7 + this.r() * 1.0, grow: -1.6, r: gold ? 1.7 : 1.9, g: gold ? 0.85 : 0.42, b: gold ? 0.22 : 0.05, alpha: 0.5, glow: 1, drag: 2,
          });
        }
        if (this.r() < 0.5) {
          this.put(f.position.x, f.position.y, f.position.z, this.s() * 2, 1.5, this.s() * 2, {
            life: 1.3 + this.r() * 0.8, size: 1.6, grow: 3, r: 0.1, g: 0.075, b: 0.07, alpha: 0.42, drag: 1,
          });
        }
      }
    });
  }

  private bird(dt: number, s: Session): void {
    const f = s.flight;
    const p = f.position;
    this.right.set(Math.cos(f.yaw), 0, Math.sin(f.yaw));
    if (f.altitude < 4.5) {
      this.every('luncur', 0.012 * (1 + f.altitude), dt, () => {
        const side = this.r() < 0.5 ? -1 : 1;
        const y = waveHeight(p.x, p.z, s.time, s.storm);
        this.put(p.x + this.right.x * side * 0.6, y + 0.1, p.z + this.right.z * side * 0.6, this.right.x * side * (3 + this.r() * 5) + f.forward.x * 9, 2.5 + this.r() * 4.5, this.right.z * side * (3 + this.r() * 5) + f.forward.z * 9, {
          life: 0.4 + this.r() * 0.4, size: 0.1 + this.r() * 0.26, grow: 0.5, r: 0.6, g: 0.57, b: 0.56, alpha: 0.55, gravity: 13, drag: 0.6, streak: this.r() < 0.6 ? 0.6 : 0,
        });
      });
    }
    const fast = f.boosting || f.dashing;
    this.every('bulu', fast ? 0.018 : 0.07, dt, () => {
      this.put(p.x - f.forward.x + this.s() * 0.5, p.y + this.s() * 0.3, p.z - f.forward.z + this.s() * 0.5, f.forward.x * 5 + this.s(), this.s(), f.forward.z * 5 + this.s(), {
        life: 0.9 + this.r() * 0.8, size: 0.1 + this.r() * 0.13, r: 4, g: 2.1, b: 0.6, glow: 1, drag: 1, round: 1, gravity: 0.6,
      });
    });
    if (fast) {
      this.every('angin', 0.02, dt, () => {
        const a = this.r() * 6.28;
        const d = 3 + this.r() * 7;
        this.put(p.x + f.forward.x * 34 + this.right.x * Math.cos(a) * d, p.y + f.forward.y * 34 + Math.sin(a) * d, p.z + f.forward.z * 34 + this.right.z * Math.cos(a) * d, -f.forward.x * 12, -f.forward.y * 12, -f.forward.z * 12, {
          life: 0.7, size: 0.1, r: 0.8, g: 0.75, b: 0.7, alpha: 0.35, glow: 0.6, streak: 1, round: 1,
        });
      });
    }
  }

  private burst(at: Vector3, n: number, speed: number, size: number): void {
    for (let i = 0; i < this.field.scaled(n); i++) {
      this.put(at.x, at.y, at.z, this.s() * speed, this.s() * speed + 3, this.s() * speed, {
        life: 0.35 + this.r() * 0.5, size: 2.2 * size, grow: 6 * size, r: 2.2, g: 0.55, b: 0.07, alpha: 0.5, glow: 1, drag: 3,
      });
      this.put(at.x, at.y, at.z, this.s() * speed * 0.6, this.r() * speed * 0.6, this.s() * speed * 0.6, {
        life: 1.6 + this.r() * 1.4, size: 2.4 * size, grow: 4 * size, r: 0.09, g: 0.075, b: 0.07, alpha: 0.5, drag: 1.6, gravity: -0.8,
      });
    }
  }

  private steam(at: Vector3, n: number): void {
    for (let i = 0; i < this.field.scaled(n); i++) {
      this.put(at.x + this.s() * 3, 1, at.z + this.s() * 3, this.s() * 3, 3 + this.r() * 5, this.s() * 3, {
        life: 2.5 + this.r() * 2, size: 3, grow: 4, r: 0.5, g: 0.45, b: 0.44, alpha: 0.24, drag: 0.8,
      });
    }
  }

  private sparks(at: Vector3, n: number, speed: number, r: number, g: number, b: number): void {
    for (let i = 0; i < this.field.scaled(n); i++) {
      this.put(at.x, at.y, at.z, this.s() * speed, this.s() * speed + 5, this.s() * speed, {
        life: 0.5 + this.r() * 0.8, size: 0.22, r: r * 1.6, g: g * 1.6, b: b * 1.6, glow: 1, drag: 1.6, streak: 1, round: 1, gravity: 14,
      });
    }
  }

  private put(x: number, y: number, z: number, vx: number, vy: number, vz: number, o: Partial<ParticleSpec>): void {
    Object.assign(this.p, { grow: 0, alpha: 1, glow: 0, gravity: 0, drag: 0, streak: 0, round: 0 }, o);
    const p = this.p;
    p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz;
    this.field.emit(p);
  }

  private every(key: string, interval: number, dt: number, fn: () => void): void {
    let t = (this.timers[key] ?? 0) + dt;
    let guard = 0;
    while (t >= interval && guard < 12) {
      t -= interval;
      guard += 1;
      fn();
    }
    this.timers[key] = Math.min(t, interval);
  }

  private r(): number {
    return this.rnd();
  }

  private s(): number {
    return this.rnd() * 2 - 1;
  }
}

