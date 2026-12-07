import { AudioSource, GameObject, Script, audio } from 'messier';

/**
 * A short-lived effect (Explosion, Impact): grows, fades its light and removes itself. Its sound, if it has one, is
 * played through audio.play() so it outlives the object.
 */
export default class Fx extends Script {
  /** Seconds. */
  life = 0.5;
  /** How much it grows over its life (1 = doubles). */
  grow = 1.5;
  private _t = 0;
  private _scale = 1;
  private _light = 0;

  start(): void {
    this._scale = this.transform.scale[0];
    this._light = this.object.light?.intensity ?? 0;
    const sound = this.object.getComponent(AudioSource);
    if (sound?.clip) audio.play(sound.clip, { position: this.transform.worldPosition, volume: sound.volume });
  }

  update(dt: number): void {
    this._t += dt;
    const k = Math.min(1, this._t / this.life);
    const s = this._scale * (1 + this.grow * k) * (1 - k * k * 0.9);
    this.transform.scale = [s, s, s];
    if (this.object.light) this.object.light.intensity = this._light * (1 - k) * (1 - k);
    if (k >= 1) GameObject.destroy(this.object);
  }
}
