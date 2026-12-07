import { GameObject, Script } from 'messier';

interface PlayerApi { heal(amount: number): boolean }
interface RifleApi { addAmmo(rounds: number): boolean }

/**
 * A medkit or an ammo box: its "Spinner" child turns and bobs (the trigger itself stays still), and it's used up when
 * the player walks into it and needs it.
 */
export default class Pickup extends Script {
  health = 0;
  ammo = 0;
  /** Degrees per second. */
  spin = 90;
  private _t = 0;
  private spinner: GameObject | null = null;

  start(): void {
    this.spinner = this.object.find('Spinner');
    this._t = this.transform.position[0];
  }

  update(dt: number): void {
    this._t += dt;
    if (!this.spinner) return;
    this.spinner.transform.setEulerDeg(0, this._t * this.spin, 0);
    this.spinner.transform.position = [0, 0.15 + Math.sin(this._t * 2.5) * 0.08, 0];
  }

  onTriggerEnter(other: GameObject): void {
    const player = other.behaviours.find((b) => (b as Script).typeName === 'Player') as unknown as PlayerApi | undefined;
    if (!player) return;
    const rifle = this.scene.query(Script).find((s) => s.typeName === 'Rifle') as unknown as RifleApi | undefined;
    let used = false;
    if (this.health > 0) used = player.heal(this.health) || used;
    if (this.ammo > 0 && rifle) used = rifle.addAmmo(this.ammo) || used;
    if (used) GameObject.destroy(this.object);
  }
}
