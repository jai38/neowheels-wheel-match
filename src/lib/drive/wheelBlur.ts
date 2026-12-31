// Draws an alloy the way an eye or camera sees it at speed: crisp spokes when
// slow, smeared spokes as it speeds up, and a see-through disc when fast.

type Source = HTMLImageElement | HTMLCanvasElement;

const DEGREES = Math.PI / 180;

/** Widths of smear prepared in advance; anything in between is a mix of two. */
const ARCS = [0, 5, 11, 23, 46, 92, 180, 360].map((d) => d * DEGREES);

/** How long the "eye" collects light for, in seconds. */
const EXPOSURE = 1 / 60;

const makeCanvas = (size: number) => {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  return canvas;
};

/** Averages two copies of an image, turned `angle` either way. */
const averageTurned = (source: HTMLCanvasElement, angle: number) => {
  const size = source.width;
  const out = makeCanvas(size);
  const ctx = out.getContext("2d")!;
  // Half of each, added together: an exact average, transparency included.
  ctx.globalAlpha = 0.5;
  ctx.globalCompositeOperation = "lighter";
  for (const turn of [-angle, angle]) {
    ctx.setTransform(1, 0, 0, 1, size / 2, size / 2);
    ctx.rotate(turn);
    ctx.drawImage(source, -size / 2, -size / 2);
  }
  return out;
};

export class SpinningWheel {
  readonly size: number;
  private levels: HTMLCanvasElement[];
  private mix: HTMLCanvasElement;

  constructor(image: Source, size: number) {
    this.size = Math.max(2, Math.ceil(size));
    const sharp = makeCanvas(this.size);
    const ctx = sharp.getContext("2d")!;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(image, 0, 0, this.size, this.size);

    this.levels = ARCS.map((arc) => (arc === 0 ? sharp : this.smear(sharp, arc)));
    this.mix = makeCanvas(this.size);
  }

  /**
   * The wheel, already smeared for this turning speed but not yet rotated.
   * `frameTime` stops the spokes from seeming to turn backwards on slow screens.
   */
  at(radiansPerSecond: number, frameTime: number): HTMLCanvasElement {
    const arc = Math.min(
      ARCS[ARCS.length - 1],
      Math.abs(radiansPerSecond) * Math.max(EXPOSURE, frameTime * 1.35),
    );
    const upper = ARCS.findIndex((a) => a >= arc);
    if (upper <= 0) return this.levels[0];
    const lower = upper - 1;
    const t = (arc - ARCS[lower]) / (ARCS[upper] - ARCS[lower]);

    const ctx = this.mix.getContext("2d")!;
    ctx.globalCompositeOperation = "copy";
    ctx.globalAlpha = 1 - t;
    ctx.drawImage(this.levels[lower], 0, 0);
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = t;
    ctx.drawImage(this.levels[upper], 0, 0);
    return this.mix;
  }

  private smear(sharp: HTMLCanvasElement, arc: number) {
    // Each pass doubles the number of copies, so six passes average 64 of them.
    const passes = Math.min(7, Math.max(2, Math.ceil(Math.log2(arc / DEGREES / 1.8))));
    let result = sharp;
    let step = arc / 4;
    for (let i = 0; i < passes; i++) {
      result = averageTurned(result, step);
      step /= 2;
    }
    return result;
  }
}
