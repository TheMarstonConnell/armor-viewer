import { add, type Quad, rotationX, rotationY, rotationZ, transform, type Vector, type Vertex } from "./geometry.js";
import type { Image } from "./image.js";
import { type Joint, JOINTS, type Pose } from "./pose.js";

/*
 * Model space is measured in skin pixels: y is up, Steve faces +z, and his left is +x.
 * Dimensions, texture origins, and inflation values follow the Minecraft player model.
 */

export interface ModelTextures {
  skin: Image;
  /** Layer 1: helmet, chestplate, sleeves, and boots. */
  top?: Image;
  /** Layer 2: waist and leggings. */
  bottom?: Image;
}

interface Part {
  pivot: Vector;
  /** Lowest corner of the box, relative to the pivot. */
  origin: Vector;
  size: Vector;
}

interface Layer {
  joint: Joint;
  texture: Image;
  /** Height of the texture layout in pixels; the width is always 64. */
  layoutHeight: number;
  textureOrigin: readonly [u: number, v: number];
  inflation: number;
  mirrored?: boolean;
}

const LAYOUT_WIDTH = 64;

const PARTS: Record<Joint, Part> = {
  head: { pivot: [0, 24, 0], origin: [-4, 0, -4], size: [8, 8, 8] },
  body: { pivot: [0, 24, 0], origin: [-4, -12, -2], size: [8, 12, 4] },
  rightArm: { pivot: [-5, 22, 0], origin: [-3, -10, -2], size: [4, 12, 4] },
  leftArm: { pivot: [5, 22, 0], origin: [-1, -10, -2], size: [4, 12, 4] },
  rightLeg: { pivot: [-1.9, 12, 0], origin: [-2, -12, -2], size: [4, 12, 4] },
  leftLeg: { pivot: [1.9, 12, 0], origin: [-2, -12, -2], size: [4, 12, 4] },
};

function layersOf({ skin, top, bottom }: ModelTextures): Layer[] {
  const skinLayer = (joint: Joint, u: number, v: number, inflation = 0): Layer => ({
    joint, texture: skin, layoutHeight: 64, textureOrigin: [u, v], inflation,
  });
  const armorLayer = (texture: Image, joint: Joint, u: number, v: number, inflation: number, mirrored = false): Layer => ({
    joint, texture, layoutHeight: 32, textureOrigin: [u, v], inflation, mirrored,
  });

  const layers = [
    skinLayer("head", 0, 0),
    skinLayer("body", 16, 16),
    skinLayer("rightArm", 40, 16),
    skinLayer("leftArm", 32, 48),
    skinLayer("rightLeg", 0, 16),
    skinLayer("leftLeg", 16, 48),
    skinLayer("head", 32, 0, 0.5),
    skinLayer("body", 16, 32, 0.25),
    skinLayer("rightArm", 40, 32, 0.25),
    skinLayer("leftArm", 48, 48, 0.25),
    skinLayer("rightLeg", 0, 32, 0.25),
    skinLayer("leftLeg", 0, 48, 0.25),
  ];
  if (bottom) {
    layers.push(
      armorLayer(bottom, "body", 16, 16, 0.5),
      armorLayer(bottom, "rightLeg", 0, 16, 0.4),
      armorLayer(bottom, "leftLeg", 0, 16, 0.4, true),
    );
  }
  if (top) {
    layers.push(
      armorLayer(top, "head", 0, 0, 1),
      armorLayer(top, "head", 32, 0, 1.5),
      armorLayer(top, "body", 16, 16, 1),
      armorLayer(top, "rightArm", 40, 16, 1),
      armorLayer(top, "leftArm", 40, 16, 1, true),
      armorLayer(top, "rightLeg", 0, 16, 0.9),
      armorLayer(top, "leftLeg", 0, 16, 0.9, true),
    );
  }
  return layers;
}

/** Builds the faces of a layer relative to the pivot of its part. */
function buildLayer({ joint, texture, layoutHeight, textureOrigin, inflation, mirrored }: Layer): Quad[] {
  const { origin, size } = PARTS[joint];
  const [width, height, depth] = size;
  const [u, v] = textureOrigin;
  const low = origin.map((value) => value - inflation);
  const high = origin.map((value, axis) => value + size[axis] + inflation);
  // A mirrored box exchanges its x sides, which reverses the texture and swaps the outer and inner faces.
  const right = mirrored ? high[0] : low[0];
  const left = mirrored ? low[0] : high[0];
  const [, bottom, back] = low;
  const [, top, front] = high;

  /** Corners are top left, top right, bottom right, bottom left, as they appear on the texture. */
  const face = (
    faceU: number, faceV: number, faceWidth: number, faceHeight: number,
    corners: readonly [Vector, Vector, Vector, Vector],
  ): Quad => {
    const vertex = (position: Vector, x: number, y: number): Vertex => ({
      position, u: (faceU + x) / LAYOUT_WIDTH, v: (faceV + y) / layoutHeight,
    });
    return {
      texture,
      light: 1,
      vertices: [
        vertex(corners[0], 0, 0),
        vertex(corners[1], faceWidth, 0),
        vertex(corners[2], faceWidth, faceHeight),
        vertex(corners[3], 0, faceHeight),
      ],
    };
  };

  const sideV = v + depth;
  return [
    face(u + depth, v, width, depth, [[right, top, back], [left, top, back], [left, top, front], [right, top, front]]),
    face(u + depth + width, v, width, depth, [[right, bottom, back], [left, bottom, back], [left, bottom, front], [right, bottom, front]]),
    face(u, sideV, depth, height, [[right, top, back], [right, top, front], [right, bottom, front], [right, bottom, back]]),
    face(u + depth, sideV, width, height, [[right, top, front], [left, top, front], [left, bottom, front], [right, bottom, front]]),
    face(u + depth + width, sideV, depth, height, [[left, top, front], [left, top, back], [left, bottom, back], [left, bottom, front]]),
    face(u + 2 * depth + width, sideV, width, height, [[left, top, back], [right, top, back], [right, bottom, back], [left, bottom, back]]),
  ];
}

function jointTransform(joint: Joint, pose: Pose): (point: Vector) => Vector {
  const [pitch, yaw, roll] = pose.angles[joint];
  const rollsLeft = joint === "leftArm" || joint === "leftLeg";
  const aroundX = rotationX(-pitch);
  const aroundY = rotationY(yaw);
  const aroundZ = rotationZ(rollsLeft ? roll : -roll);
  const position = add(PARTS[joint].pivot, pose.offsets?.[joint] ?? [0, 0, 0]);
  return (point) => add(transform(aroundZ, transform(aroundY, transform(aroundX, point))), position);
}

/** Builds Steve and his armor in model space. */
export function buildModel(textures: ModelTextures, pose: Pose): Quad[] {
  const transforms = Object.fromEntries(JOINTS.map((joint) => [joint, jointTransform(joint, pose)])) as
    Record<Joint, (point: Vector) => Vector>;
  return layersOf(textures).flatMap((layer) =>
    buildLayer(layer).map((quad) => ({
      ...quad,
      vertices: quad.vertices.map((vertex) => ({
        ...vertex,
        position: transforms[layer.joint](vertex.position),
      })) as unknown as Quad["vertices"],
    })),
  );
}
