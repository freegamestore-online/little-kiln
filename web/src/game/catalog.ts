// Everything a potter can pick from: clays, glazes, stamps, pattern bands and finishes.
// Saved pots point at these lists by position, so only ever add to the end.

export interface Glaze {
  name: string;
  hex: string;
  metal?: boolean;
  price: number;
}

export const GLAZES: Glaze[] = [
  { name: "Snow", hex: "#f6f1e6", price: 0 },
  { name: "Ink", hex: "#23262d", price: 0 },
  { name: "Sea blue", hex: "#1d6f9f", price: 0 },
  { name: "Sky", hex: "#86c0de", price: 0 },
  { name: "Leaf", hex: "#4a8a48", price: 0 },
  { name: "Sage", hex: "#a5bd95", price: 0 },
  { name: "Sun", hex: "#f1b732", price: 0 },
  { name: "Tangerine", hex: "#e8762c", price: 0 },
  { name: "Brick", hex: "#bb3629", price: 0 },
  { name: "Blush", hex: "#f0aea6", price: 0 },
  { name: "Plum", hex: "#70386a", price: 0 },
  { name: "Cocoa", hex: "#6b452e", price: 0 },
  { name: "Cobalt", hex: "#1a3fb0", price: 30 },
  { name: "Teal", hex: "#0f827c", price: 30 },
  { name: "Mint", hex: "#a5e0c6", price: 30 },
  { name: "Lilac", hex: "#b89fe0", price: 30 },
  { name: "Rose", hex: "#db557e", price: 30 },
  { name: "Lemon", hex: "#f8e573", price: 30 },
  { name: "Celadon", hex: "#8bb9a2", price: 40 },
  { name: "Oxblood", hex: "#6d121f", price: 40 },
  { name: "Midnight", hex: "#141f4d", price: 40 },
  { name: "Copper", hex: "#c9764a", metal: true, price: 80 },
  { name: "Silver", hex: "#c9ccd2", metal: true, price: 100 },
  { name: "Gold", hex: "#dba63a", metal: true, price: 120 },
];

export type Rgb = [number, number, number];

export interface Clay {
  name: string;
  wet: Rgb;
  fired: Rgb;
  speckle: number;
  swatch: string;
  price: number;
}

export const CLAYS: Clay[] = [
  { name: "Terracotta", wet: [0.46, 0.27, 0.19], fired: [0.76, 0.42, 0.27], speckle: 0.12, swatch: "#c26b45", price: 0 },
  { name: "Stoneware", wet: [0.44, 0.39, 0.33], fired: [0.74, 0.66, 0.55], speckle: 0.3, swatch: "#bda88c", price: 0 },
  { name: "Porcelain", wet: [0.66, 0.64, 0.6], fired: [0.93, 0.91, 0.87], speckle: 0, swatch: "#ede8de", price: 0 },
  { name: "Speckled", wet: [0.55, 0.49, 0.41], fired: [0.87, 0.8, 0.69], speckle: 1, swatch: "#d9c7a8", price: 60 },
  { name: "Basalt", wet: [0.17, 0.165, 0.165], fired: [0.25, 0.24, 0.24], speckle: 0.2, swatch: "#403d3d", price: 60 },
];

export interface Finish {
  name: string;
  gloss: number;
  crackle: number;
  price: number;
}

export const FINISHES: Finish[] = [
  { name: "Satin", gloss: 0.5, crackle: 0, price: 0 },
  { name: "Gloss", gloss: 1, crackle: 0, price: 0 },
  { name: "Matte", gloss: 0.08, crackle: 0, price: 0 },
  { name: "Crackle", gloss: 0.85, crackle: 1, price: 80 },
];

type Ctx = CanvasRenderingContext2D;

export interface Motif {
  name: string;
  price: number;
  /** Draws in a unit box centred on 0,0 (stamps) or from 0..aspect by -0.5..0.5 (bands). */
  draw: (c: Ctx) => void;
}

export interface Band extends Motif {
  aspect: number;
}

const TAU = Math.PI * 2;

function dot(c: Ctx, x: number, y: number, r: number, ry = r, rot = 0): void {
  c.beginPath();
  c.ellipse(x, y, r, ry, rot, 0, TAU);
  c.fill();
}

