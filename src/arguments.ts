import { parseArgs } from "node:util";
import { UserError } from "./errors.js";
import { type Joint, type JointOverride, overridePose, type Pose, type PoseName, POSES, type PoseOverrides } from "./pose.js";
import { type Background, BACKGROUNDS, type View, VIEWS } from "./render.js";

export const USAGE = `Usage: armor-viewer --top <file> --bottom <file> [options]

Render Minecraft armor textures on a 3D model of Steve and save a PNG.

Textures (at least one is required):
  -t, --top <file>         Layer 1 sheet: helmet, chestplate, and boots
  -b, --bottom <file>      Layer 2 sheet: leggings

Output:
  -o, --output <file>      PNG to write, replacing any existing file (default: armor.png)
  -s, --size <WxH>         Image size in pixels (default: 768x1024)
  -g, --background <name>  ${BACKGROUNDS.join(", ")} (default: white)

Camera:
  -v, --view <name>        ${wrapNames(Object.keys(VIEWS))}
                           (default: three-quarter)
      --yaw <degrees>      Orbit around Steve: 0 front, 90 his left, 180 back, -90 his right
      --pitch <degrees>    Height of the camera: 90 above, 0 level, -90 below
      --zoom <factor>      1 fits Steve to the image (default: 1)

Pose:
  -p, --pose <name>        ${wrapNames(Object.keys(POSES))}
                           (default: stand)
      --head, --body, --right-arm, --left-arm, --right-leg, --left-leg <pitch,yaw,roll>
                           Adjust one joint of the pose, in degrees. Leave a value out to
                           keep the preset's: 45 sets pitch only, and ,,90 sets roll only.
                             pitch  swing a limb forward, or look up
                             yaw    turn toward Steve's left
                             roll   lift a limb outward, or tilt the head to his left

  -h, --help               Show this help

Example:
  armor-viewer -t ruby_layer_1.png -b ruby_layer_2.png --pose walk --view front-right -g minecraft`;

function wrapNames(names: string[]): string {
  const middle = Math.ceil(names.length / 2);
  return `${names.slice(0, middle).join(", ")},\n${" ".repeat(27)}${names.slice(middle).join(", ")}`;
}

const MAXIMUM_SIZE = 4096;
const MINIMUM_SIZE = 16;

const JOINT_OPTIONS = {
  head: "head",
  body: "body",
  "right-arm": "rightArm",
  "left-arm": "leftArm",
  "right-leg": "rightLeg",
  "left-leg": "leftLeg",
} as const satisfies Record<string, Joint>;

export interface Arguments {
  top?: string;
  bottom?: string;
  output: string;
  width: number;
  height: number;
  background: Background;
  view: View;
  zoom: number;
  pose: Pose;
}

const text = { type: "string" } as const;
const OPTIONS = {
  top: { ...text, short: "t" },
  bottom: { ...text, short: "b" },
  output: { ...text, short: "o", default: "armor.png" },
  size: { ...text, short: "s", default: "768x1024" },
  background: { ...text, short: "g", default: "white" },
  view: { ...text, short: "v", default: "three-quarter" },
  yaw: text,
  pitch: text,
  zoom: { ...text, default: "1" },
  pose: { ...text, short: "p", default: "stand" },
  head: text,
  body: text,
  "right-arm": text,
  "left-arm": text,
  "right-leg": text,
  "left-leg": text,
  help: { type: "boolean", short: "h" },
} as const;

/** Joins "--yaw -30" into "--yaw=-30", because parseArgs would reject -30 as an unknown option. */
function joinNegativeValues(input: string[]): string[] {
  const joined: string[] = [];
  for (const argument of input) {
    const previous = joined.at(-1);
    if (/^-[\d.]/.test(argument) && previous && /^--[a-z-]+$/.test(previous)) {
      joined[joined.length - 1] = `${previous}=${argument}`;
    } else {
      joined.push(argument);
    }
  }
  return joined;
}

function parseNumber(value: string, option: string): number {
  const number = Number(value);
  if (value.trim() === "" || !Number.isFinite(number)) throw new UserError(`--${option}: "${value}" is not a number.`);
  return number;
}

function parseName<Name extends string>(value: string, names: readonly Name[], option: string): Name {
  const name = names.find((candidate) => candidate === value);
  if (!name) throw new UserError(`--${option}: "${value}" is not available. Choose from ${names.join(", ")}.`);
  return name;
}

function parseSize(value: string): { width: number; height: number } {
  const match = /^(\d+)x(\d+)$/i.exec(value);
  if (!match) throw new UserError(`--size: "${value}" must look like 768x1024.`);
  const [width, height] = [Number(match[1]), Number(match[2])];
  if (Math.min(width, height) < MINIMUM_SIZE || Math.max(width, height) > MAXIMUM_SIZE) {
    throw new UserError(`--size: each side must be from ${MINIMUM_SIZE} to ${MAXIMUM_SIZE} pixels.`);
  }
  return { width, height };
}

function parseJoint(value: string, option: string): JointOverride {
  const parts = value.split(",").map((part) => part.trim());
  if (parts.length > 3 || parts.every((part) => part === "")) {
    throw new UserError(`--${option}: "${value}" must be pitch,yaw,roll in degrees, such as 45,0,10.`);
  }
  return parts.map((part) => (part === "" ? null : parseNumber(part, option)));
}

/** Returns null when the user asks for help. */
export function parseArguments(input: string[]): Arguments | null {
  let values;
  try {
    ({ values } = parseArgs({ args: joinNegativeValues(input), options: OPTIONS }));
  } catch (error) {
    throw new UserError((error as Error).message);
  }
  if (values.help) return null;
  if (!values.top && !values.bottom) {
    throw new UserError("Specify an armor texture with --top, --bottom, or both. See --help.");
  }

  const view: View = { ...VIEWS[parseName(values.view, Object.keys(VIEWS) as (keyof typeof VIEWS)[], "view")] };
  if (values.yaw !== undefined) view.yaw = parseNumber(values.yaw, "yaw");
  if (values.pitch !== undefined) view.pitch = parseNumber(values.pitch, "pitch");
  if (Math.abs(view.pitch) > 90) throw new UserError("--pitch: must be from -90 to 90.");

  const zoom = parseNumber(values.zoom, "zoom");
  if (zoom <= 0 || zoom > 20) throw new UserError("--zoom: must be greater than 0 and at most 20.");

  const overrides: PoseOverrides = {};
  for (const [option, joint] of Object.entries(JOINT_OPTIONS) as [keyof typeof JOINT_OPTIONS, Joint][]) {
    const value = values[option];
    if (value !== undefined) overrides[joint] = parseJoint(value, option);
  }

  return {
    top: values.top,
    bottom: values.bottom,
    output: values.output,
    ...parseSize(values.size),
    background: parseName(values.background, BACKGROUNDS, "background"),
    view,
    zoom,
    pose: overridePose(POSES[parseName(values.pose, Object.keys(POSES) as PoseName[], "pose")], overrides),
  };
}
