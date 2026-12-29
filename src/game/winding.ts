import { Vector3 } from 'three';

/** Menghitung sudut lilitan pemain mengelilingi satu ruas tubuh naga. */
export class WindingTracker {
  /** Radian bertanda. |angle| >= 2*PI berarti satu lilitan penuh. */
  angle = 0;
  private readonly prev = new Vector3();
  private readonly radial = new Vector3();
  private readonly cross = new Vector3();
  private hasPrev = false;

  constructor(
    private readonly minRadius: number,
    private readonly maxRadius: number,
    public halfLength: number,
    private readonly decayPerSecond = 1.5,
    /** Jumlah lilitan sampai terikat. */
    public turns: number = 1,
  ) {}

  /** axis harus ternormalisasi. Mengembalikan progres 0..1. */
  update(player: Vector3, center: Vector3, axis: Vector3, dt: number, mult = 1): number {
    this.radial.subVectors(player, center);
    const along = this.radial.dot(axis);
    this.radial.addScaledVector(axis, -along);
    const r = this.radial.length();
    const inside = Math.abs(along) <= this.halfLength && r >= this.minRadius && r <= this.maxRadius;

    if (!inside) {
      this.hasPrev = false;
      const loss = this.decayPerSecond * dt;
      this.angle = Math.sign(this.angle) * Math.max(0, Math.abs(this.angle) - loss);
      return this.progress;
    }
    this.radial.divideScalar(r);
    if (this.hasPrev) {
      const sin = this.cross.crossVectors(this.prev, this.radial).dot(axis);
      this.angle += Math.atan2(sin, this.prev.dot(this.radial)) * mult;
    }
    this.prev.copy(this.radial);
    this.hasPrev = true;
    return this.progress;
  }

  get progress(): number {
    return Math.min(1, Math.abs(this.angle) / (Math.PI * 2 * this.turns));
  }

  /** Luruh saat titik ikat menyelam. */
  decay(dt: number): number {
    this.hasPrev = false;
    this.angle = Math.sign(this.angle) * Math.max(0, Math.abs(this.angle) - this.decayPerSecond * dt);
    return this.progress;
  }

  reset(): void {
    this.angle = 0;
    this.hasPrev = false;
  }
}
