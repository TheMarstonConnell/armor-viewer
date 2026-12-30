import type { Quad, Vertex } from "./geometry.js";
import { type Color, createImage, type Image } from "./image.js";

export interface Canvas {
  image: Image;
  /** Reciprocal depth of the nearest surface at each pixel; 0 where nothing is drawn. */
  reciprocalDepth: Float32Array;
}

/** Maps camera space (x right, y up, z away from the viewer) to pixels. */
export interface Projection {
  focalLength: number;
  centerX: number;
  centerY: number;
}

/** Surfaces fade to the color between the two depths. */
export interface Fog {
  color: Color;
  start: number;
  end: number;
}

const NEAR_DEPTH = 0.1;
/** Matches Minecraft's cutout rendering: a texel is either drawn solid or skipped. */
const ALPHA_THRESHOLD = 26;
/** A later surface must be nearer by this ratio, so coplanar surfaces do not flicker. */
const DEPTH_BIAS = 1 + 1e-5;

export function createCanvas(width: number, height: number): Canvas {
  return { image: createImage(width, height), reciprocalDepth: new Float32Array(width * height) };
}

/** Draws quads given in camera space. Both sides are visible. Quads that reach the camera are skipped. */
export function drawQuads(canvas: Canvas, quads: Iterable<Quad>, projection: Projection, fog?: Fog): void {
  for (const quad of quads) {
    const [a, b, c, d] = quad.vertices;
    if (quad.vertices.some(({ position }) => position[2] < NEAR_DEPTH)) continue;
    drawTriangle(canvas, quad, a, b, c, projection, fog);
    drawTriangle(canvas, quad, a, c, d, projection, fog);
  }
}

function drawTriangle(
  { image, reciprocalDepth }: Canvas,
  { texture, light }: Quad,
  a: Vertex,
  b: Vertex,
  c: Vertex,
  { focalLength, centerX, centerY }: Projection,
  fog?: Fog,
): void {
  const project = ({ position: [x, y, z], u, v }: Vertex) => ({
    x: centerX + (x / z) * focalLength,
    y: centerY - (y / z) * focalLength,
    w: 1 / z,
    u: u / z,
    v: v / z,
  });
  const p = project(a);
  const q = project(b);
  const r = project(c);
  const area = (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  if (Math.abs(area) < 1e-9) return;

  const left = Math.max(0, Math.ceil(Math.min(p.x, q.x, r.x) - 0.5));
  const right = Math.min(image.width - 1, Math.floor(Math.max(p.x, q.x, r.x) - 0.5));
  const top = Math.max(0, Math.ceil(Math.min(p.y, q.y, r.y) - 0.5));
  const bottom = Math.min(image.height - 1, Math.floor(Math.max(p.y, q.y, r.y) - 0.5));

  for (let row = top; row <= bottom; row++) {
    for (let column = left; column <= right; column++) {
      const x = column + 0.5;
      const y = row + 0.5;
      const weightQ = ((x - p.x) * (r.y - p.y) - (y - p.y) * (r.x - p.x)) / area;
      const weightR = ((q.x - p.x) * (y - p.y) - (q.y - p.y) * (x - p.x)) / area;
      const weightP = 1 - weightQ - weightR;
      if (weightP < -1e-9 || weightQ < -1e-9 || weightR < -1e-9) continue;

      const w = weightP * p.w + weightQ * q.w + weightR * r.w;
      const pixel = row * image.width + column;
      if (w <= reciprocalDepth[pixel] * DEPTH_BIAS) continue;

      const u = (weightP * p.u + weightQ * q.u + weightR * r.u) / w;
      const v = (weightP * p.v + weightQ * q.v + weightR * r.v) / w;
      const texelX = Math.min(texture.width - 1, Math.max(0, Math.floor(u * texture.width)));
      const texelY = Math.min(texture.height - 1, Math.max(0, Math.floor(v * texture.height)));
      const texel = (texelY * texture.width + texelX) * 4;
      if (texture.data[texel + 3] < ALPHA_THRESHOLD) continue;

      reciprocalDepth[pixel] = w;
      const haze = fog ? Math.min(1, Math.max(0, (1 / w - fog.start) / (fog.end - fog.start))) : 0;
      for (let channel = 0; channel < 3; channel++) {
        const lit = Math.min(255, texture.data[texel + channel] * light);
        image.data[pixel * 4 + channel] = fog ? lit + (fog.color[channel] - lit) * haze : lit;
      }
      image.data[pixel * 4 + 3] = 255;
    }
  }
}
