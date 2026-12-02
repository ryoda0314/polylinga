import * as THREE from "three";
import type { Phase, Program as ProgramId } from "@/lib/sekai/words";

// The look of the world: a small town on an island, in the warm pastels of ことのあめ's icon (its blue, sky, violet,
// pink and peach) with its paper and ink. Materials are soft and matte, lit by a sun that moves with the time of day.

export const C = {
  ink: 0x172033,
  ink2: 0x3b4558,
  paper: 0xfcfbf8,
  white: 0xfbf9f4,
  cream: 0xf4ecdf,
  grass: 0x9dcb7c,
  grassLight: 0xb2d692,
  grassDark: 0x7fb162,
  earth: 0xc79a6b,
  earthDark: 0x9b7350,
  rock: 0xb9b2a6,
  road: 0x6f798c,
  roadLine: 0xf3efe6,
  curb: 0xd9d3c7,
  oak: 0xd9ae7f,
  oakDark: 0xb58756,
  walnut: 0x93684a,
  wallHome: 0xf5ece0,
  wainscot: 0xe5d4bd,
  wallStore: 0xf7f8fa,
  blue: 0x0470fd,
  sky: 0x4ea7fd,
  violet: 0xa792fa,
  pink: 0xe79dfa,
  peach: 0xfec9a8,
  mint: 0x9fd8b4,
  sofa: 0x8eacd8,
  quilt: 0xc9dbfb,
  curtain: 0xd8cdfb,
  leaf: 0x6eae67,
  leafDark: 0x579a55,
  trunk: 0x93694b,
  terracotta: 0xd5895f,
  metal: 0x5b6577,
  gymWall: 0xe4ecf6,
  gymRoof: 0x6f8fbf,
  cafeWall: 0xf7e5cf,
  cafeRoof: 0xcf8559,
  water: 0x7fbde8,
};

/** The light, sky and lamps at each time of day. */
export type Look = {
  /** The sky straight up, at the horizon, and below it (seen past the island's rim). */
  top: number;
  horizon: number;
  bottom: number;
  /** The sun (the moon at night): its colour, strength and where it is (toward it, from the island). */
  sun: number;
  sunI: number;
  sunDir: [number, number, number];
  hemiSky: number;
  hemiGround: number;
  hemi: number;
  env: number;
  /** Windows of the buildings across the street, by day. */
  glass: number;
  /** Lamps and lit windows, 0 (off) to 1. */
  lamps: number;
  bloom: number;
  cloud: number;
};

export const LOOK: Record<Phase, Look> = {
  morning: {
    top: 0x9fc4ec,
    horizon: 0xfddcc4,
    bottom: 0xf3cdb8,
    sun: 0xffcf9c,
    sunI: 2.5,
    sunDir: [0.82, 0.3, 0.42],
    hemiSky: 0xfff0e2,
    hemiGround: 0xb8a487,
    hemi: 0.85,
    env: 0.32,
    glass: 0xbcd3ea,
    lamps: 0,
    bloom: 0.12,
    cloud: 0xfff1e8,
  },
  noon: {
    top: 0x5ea5ee,
    horizon: 0xd2e9fc,
    bottom: 0xc9e0f5,
    sun: 0xfffaf0,
    sunI: 2.9,
    sunDir: [0.25, 0.88, 0.4],
    hemiSky: 0xf2f8ff,
    hemiGround: 0xc4b89e,
    hemi: 0.95,
    env: 0.35,
    glass: 0xa9cdee,
    lamps: 0,
    bloom: 0.1,
    cloud: 0xffffff,
  },
  evening: {
    top: 0x7d84c4,
    horizon: 0xf8b07c,
    bottom: 0xe59a86,
    sun: 0xff9655,
    sunI: 2.3,
    sunDir: [-0.86, 0.2, 0.46],
    hemiSky: 0xffd2b4,
    hemiGround: 0x8f7462,
    hemi: 0.75,
    env: 0.28,
    glass: 0xd8a08a,
    lamps: 0.6,
    bloom: 0.35,
    cloud: 0xffcfb4,
  },
  night: {
    top: 0x0b1130,
    horizon: 0x26365f,
    bottom: 0x161d3c,
    sun: 0xc9d6ff,
    sunI: 0.6,
    sunDir: [-0.35, 0.72, 0.6],
    hemiSky: 0x4d62a0,
    hemiGround: 0x151a2c,
    hemi: 0.55,
    env: 0.12,
    glass: 0x2a3a66,
    lamps: 1,
    bloom: 0.55,
    cloud: 0x5a6797,
  },
};

