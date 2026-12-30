import assert from "node:assert/strict";
import { test } from "node:test";
import type { GameTextures } from "../src/assets.js";
import { createImage, type Image } from "../src/image.js";
import { POSES } from "../src/pose.js";
import { render, type RenderOptions, VIEWS } from "../src/render.js";

type Name = "red" | "green" | "blue";
const CHANNELS: Record<Name, number> = { red: 0, green: 1, blue: 2 };

function paint(image: Image, color: Name, x: number, y: number, width: number, height: number): Image {
  for (let row = y; row < y + height; row++) {
    for (let column = x; column < x + width; column++) {
      const index = (row * image.width + column) * 4;
      image.data[index + CHANNELS[color]] = 200;
      image.data[index + 3] = 255;
    }
  }
  return image;
}

// Black skin, so every colored pixel comes from the armor. These tests do not use the other game textures.
const skin = createImage(64, 64);
for (let index = 3; index < skin.data.length; index += 4) skin.data[index] = 255;
const textures = { skin } as GameTextures;

function renderArmor(options: Partial<RenderOptions>): Image {
  return render(
    { pose: POSES.stand, view: VIEWS.front, background: "white", width: 120, height: 160, zoom: 1, ...options },
    textures,
  );
}

/** Finds the average position and number of the pixels in which one color dominates. */
function locate(image: Image, color: Name): { x: number; y: number; count: number } {
  let x = 0;
  let y = 0;
  let count = 0;
  for (let pixel = 0; pixel < image.width * image.height; pixel++) {
    const rgb = image.data.subarray(pixel * 4, pixel * 4 + 3);
    if (rgb[CHANNELS[color]] < 100 || rgb.some((value, channel) => channel !== CHANNELS[color] && value > 60)) continue;
    x += pixel % image.width;
    y += Math.floor(pixel / image.width);
    count++;
  }
  return { x: x / count / image.width, y: y / count / image.height, count };
}

test("each side of the helmet appears in the matching view", () => {
  const top = createImage(64, 32);
  paint(top, "red", 8, 8, 8, 8); // front
  paint(top, "green", 0, 8, 8, 8); // his right
  paint(top, "blue", 16, 8, 8, 8); // his left
  assert.ok(locate(renderArmor({ top }), "red").count > 100);
  assert.ok(locate(renderArmor({ top, view: VIEWS.right }), "green").count > 100);
  assert.ok(locate(renderArmor({ top, view: VIEWS.left }), "blue").count > 100);
  assert.equal(locate(renderArmor({ top, view: VIEWS.back }), "red").count, 0);
});

test("the front of the chestplate is not reversed, and the sleeves mirror each other", () => {
  const chest = paint(paint(createImage(64, 32), "red", 20, 20, 4, 12), "blue", 24, 20, 4, 12);
  const front = renderArmor({ top: chest });
  assert.ok(locate(front, "red").x < 0.5 && locate(front, "blue").x > 0.5);

  // Outer half of the sleeve front.
  const sleeve = renderArmor({ top: paint(createImage(64, 32), "green", 44, 20, 2, 12) });
  assert.ok(Math.abs(locate(sleeve, "green").x - 0.5) < 0.02);
});

test("the top sheet supplies boots and covers the leggings of the bottom sheet", () => {
  const boots = paint(createImage(64, 32), "red", 0, 26, 16, 6);
  const leggings = paint(createImage(64, 32), "blue", 0, 20, 16, 12);
  const image = renderArmor({ top: boots, bottom: leggings });
  const red = locate(image, "red");
  const blue = locate(image, "blue");
  assert.ok(red.count > 100 && blue.count > 100);
  assert.ok(red.y > blue.y);
});

test("a sheet at double resolution renders the same as the original", () => {
  const small = paint(createImage(64, 32), "red", 8, 8, 8, 8);
  const large = paint(createImage(128, 64), "red", 16, 16, 16, 16);
  assert.deepEqual(renderArmor({ top: large }).data, renderArmor({ top: small }).data);
});

test("limbs move in the documented directions", () => {
  // Paints both sleeves; the view from his left shows forward as the left of the image.
  const top = paint(createImage(64, 32), "green", 40, 16, 16, 16);
  const withArm = (angles: readonly [number, number, number]) => ({
    ...POSES.stand, angles: { ...POSES.stand.angles, rightArm: angles, leftArm: angles },
  });
  const forward = locate(renderArmor({ top, view: VIEWS.left, pose: withArm([90, 0, 0]) }), "green");
  const backward = locate(renderArmor({ top, view: VIEWS.left, pose: withArm([-90, 0, 0]) }), "green");
  assert.ok(forward.x < backward.x);
  const lowered = locate(renderArmor({ top, pose: withArm([0, 0, 0]) }), "green");
  const raised = locate(renderArmor({ top, pose: withArm([0, 0, 170]) }), "green");
  assert.ok(raised.y < lowered.y);
});

test("the model stays inside the image from every angle", () => {
  for (const view of Object.values(VIEWS)) {
    const { width, height, data } = renderArmor({ view, pose: POSES["t-pose"] });
    for (let pixel = 0; pixel < width * height; pixel++) {
      const x = pixel % width;
      const y = Math.floor(pixel / width);
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) assert.equal(data[pixel * 4], 255);
    }
  }
});
