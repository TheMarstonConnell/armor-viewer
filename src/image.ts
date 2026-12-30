import { readFileSync } from "node:fs";
import { PNG } from "pngjs";
import { UserError } from "./errors.js";

/** 8-bit RGBA pixels, row by row from the top left. */
export interface Image {
  width: number;
  height: number;
  data: Uint8Array;
}

export type Color = readonly [red: number, green: number, blue: number];

export function createImage(width: number, height: number): Image {
  return { width, height, data: new Uint8Array(width * height * 4) };
}

export function readPng(path: string): Image {
  let bytes: Buffer;
  try {
    bytes = readFileSync(path);
  } catch (error) {
    throw new UserError(`Cannot read ${path}: ${(error as Error).message}`);
  }
  try {
    const { width, height, data } = PNG.sync.read(bytes);
    return { width, height, data };
  } catch (error) {
    throw new UserError(`${path} is not a valid PNG: ${(error as Error).message}`);
  }
}

export function encodePng(image: Image): Buffer {
  const png = new PNG({ width: image.width, height: image.height });
  png.data = Buffer.from(image.data);
  return PNG.sync.write(png);
}

/** Reads an armor sheet, which must have the standard 64x32 layout at any whole-number scale. */
export function readArmorSheet(path: string): Image {
  const sheet = readPng(path);
  if (sheet.width !== sheet.height * 2 || sheet.width % 64 !== 0) {
    throw new UserError(
      `${path} is ${sheet.width}x${sheet.height}. An armor texture must be 64x32 or a whole multiple of it, such as 128x64.`,
    );
  }
  return sheet;
}

/** Averages each factor-by-factor square of an opaque image into one pixel. */
export function reduceImage(source: Image, factor: number): Image {
  const result = createImage(source.width / factor, source.height / factor);
  const samples = factor * factor;
  for (let y = 0; y < result.height; y++) {
    for (let x = 0; x < result.width; x++) {
      let red = 0;
      let green = 0;
      let blue = 0;
      for (let row = 0; row < factor; row++) {
        let index = ((y * factor + row) * source.width + x * factor) * 4;
        for (let column = 0; column < factor; column++, index += 4) {
          red += source.data[index];
          green += source.data[index + 1];
          blue += source.data[index + 2];
        }
      }
      const target = (y * result.width + x) * 4;
      result.data[target] = Math.round(red / samples);
      result.data[target + 1] = Math.round(green / samples);
      result.data[target + 2] = Math.round(blue / samples);
      result.data[target + 3] = 255;
    }
  }
  return result;
}
