import { GameObject, RigidBody, Script, vec3, type Vec3 } from 'messier';

interface Damageable { damage(amount: number, from: Vec3): void }

/** An explosive barrel: a few hits set it off, hurting drones, the player and other barrels nearby, and shoving crates. */
export default class Barrel extends Script {
  health = 25;
  /** How far the blast reaches, m. */
  radius = 5;
  /** Damage at the center, falling off to 0 at the radius. */
  blast = 120;
  /** Speed given to loose bodies at the center, m/s. */
  push = 9;
  private _hp = 0;
  private _fuse = -1;

  start(): void {
    this._hp = this.health;
  }

  damage(amount: number, from: Vec3): void {
    if (this._hp <= 0) return;
    this._hp -= amount;
    // A short fuse, so a chain of barrels goes off one after the other.
    if (this._hp <= 0) this._fuse = 0.15;
  }

  update(dt: number): void {
    if (this._fuse < 0) return;
    this._fuse -= dt;
    if (this._fuse <= 0) this.explode();
  }

  private explode(): void {
    this._fuse = -1;
    const center = vec3.add(this.transform.worldPosition, [0, 0.6, 0]);
    const boom = this.scene.instantiate('Explosion');
    if (boom) {
      boom.transform.position = center;
      boom.transform.scale = [1.6, 1.6, 1.6];
    }
    // A copy: drones shot down leave the list at once.
    for (const s of [...this.scene.query(Script)]) {
      const target = s as unknown as Damageable;
      if (s === (this as Script) || typeof target.damage !== 'function') continue;
      // The player's position is its feet: aim at its middle.
      const at = vec3.add(s.object.worldPosition(), [0, s.typeName === 'Player' ? 0.9 : 0, 0]);
      const d = vec3.distance(at, center);
      if (d < this.radius) target.damage(this.blast * (1 - d / this.radius), center);
    }
    for (const rb of this.scene.query(RigidBody)) {
      if (rb.type !== 'dynamic' || rb.gameObject === this.object) continue;
      const away = vec3.sub(rb.gameObject.worldPosition(), center);
      const d = vec3.length(away);
      if (d >= this.radius) continue;
      const dir = vec3.normalize(vec3.add(away, [0, d * 0.5 + 0.3, 0]));
      rb.velocity = vec3.addScaled(rb.velocity, dir, this.push * (1 - d / this.radius));
    }
    GameObject.destroy(this.object);
  }
}