function poly(c: Ctx, pts: number[]): void {
  c.beginPath();
  c.moveTo(pts[0]!, pts[1]!);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i]!, pts[i + 1]!);
  c.closePath();
  c.fill();
}

function line(c: Ctx, w: number, pts: number[]): void {
  c.lineWidth = w;
  c.lineCap = "round";
  c.lineJoin = "round";
  c.beginPath();
  c.moveTo(pts[0]!, pts[1]!);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i]!, pts[i + 1]!);
  c.stroke();
}

function star(c: Ctx, x: number, y: number, n: number, R: number, r: number): void {
  const pts: number[] = [];
  for (let i = 0; i < n * 2; i++) {
    const a = (i / (n * 2)) * TAU - Math.PI / 2;
    const q = i % 2 ? r : R;
    pts.push(x + Math.cos(a) * q, y + Math.sin(a) * q);
  }
  poly(c, pts);
}

function leaf(c: Ctx, x: number, y: number, len: number, wide: number, rot: number): void {
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  c.beginPath();
  c.moveTo(0, 0);
  c.quadraticCurveTo(len * 0.5, -wide, len, 0);
  c.quadraticCurveTo(len * 0.5, wide, 0, 0);
  c.fill();
  c.restore();
}

export const STAMPS: Motif[] = [
  { name: "Dot", price: 0, draw: (c) => dot(c, 0, 0, 0.42) },
  {
    name: "Heart",
    price: 0,
    draw: (c) => {
      c.beginPath();
      c.moveTo(0, 0.45);
      c.bezierCurveTo(-0.75, -0.05, -0.42, -0.6, 0, -0.22);
      c.bezierCurveTo(0.42, -0.6, 0.75, -0.05, 0, 0.45);
      c.fill();
    },
  },
  { name: "Star", price: 0, draw: (c) => star(c, 0, 0.03, 5, 0.5, 0.21) },
  {
    name: "Daisy",
    price: 0,
    draw: (c) => {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU;
        dot(c, Math.cos(a) * 0.31, Math.sin(a) * 0.31, 0.19, 0.085, a);
      }
      dot(c, 0, 0, 0.09);
    },
  },
  {
    name: "Fern",
    price: 0,
    draw: (c) => {
      line(c, 0.035, [0, 0.5, 0.02, 0, 0, -0.42]);
      for (let i = 0; i < 6; i++) {
        const y = 0.3 - i * 0.13;
        const l = 0.36 - Math.abs(i - 1.5) * 0.05;
        leaf(c, 0, y, l, 0.09, -0.6);
        leaf(c, 0, y, l, 0.09, Math.PI + 0.6);
      }
      leaf(c, 0, -0.36, 0.16, 0.06, -Math.PI / 2);
    },
  },
  {
    name: "Fish",
    price: 0,
    draw: (c) => {
      c.beginPath();
      c.moveTo(-0.46, 0);
      c.quadraticCurveTo(-0.1, -0.36, 0.24, -0.02);
      c.lineTo(0.48, -0.22);
      c.quadraticCurveTo(0.4, 0, 0.48, 0.22);
      c.lineTo(0.24, 0.02);
      c.quadraticCurveTo(-0.1, 0.36, -0.46, 0);
      c.moveTo(-0.22, -0.045);
      c.arc(-0.26, -0.045, 0.04, 0, TAU);
      c.fill("evenodd");
    },
  },
  {
    name: "Bird",
    price: 20,
    draw: (c) => {
      c.beginPath();
      c.moveTo(-0.48, -0.12);
      c.lineTo(-0.34, -0.18);
      c.quadraticCurveTo(-0.24, -0.34, -0.08, -0.2);
      c.quadraticCurveTo(0.02, -0.08, 0.2, -0.02);
      c.lineTo(0.5, -0.12);
      c.lineTo(0.4, 0.06);
      c.quadraticCurveTo(0.2, 0.32, -0.08, 0.26);
      c.quadraticCurveTo(-0.34, 0.18, -0.33, -0.08);
      c.closePath();
      c.moveTo(-0.19, -0.16);
      c.arc(-0.22, -0.16, 0.03, 0, TAU);
      c.fill("evenodd");
      line(c, 0.03, [-0.08, 0.24, -0.1, 0.42]);
      line(c, 0.03, [0.04, 0.24, 0.04, 0.42]);
    },
  },
  {
    name: "Sun",
    price: 20,
    draw: (c) => {
      dot(c, 0, 0, 0.21);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU;
        const r = i % 2 ? 0.42 : 0.49;
        line(c, 0.05, [Math.cos(a) * 0.29, Math.sin(a) * 0.29, Math.cos(a) * r, Math.sin(a) * r]);
      }
    },
  },
  {
    name: "Moon",
    price: 20,
    draw: (c) => {
      c.beginPath();
      c.arc(0, 0, 0.44, -0.9, 0.9, true);
      c.arc(0.2, 0, 0.35, 0.99, -0.99, false);
      c.fill();
    },
  },
  {
    name: "Paw",
    price: 20,
    draw: (c) => {
      dot(c, 0, 0.17, 0.25, 0.2);
      dot(c, -0.35, -0.02, 0.1, 0.13, -0.4);
      dot(c, -0.13, -0.24, 0.1, 0.14, -0.1);
      dot(c, 0.13, -0.24, 0.1, 0.14, 0.1);
      dot(c, 0.35, -0.02, 0.1, 0.13, 0.4);
    },
  },
  {
    name: "Cat",
    price: 25,
    draw: (c) => {
      c.beginPath();
      c.moveTo(-0.38, -0.44);
      c.lineTo(-0.16, -0.27);
      c.quadraticCurveTo(0, -0.32, 0.16, -0.27);
      c.lineTo(0.38, -0.44);
      c.quadraticCurveTo(0.46, -0.1, 0.4, 0.1);
      c.quadraticCurveTo(0.26, 0.42, 0, 0.42);
      c.quadraticCurveTo(-0.26, 0.42, -0.4, 0.1);
      c.quadraticCurveTo(-0.46, -0.1, -0.38, -0.44);
      c.closePath();
      c.moveTo(-0.11, 0);
      c.ellipse(-0.17, 0, 0.06, 0.08, 0, 0, TAU);
      c.moveTo(0.23, 0);
      c.ellipse(0.17, 0, 0.06, 0.08, 0, 0, TAU);
      c.moveTo(-0.06, 0.17);
      c.lineTo(0.06, 0.17);
      c.lineTo(0, 0.24);
      c.closePath();
      c.fill("evenodd");
    },
  },
  {
    name: "Snowflake",
    price: 25,
    draw: (c) => {
      for (let i = 0; i < 6; i++) {
        c.save();
        c.rotate((i / 6) * TAU);
        line(c, 0.05, [0, 0, 0, -0.46]);
        line(c, 0.045, [-0.12, -0.42, 0, -0.29, 0.12, -0.42]);
        line(c, 0.045, [-0.09, -0.24, 0, -0.15, 0.09, -0.24]);
        c.restore();
      }
    },
  },
];

