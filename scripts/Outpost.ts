import { AudioSource, Script, Shape2D, Text2D, input, sceneManager, vec3, type GameObject } from 'messier';

interface PlayerApi { dead: boolean; freeze(): void }
interface RifleApi { shots: number; hits: number }

/** Each wave's drones, by prefab: Heavy Drone is a variant of Drone (the same drone, tougher and bigger). */
const WAVES = [
  ['Drone', 'Drone', 'Drone'],
  ['Drone', 'Drone', 'Drone', 'Heavy Drone'],
  ['Drone', 'Drone', 'Heavy Drone', 'Drone', 'Heavy Drone', 'Drone'],
];

/**
 * The game: three waves of drones. The first wave is placed in the scene; the others are instantiated from the
 * prefabs on the drone pads. Clearing the last wave wins; running out of health loses. R plays again.
 */
export default class Outpost extends Script {
  /** Seconds between waves. */
  breather = 4;
  private _wave = 1;
  private _state: 'fight' | 'break' | 'won' | 'lost' = 'fight';
  private _timer = 0;
  private _time = 0;
  private _spawned = 0;
  private _announce = 3;
  private player: PlayerApi | null = null;
  private rifle: RifleApi | null = null;
  private title: Text2D | null = null;
  private subtitle: Text2D | null = null;
  private status: Text2D | null = null;
  private backdrop: Shape2D | null = null;
  private pads: GameObject[] = [];

  start(): void {
    const scripts = this.scene.query(Script);
    this.player = (scripts.find((s) => s.typeName === 'Player') ?? null) as unknown as PlayerApi | null;
    this.rifle = (scripts.find((s) => s.typeName === 'Rifle') ?? null) as unknown as RifleApi | null;
    this._spawned = scripts.filter((s) => s.typeName === 'Drone').length;
    this.title = this.scene.findByName('Title')?.getComponent(Text2D) ?? null;
    this.subtitle = this.scene.findByName('Subtitle')?.getComponent(Text2D) ?? null;
    this.status = this.scene.findByName('Wave')?.getComponent(Text2D) ?? null;
    this.backdrop = this.scene.findByName('Backdrop')?.getComponent(Shape2D) ?? null;
    this.pads = this.scene.findByName('Drone Pads')?.children.slice() ?? [];
    this.say('WAVE 1', 'Click to take aim, then shoot down the drones', [1, 0.85, 0.4, 1]);
  }

  get state(): string {
    return this._state;
  }

  get wave(): number {
    return this._wave;
  }

  /** Drones shot down so far. */
  get kills(): number {
    return this._spawned - this.scene.getGroup('drones').length;
  }

  update(dt: number): void {
    const over = this._state === 'won' || this._state === 'lost';
    if (over) {
      if (input.pressed('KeyR')) void sceneManager.loadScene(sceneManager.activeSceneIndex);
      return;
    }
    this._time += dt;
    const alive = this.scene.getGroup('drones').length;
    if (this.status) this.status.text = 'Wave ' + this._wave + ' / ' + WAVES.length + '    Drones ' + alive;
    if (this._announce > 0) {
      this._announce -= dt;
      if (this._announce <= 0) this.say('', '');
    }
    if (this.player?.dead) {
      this.lose();
      return;
    }
    if (this._state === 'fight' && alive === 0 && this._spawned > 0) {
      if (this._wave >= WAVES.length) {
        this.win();
        return;
      }
      this._state = 'break';
      this._timer = this.breather;
      this.play('Clear Sound');
    }
    if (this._state === 'break') {
      this._timer -= dt;
      this.say('WAVE ' + this._wave + ' CLEARED', 'Next wave in ' + Math.max(1, Math.ceil(this._timer)), [0.5, 1, 0.6, 1], 0.1);
      if (this._timer <= 0) {
        this._wave++;
        this._state = 'fight';
        this.spawn(WAVES[this._wave - 1]);
        this.say('WAVE ' + this._wave, this._wave === WAVES.length ? 'The last one. Heavy drones take more hits.' : 'Heavy drone incoming', [1, 0.85, 0.4, 1]);
      }
    }
  }

  private spawn(kinds: string[]): void {
    kinds.forEach((kind, i) => {
      const pad = this.pads[i % this.pads.length];
      const drone = this.scene.instantiate(kind);
      if (!drone || !pad) return;
      const lift = Math.floor(i / this.pads.length) * 1.5;
      drone.transform.position = vec3.add(pad.transform.position, [0, 0.6 + lift, 0]);
      this._spawned++;
    });
  }

  private win(): void {
    this._state = 'won';
    this.player?.freeze();
    const s = Math.floor(this._time);
    const time = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
    this.say('OUTPOST SECURED', 'All ' + WAVES.length + ' waves cleared in ' + time + '\n' + this.stats() + '\n\nR: play again', [0.45, 1, 0.55, 1], 0);
    this.play('Win Sound');
  }

  private lose(): void {
    this._state = 'lost';
    this.player?.freeze();
    this.say('YOU WERE SHOT DOWN', 'Fell in wave ' + this._wave + ' of ' + WAVES.length + '\n' + this.stats() + '\n\nR: try again', [1, 0.3, 0.25, 1], 0);
    this.play('Lose Sound');
  }

  private stats(): string {
    const shots = this.rifle?.shots ?? 0;
    const accuracy = shots > 0 ? Math.round(((this.rifle?.hits ?? 0) / shots) * 100) : 0;
    return 'Drones destroyed ' + this.kills + '    Accuracy ' + accuracy + '%';
  }

  /** Shows a centered title and subtitle for hold seconds (0: until replaced). */
  private say(title: string, subtitle: string, color: [number, number, number, number] = [1, 1, 1, 1], hold = 3): void {
    if (this.title) {
      this.title.text = title;
      this.title.color = color;
    }
    if (this.subtitle) this.subtitle.text = subtitle;
    this._announce = hold;
    // The end screens dim the view and drop the crosshair, which would cross the text.
    const over = this._state === 'won' || this._state === 'lost';
    if (this.backdrop) this.backdrop.fillColor = [0, 0, 0, over ? 0.55 : 0];
    this.scene.findByName('Crosshair')?.setActive(!over);
  }

  private play(name: string): void {
    this.scene.findByName(name)?.getComponent(AudioSource)?.playOneShot();
  }
}
