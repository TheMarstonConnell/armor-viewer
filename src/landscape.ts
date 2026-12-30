import type { GameTextures } from "./assets.js";
import type { Quad, Vector } from "./geometry.js";
import { type Color, createImage, type Image } from "./image.js";
import { type Canvas, drawQuads, type Projection } from "./rasterizer.js";

/*
 * The Minecraft backdrop: a small landscape seen by a fixed camera, so it is the same for every view of Steve.
 * One unit is one block. The camera is at the origin and looks along +z.
 */

const GRASS_TINT: Color = [145, 189, 89];
const LEAF_TINT: Color = [119, 171, 47];
const ZENITH: Color = [110, 160, 255];
const HORIZON: Color = [192, 216, 255];

const EYE_HEIGHT = 2.6;
const HALF_WIDTH = 62;
const NEAREST_ROW = 1;
const FARTHEST_ROW = 76;
const WIDEST_ASPECT = 16 / 9;
const VERTICAL_FIELD_TANGENT = Math.tan((25 * Math.PI) / 180);

/** Minecraft's fixed brightness for each block face direction. */
const TOP_LIGHT = 1;
const FRONT_LIGHT = 0.8;
const SIDE_LIGHT = 0.6;
const UNDERSIDE_LIGHT = 0.5;

const TREES: readonly (readonly [x: number, z: number, trunk: number])[] = [
  [-5, 13, 4], [6, 16, 5], [-11, 20, 5], [13, 23, 4], [-2, 29, 4], [-19, 27, 5], [21, 30, 5], [7, 34, 5], [-29, 36, 4], [32, 38, 5],
];

const PLANTS: readonly (readonly [x: number, z: number, kind: "shortGrass" | "poppy" | "dandelion"])[] = [
  [-3, 7, "poppy"], [-2, 9, "shortGrass"], [3, 8, "dandelion"], [4, 10, "shortGrass"], [2, 11, "poppy"], [-4, 10, "dandelion"],
  [1, 13, "shortGrass"], [-7, 11, "shortGrass"], [7, 12, "poppy"], [-1, 15, "dandelion"], [9, 13, "shortGrass"], [-9, 14, "poppy"],
];

const CLOUDS: readonly (readonly [x: number, z: number, width: number, depth: number])[] = [
  [-34, 60, 22, 10], [-28, 70, 10, 8], [6, 66, 24, 10], [14, 76, 12, 8], [-14, 96, 26, 12], [44, 84, 24, 12], [-74, 90, 28, 12],
];
const CLOUD_HEIGHT = 24;

function tint(texture: Image, color: Color): Image {
  const result = createImage(texture.width, texture.height);
  result.data.set(texture.data);
  for (let index = 0; index < result.data.length; index++) {
    if (index % 4 !== 3) result.data[index] = (result.data[index] * color[index % 4]) / 255;
  }
  return result;
}

function overlay(base: Image, cover: Image): Image {
  const result = createImage(base.width, base.height);
  result.data.set(base.data);
  for (let index = 0; index < cover.data.length; index += 4) {
    if (cover.data[index + 3] > 0) result.data.set(cover.data.subarray(index, index + 4), index);
  }
  return result;
}

/** The meadow is flat near the camera and rises into hills. */
function groundHeight(x: number, z: number): number {
  const rise = Math.max(0, z - 24) / 52;
  const relief = 5 + 3.2 * Math.sin(x * 0.13 + 1.2) + 2.4 * Math.sin(x * 0.07 - z * 0.11) + 1.5 * Math.sin(z * 0.21 + x * 0.05);
  return Math.round(rise * relief * 1.5);
}

function quad(texture: Image, light: number, corners: readonly [Vector, Vector, Vector, Vector]): Quad {
  const [a, b, c, d] = corners.map(([x, y, z]): Vector => [x, y - EYE_HEIGHT, z]);
  return {
    texture,
    light,
    vertices: [
      { position: a, u: 0, v: 0 },
      { position: b, u: 1, v: 0 },
      { position: c, u: 1, v: 1 },
      { position: d, u: 0, v: 1 },
    ],
  };
}

function box(texture: Image, [x, y, z]: Vector, [width, height, depth]: Vector): Quad[] {
  const right = x + width;
  const top = y + height;
  const far = z + depth;
  return [
    quad(texture, TOP_LIGHT, [[x, top, far], [right, top, far], [right, top, z], [x, top, z]]),
    quad(texture, UNDERSIDE_LIGHT, [[x, y, z], [right, y, z], [right, y, far], [x, y, far]]),
    quad(texture, FRONT_LIGHT, [[x, top, z], [right, top, z], [right, y, z], [x, y, z]]),
    quad(texture, SIDE_LIGHT, [[x, top, far], [x, top, z], [x, y, z], [x, y, far]]),
    quad(texture, SIDE_LIGHT, [[right, top, z], [right, top, far], [right, y, far], [right, y, z]]),
  ];
}