function edges(c: Ctx, a: number, y = 0.46, w = 0.06): void {
  c.fillRect(-0.02, -y - w / 2, a + 0.04, w);
  c.fillRect(-0.02, y - w / 2, a + 0.04, w);
}

export const BANDS: Band[] = [
  {
    name: "Lines",
    price: 0,
    aspect: 1,
    draw: (c) => {
      c.fillRect(-0.02, -0.5, 1.04, 0.14);
      c.fillRect(-0.02, -0.17, 1.04, 0.34);
      c.fillRect(-0.02, 0.36, 1.04, 0.14);
    },
  },
  {
    name: "Waves",
    price: 0,
    aspect: 1.4,
    draw: (c) => {
      for (const y of [-0.26, 0.2]) {
        c.lineWidth = 0.15;
        c.lineCap = "butt";
        c.beginPath();
        for (let i = -1; i <= 25; i++) {
          const x = (i / 24) * 1.4;
          c.lineTo(x, y + Math.sin((i / 24) * TAU) * 0.17);
        }
        c.stroke();
      }
    },
  },
  {
    name: "Zigzag",
    price: 0,
    aspect: 0.9,
    draw: (c) => {
      line(c, 0.17, [-0.225, 0, 0, 0.32, 0.45, -0.32, 0.9, 0.32, 1.125, 0]);
    },
  },
  {
    name: "Beads",
    price: 0,
    aspect: 0.8,
    draw: (c) => {
      dot(c, 0.4, 0, 0.26);
      edges(c, 0.8, 0.44, 0.08);
    },
  },
  {
    name: "Peaks",
    price: 0,
    aspect: 0.7,
    draw: (c) => {
      poly(c, [0, 0.42, 0.35, -0.42, 0.7, 0.42]);
      c.fillRect(-0.02, 0.4, 0.74, 0.1);
    },
  },
  {
    name: "Checks",
    price: 0,
    aspect: 0.6667,
    draw: (c) => {
      for (let y = 0; y < 3; y++) c.fillRect((y % 2) * 0.33333, -0.5 + y / 3, 0.336, 0.336);
    },
  },
  {
    name: "Garland",
    price: 25,
    aspect: 1.1,
    draw: (c) => {
      c.lineWidth = 0.06;
      c.beginPath();
      for (let i = -1; i <= 25; i++) c.lineTo((i / 24) * 1.1, Math.sin((i / 24) * TAU) * 0.12);
      c.stroke();
      leaf(c, 0.14, 0.08, 0.42, 0.17, -1.05);
      leaf(c, 0.42, 0.08, 0.4, 0.16, 0.95);
      leaf(c, 0.69, -0.08, 0.42, 0.17, 1.05);
      leaf(c, 0.97, -0.08, 0.4, 0.16, -0.95);
    },
  },
  {
    name: "Key",
    price: 25,
    aspect: 1,
    draw: (c) => {
      c.lineCap = "butt";
      c.lineJoin = "miter";
      c.lineWidth = 0.11;
      c.beginPath();
      const p = [-0.02, 0.4, 0.86, 0.4, 0.86, -0.4, 0.14, -0.4, 0.14, 0.14, 0.6, 0.14, 0.6, -0.14, 0.36, -0.14];
      c.moveTo(p[0]!, p[1]!);
      for (let i = 2; i < p.length; i += 2) c.lineTo(p[i]!, p[i + 1]!);
      c.stroke();
      c.fillRect(0.84, 0.345, 0.18, 0.11);
    },
  },
  {
    name: "Scales",
    price: 25,
    aspect: 0.8,
    draw: (c) => {
      c.lineWidth = 0.075;
      c.lineCap = "butt";
      for (const [x, y] of [[0.4, -0.42], [0, -0.08], [0.8, -0.08], [0.4, 0.26]] as const) {
        for (const r of [0.36, 0.18]) {
          c.beginPath();
          c.arc(x, y, r, 0, Math.PI);
          if (y + r < 0.52) c.stroke();
        }
      }
    },
  },
  {
    name: "Diamonds",
    price: 25,
    aspect: 0.8,
    draw: (c) => {
      c.beginPath();
      for (const q of [1, 0.55]) {
        c.moveTo(0.4 - 0.4 * q, 0);
        c.lineTo(0.4, -0.4 * q);
        c.lineTo(0.4 + 0.4 * q, 0);
        c.lineTo(0.4, 0.4 * q);
        c.closePath();
      }
      c.fill("evenodd");
      dot(c, 0.4, 0, 0.07);
      edges(c, 0.8, 0.47, 0.06);
    },
  },
  {
    name: "Rope",
    price: 25,
    aspect: 0.5,
    draw: (c) => {
      c.beginPath();
      c.moveTo(0.02, 0.3);
      c.bezierCurveTo(0.02, 0.02, 0.28, 0.1, 0.36, -0.3);
      c.bezierCurveTo(0.52, -0.3, 0.55, -0.2, 0.5, -0.1);
      c.bezierCurveTo(0.42, 0.14, 0.24, 0.1, 0.2, 0.3);
      c.closePath();
      c.fill();
      edges(c, 0.5, 0.45, 0.07);
    },
  },
  {
    name: "Starry",
    price: 25,
    aspect: 1.2,
    draw: (c) => {
      star(c, 0.36, -0.02, 5, 0.34, 0.14);
      star(c, 0.94, -0.16, 4, 0.2, 0.06);
      dot(c, 0.8, 0.26, 0.055);
      dot(c, 1.08, 0.2, 0.04);
      dot(c, 0.68, -0.32, 0.04);
    },
  },
];
