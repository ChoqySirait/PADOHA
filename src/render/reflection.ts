import { HalfFloatType, LinearFilter, Matrix4, Object3D, PerspectiveCamera, Scene, Vector3, WebGLRenderTarget, WebGLRenderer } from 'three';
import { SharedUniforms } from './atmosphere';

/** Pantulan datar: adegan dirender sekali lagi dari kamera cermin di bawah permukaan air. */
export class PlanarReflection {
  readonly target = new WebGLRenderTarget(4, 4, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter });
  readonly matrix = new Matrix4();
  enabled = true;
  private readonly camera = new PerspectiveCamera();
  private readonly look = new Vector3();
  private readonly up = new Vector3();

  setSize(width: number, height: number, scale: number): void {
    this.target.setSize(Math.max(4, Math.round(width * scale)), Math.max(4, Math.round(height * scale)));
  }

  render(renderer: WebGLRenderer, scene: Scene, main: PerspectiveCamera, hidden: readonly Object3D[], shared: SharedUniforms): void {
    if (!this.enabled) return;
    main.updateMatrixWorld();
    const c = this.camera;
    const e = main.matrixWorld.elements;
    c.position.set(main.position.x, -main.position.y, main.position.z);
    this.look.set(main.position.x - e[8]!, -(main.position.y - e[9]!), main.position.z - e[10]!);
    this.up.set(-e[4]!, e[5]!, -e[6]!).multiplyScalar(1);
    c.up.copy(this.up);
    c.lookAt(this.look);
    c.projectionMatrix.copy(main.projectionMatrix);
    c.projectionMatrixInverse.copy(main.projectionMatrixInverse);
    c.updateMatrixWorld();
    this.matrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    this.matrix.multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);

    for (const o of hidden) o.visible = false;
    shared.uClip.value = 1;
    const previous = renderer.getRenderTarget();
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(scene, c);
    renderer.setRenderTarget(previous);
    shared.uClip.value = 0;
    for (const o of hidden) o.visible = true;
  }

  dispose(): void {
    this.target.dispose();
  }
}
