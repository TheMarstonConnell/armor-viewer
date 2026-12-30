#!/usr/bin/env node
import { writeFileSync } from "node:fs";
import { parseArguments, USAGE } from "./arguments.js";
import { loadGameTextures } from "./assets.js";
import { UserError } from "./errors.js";
import { encodePng, readArmorSheet } from "./image.js";
import { render } from "./render.js";

async function main(): Promise<void> {
  const options = parseArguments(process.argv.slice(2));
  if (!options) {
    console.log(USAGE);
    return;
  }
  // Read the armor first, so a wrong path fails before the download starts.
  const top = options.top ? readArmorSheet(options.top) : undefined;
  const bottom = options.bottom ? readArmorSheet(options.bottom) : undefined;
  const textures = await loadGameTextures((message) => console.error(message));
  const png = encodePng(render({ ...options, top, bottom }, textures));
  try {
    writeFileSync(options.output, png);
  } catch (error) {
    throw new UserError(`Cannot write ${options.output}: ${(error as Error).message}`);
  }
  console.log(`Wrote ${options.output} (${options.width}x${options.height})`);
}

main().catch((error: unknown) => {
  console.error(error instanceof UserError ? `Error: ${error.message}` : error);
  process.exitCode = 1;
});
