import { GameObject, Script, vec3, type Vec3 } from 'messier';

interface Damageable { damage(amount: number, from: Vec3): void }

/** A drone's bolt: flies straight along its forward axis and hurts what it hits (not other drones). */
export default class Bolt extends Script {
  speed = 15;
  damage = 10;
  /** Seconds before it fizzles out. */
  life = 4;
  private _t = 0;
  private shooter: GameObject | null = null;

  launch(speed: number, damage: number, shooter: GameObject): void {
    this.speed = speed;
    this.damage = damage;
    this.shooter = shooter;
  }

  update(dt: number): void {
    this._t += dt;
    if (this._t > this.life) {
      GameObject.destroy(this.object);
      return;
    }
    const p = this.transform.position;
    const dir = this.transform.forward;
    const step = this.speed * dt;
    const hit = this.scene.physics.raycast(p, dir, { maxDistance: step, ignore: this.shooter });
    if (!hit) {
      this.transform.position = vec3.addScaled(p, dir, step);
      return;
    }
    for (let o: GameObject | null = hit.gameObject; o; o = o.parent) {
      const b = o.behaviours.find((s) => typeof (s as unknown as Damageable).damage === 'function' && (s as Script).typeName !== 'Drone');
      if (b) {
        (b as unknown as Damageable).damage(this.damage, p);
        break;
      }
    }
    const spark = this.scene.instantiate('Impact');
    if (spark) spark.transform.position = hit.point;
    GameObject.destroy(this.object);
  }
}
