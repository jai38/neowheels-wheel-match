// The road the car drives on, seen from the side. The skyline comes from the
// existing background photo; the road, verge, guard rail and lamp posts are drawn
// here so they can move past at the right speed for their distance, with real
// motion blur. Everything runs in one WebGL shader.

export interface RoadView {
  /** Canvas size in device pixels. */
  width: number;
  height: number;
  /** Where the tyres touch the road, in device pixels from the top. */
  contactY: number;
  /** Middle of the car, in device pixels from the left. */
  centreX: number;
  /** Device pixels per metre at the car. */
  pixelsPerMetre: number;
}

export interface RoadMotion {
  /** Metres travelled. */
  distance: number;
  metresPerSecond: number;
}

/** Height of the camera above the road, in metres. */
const CAMERA_HEIGHT = 1.2;
/** Every repeating thing in the shader fits a whole number of times into this. */
const WORLD_LOOP = 240;
/** How long each frame collects light for, in seconds. */
const EXPOSURE = 1 / 48;
/** Skyline movement in photo pixels per metre driven: far away, so very slow. */
const SKY_DRIFT = 1.1;

const VERTEX = `
attribute vec2 aPosition;
void main() { gl_Position = vec4(aPosition, 0.0, 1.0); }`;

const FRAGMENT = `
precision highp float;
uniform float uHeight, uHorizon, uContact, uPpm, uCentre, uDistance, uBlur;
uniform vec2 uSkySize;
uniform float uSkyScale, uSkyShift, uSkyHorizon;
uniform sampler2D uSky, uNoise;

const float CAMERA_DISTANCE = 7.0;

// How much of a pixel is covered by bars \`len\` wide, one every \`period\` metres,
// once smeared over \`width\` metres.
float bars(float x, float period, float len) {
  float n = floor(x / period);
  return n * len + min(x - n * period, len);
}
float covered(float x, float width, float period, float len) {
  return clamp((bars(x + 0.5 * width, period, len) - bars(x - 0.5 * width, period, len)) / width, 0.0, 1.0);
}
float band(float y, float top, float bottom, float soft) {
  return smoothstep(top - soft, top + soft, y) * (1.0 - smoothstep(bottom - soft, bottom + soft, y));
}

void main() {
  float x = gl_FragCoord.x;
  float y = uHeight - gl_FragCoord.y;
  float drop = uContact - uHorizon;

  // Sky and skyline. The photo is mirrored end to end so it never shows a seam.
  float u = (x - uCentre) / uSkyScale / uSkySize.x + 0.5 - uSkyShift;
  u = 1.0 - abs(mod(u, 2.0) - 1.0);
  float v = (uSkyHorizon + (y - uHorizon) / uSkyScale) / uSkySize.y;
  vec3 colour = texture2D(uSky, vec2(u, clamp(v, 0.002, uSkyHorizon / uSkySize.y))).rgb;

  // Ground. f is 1 at the car, 0 at the horizon, and is also how fast that strip moves.
  float f = (y - uHorizon) / drop;
  if (f > 0.0) {
    float g = max(f, 0.004);
    float metre = 1.0 / (uPpm * g);
    float worldX = (x - uCentre) * metre - uDistance;
    float worldZ = CAMERA_DISTANCE / g;

    float grain = 0.0;
    float patches = 0.0;
    for (int i = 0; i < 10; i++) {
      float at = worldX + ((float(i) + 0.5) / 10.0 - 0.5) * uBlur;
      grain += texture2D(uNoise, vec2(at * 0.5, worldZ * 0.5)).r;
      patches += texture2D(uNoise, vec2(at * 0.05, worldZ * 0.05)).g;
    }
    grain = grain / 10.0 - 0.5;
    patches = patches / 10.0 - 0.5;
    float moving = smoothstep(0.03, 0.4, uBlur);
    float streaks = texture2D(uNoise, vec2(worldX / 120.0, worldZ * 0.9)).g - 0.5;

    // Dry verge, fading into the haze of the photo.
    vec3 verge = mix(vec3(0.55, 0.40, 0.26), vec3(0.66, 0.48, 0.32), 0.5 + patches * 1.6);
    verge += grain * 0.16 + streaks * moving * 0.10;
    verge = mix(vec3(0.50, 0.40, 0.31), verge, smoothstep(0.0, 0.3, f));

    // Asphalt in the same evening light.
    vec3 road = mix(vec3(0.47, 0.385, 0.315), vec3(0.40, 0.325, 0.265), smoothstep(0.55, 1.3, f));
    road += grain * mix(0.20, 0.13, moving) + patches * 0.09 + streaks * moving * 0.075;
    // Worn tyre tracks.
    road *= 1.0 - 0.07 * (band(f, 0.90, 0.97, 0.03) + band(f, 0.66, 0.70, 0.02));

    float soft = 1.2 / drop;
    vec3 ground = mix(verge, road, smoothstep(0.545 - soft * 3.0, 0.545 + soft * 3.0, f));

    float width = uBlur + metre * 1.5;
    vec3 paint = vec3(0.90, 0.83, 0.72) + grain * 0.14;
    float edge = band(f, 0.585, 0.600, soft);
    float dash = band(f, 0.765, 0.792, soft) * covered(worldX, width, 12.0, 4.0);
    float nearEdge = band(f, 1.235, 1.275, soft);
    ground = mix(ground, paint, 0.78 * max(max(edge, nearEdge), dash));
    colour = mix(colour, ground, smoothstep(0.0, 0.09, f));
  }

  // Scrub well behind the road: soft, out of focus, like the photo's own.
  {
    float s = 0.16;
    float scale = uPpm * s;
    float base = uHorizon + s * drop;
    float worldX = (x - uCentre) / scale - uDistance;
    float tall = 0.0, shade = 0.0;
    for (int i = 0; i < 8; i++) {
      float at = worldX + ((float(i) + 0.5) / 8.0 - 0.5) * (uBlur + 0.5);
      tall += texture2D(uNoise, vec2(at / 60.0, 0.37)).g;
      shade += texture2D(uNoise, vec2(at / 15.0, (y - base) / scale * 0.12)).g;
    }
    tall = max(0.0, tall / 8.0 - 0.40) * 6.5;
    float up = (base - y) / scale;
    float cover = (1.0 - smoothstep(tall * 0.55, tall + 0.12, up)) * smoothstep(-0.25, 0.1, up) * step(0.02, tall);
    vec3 scrub = mix(vec3(0.27, 0.24, 0.17), vec3(0.50, 0.41, 0.26), clamp(shade / 8.0 + up * 0.18 - 0.1, 0.0, 1.0));
    colour = mix(colour, scrub, cover * 0.85);
  }

  // Lamp posts.
  {
    float s = 0.42;
    float scale = uPpm * s;
    float base = uHorizon + s * drop;
    float worldX = (x - uCentre) / scale - uDistance + 11.0;
    float post = covered(worldX, uBlur + 2.0 / scale, 30.0, 0.17);
    colour = mix(colour, vec3(0.23, 0.21, 0.20), post * 0.9 * (1.0 - smoothstep(base - 1.0, base + 1.0, y)));
  }

  // Guard rail along the far side of the road.
  {
    float s = 0.50;
    float scale = uPpm * s;
    float base = uHorizon + s * drop;
    float worldX = (x - uCentre) / scale - uDistance;
    float up = (base - y) / scale;
    float soft = 0.9 / scale;
    float width = uBlur + 1.5 / scale;
    float shadow = smoothstep(-0.22, -0.02, up) * (1.0 - smoothstep(-0.02, 0.05, up));
    colour *= 1.0 - 0.28 * shadow;
    float post = covered(worldX, width, 4.0, 0.13) * smoothstep(-soft, soft, up) * (1.0 - smoothstep(0.70 - soft, 0.70 + soft, up));
    colour = mix(colour, vec3(0.30, 0.27, 0.25), post);
    float beam = smoothstep(0.42 - soft, 0.42 + soft, up) * (1.0 - smoothstep(0.76 - soft, 0.76 + soft, up));
    float bend = cos((up - 0.42) / 0.34 * 12.566);
    vec3 metal = vec3(0.60, 0.55, 0.50) - bend * vec3(0.13, 0.12, 0.11) + (up - 0.59) * 0.35;
    metal -= 0.12 * covered(worldX + 0.4, width, 4.0, 0.05);
    colour = mix(colour, metal, beam);
  }

  gl_FragColor = vec4(colour, 1.0);
}`;

