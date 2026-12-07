import { AudioSource, CharacterController, Script, Shape2D, Text2D, input, quat, type GameObject, type Vec3 } from 'messier';

/**
 * The player: mouse look (the pointer locks on the first click), WASD / arrows to walk, Shift to sprint, Space to
 * jump, and health that drones and barrels take away. The camera and the rifle ride on the "Head" child.
 */
export default class Player extends Script {
  /** Walking speed, m/s. */
  speed = 5;
  /** Speed while Shift is held, m/s. */
  sprint = 8;
  /** Jump speed, m/s. */
  jump = 5;
  gravity = 16;
  /** Degrees turned per pixel of mouse movement. */
  sensitivity = 0.12;
  maxHealth = 100;
  private _health = 100;
  private _yaw = 0;
  private _pitch = 0;
  private _vy = 0;
  private _hurt = 0;
  private _frozen = false;
  private cc: CharacterController | null = null;
  private head: GameObject | null = null;
  private healthText: Text2D | null = null;
  private flash: Shape2D | null = null;
  private hurtSound: AudioSource | null = null;
  private pickupSound: AudioSource | null = null;

  start(): void {
    this.cc = this.object.getComponent(CharacterController);
    this.head = this.object.find('Head');
    this.healthText = this.scene.findByName('Health')?.getComponent(Text2D) ?? null;
    this.flash = this.scene.findByName('Damage Flash')?.getComponent(Shape2D) ?? null;
    this.hurtSound = this.scene.findByName('Hurt Sound')?.getComponent(AudioSource) ?? null;
    this.pickupSound = this.scene.findByName('Pickup Sound')?.getComponent(AudioSource) ?? null;
    this._yaw = quat.toEulerDeg(this.transform.rotation)[1];
    this._health = this.maxHealth;
    input.lockPointer();
    this.showHealth();
  }

  get health(): number {
    return this._health;
  }

  get dead(): boolean {
    return this._health <= 0;
  }

  /** Whether the player can act: alive and the game not over. */
  get active(): boolean {
    return !this.dead && !this._frozen;
  }

  /** Stops the player (the game is over) and gives the mouse back. */
  freeze(): void {
    this._frozen = true;
    input.lockPointer(false);
  }

  /** Recoil: tips the view up. */
  kick(degrees: number): void {
    this._pitch = Math.min(85, this._pitch + degrees);
  }

  damage(amount: number, from: Vec3): void {
    if (!this.active || amount <= 0) return;
    this._health = Math.max(0, this._health - amount);
    this._hurt = Math.min(1, this._hurt + 0.35 + amount / 60);
    this.hurtSound?.playOneShot();
    if (this.dead) input.lockPointer(false);
    this.showHealth();
  }

  /** Restores health; false when there's nothing to restore (the medkit stays). */
  heal(amount: number): boolean {
    if (!this.active || this._health >= this.maxHealth) return false;
    this._health = Math.min(this.maxHealth, this._health + amount);
    this.pickupSound?.playOneShot();
    this.showHealth();
    return true;
  }

  update(dt: number): void {
    this._hurt = Math.max(0, this._hurt - dt * 1.5);
    if (this.flash) this.flash.fillColor = [0.75, 0.02, 0.02, this.dead ? 0.45 : this._hurt * 0.4];
    const cc = this.cc;
    if (!cc || !this.active) return;

    const [dx, dy] = input.mouseDelta;
    this._yaw -= dx * this.sensitivity;
    this._pitch = Math.max(-85, Math.min(85, this._pitch - dy * this.sensitivity));
    this.transform.setEulerDeg(0, this._yaw, 0);
    this.head?.transform.setEulerDeg(this._pitch, 0, 0);

    // Walk relative to where the player faces: local −Z is forward.
    const yaw = (this._yaw * Math.PI) / 180;
    const x = input.axis('horizontal'), z = input.axis('vertical');
    let mx = Math.cos(yaw) * x - Math.sin(yaw) * z;
    let mz = -Math.sin(yaw) * x - Math.cos(yaw) * z;
    const len = Math.hypot(mx, mz);
    const speed = input.isDown('ShiftLeft', 'ShiftRight') ? this.sprint : this.speed;
    if (len > 0) {
      mx = (mx / len) * speed * dt;
      mz = (mz / len) * speed * dt;
    }
    if (cc.isGrounded) this._vy = input.pressed('Space') ? this.jump : -1;
    else this._vy -= this.gravity * dt;
    cc.move([mx, this._vy * dt, mz]);
    if (this.transform.position[1] < -10) this.damage(this._health, this.transform.position);
  }

  private showHealth(): void {
    if (!this.healthText) return;
    this.healthText.text = '+ ' + Math.ceil(this._health);
    this.healthText.color = this._health > 30 ? [0.85, 1, 0.9, 1] : [1, 0.3, 0.25, 1];
  }
}
