import { type Camera, eyeOf, project, viewProjection } from "./camera";
import { CLAYS, FINISHES, GLAZES } from "./catalog";
import { FLOATS, type Mesh, potMesh, turned } from "./mesh";
import type { Painter } from "./paint";
import type { Shape } from "./shape";
import { POT_FRAG, ROOM_FRAG, ROOM_VERT, SURFACE_VERT, WHEEL_FRAG } from "./shaders";

export interface Scene {
  shape: Shape;
  /** Bump to have the pot's mesh rebuilt. */
  shapeVersion: number;
  painter: Painter;
  clay: number;
  finish: number;
  spin: number;
  camera: Camera;
  dry: number;
  glazed: number;
  heat: number;
  tone: number;
  kiln: number;
  night: number;
  mess: number;
  finger: number;
  touch: number;
  cursorV: number;
  time: number;
}

type Uniforms = Record<string, WebGLUniformLocation | null>;
interface Program {
  p: WebGLProgram;
  u: Uniforms;
}
interface Buffers {
  v: WebGLBuffer;
  i: WebGLBuffer;
  n: number;
}

export type Upload = (gl: WebGLRenderingContext, canvas: HTMLCanvasElement) => void;

const browserUpload: Upload = (gl, canvas) => {
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
};

const HEX = GLAZES.map((g) => [1, 3, 5].map((i) => Number.parseInt(g.hex.slice(i, i + 2), 16) / 255));

export class Renderer {
  private readonly pot: Program;
  private readonly wheel: Program;
  private readonly room: Program;
  private readonly quad: WebGLBuffer;
  private readonly potBuf: Buffers;
  private readonly parts: { b: Buffers; kind: number }[];
  private readonly texPaint: WebGLTexture;
  private readonly texMetal: WebGLTexture;
  private meshKey: unknown = null;
  private meshVersion = -1;
  private paintKey: Painter | null = null;
  private paintVersion = -1;

  constructor(
    private readonly gl: WebGLRenderingContext,
    private readonly upload: Upload = browserUpload,
  ) {
    this.pot = this.program(SURFACE_VERT, POT_FRAG);
    this.wheel = this.program(SURFACE_VERT, WHEEL_FRAG);
    this.room = this.program(ROOM_VERT, ROOM_FRAG);
    this.quad = gl.createBuffer() as WebGLBuffer;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    this.potBuf = this.buffers();
    const head = turned([[0, 0], [1.5, 0], [1.54, -0.03], [1.54, -0.12], [1.48, -0.15], [0.3, -0.15]]);
    const pan = turned([
      [0.3, -0.52], [1.9, -0.52], [2.02, -0.42], [2.06, -0.12], [2.11, -0.09], [2.16, -0.12], [2.12, -0.5], [2.0, -0.66], [0.6, -0.66],
    ]);
    const stand = turned([[0.6, -0.66], [1.5, -0.66], [1.55, -0.7], [1.55, -0.95], [1.5, -1]]);
    this.parts = [head, pan, stand].map((m, kind) => {
      const b = this.buffers();
      this.fill(b, m);
      return { b, kind };
    });
    this.texPaint = this.texture();
    this.texMetal = this.texture();
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
  }

