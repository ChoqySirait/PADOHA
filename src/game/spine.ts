import { Vector3 } from 'three';

/** Tubuh naga mengikuti jejak kepala; jarak antarruas tetap. */
export class Spine {
  readonly points: Vector3[];
  private readonly dir = new Vector3();

  constructor(count: number, readonly spacing: number, head: Vector3) {
    this.points = Array.from({ length: count }, (_, i) => head.clone().add(new Vector3(0, 0, i * spacing)));
  }

  update(head: Vector3): void {
    this.points[0]!.copy(head);
    for (let i = 1; i < this.points.length; i++) {
      const a = this.points[i - 1]!;
      const b = this.points[i]!;
      this.dir.subVectors(b, a);
      if (this.dir.lengthSq() < 1e-8) this.dir.set(0, 0, 1);
      b.copy(a).addScaledVector(this.dir.normalize(), this.spacing);
    }
  }
}
