import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { unzipSync } from "fflate";
import { UserError } from "./errors.js";
import { type Image, readPng } from "./image.js";

/** The version is fixed so that renders stay the same when Minecraft is updated. */
const CLIENT = {
  version: "26.4.1",
  sha1: "c51ee711a01fe08367403248f57ab6be85b372ac",
  url: "https://piston-data.mojang.com/v1/objects/c51ee711a01fe08367403248f57ab6be85b372ac/client.jar",
};

const TEXTURE_PATHS = {
  skin: "entity/player/wide/steve.png",
  dirt: "block/dirt.png",
  grassTop: "block/grass_block_top.png",
  grassSide: "block/grass_block_side.png",
  grassSideOverlay: "block/grass_block_side_overlay.png",
  log: "block/oak_log.png",
  leaves: "block/oak_leaves.png",
  shortGrass: "block/short_grass.png",
  poppy: "block/poppy.png",
  dandelion: "block/dandelion.png",
};

export type GameTextures = Record<keyof typeof TEXTURE_PATHS, Image>;

function cacheDirectory(): string {
  return join(process.env.XDG_CACHE_HOME || join(homedir(), ".cache"), "armor-viewer", CLIENT.version);
}

/** Loads the Minecraft textures, downloading them from Mojang if they are not in the cache. */
export async function loadGameTextures(report: (message: string) => void): Promise<GameTextures> {
  const directory = cacheDirectory();
  const paths = Object.values(TEXTURE_PATHS);
  if (!paths.every((path) => existsSync(join(directory, path)))) {
    report(`Downloading Minecraft ${CLIENT.version} textures from Mojang (about 43 MB, first run only)...`);
    installTextures(await downloadClient(), directory);
    report(`Textures cached in ${directory}`);
  }
  return Object.fromEntries(
    Object.entries(TEXTURE_PATHS).map(([name, path]) => [name, readPng(join(directory, path))]),
  ) as GameTextures;
}

async function downloadClient(): Promise<Uint8Array> {
  let bytes: Uint8Array;
  try {
    const response = await fetch(CLIENT.url, { signal: AbortSignal.timeout(10 * 60_000) });
    if (!response.ok) throw new Error(`the server answered ${response.status}`);
    bytes = new Uint8Array(await response.arrayBuffer());
  } catch (error) {
    const { message, cause } = error as Error;
    throw new UserError(`Cannot download the Minecraft textures: ${cause instanceof Error ? cause.message : message}`);
  }
  if (createHash("sha1").update(bytes).digest("hex") !== CLIENT.sha1) {
    throw new UserError("The Minecraft download is damaged (checksum mismatch). Run the command again.");
  }
  return bytes;
}

/** Extracts into a temporary directory first, so an interrupted run leaves no partial cache. */
function installTextures(archive: Uint8Array, directory: string): void {
  const prefix = "assets/minecraft/textures/";
  const wanted = new Set(Object.values(TEXTURE_PATHS).map((path) => prefix + path));
  const files = unzipSync(archive, { filter: ({ name }) => wanted.has(name) });

  mkdirSync(dirname(directory), { recursive: true });
  const staging = mkdtempSync(`${directory}-`);
  try {
    for (const [name, bytes] of Object.entries(files)) {
      const target = join(staging, name.slice(prefix.length));
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, bytes);
    }
    rmSync(directory, { recursive: true, force: true });
    renameSync(staging, directory);
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}