  private program(vs: string, fs: string): Program {
    const gl = this.gl;
    const p = gl.createProgram() as WebGLProgram;
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
      const s = gl.createShader(type) as WebGLShader;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) {
        throw new Error(`Shader: ${gl.getShaderInfoLog(s)}`);
      }
      gl.attachShader(p, s);
    }
    gl.bindAttribLocation(p, 0, "aPos");
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) {
      throw new Error(`Program: ${gl.getProgramInfoLog(p)}`);
    }
    const u: Uniforms = {};
    const n = (gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) as number) ?? 0;
    for (let i = 0; i < n; i++) {
      const info = gl.getActiveUniform(p, i);
      if (info) u[info.name] = gl.getUniformLocation(p, info.name);
    }
    return { p, u };
  }

  private buffers(): Buffers {
    const gl = this.gl;
    return { v: gl.createBuffer() as WebGLBuffer, i: gl.createBuffer() as WebGLBuffer, n: 0 };
  }

  private fill(b: Buffers, m: Mesh): void {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, b.v);
    gl.bufferData(gl.ARRAY_BUFFER, m.data, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b.i);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.index, gl.DYNAMIC_DRAW);
    b.n = m.index.length;
  }

  private texture(): WebGLTexture {
    const gl = this.gl;
    const t = gl.createTexture() as WebGLTexture;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    return t;
  }

  private drawBuffers(pr: Program, b: Buffers): void {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, b.v);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b.i);
    let offset = 0;
    for (const [name, size] of [["aPos", 3], ["aNormal", 3], ["aUv", 2], ["aPart", 1]] as const) {
      const loc = gl.getAttribLocation(pr.p, name);
      if (loc >= 0) {
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, size, gl.FLOAT, false, FLOATS * 4, offset);
      }
      offset += size * 4;
    }
    gl.drawElements(gl.TRIANGLES, b.n, gl.UNSIGNED_SHORT, 0);
  }

  private common(pr: Program, s: Scene, vp: Float32Array): void {
    const gl = this.gl;
    const e = eyeOf(s.camera);
    gl.useProgram(pr.p);
    gl.uniformMatrix4fv(pr.u.uViewProj ?? null, false, vp);
    gl.uniform3f(pr.u.uEye ?? null, e.x, e.y, e.z);
    gl.uniform1f(pr.u.uNight ?? null, s.night);
    gl.uniform1f(pr.u.uKiln ?? null, s.kiln);
    gl.uniform1f(pr.u.uTime ?? null, s.time);
    gl.uniform1f(pr.u.uSpin ?? null, s.spin);
  }

  draw(s: Scene, width: number, height: number): void {
    const gl = this.gl;
    if (gl.isContextLost()) return;
    if (this.meshKey !== s.shape || this.meshVersion !== s.shapeVersion) {
      this.fill(this.potBuf, potMesh(s.shape));
      this.meshKey = s.shape;
      this.meshVersion = s.shapeVersion;
    }
    if (this.paintKey !== s.painter || this.paintVersion !== s.painter.version) {
      gl.bindTexture(gl.TEXTURE_2D, this.texPaint);
      this.upload(gl, s.painter.color);
      gl.bindTexture(gl.TEXTURE_2D, this.texMetal);
      this.upload(gl, s.painter.metal);
      this.paintKey = s.painter;
      this.paintVersion = s.painter.version;
    }

    gl.viewport(0, 0, width, height);
    gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT);
    const vp = viewProjection(s.camera);

    // room
    gl.disable(gl.DEPTH_TEST);
    this.common(this.room, s, vp);
    gl.uniform1f(this.room.u.uAspect ?? null, width / height);
    gl.uniform1f(this.room.u.uTable ?? null, project(vp, { x: 0, y: -1, z: -3.4 }).y);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    const xy = gl.getAttribLocation(this.room.p, "aXy");
    for (let i = 0; i < 4; i++) if (i !== xy) gl.disableVertexAttribArray(i);
    gl.enableVertexAttribArray(xy);
    gl.vertexAttribPointer(xy, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.DEPTH_TEST);

    // wheel
    const clay = CLAYS[s.clay] ?? CLAYS[0]!;
    this.common(this.wheel, s, vp);
    const w = this.wheel.u;
    gl.uniform1f(w.uPotR ?? null, s.shape.r[0]!);
    gl.uniform1f(w.uPotH ?? null, s.shape.h);
    gl.uniform1f(w.uMess ?? null, s.mess);
    gl.uniform3f(w.uWet ?? null, ...clay.wet);
    for (const part of this.parts) {
      gl.uniform1f(w.uKind ?? null, part.kind);
      this.drawBuffers(this.wheel, part.b);
    }

    // pot
    this.common(this.pot, s, vp);
    const u = this.pot.u;
    const fin = FINISHES[s.finish] ?? FINISHES[0]!;
    gl.uniform3f(u.uWet ?? null, ...clay.wet);
    gl.uniform3f(u.uFired ?? null, ...clay.fired);
    gl.uniform1f(u.uSpeckle ?? null, clay.speckle);
    gl.uniform1f(u.uDry ?? null, s.dry);
    gl.uniform1f(u.uGloss ?? null, fin.gloss);
    gl.uniform1f(u.uCrackle ?? null, fin.crackle);
    gl.uniform1f(u.uGlazed ?? null, s.glazed);
    gl.uniform1f(u.uHeat ?? null, s.heat);
    gl.uniform1f(u.uTone ?? null, s.tone);
    gl.uniform1f(u.uHeight ?? null, s.shape.h);
    gl.uniform1f(u.uFinger ?? null, s.finger);
    gl.uniform1f(u.uTouch ?? null, s.touch);
    gl.uniform1f(u.uCursorV ?? null, s.cursorV);
    const solid = (id: number, c: string, m: string) => {
      const h = HEX[id];
      gl.uniform4f(u[c] ?? null, h?.[0] ?? 0, h?.[1] ?? 0, h?.[2] ?? 0, h ? 1 : 0);
      gl.uniform1f(u[m] ?? null, GLAZES[id]?.metal ? 1 : 0);
    };
    solid(s.painter.handle, "uHandle", "uHandleMetal");
    solid(s.painter.inside, "uInside", "uInsideMetal");
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.texMetal);
    gl.uniform1i(u.uMetal ?? null, 1);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.texPaint);
    gl.uniform1i(u.uPaint ?? null, 0);
    this.drawBuffers(this.pot, this.potBuf);
  }
}