/** Row of the photo where the city meets the ground, as a share of its height. */
const PHOTO_HORIZON = 0.468;

const NOISE_SIZE = 256;

/** Repeating noise. Red is fine grain, green is soft blotches. */
const makeNoise = () => {
  let seed = 7;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const n = NOISE_SIZE;
  const soft = new Float32Array(n * n);
  let total = 0;
  for (const [cells, weight] of [[8, 1], [16, 0.6], [32, 0.4], [64, 0.25]]) {
    const grid = Float32Array.from({ length: cells * cells }, random);
    const at = (cx: number, cy: number) =>
      grid[(cy % cells) * cells + (cx % cells)];
    total += weight;
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const gx = (x / n) * cells;
        const gy = (y / n) * cells;
        const ix = Math.floor(gx);
        const iy = Math.floor(gy);
        const tx = (gx - ix) ** 2 * (3 - 2 * (gx - ix));
        const ty = (gy - iy) ** 2 * (3 - 2 * (gy - iy));
        const top = at(ix, iy) * (1 - tx) + at(ix + 1, iy) * tx;
        const low = at(ix, iy + 1) * (1 - tx) + at(ix + 1, iy + 1) * tx;
        soft[y * n + x] += weight * (top * (1 - ty) + low * ty);
      }
    }
  }
  const data = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) {
    data[i * 4] = random() * 255;
    data[i * 4 + 1] = (soft[i] / total) * 255;
    data[i * 4 + 3] = 255;
  }
  return data;
};

