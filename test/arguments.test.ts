import assert from "node:assert/strict";
import { test } from "node:test";
import { parseArguments } from "../src/arguments.js";
import { UserError } from "../src/errors.js";
import { POSES } from "../src/pose.js";

const parse = (...options: string[]) => {
  const result = parseArguments(["--top", "a.png", ...options]);
  assert.ok(result);
  return result;
};

test("defaults to a standing three-quarter view on white", () => {
  const { output, width, height, background, view, zoom, pose } = parse();
  assert.deepEqual(
    { output, width, height, background, view, zoom },
    { output: "armor.png", width: 768, height: 1024, background: "white", view: { yaw: 30, pitch: 15 }, zoom: 1 },
  );
  assert.deepEqual(pose, POSES.stand);
});

test("accepts negative angles after a space or an equals sign", () => {
  assert.deepEqual(parse("--yaw", "-30", "--pitch=-10").view, { yaw: -30, pitch: -10 });
  assert.deepEqual(parse("--head", "-20,10").pose.angles.head, [-20, 10, 0]);
});

test("camera angles override the named view", () => {
  assert.deepEqual(parse("--view", "back", "--pitch", "20").view, { yaw: 180, pitch: 20 });
});

test("joint options change only the components given", () => {
  const { pose } = parse("--pose", "walk", "--right-arm", ",,90");
  assert.deepEqual(pose.angles.rightArm, [-25, 0, 90]);
  assert.deepEqual(pose.angles.leftArm, POSES.walk.angles.leftArm);
  assert.deepEqual(POSES.walk.angles.rightArm, [-25, 0, 3], "the preset must not change");
});

test("rejects invalid values with a message for the user", () => {
  for (const options of [
    ["--background", "green"], ["--pose", "toString"], ["--view", "side"], ["--size", "100"], ["--size", "9000x9000"],
    ["--yaw", "north"], ["--pitch", "91"], ["--zoom", "0"], ["--head", "1,2,3,4"], ["--head", ","], ["--unknown"],
  ]) {
    assert.throws(() => parse(...options), UserError, options.join(" "));
  }
  assert.throws(() => parseArguments([]), UserError);
});