function buildTerrain(textures: GameTextures): Quad[] {
  const grassTop = tint(textures.grassTop, GRASS_TINT);
  const grassSide = overlay(textures.grassSide, tint(textures.grassSideOverlay, GRASS_TINT));
  const quads: Quad[] = [];
  for (let z = NEAREST_ROW; z < FARTHEST_ROW; z++) {
    for (let x = -HALF_WIDTH; x < HALF_WIDTH; x++) {
      const height = groundHeight(x, z);
      quads.push(quad(grassTop, TOP_LIGHT, [[x, height, z + 1], [x + 1, height, z + 1], [x + 1, height, z], [x, height, z]]));
      // Exposed sides, from the surface down to the neighboring column.
      for (let y = height - 1; y >= groundHeight(x, z - 1); y--) {
        const texture = y === height - 1 ? grassSide : textures.dirt;
        quads.push(quad(texture, FRONT_LIGHT, [[x, y + 1, z], [x + 1, y + 1, z], [x + 1, y, z], [x, y, z]]));
      }
      for (const [neighbor, side] of [[x - 1, x], [x + 1, x + 1]]) {
        for (let y = height - 1; y >= groundHeight(neighbor, z); y--) {
          const texture = y === height - 1 ? grassSide : textures.dirt;
          quads.push(quad(texture, SIDE_LIGHT, [[side, y + 1, z], [side, y + 1, z + 1], [side, y, z + 1], [side, y, z]]));
        }
      }
    }
  }
  return quads;
}

function buildTrees(textures: GameTextures): Quad[] {
  const leaves = tint(textures.leaves, LEAF_TINT);
  const block: Vector = [1, 1, 1];
  const quads: Quad[] = [];
  for (const [x, z, trunk] of TREES) {
    const ground = groundHeight(x, z);
    for (let y = 0; y < trunk; y++) quads.push(...box(textures.log, [x, ground + y, z], block));
    for (let layer = 0; layer < 4; layer++) {
      const radius = layer < 2 ? 2 : 1;
      for (let dx = -radius; dx <= radius; dx++) {
        for (let dz = -radius; dz <= radius; dz++) {
          const corner = Math.abs(dx) === radius && Math.abs(dz) === radius;
          if (corner && (layer === 3 || (layer === 1 && (x + dx + dz) % 2 === 0))) continue;
          quads.push(...box(leaves, [x + dx, ground + trunk - 2 + layer, z + dz], block));
        }
      }
    }
  }
  return quads;
}

function buildPlants(textures: GameTextures): Quad[] {
  const plants = {
    shortGrass: tint(textures.shortGrass, GRASS_TINT),
    poppy: textures.poppy,
    dandelion: textures.dandelion,
  };
  return PLANTS.flatMap(([x, z, kind]) => {
    const y = groundHeight(x, z);
    return [
      quad(plants[kind], 1, [[x, y + 1, z], [x + 1, y + 1, z + 1], [x + 1, y, z + 1], [x, y, z]]),
      quad(plants[kind], 1, [[x, y + 1, z + 1], [x + 1, y + 1, z], [x + 1, y, z], [x, y, z + 1]]),
    ];
  });
}

function buildClouds(): Quad[] {
  const white: Image = { width: 1, height: 1, data: new Uint8Array([255, 255, 255, 255]) };
  return CLOUDS.flatMap(([x, z, width, depth]) =>
    box(white, [x, CLOUD_HEIGHT, z], [width, 3, depth]).map((face) => ({ ...face, light: 0.9 + face.light * 0.1 })),
  );
}

function drawSky({ image }: Canvas, horizonRow: number): void {
  for (let row = 0; row < image.height; row++) {
    const height = Math.min(1, Math.max(0, 1 - row / horizonRow));
    for (let column = 0; column < image.width; column++) {
      const index = (row * image.width + column) * 4;
      for (let channel = 0; channel < 3; channel++) {
        image.data[index + channel] = HORIZON[channel] + (ZENITH[channel] - HORIZON[channel]) * height;
      }
      image.data[index + 3] = 255;
    }
  }
}

export function drawLandscape(canvas: Canvas, textures: GameTextures): void {
  const { width, height } = canvas.image;
  const projection: Projection = {
    // Images wider than the terrain is modeled for show less height instead of its edges.
    focalLength: Math.max(height, width / WIDEST_ASPECT) / 2 / VERTICAL_FIELD_TANGENT,
    centerX: width / 2,
    centerY: height * 0.52,
  };
  drawSky(canvas, projection.centerY);
  drawQuads(canvas, buildClouds(), projection);
  drawQuads(canvas, [...buildTerrain(textures), ...buildTrees(textures), ...buildPlants(textures)], projection, {
    color: HORIZON,
    start: 25,
    end: 95,
  });
}