const UNIFORMS = [
  "uHeight", "uHorizon", "uContact", "uPpm", "uCentre", "uDistance", "uBlur",
  "uSkySize", "uSkyScale", "uSkyShift", "uSkyHorizon", "uSky", "uNoise",
] as const;

export class RoadScene {
  private gl: WebGLRenderingContext;
  private at = {} as Record<(typeof UNIFORMS)[number], WebGLUniformLocation | null>;
  private photo: { width: number; height: number };

  /** Throws if the browser cannot run it; callers then show the plain photo. */
  constructor(canvas: HTMLCanvasElement, photo: HTMLImageElement) {
    const gl = canvas.getContext("webgl", {
      alpha: false,
      antialias: false,
      depth: false,
    });
    if (!gl) throw new Error("WebGL is not available");
    this.gl = gl;
    this.photo = { width: photo.naturalWidth, height: photo.naturalHeight };

    const program = gl.createProgram()!;
    for (const [type, source] of [
      [gl.VERTEX_SHADER, VERTEX],
      [gl.FRAGMENT_SHADER, FRAGMENT],
    ] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const logs = gl.getAttachedShaders(program)?.map((s) => gl.getShaderInfoLog(s));
      throw new Error(`Road shader failed: ${logs?.join(" ")}`);
    }
    gl.useProgram(program);
    for (const name of UNIFORMS) this.at[name] = gl.getUniformLocation(program, name);

    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, "aPosition");
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, photo);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, NOISE_SIZE, NOISE_SIZE, 0, gl.RGBA, gl.UNSIGNED_BYTE, makeNoise());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);
  }

  draw(view: RoadView, motion: RoadMotion) {
    const { gl, at, photo } = this;
    const horizon = view.contactY - CAMERA_HEIGHT * view.pixelsPerMetre;
    const photoHorizon = photo.height * PHOTO_HORIZON;
    // Big enough to reach the top of the canvas, and never tiny on wide screens.
    const skyScale = Math.max(
      (horizon + 2) / photoHorizon,
      (view.width / photo.width) * 0.8,
    );

    gl.viewport(0, 0, view.width, view.height);
    gl.uniform1f(at.uHeight, view.height);
    gl.uniform1f(at.uHorizon, horizon);
    gl.uniform1f(at.uContact, view.contactY);
    gl.uniform1f(at.uPpm, view.pixelsPerMetre);
    gl.uniform1f(at.uCentre, view.centreX);
    // Wrapped here, in full precision, so long drives stay smooth on phones.
    gl.uniform1f(at.uDistance, motion.distance % WORLD_LOOP);
    gl.uniform1f(at.uBlur, motion.metresPerSecond * EXPOSURE);
    gl.uniform2f(at.uSkySize, photo.width, photo.height);
    gl.uniform1f(at.uSkyScale, skyScale);
    gl.uniform1f(at.uSkyShift, ((motion.distance * SKY_DRIFT) / photo.width) % 2);
    gl.uniform1f(at.uSkyHorizon, photoHorizon);
    gl.uniform1i(at.uSky, 0);
    gl.uniform1i(at.uNoise, 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
