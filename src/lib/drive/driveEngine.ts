// Runs the "drive" animation: speeds the car up to a chosen speed, holds it,
// then brakes back to zero. It knows nothing about React or drawing; whoever
// subscribes gets one DriveFrame per animation frame.

export type DrivePhase = "idle" | "accelerating" | "cruising" | "braking";

export interface DriveFrame {
  /** Current speed in kilometres per hour. */
  kmh: number;
  /** Metres travelled since the page loaded. */
  distance: number;
  /** Metres per second. */
  metresPerSecond: number;
  /** Smoothed push felt by the body: about 1 at full throttle, negative when braking. */
  load: number;
  /** Seconds since the last frame. */
  dt: number;
  phase: DrivePhase;
}

export const MIN_SPEED = 20;
export const MAX_SPEED = 200;
export const DEFAULT_SPEED = 100;

/** How long the car holds the chosen speed before it stops by itself. */
export const HOLD_SECONDS = 10;

/** Real radius of a car tyre in metres; sets the scale of the whole scene. */
export const TYRE_RADIUS_METRES = 0.33;

const SECONDS_TO_100 = 5;
const SECONDS_FROM_100 = 3.5;
const METRES_PER_SECOND_PER_KMH = 1 / 3.6;

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

/** Time to go between two speeds. 0 to 100 takes five seconds; faster takes longer. */
const accelerationTime = (from: number, to: number) => {
  const at = (kmh: number) => SECONDS_TO_100 * Math.pow(kmh / 100, 1.2);
  return Math.max(0.6, Math.abs(at(to) - at(from)));
};

const brakingTime = (from: number, to: number) =>
  Math.max(0.6, (SECONDS_FROM_100 * Math.abs(from - to)) / 100);

/** Pulls away gently, gains speed quickly, then settles on the target. */
const ease = (p: number) => {
  const smooth = p * p * (3 - 2 * p);
  const settle = 1 - (1 - p) * (1 - p);
  return (smooth + settle) / 2;
};

type FrameListener = (frame: DriveFrame) => void;
type StateListener = () => void;

export class DriveEngine {
  phase: DrivePhase = "idle";
  target = DEFAULT_SPEED;
  /** Whole seconds left before the automatic stop, or null when not holding. */
  secondsLeft: number | null = null;

  private kmh = 0;
  private distance = 0;
  private load = 0;
  private ramp = { from: 0, to: 0, elapsed: 0, duration: 1 };
  private held = 0;
  private lastTime = 0;
  private request = 0;
  private frameListeners = new Set<FrameListener>();
  private stateListeners = new Set<StateListener>();

  start() {
    if (this.phase === "accelerating" || this.phase === "cruising") return;
    this.rampTo(this.target, "accelerating");
    this.run();
  }

  stop() {
    if (this.phase === "idle" || this.phase === "braking") return;
    this.rampTo(0, "braking");
  }

  setTarget(kmh: number) {
    const next = clamp(Math.round(kmh), MIN_SPEED, MAX_SPEED);
    if (next === this.target) return;
    this.target = next;
    if (this.phase === "accelerating" || this.phase === "cruising") {
      this.rampTo(next, "accelerating");
    } else {
      this.notify();
    }
  }

  /** Metres driven so far. */
  get travelled() {
    return this.distance;
  }

  /** Starts the hold time again, e.g. when a new wheel is picked while driving. */
  extendHold() {
    this.held = 0;
  }

  onFrame(listener: FrameListener) {
    this.frameListeners.add(listener);
    return () => {
      this.frameListeners.delete(listener);
    };
  }

  onStateChange = (listener: StateListener) => {
    this.stateListeners.add(listener);
    return () => {
      this.stateListeners.delete(listener);
    };
  };

  /** A string that changes whenever phase, target or countdown does. */
  getSnapshot = () => `${this.phase}|${this.target}|${this.secondsLeft ?? ""}`;

  dispose() {
    cancelAnimationFrame(this.request);
    this.request = 0;
    this.phase = "idle";
    this.secondsLeft = null;
    this.kmh = 0;
    this.load = 0;
  }

  private rampTo(to: number, phase: DrivePhase) {
    const slower = to < this.kmh;
    this.ramp = {
      from: this.kmh,
      to,
      elapsed: 0,
      duration: slower
        ? brakingTime(this.kmh, to)
        : accelerationTime(this.kmh, to),
    };
    this.held = 0;
    this.secondsLeft = null;
    this.phase = phase;
    this.notify();
  }

  private run() {
    if (this.request) return;
    this.lastTime = performance.now();
    this.request = requestAnimationFrame(this.tick);
  }

  private tick = (now: number) => {
    // A background tab can pause for minutes; never jump ahead by more than a blink.
    const dt = clamp((now - this.lastTime) / 1000, 0, 0.05);
    this.lastTime = now;
    this.advance(dt);

    const frame: DriveFrame = {
      kmh: this.kmh,
      distance: this.distance,
      metresPerSecond: this.kmh * METRES_PER_SECOND_PER_KMH,
      load: this.load,
      dt,
      phase: this.phase,
    };
    this.frameListeners.forEach((listener) => listener(frame));

    this.request =
      this.phase === "idle" ? 0 : requestAnimationFrame(this.tick);
  };

  private advance(dt: number) {
    const before = this.kmh;

    if (this.phase === "accelerating" || this.phase === "braking") {
      const { from, to, duration } = this.ramp;
      this.ramp.elapsed += dt;
      const p = clamp(this.ramp.elapsed / duration, 0, 1);
      this.kmh = from + (to - from) * ease(p);
      if (p >= 1) this.arrive();
    } else if (this.phase === "cruising") {
      this.held += dt;
      const left = Math.ceil(HOLD_SECONDS - this.held);
      if (left <= 0) this.rampTo(0, "braking");
      else if (left !== this.secondsLeft) {
        this.secondsLeft = left;
        this.notify();
      }
    }

    this.distance +=
      ((before + this.kmh) / 2) * METRES_PER_SECOND_PER_KMH * dt;

    // 0-100 in five seconds averages 20 km/h gained per second.
    const push = dt > 0 ? clamp((this.kmh - before) / dt / 26, -1.4, 1.2) : 0;
    this.load += (push - this.load) * Math.min(1, dt * 7);
    if (this.phase === "idle") this.load = 0;
  }

  private arrive() {
    this.kmh = this.ramp.to;
    if (this.phase === "braking") {
      this.phase = "idle";
      this.secondsLeft = null;
    } else {
      this.phase = "cruising";
      this.held = 0;
      this.secondsLeft = HOLD_SECONDS;
    }
    this.notify();
  }

  private notify() {
    this.stateListeners.forEach((listener) => listener());
  }
}
