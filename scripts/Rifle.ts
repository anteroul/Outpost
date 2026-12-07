import { AudioSource, GameObject, Light, Script, Shape2D, Text2D, input, vec3, type Vec3 } from 'messier';

interface PlayerApi { active: boolean; kick(degrees: number): void }
interface Damageable { damage(amount: number, from: Vec3): void }

/**
 * The rifle, held in front of the camera: hold the left mouse button to fire, R to reload. Each shot is a ray from
 * the camera through the crosshair (scene.physics.raycast): it damages what it hits, or shoves a loose body.
 */
export default class Rifle extends Script {
  /** Shots per second. */
  fireRate = 9;
  damage = 20;
  magazine = 30;
  /** Rounds carried besides the magazine. */
  reserve = 90;
  reloadTime = 1.3;
  range = 80;
  /** Speed given to a loose body that's hit, times 1 / its mass. */
  push = 40;
  private _ammo = 0;
  private _reserve = 0;
  private _cooldown = 0;
  private _reload = 0;
  private _kick = 0;
  private _flash = 0;
  private _marker = 0;
  private _shots = 0;
  private _hits = 0;
  private _rest: Vec3 = [0, 0, 0];
  private player: GameObject | null = null;
  private api: PlayerApi | null = null;
  private head: GameObject | null = null;
  private light: Light | null = null;
  private ammoText: Text2D | null = null;
  private crosshair: Shape2D[] = [];
  private sounds = new Map<string, AudioSource>();

  start(): void {
    this.head = this.object.parent;
    this.player = this.head?.parent ?? null;
    this.api = (this.player?.behaviours.find((b) => (b as Script).typeName === 'Player') ?? null) as unknown as PlayerApi | null;
    this.light = this.object.find('Rifle Muzzle/Muzzle Flash')?.light ?? null;
    this.ammoText = this.scene.findByName('Ammo')?.getComponent(Text2D) ?? null;
    this.crosshair = (this.scene.findByName('Crosshair')?.children ?? []).map((c) => c.getComponent(Shape2D)!).filter((s) => s);
    for (const name of ['Shot Sound', 'Empty Sound', 'Reload Sound', 'Hit Sound']) {
      const s = this.scene.findByName(name)?.getComponent(AudioSource);
      if (s) this.sounds.set(name, s);
    }
    this._rest = vec3.clone(this.transform.position);
    this._ammo = this.magazine;
    this._reserve = this.reserve;
    this.showAmmo();
  }

  get ammo(): number {
    return this._ammo;
  }

  get shots(): number {
    return this._shots;
  }

  get hits(): number {
    return this._hits;
  }

  /** Adds rounds to the reserve; false when it's full (the ammo box stays). */
  addAmmo(rounds: number): boolean {
    if (this._reserve >= this.reserve * 2) return false;
    this._reserve = Math.min(this.reserve * 2, this._reserve + rounds);
    this.showAmmo();
    return true;
  }

  update(dt: number): void {
    this._cooldown -= dt;
    this._flash = Math.max(0, this._flash - dt * 25);
    this._marker = Math.max(0, this._marker - dt * 5);
    this._kick = Math.max(0, this._kick - dt * 10);
    if (this.light) this.light.intensity = this._flash * 6;
    for (const c of this.crosshair) c.fillColor = this._marker > 0 ? [1, 0.3, 0.2, 1] : [1, 1, 1, 0.85];

    const active = this.api?.active ?? true;
    if (active) {
      if (this._reload > 0) {
        this._reload -= dt;
        if (this._reload <= 0) {
          const take = Math.min(this.magazine - this._ammo, this._reserve);
          this._ammo += take;
          this._reserve -= take;
          this.showAmmo();
        }
      } else if (input.pressed('KeyR') && this._ammo < this.magazine && this._reserve > 0) this.startReload();
      else if (input.isDown('MouseLeft') && this._cooldown <= 0) {
        if (this._ammo > 0) this.fire();
        else if (input.pressed('MouseLeft')) {
          this.play('Empty Sound');
          if (this._reserve > 0) this.startReload();
        }
      }
    }
    // The view model: kicks back when it fires, dips while reloading.
    const dip = this._reload > 0 ? Math.sin((this._reload / this.reloadTime) * Math.PI) : 0;
    this.transform.position = [this._rest[0], this._rest[1] - dip * 0.12, this._rest[2] + this._kick * 0.05];
    this.transform.setEulerDeg(this._kick * 4 - dip * 25, 0, dip * 15);
  }

  private startReload(): void {
    this._reload = this.reloadTime;
    this.play('Reload Sound');
    if (this.ammoText) this.ammoText.text = 'RELOADING';
  }

  private fire(): void {
    const head = this.head;
    if (!head) return;
    this._ammo--;
    this._shots++;
    this._cooldown = 1 / this.fireRate;
    this._kick = 1;
    this._flash = 1;
    this.api?.kick(0.6);
    this.play('Shot Sound');
    this.showAmmo();

    const origin = head.worldPosition();
    const spread = 0.006;
    const dir = vec3.normalize(vec3.add(head.transform.forward, [(Math.random() - 0.5) * spread, (Math.random() - 0.5) * spread, (Math.random() - 0.5) * spread]));
    const hit = this.scene.physics.raycast(origin, dir, { maxDistance: this.range, ignore: this.player });
    if (!hit) return;
    const spark = this.scene.instantiate('Impact');
    if (spark) spark.transform.position = vec3.addScaled(hit.point, hit.normal, 0.03);
    const target = damageable(hit.gameObject);
    if (target) {
      target.damage(this.damage, origin);
      this._hits++;
      this._marker = 1;
      this.play('Hit Sound');
    } else if (hit.rigidBody && hit.rigidBody.type === 'dynamic') {
      const rb = hit.rigidBody;
      rb.velocity = vec3.addScaled(rb.velocity, dir, this.push / Math.max(1, rb.mass));
    }
  }

  private showAmmo(): void {
    if (this.ammoText) this.ammoText.text = this._ammo + ' / ' + this._reserve;
  }

  private play(name: string): void {
    this.sounds.get(name)?.playOneShot();
  }
}

/** The first behaviour with a damage() method on the object or above it. */
function damageable(o: GameObject | null): Damageable | null {
  for (; o; o = o.parent) {
    for (const b of o.behaviours) if (typeof (b as unknown as Damageable).damage === 'function') return b as unknown as Damageable;
  }
  return null;
}
