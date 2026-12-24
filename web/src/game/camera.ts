import type { Vec3 } from "./mesh";

/** A camera on a fixed arc in front of the wheel, looking slightly down. */
export interface Camera {
  dist: number;
  pitch: number;
  targetY: number;
  fov: number;
  aspect: number;
  /** Moves the picture up (+) or down (-) by a share of the view height. */
  shiftY: number;
}

export function eyeOf(c: Camera): Vec3 {
  return { x: 0, y: c.targetY + Math.sin(c.pitch) * c.dist, z: Math.cos(c.pitch) * c.dist };
}

/** Column-major view-projection matrix. */
export function viewProjection(c: Camera): Float32Array {
  const f = 1 / Math.tan(c.fov / 2);
  const near = 0.5;
  const far = 60;
  const cp = Math.cos(c.pitch);
  const sp = Math.sin(c.pitch);
  const e = eyeOf(c);
  // camera axes: right (1,0,0), up (0,cp,-sp), back (0,sp,cp)
  const ty = -(cp * e.y - sp * e.z);
  const tz = -(sp * e.y + cp * e.z);
  const a = (far + near) / (near - far);
  const b = (2 * far * near) / (near - far);
  const s = c.shiftY * 2;
  // rows of P*V
  const X = [f / c.aspect, 0, 0, 0];
  const Y = [0, f * cp - s * sp, -f * sp - s * cp, f * ty - s * tz];
  const Z = [0, a * sp, a * cp, a * tz + b];
  const W = [0, -sp, -cp, -tz];
  const m = new Float32Array(16);
  [X, Y, Z, W].forEach((row, r) => {
    row.forEach((v, col) => {
      m[col * 4 + r] = v;
    });
  });
  return m;
}

/** Ray through normalised screen coordinates (-1..1, y up). */
export function rayAt(c: Camera, nx: number, ny: number): { o: Vec3; d: Vec3 } {
  const k = Math.tan(c.fov / 2);
  const cx = nx * c.aspect * k;
  const cy = (ny - c.shiftY * 2) * k;
  const cp = Math.cos(c.pitch);
  const sp = Math.sin(c.pitch);
  return { o: eyeOf(c), d: { x: cx, y: cp * cy - sp, z: -sp * cy - cp } };
}

export function project(m: Float32Array, p: Vec3): { x: number; y: number } {
  const w = m[3]! * p.x + m[7]! * p.y + m[11]! * p.z + m[15]!;
  return {
    x: (m[0]! * p.x + m[4]! * p.y + m[8]! * p.z + m[12]!) / w,
    y: (m[1]! * p.x + m[5]! * p.y + m[9]! * p.z + m[13]!) / w,
  };
}

/** Distance needed for a box (half-width, height) to fit the view with a margin. */
export function fitDistance(fov: number, aspect: number, halfW: number, height: number): number {
  const k = Math.tan(fov / 2);
  return Math.max(halfW / (k * aspect), height / 2 / k) + halfW * 0.6;
}
