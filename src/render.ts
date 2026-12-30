import type { GameTextures } from "./assets.js";
import { dot, normalize, normalOf, type Quad, rotationX, rotationY, transform, type Vector } from "./geometry.js";
import { type Color, type Image, reduceImage } from "./image.js";
import { drawLandscape } from "./landscape.js";
import { buildModel } from "./model.js";
import type { Pose } from "./pose.js";
import { createCanvas, drawQuads, type Projection } from "./rasterizer.js";

export const BACKGROUNDS = ["white", "blue", "minecraft"] as const;
export type Background = (typeof BACKGROUNDS)[number];

/** Degrees. Yaw 0 faces Steve, 90 shows his left side; positive pitch looks down on him. */
export interface View {
  yaw: number;
  pitch: number;
}

export const VIEWS = {
  "three-quarter": { yaw: 30, pitch: 15 },
  front: { yaw: 0, pitch: 0 },
  back: { yaw: 180, pitch: 0 },
  left: { yaw: 90, pitch: 0 },
  right: { yaw: -90, pitch: 0 },
  "front-left": { yaw: 45, pitch: 15 },
  "front-right": { yaw: -45, pitch: 15 },
  "back-left": { yaw: 135, pitch: 15 },
  "back-right": { yaw: -135, pitch: 15 },
  top: { yaw: 0, pitch: 90 },
} satisfies Record<string, View>;

export interface RenderOptions {
  top?: Image;
  bottom?: Image;
  pose: Pose;
  view: View;
  background: Background;
  width: number;
  height: number;
  /** 1 fits Steve to the image. */
  zoom: number;
}

const SOLID_COLORS: Record<Exclude<Background, "minecraft">, Color> = {
  white: [255, 255, 255],
  blue: [74, 144, 217],
};

const SAMPLES_PER_SIDE = 3;
const CAMERA_DISTANCE = 100;
/** Share of the image that Steve fills along the tighter dimension. */
const FILL = 0.88;

/** The light moves with the camera, so every view is lit from the upper left. */
const LIGHT_DIRECTION = normalize([-0.45, 0.75, -0.65]);
const AMBIENT_LIGHT = 0.72;
const DIRECT_LIGHT = 0.42;

function toCameraSpace(quads: Quad[], view: View): Quad[] {
  const yaw = rotationY(-view.yaw);
  const pitch = rotationX(view.pitch);
  const positions = quads.map((quad) => quad.vertices.map(({ position }) => transform(pitch, transform(yaw, position))));

  const center = [0, 1, 2].map((axis) => {
    const values = positions.flat().map((position) => position[axis]);
    return (Math.min(...values) + Math.max(...values)) / 2;
  });

  return quads.map((quad, index) => {
    const vertices = quad.vertices.map((vertex, corner) => {
      const [x, y, z] = positions[index][corner];
      const position: Vector = [x - center[0], y - center[1], CAMERA_DISTANCE - (z - center[2])];
      return { ...vertex, position };
    }) as unknown as Quad["vertices"];
    const normal = normalOf({ vertices });
    // Both sides of a face can be seen, so light the one turned toward the camera.
    const facing = dot(normal, vertices[0].position) > 0 ? -1 : 1;
    const direct = Math.max(0, facing * dot(normal, LIGHT_DIRECTION));
    return { ...quad, vertices, light: AMBIENT_LIGHT + DIRECT_LIGHT * direct };
  });
}

/** Centers the model and scales it to the image. */
function fitProjection(quads: Quad[], width: number, height: number, zoom: number): Projection {
  const points = quads.flatMap((quad) => quad.vertices.map(({ position: [x, y, z] }) => [x / z, y / z]));
  const horizontal = points.map(([x]) => x);
  const vertical = points.map(([, y]) => y);
  const left = Math.min(...horizontal);
  const right = Math.max(...horizontal);
  const bottom = Math.min(...vertical);
  const top = Math.max(...vertical);
  const focalLength = Math.min(width / (right - left), height / (top - bottom)) * FILL * zoom;
  return {
    focalLength,
    centerX: width / 2 - ((left + right) / 2) * focalLength,
    centerY: height / 2 + ((bottom + top) / 2) * focalLength,
  };
}

export function render(options: RenderOptions, textures: GameTextures): Image {
  const width = options.width * SAMPLES_PER_SIDE;
  const height = options.height * SAMPLES_PER_SIDE;
  const canvas = createCanvas(width, height);

  if (options.background === "minecraft") {
    drawLandscape(canvas, textures);
    // Steve is always in front of the backdrop.
    canvas.reciprocalDepth.fill(0);
  } else {
    const color = SOLID_COLORS[options.background];
    for (let index = 0; index < canvas.image.data.length; index += 4) canvas.image.data.set([...color, 255], index);
  }

  const model = buildModel({ skin: textures.skin, top: options.top, bottom: options.bottom }, options.pose);
  const quads = toCameraSpace(model, options.view);
  drawQuads(canvas, quads, fitProjection(quads, width, height, options.zoom));
  return reduceImage(canvas.image, SAMPLES_PER_SIDE);
}
