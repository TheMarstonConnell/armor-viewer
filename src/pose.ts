import type { Vector } from "./geometry.js";

export const JOINTS = ["head", "body", "rightArm", "leftArm", "rightLeg", "leftLeg"] as const;
export type Joint = (typeof JOINTS)[number];

/**
 * Degrees, from Steve's point of view.
 * pitch: a limb swings forward, or the head looks up.
 * yaw: turns toward his left.
 * roll: a limb lifts outward from the body, or the head tilts toward his left shoulder.
 */
export type JointAngles = readonly [pitch: number, yaw: number, roll: number];

export interface Pose {
  angles: Record<Joint, JointAngles>;
  /** Displacement of a joint from its standing position, in model pixels. */
  offsets?: Partial<Record<Joint, Vector>>;
}

/** Null components keep the angle of the preset. */
export type JointOverride = readonly (number | null)[];
export type PoseOverrides = Partial<Record<Joint, JointOverride>>;

const standing: Pose["angles"] = {
  head: [0, 0, 0],
  body: [0, 0, 0],
  rightArm: [0, 0, 3],
  leftArm: [0, 0, 3],
  rightLeg: [0, 0, 0],
  leftLeg: [0, 0, 0],
};

const pose = (angles: Partial<Pose["angles"]>, offsets?: Pose["offsets"]): Pose => ({
  angles: { ...standing, ...angles },
  offsets,
});

export const POSES = {
  stand: pose({}),
  walk: pose({ rightArm: [-25, 0, 3], leftArm: [25, 0, 3], rightLeg: [25, 0, 0], leftLeg: [-25, 0, 0] }),
  run: pose({ head: [5, 0, 0], rightArm: [-60, 0, 5], leftArm: [60, 0, 5], rightLeg: [50, 0, 0], leftLeg: [-50, 0, 0] }),
  sit: pose({ rightArm: [36, 0, 0], leftArm: [36, 0, 0], rightLeg: [81, -18, 0], leftLeg: [81, 18, 0] }),
  sneak: pose(
    { body: [-28.6, 0, 0], rightArm: [-23, 0, 3], leftArm: [-23, 0, 3] },
    {
      head: [0, -4.2, 0],
      body: [0, -3.2, 0],
      rightArm: [0, -3.2, 0],
      leftArm: [0, -3.2, 0],
      rightLeg: [0, -0.2, -4],
      leftLeg: [0, -0.2, -4],
    },
  ),
  attack: pose({ rightArm: [105, 15, 0], leftArm: [-20, 0, 6], rightLeg: [-20, 0, 0], leftLeg: [20, 0, 0] }),
  aim: pose({ rightArm: [90, 6, 0], leftArm: [90, -30, 0] }),
  wave: pose({ head: [0, 0, 5], rightArm: [0, 0, 150] }),
  cheer: pose({ head: [15, 0, 0], rightArm: [0, 0, 155], leftArm: [0, 0, 155] }),
  "t-pose": pose({ rightArm: [0, 0, 90], leftArm: [0, 0, 90] }),
} satisfies Record<string, Pose>;

export type PoseName = keyof typeof POSES;

export function overridePose(base: Pose, overrides: PoseOverrides): Pose {
  const angles = { ...base.angles };
  for (const joint of JOINTS) {
    const override = overrides[joint];
    if (!override) continue;
    const [pitch, yaw, roll] = angles[joint];
    angles[joint] = [override[0] ?? pitch, override[1] ?? yaw, override[2] ?? roll];
  }
  return { ...base, angles };
}
