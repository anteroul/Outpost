import { AudioSource, GameObject, Script, vec3, type Vec3 } from 'messier';

interface BoltApi { launch(speed: number, damage: number, shooter: GameObject): void }

/**
 * A hover drone: rises from its pad, keeps its distance from the player above the walls, strafes, and fires bolts
 * (instances of the Bolt prefab) while it can see the player. Shot down, it leaves an Explosion behind.
 */
export default class Drone extends Script {
  health = 60;
  /** Flying speed, m/s. */
  speed = 3.5;
  /** Cruising height, m. */
  altitude = 4;
  /** The distance it tries to keep from the player, m. */
  distance = 10;
  range = 24;
  /** Bolts per second. */
  fireRate = 0.7;
  boltSpeed = 15;
  boltDamage = 10;
  private _hp = 0;
  private _t = 0;
  private _cooldown = 0;
  private _strafe = 1;
  private _hurt = 0;
  private _velocity: Vec3 = [0, 0, 0];
  private player: GameObject | null = null;
  private rotors: GameObject[] = [];
  private eye: GameObject | null = null;
  private muzzle: GameObject | null = null;
  private shot: AudioSource | null = null;

  awake(): void {
    // In awake, so the drones of the scene are counted before any update.
    this.object.addToGroup('drones');
  }

  start(): void {
    this._hp = this.health;
    this._t = Math.random() * 10;
    this._cooldown = 1.5 + Math.random() * 1.5;
    this._strafe = Math.random() < 0.5 ? -1 : 1;
    this.player = this.scene.findByName('Player');
    this.rotors = ['Drone Rotor L', 'Drone Rotor R'].map((n) => this.object.find(n)).filter((o): o is GameObject => !!o);
    this.eye = this.object.find('Drone Eye');
    this.muzzle = this.object.find('Drone Muzzle');
    this.shot = this.object.find('Drone Shot')?.getComponent(AudioSource) ?? null;
  }

  get alive(): boolean {
    return this._hp > 0;
  }

  damage(amount: number, from: Vec3): void {
    if (this._hp <= 0) return;
    this._hp -= amount;
    this._hurt = 1;
    // A hit knocks it away from the shooter.
    const away = vec3.normalize(vec3.sub(this.transform.position, from));
    this._velocity = vec3.addScaled(this._velocity, away, 2);
    if (this._hp <= 0) this.die();
  }

  update(dt: number): void {
    this._t += dt;
    for (const [i, r] of this.rotors.entries()) r.transform.setEulerDeg(0, this._t * (i ? 1500 : -1500), 0);
    this._hurt = Math.max(0, this._hurt - dt * 4);
    if (this.eye) {
      const s = 1 + this._hurt * 0.8;
      this.eye.transform.scale = [s, s, s];
    }
    const player = this.player;
    if (!player) return;
    const p = this.transform.position;
    const target = vec3.add(player.worldPosition(), [0, 1.5, 0]);
    const flat: Vec3 = [target[0] - p[0], 0, target[2] - p[2]];
    const d = Math.max(0.01, vec3.length(flat));
    const toward = vec3.scale(flat, 1 / d);

    // Steering: hold the distance, circle the player, keep the height, stay apart from the other drones.
    const rising = p[1] < this.altitude - 0.6;
    let want: Vec3 = [0, (this.altitude + Math.sin(this._t * 1.3) * 0.4 - p[1]) * 2, 0];
    if (!rising) {
      const close = d > this.distance + 2 ? 1 : d < this.distance - 2 ? -1 : 0;
      want = vec3.add(want, vec3.scale(toward, close * this.speed));
      want = vec3.add(want, vec3.scale([-toward[2], 0, toward[0]], this._strafe * this.speed * 0.6));
      if (Math.sin(this._t * 0.37) > 0.97) this._strafe = -this._strafe;
    }
    for (const other of this.scene.getGroup('drones')) {
      if (other === this.object) continue;
      const apart = vec3.sub(p, other.transform.position);
      const gap = vec3.length(apart);
      if (gap < 3 && gap > 1e-3) want = vec3.addScaled(want, apart, (3 - gap) * 2 / gap);
    }
    // Inside the yard's walls.
    for (const k of [0, 2]) if (Math.abs(p[k]) > 17) want[k] -= Math.sign(p[k]) * this.speed;
    this._velocity = vec3.lerp(this._velocity, want, Math.min(1, dt * 2));
    this.transform.position = vec3.addScaled(p, this._velocity, dt);
    this.transform.lookAt(target);

    this._cooldown -= dt;
    if (!rising && this._cooldown <= 0 && d < this.range && this.sees(player, target)) this.fire(target);
  }

  /** Whether nothing stands between the muzzle and the player. */
  private sees(player: GameObject, target: Vec3): boolean {
    const from = this.muzzle?.worldPosition() ?? this.transform.position;
    const hit = this.scene.physics.raycast(from, vec3.sub(target, from), { maxDistance: this.range + 2, ignore: this.object });
    for (let o: GameObject | null = hit?.gameObject ?? null; o; o = o.parent) if (o === player) return true;
    return false;
  }

  private fire(target: Vec3): void {
    this._cooldown = (1 / this.fireRate) * (0.7 + Math.random() * 0.6);
    const from = this.muzzle?.worldPosition() ?? this.transform.position;
    const aim = vec3.add(target, [(Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.8]);
    const bolt = this.scene.instantiate('Bolt');
    if (!bolt) return;
    bolt.transform.position = from;
    bolt.transform.lookAt(aim);
    const api = bolt.behaviours.find((b) => (b as Script).typeName === 'Bolt') as unknown as BoltApi | undefined;
    api?.launch(this.boltSpeed, this.boltDamage, this.object);
    this.shot?.playOneShot();
  }

  private die(): void {
    this.object.removeFromGroup('drones');
    const boom = this.scene.instantiate('Explosion');
    if (boom) boom.transform.position = vec3.clone(this.transform.position);
    GameObject.destroy(this.object);
  }
}