const cache = new Map<string, THREE.MeshStandardMaterial>();
/** A matte material, shared. */
export function mat(color: number, roughness = 0.82, metalness = 0, flat = false): THREE.MeshStandardMaterial {
  const key = `${color}|${roughness}|${metalness}|${flat}`;
  let m = cache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness, metalness, flatShading: flat });
    cache.set(key, m);
  }
  return m;
}

/** A material of its own (it changes with the time of day, or glows). */
export function own(params: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ roughness: 0.82, ...params });
}

/** A seeded random, so the town comes out the same every time. */
export function random(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const hex = (n: number) => `#${n.toString(16).padStart(6, "0")}`;
function shade(n: number, k: number): string {
  const c = new THREE.Color(n);
  c.offsetHSL(0, 0, k);
  return `#${c.getHexString()}`;
}

function canvasTexture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, repeat?: [number, number]): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext("2d")!;
  draw(c);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  return t;
}

/** Oak boards, a few shades each, with their seams. */
export function planks(repeat: [number, number]) {
  const rnd = random(7);
  return canvasTexture(
    512,
    512,
    (c) => {
      const rows = 8;
      const h = 512 / rows;
      for (let r = 0; r < rows; r++) {
        let x = -rnd() * 300;
        while (x < 512) {
          const len = 180 + rnd() * 220;
          c.fillStyle = shade(C.oak, (rnd() - 0.5) * 0.07);
          c.fillRect(x, r * h, len, h);
          c.strokeStyle = "rgba(120, 80, 45, 0.10)";
          c.lineWidth = 1;
          for (let g = 0; g < 4; g++) {
            const y = r * h + 6 + rnd() * (h - 12);
            c.beginPath();
            c.moveTo(x, y);
            c.bezierCurveTo(x + len * 0.3, y + 2, x + len * 0.6, y - 2, x + len, y + 1);
            c.stroke();
          }
          c.fillStyle = "rgba(110, 72, 40, 0.35)";
          c.fillRect(x, r * h, 2, h);
          x += len;
        }
        c.fillStyle = "rgba(110, 72, 40, 0.30)";
        c.fillRect(0, r * h, 512, 2);
      }
    },
    repeat,
  );
}

/** A shop's floor: pale tiles with grout. */
export function tiles(repeat: [number, number]) {
  return canvasTexture(
    256,
    256,
    (c) => {
      for (let i = 0; i < 2; i++)
        for (let j = 0; j < 2; j++) {
          c.fillStyle = (i + j) % 2 ? "#eef2f6" : "#f8fafc";
          c.fillRect(i * 128, j * 128, 128, 128);
        }
      c.strokeStyle = "#d9e0e8";
      c.lineWidth = 3;
      for (let k = 0; k <= 256; k += 128) {
        c.beginPath();
        c.moveTo(k, 0);
        c.lineTo(k, 256);
        c.moveTo(0, k);
        c.lineTo(256, k);
        c.stroke();
      }
    },
    repeat,
  );
}

/** Square paving for the sidewalks. */
export function paving(repeat: [number, number]) {
  const rnd = random(11);
  return canvasTexture(
    256,
    256,
    (c) => {
      const n = 4;
      const s = 256 / n;
      for (let i = 0; i < n; i++)
        for (let j = 0; j < n; j++) {
          c.fillStyle = shade(0xe8e1d3, (rnd() - 0.5) * 0.05);
          c.fillRect(i * s, j * s, s, s);
        }
      c.strokeStyle = "#cfc6b5";
      c.lineWidth = 3;
      for (let k = 0; k <= 256; k += s) {
        c.beginPath();
        c.moveTo(k, 0);
        c.lineTo(k, 256);
        c.moveTo(0, k);
        c.lineTo(256, k);
        c.stroke();
      }
    },
    repeat,
  );
}

