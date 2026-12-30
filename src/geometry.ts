import type { Image } from "./image.js";

export type Vector = readonly [x: number, y: number, z: number];

/** Three rows of a rotation matrix. */
export type Matrix = readonly [Vector, Vector, Vector];

export interface Vertex {
  position: Vector;
  /** Texture coordinates from 0 to 1. */
  u: number;
  v: number;
}

/** A textured rectangle. Vertices run around its edge. */
export interface Quad {
  vertices: readonly [Vertex, Vertex, Vertex, Vertex];
  texture: Image;
  /** Brightness multiplier. */
  light: number;
}

const radians = (degrees: number) => (degrees * Math.PI) / 180;

export function rotationX(degrees: number): Matrix {
  const c = Math.cos(radians(degrees));
  const s = Math.sin(radians(degrees));
  return [[1, 0, 0], [0, c, -s], [0, s, c]];
}

export function rotationY(degrees: number): Matrix {
  const c = Math.cos(radians(degrees));
  const s = Math.sin(radians(degrees));
  return [[c, 0, s], [0, 1, 0], [-s, 0, c]];
}

export function rotationZ(degrees: number): Matrix {
  const c = Math.cos(radians(degrees));
  const s = Math.sin(radians(degrees));
  return [[c, -s, 0], [s, c, 0], [0, 0, 1]];
}

export const dot = (a: Vector, b: Vector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const add = (a: Vector, b: Vector): Vector => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const subtract = (a: Vector, b: Vector): Vector => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const transform = (m: Matrix, p: Vector): Vector => [dot(m[0], p), dot(m[1], p), dot(m[2], p)];

export function normalize(p: Vector): Vector {
  const length = Math.hypot(...p);
  return [p[0] / length, p[1] / length, p[2] / length];
}

export function normalOf(quad: Pick<Quad, "vertices">): Vector {
  const [a, b, , d] = quad.vertices;
  const p = subtract(b.position, a.position);
  const q = subtract(d.position, a.position);
  return normalize([p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]]);
}