/** A striped rug in the learner's tint. */
export function rug(tint: string) {
  return canvasTexture(256, 256, (c) => {
    c.fillStyle = "#fbf7ef";
    c.fillRect(0, 0, 256, 256);
    c.fillStyle = tint;
    for (let y = 28; y < 228; y += 40) c.fillRect(20, y, 216, 18);
    c.strokeStyle = tint;
    c.lineWidth = 8;
    c.strokeRect(10, 10, 236, 236);
  });
}

/** An awning's stripes. */
export function stripes(a: number, b: number) {
  return canvasTexture(256, 64, (c) => {
    for (let i = 0; i < 8; i++) {
      c.fillStyle = hex(i % 2 ? b : a);
      c.fillRect(i * 32, 0, 32, 64);
    }
  });
}

/** A shutter's slats. */
export function slats() {
  return canvasTexture(64, 128, (c) => {
    c.fillStyle = "#c9d0da";
    c.fillRect(0, 0, 64, 128);
    c.fillStyle = "#aeb7c4";
    for (let y = 0; y < 128; y += 12) c.fillRect(0, y, 64, 3);
  });
}

/** A painting for the wall: hills under a sun. */
export function painting() {
  return canvasTexture(256, 160, (c) => {
    c.fillStyle = "#dcefff";
    c.fillRect(0, 0, 256, 160);
    c.fillStyle = hex(C.peach);
    c.beginPath();
    c.arc(190, 52, 26, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "#9fcb7c";
    c.beginPath();
    c.moveTo(0, 120);
    c.quadraticCurveTo(70, 60, 140, 112);
    c.quadraticCurveTo(200, 80, 256, 104);
    c.lineTo(256, 160);
    c.lineTo(0, 160);
    c.fill();
    c.fillStyle = "#7fb162";
    c.beginPath();
    c.moveTo(0, 140);
    c.quadraticCurveTo(110, 100, 256, 138);
    c.lineTo(256, 160);
    c.lineTo(0, 160);
    c.fill();
  });
}

type Draw = (c: CanvasRenderingContext2D, w: number, h: number) => void;

function picture(w: number, h: number, background: string, ink: string, draw: Draw) {
  return canvasTexture(w, h, (c) => {
    c.fillStyle = background;
    c.fillRect(0, 0, w, h);
    c.strokeStyle = ink;
    c.fillStyle = ink;
    c.lineWidth = Math.round(w / 34);
    c.lineCap = "round";
    c.lineJoin = "round";
    draw(c, w, h);
  });
}

const SIGNS: Record<"gym" | "cafeteria" | "park" | "store", Draw> = {
  gym: (c, w, h) => {
    const y = h / 2;
    c.beginPath();
    c.moveTo(w * 0.3, y);
    c.lineTo(w * 0.7, y);
    c.stroke();
    for (const x of [0.24, 0.32, 0.68, 0.76]) {
      const tall = x === 0.24 || x === 0.76 ? 0.2 : 0.3;
      c.fillRect(w * x - w * 0.026, y - h * tall, w * 0.052, h * tall * 2);
    }
  },
  cafeteria: (c, w, h) => {
    c.beginPath();
    c.moveTo(w * 0.28, h * 0.52);
    c.lineTo(w * 0.72, h * 0.52);
    c.arc(w * 0.5, h * 0.52, w * 0.22, 0, Math.PI);
    c.closePath();
    c.fill();
    c.beginPath();
    c.moveTo(w * 0.56, h * 0.44);
    c.lineTo(w * 0.8, h * 0.14);
    c.moveTo(w * 0.63, h * 0.46);
    c.lineTo(w * 0.86, h * 0.18);
    c.stroke();
    for (const x of [0.38, 0.47]) {
      c.beginPath();
      c.moveTo(w * x, h * 0.42);
      c.quadraticCurveTo(w * (x - 0.03), h * 0.32, w * x, h * 0.22);
      c.stroke();
    }
  },
  park: (c, w, h) => {
    c.beginPath();
    c.arc(w * 0.5, h * 0.38, h * 0.25, 0, Math.PI * 2);
    c.fill();
    c.beginPath();
    c.moveTo(w * 0.5, h * 0.6);
    c.lineTo(w * 0.5, h * 0.86);
    c.moveTo(w * 0.3, h * 0.86);
    c.lineTo(w * 0.7, h * 0.86);
    c.stroke();
  },
  store: (c, w, h) => {
    c.beginPath();
    c.moveTo(w * 0.28, h * 0.42);
    c.lineTo(w * 0.72, h * 0.42);
    c.lineTo(w * 0.65, h * 0.84);
    c.lineTo(w * 0.35, h * 0.84);
    c.closePath();
    c.fill();
    c.beginPath();
    c.moveTo(w * 0.37, h * 0.42);
    c.quadraticCurveTo(w * 0.5, h * 0.02, w * 0.63, h * 0.42);
    c.stroke();
  },
};

/** A sign: a picture of what the place is, never a word (words are for the learner to hear). */
export function sign(kind: keyof typeof SIGNS, background: number, ink = "#fcfbf8") {
  return picture(256, 128, hex(background), ink, SIGNS[kind]);
}

const PROGRAMS: Record<ProgramId, { bg: string; draw: Draw }> = {
  news: {
    bg: "#2c4f8a",
    draw: (c, w, h) => {
      c.fillStyle = "#9fd0ff";
      c.beginPath();
      c.arc(w * 0.74, h * 0.36, h * 0.18, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = "#fcfbf8";
      c.beginPath();
      c.arc(w * 0.38, h * 0.38, h * 0.12, 0, Math.PI * 2);
      c.fill();
      c.beginPath();
      c.moveTo(w * 0.25, h * 0.7);
      c.quadraticCurveTo(w * 0.38, h * 0.44, w * 0.51, h * 0.7);
      c.fill();
      c.fillStyle = "#e7b25a";
      c.fillRect(w * 0.12, h * 0.7, w * 0.76, h * 0.13);
    },
  },
  cooking: {
    bg: "#f1c27d",
    draw: (c, w, h) => {
      c.fillStyle = "#c2563f";
      c.fillRect(w * 0.32, h * 0.46, w * 0.36, h * 0.32);
      c.fillRect(w * 0.26, h * 0.42, w * 0.48, h * 0.07);
      c.strokeStyle = "#fcfbf8";
      for (const x of [0.42, 0.5, 0.58]) {
        c.beginPath();
        c.moveTo(w * x, h * 0.36);
        c.quadraticCurveTo(w * (x - 0.04), h * 0.26, w * x, h * 0.14);
        c.stroke();
      }
    },
  },
  drama: {
    bg: "#5b3f7a",
    draw: (c, w, h) => {
      c.fillStyle = "#fcfbf8";
      for (const x of [0.3, 0.7]) {
        c.beginPath();
        c.arc(w * x, h * 0.42, h * 0.12, 0, Math.PI * 2);
        c.fill();
        c.beginPath();
        c.moveTo(w * (x - 0.13), h * 0.9);
        c.quadraticCurveTo(w * x, h * 0.52, w * (x + 0.13), h * 0.9);
        c.fill();
      }
      c.fillStyle = "#f59ab5";
      const x = w * 0.5;
      const y = h * 0.32;
      const s = h * 0.075;
      c.beginPath();
      c.moveTo(x, y + s * 1.6);
      c.bezierCurveTo(x - s * 2, y, x - s, y - s * 1.4, x, y - s * 0.3);
      c.bezierCurveTo(x + s, y - s * 1.4, x + s * 2, y, x, y + s * 1.6);
      c.fill();
    },
  },
};

export function program(id: ProgramId) {
  const p = PROGRAMS[id];
  return picture(256, 144, p.bg, "#fcfbf8", p.draw);
}

export function clockFace() {
  return picture(128, 128, "#fcfbf8", "#172033", (c, w) => {
    c.lineWidth = 3;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const r0 = i % 3 === 0 ? 0.3 : 0.37;
      c.lineWidth = i % 3 === 0 ? 5 : 3;
      c.beginPath();
      c.moveTo(w / 2 + Math.sin(a) * w * r0, w / 2 - Math.cos(a) * w * r0);
      c.lineTo(w / 2 + Math.sin(a) * w * 0.44, w / 2 - Math.cos(a) * w * 0.44);
      c.stroke();
    }
  });
}

/** A soft round dot, for steam, sleep and fireflies. */
export function dot() {
  return canvasTexture(64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.5, "rgba(255,255,255,0.6)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
  });
}
