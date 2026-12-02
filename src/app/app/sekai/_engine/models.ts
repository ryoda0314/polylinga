import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { Color, Food } from "@/lib/sekai/words";
import * as L from "./layout";
import { C, mat, own, painting, paving, planks, random, rug, sign, slats, stripes, tiles } from "./style";

// The town, its furniture, its things and the learner, built from soft shapes (rounded boxes, smooth round things).
// Static parts are merged into a few meshes by the world; what moves or can be tapped stays on its own.

type Mat = THREE.Material;

/** A rounded box, its corners as round as its size allows. */
export function rbox(w: number, h: number, d: number, r = 0.05, seg = 3): THREE.BufferGeometry {
  const rr = Math.max(0.001, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001));
  return new RoundedBoxGeometry(w, h, d, seg, rr);
}

export function put<T extends THREE.Object3D>(o: T, x: number, y: number, z: number, parent?: THREE.Object3D): T {
  o.position.set(x, y, z);
  parent?.add(o);
  return o;
}

function mesh(g: THREE.BufferGeometry, m: Mat | Mat[], x = 0, y = 0, z = 0, parent?: THREE.Object3D): THREE.Mesh {
  return put(new THREE.Mesh(g, m), x, y, z, parent);
}

/** A rounded box standing on a footprint, from `y0` up `h`. */
export function slab(r: L.Rect, y0: number, h: number, m: Mat, radius = 0.04, parent?: THREE.Object3D): THREE.Mesh {
  return mesh(rbox(r.x1 - r.x0, h, r.z1 - r.z0, radius), m, (r.x0 + r.x1) / 2, y0 + h / 2, (r.z0 + r.z1) / 2, parent);
}

/** A flat area on the ground (it takes shadows, it casts none). */
function plane(r: L.Rect, y: number, m: Mat, parent?: THREE.Object3D): THREE.Mesh {
  const p = mesh(new THREE.PlaneGeometry(r.x1 - r.x0, r.z1 - r.z0), m, (r.x0 + r.x1) / 2, y, (r.z0 + r.z1) / 2, parent);
  p.rotation.x = -Math.PI / 2;
  p.userData.flat = true;
  return p;
}

// ---------------------------------------------------------------------------
// The island, the street and what grows
// ---------------------------------------------------------------------------

export function island(): THREE.Group {
  const g = new THREE.Group();
  const r = L.ISLAND;
  const w = r.x1 - r.x0;
  const d = r.z1 - r.z0;
  const cx = (r.x0 + r.x1) / 2;
  const cz = (r.z0 + r.z1) / 2;
  mesh(rbox(w, 0.5, d, 0.25, 4), mat(C.grass, 0.95), cx, -0.25, cz, g);
  mesh(rbox(w - 0.5, 2.2, d - 0.5, 0.4, 4), mat(C.earth, 0.95), cx, -1.45, cz, g);
  mesh(rbox(w - 1.6, 1.4, d - 1.6, 0.5, 4), mat(C.earthDark, 0.95), cx, -2.9, cz, g);
  // Stones on the island's sides.
  const rnd = random(3);
  for (let i = 0; i < 26; i++) {
    const side = i % 2 === 0;
    const x = r.x0 + 1 + rnd() * (w - 2);
    const s = 0.25 + rnd() * 0.45;
    const stone = mesh(new THREE.DodecahedronGeometry(s, 0), mat(C.rock, 0.95, 0, true), x, -1.0 - rnd() * 1.6, side ? r.z1 - 0.2 : r.z0 + 0.2, g);
    stone.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
  }
  return g;
}

/** A round tree: a trunk and clustered crowns (faceted, as if cut from paper). */
/** A plant in a pot. */
export function pottedPlant(): THREE.Group {
  const g = new THREE.Group();
  mesh(new THREE.CylinderGeometry(0.26, 0.2, 0.46, 18), mat(C.terracotta, 0.85), 0, 0.29, 0, g);
  mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.04, 18), mat(0x6b4a33, 1), 0, 0.5, 0, g);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const leaf = mesh(new THREE.SphereGeometry(0.16, 10, 8), mat(i % 2 ? C.leaf : C.leafDark, 0.85, 0, true), Math.cos(a) * 0.18, 0.78 + (i % 3) * 0.14, Math.sin(a) * 0.18, g);
    leaf.scale.set(0.6, 1.5, 0.35);
    leaf.rotation.set(Math.sin(a) * 0.5, -a, Math.cos(a) * 0.5);
  }
  return g;
}

/** What each tree grows from, so the same tree can be grown again (as the shape pointed at for its name). */
export const treeSeed = { town: (i: number) => 30 + i, park: (t: { x: number; z: number }) => Math.floor(t.x * 13 - t.z) };

export function tree(scale = 1, seed = 1): THREE.Group {
  const g = new THREE.Group();
  const rnd = random(seed);
  const trunk = mesh(new THREE.CylinderGeometry(0.1 * scale, 0.16 * scale, 1.3 * scale, 8), mat(C.trunk, 0.9), 0, 0.65 * scale, 0, g);
  trunk.castShadow = true;
  const crown = new THREE.Group();
  crown.position.y = 1.55 * scale;
  g.add(crown);
  const greens = [C.leaf, C.leafDark, 0x7dbb6f];
  for (let i = 0; i < 4; i++) {
    const s = (0.55 + rnd() * 0.3) * scale;
    const blob = mesh(new THREE.IcosahedronGeometry(s, 1), mat(greens[i % 3], 0.9, 0, true), (rnd() - 0.5) * 0.7 * scale, (rnd() - 0.2) * 0.6 * scale, (rnd() - 0.5) * 0.7 * scale, crown);
    blob.rotation.set(rnd() * 3, rnd() * 3, 0);
  }
  g.userData.crown = crown;
  return g;
}

function bush(scale: number, seed: number): THREE.Group {
  const g = new THREE.Group();
  const rnd = random(seed);
  for (let i = 0; i < 3; i++) {
    const s = (0.28 + rnd() * 0.18) * scale;
    mesh(new THREE.IcosahedronGeometry(s, 1), mat(i % 2 ? C.leaf : 0x86c276, 0.9, 0, true), (i - 1) * 0.3 * scale, s * 0.75, (rnd() - 0.5) * 0.2, g);
  }
  return g;
}

function flowers(seed: number, count: number, area: L.Rect, parent: THREE.Object3D) {
  const rnd = random(seed);
  const colors = [C.pink, C.violet, 0xffd36e, 0xffffff, C.peach];
  for (let i = 0; i < count; i++) {
    const x = area.x0 + rnd() * (area.x1 - area.x0);
    const z = area.z0 + rnd() * (area.z1 - area.z0);
    mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.22, 4), mat(C.leafDark), x, 0.11, z, parent);
    mesh(new THREE.IcosahedronGeometry(0.06, 0), mat(colors[i % colors.length], 0.7, 0, true), x, 0.24, z, parent);
  }
}

export type StreetLamp = { x: number; z: number };
export const STREET_LAMPS: StreetLamp[] = [-9.5, -3.2, 3.2, 9.6, 16.2, 22.6, 28.6].map((x) => ({ x, z: 4.75 }));

/** The street: sidewalks, the road with its line and a crossing, lamps, and green on the far side. */
export function street(lampGlow: Mat): THREE.Group {
  const g = new THREE.Group();
  const pave = own({ map: paving([(L.SIDEWALK.x1 - L.SIDEWALK.x0) / 2.2, (L.SIDEWALK.z1 - L.SIDEWALK.z0) / 2.2]), roughness: 0.9 });
  const paveSouth = own({ map: paving([(L.SIDEWALK_SOUTH.x1 - L.SIDEWALK_SOUTH.x0) / 2.2, (L.SIDEWALK_SOUTH.z1 - L.SIDEWALK_SOUTH.z0) / 2.2]), roughness: 0.9 });
  slab(L.SIDEWALK, 0, 0.06, mat(C.curb, 0.9), 0.02, g);
  plane(L.SIDEWALK, 0.061, pave, g);
  slab(L.SIDEWALK_SOUTH, 0, 0.06, mat(C.curb, 0.9), 0.02, g);
  plane(L.SIDEWALK_SOUTH, 0.061, paveSouth, g);
  plane(L.ROAD, 0.012, mat(C.road, 0.95), g);
  // Curbs.
  for (const z of [L.ROAD.z0, L.ROAD.z1]) slab({ x0: L.ROAD.x0, x1: L.ROAD.x1, z0: z - 0.07, z1: z + 0.07 }, 0, 0.09, mat(0xe6e1d6, 0.9), 0.03, g);
  // The line down the middle, and a crossing in front of home.
  const line = mat(C.roadLine, 0.8);
  for (let x = L.ROAD.x0 + 0.6; x < L.ROAD.x1 - 1; x += 2.2) plane({ x0: x, x1: x + 1.1, z0: 2.66, z1: 2.74 }, 0.016, line, g);
  for (let z = L.ROAD.z0 + 0.25; z < L.ROAD.z1 - 0.2; z += 0.55) plane({ x0: 5.4, x1: 7.2, z0: z, z1: z + 0.3 }, 0.017, line, g);
  // Lamps along the far sidewalk.
  for (const l of STREET_LAMPS) {
    mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.6, 10), mat(C.metal, 0.5, 0.4), l.x, 1.36, l.z, g);
    mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.08, 14), mat(C.metal, 0.5, 0.4), l.x, 0.1, l.z, g);
    mesh(rbox(0.5, 0.06, 0.12, 0.03), mat(C.metal, 0.5, 0.4), l.x, 2.6, l.z - 0.2, g);
    const head = mesh(new THREE.SphereGeometry(0.17, 16, 12), lampGlow, l.x, 2.52, l.z - 0.4, g);
    head.userData.glow = true;
  }
  // Green beyond the far sidewalk: bushes and flowers, low so nothing hides the street.
  const rnd = random(21);
  for (let x = L.ISLAND.x0 + 1.2; x < L.ISLAND.x1 - 1; x += 2.4 + rnd() * 1.4) {
    const b = bush(0.8 + rnd() * 0.5, Math.floor(x * 10));
    put(b, x, 0, 6.4 + rnd() * 1.4, g);
  }
  flowers(5, 70, { x0: L.ISLAND.x0 + 0.6, x1: L.ISLAND.x1 - 0.6, z0: 5.7, z1: 8.1 }, g);
  // Trees behind the town (far enough back that no crown reaches through a back wall) and at its ends.
  L.TREES.forEach((t, i) => put(tree(t.s, treeSeed.town(i)), t.x, 0, t.z, g));
  // A bench on the far sidewalk, by the park.
  const b = L.BENCHES[0];
  put(bench(), b.x, 0.06, b.z, g).rotation.y = b.turn;
  return g;
}

export function bench(): THREE.Group {
  const g = new THREE.Group();
  const wood = mat(C.oak, 0.75);
  mesh(rbox(1.4, 0.08, 0.4, 0.03), wood, 0, 0.45, 0, g);
  mesh(rbox(1.4, 0.32, 0.07, 0.03), wood, 0, 0.7, 0.18, g);
  for (const x of [-0.6, 0.6]) mesh(rbox(0.08, 0.45, 0.36, 0.02), mat(C.metal, 0.5, 0.4), x, 0.225, 0, g);
  return g;
}

// ---------------------------------------------------------------------------
// Rooms: walls with their windows and door, a ceiling, a roof
// ---------------------------------------------------------------------------

type Side = "back" | "front" | "west" | "east";

/** A box's six faces, the one facing into the room in its own colour. */
function wallFaces(side: Side, inner: Mat, outer: Mat): Mat[] {
  // BoxGeometry's faces: +x, -x, +y, -y, +z, -z.
  const f = [outer, outer, outer, outer, outer, outer];
  f[{ back: 4, front: 5, west: 0, east: 1 }[side]] = inner;
  return f;
}

/** One wall with its openings, piece by piece: full height between them, below and above each. */
function wallRun(room: L.Rect, side: Side, openings: L.Opening[], faces: Mat[], g: THREE.Object3D, out: THREE.Mesh[]) {
  const H = L.WALL_H;
  const t = L.WALL_T;
  const alongX = side === "back" || side === "front";
  const fixed = side === "back" ? room.z0 : side === "front" ? room.z1 : side === "west" ? room.x0 : room.x1;
  const [start, end] = alongX ? [room.x0 - t / 2, room.x1 + t / 2] : [room.z0 + t / 2, room.z1 - t / 2];
  const piece = (a0: number, a1: number, y0: number, y1: number) => {
    if (a1 - a0 < 0.005 || y1 - y0 < 0.005) return;
    const geo = alongX ? new THREE.BoxGeometry(a1 - a0, y1 - y0, t) : new THREE.BoxGeometry(t, y1 - y0, a1 - a0);
    const m = alongX
      ? mesh(geo, faces, (a0 + a1) / 2, (y0 + y1) / 2, fixed, g)
      : mesh(geo, faces, fixed, (y0 + y1) / 2, (a0 + a1) / 2, g);
    out.push(m);
  };
  let cur = start;
  for (const o of [...openings].sort((a, b) => a.a0 - b.a0)) {
    piece(cur, o.a0, 0, H);
    piece(o.a0, o.a1, 0, o.y0);
    piece(o.a0, o.a1, o.y1, H);
    cur = o.a1;
  }
  piece(cur, end, 0, H);
}

/** A window in a wall: its frame through the wall, a cross, a sill inside, and the glass. */
function windowIn(room: L.Rect, side: Side, o: L.Opening, glass: Mat, curtains: Mat | null, g: THREE.Object3D) {
  const t = L.WALL_T + 0.04;
  const alongX = side === "back" || side === "front";
  const fixed = side === "back" ? room.z0 : side === "front" ? room.z1 : side === "west" ? room.x0 : room.x1;
  const inward = side === "back" || side === "west" ? 1 : -1;
  const frame = mat(C.white, 0.55);
  const w = o.a1 - o.a0;
  const h = o.y1 - o.y0;
  const ca = (o.a0 + o.a1) / 2;
  const cy = (o.y0 + o.y1) / 2;
  const at = (a: number, y: number, n: number) => (alongX ? [a, y, fixed + n] : [fixed + n, y, a]) as [number, number, number];
  const bar = (len: number, thick: number, a: number, y: number, vertical: boolean, depth = t) => {
    const geo = alongX
      ? new THREE.BoxGeometry(vertical ? thick : len, vertical ? len : thick, depth)
      : new THREE.BoxGeometry(depth, vertical ? len : thick, vertical ? thick : len);
    mesh(geo, frame, ...at(a, y, 0), g);
  };
  bar(w + 0.14, 0.07, ca, o.y0 - 0.035, false);
  bar(w + 0.14, 0.07, ca, o.y1 + 0.035, false);
  bar(h, 0.07, o.a0 - 0.035, cy, true);
  bar(h, 0.07, o.a1 + 0.035, cy, true);
  if (w < 2.2) {
    bar(h, 0.04, ca, cy, true, 0.06);
    bar(w, 0.04, ca, cy, false, 0.06);
  } else {
    for (let k = 1; k < 3; k++) bar(h, 0.05, o.a0 + (w * k) / 3, cy, true, 0.06);
  }
  // A sill on the inside.
  if (o.y0 > 0.3) {
    const sill = alongX ? new THREE.BoxGeometry(w + 0.24, 0.05, 0.22) : new THREE.BoxGeometry(0.22, 0.05, w + 0.24);
    mesh(sill, frame, ...at(ca, o.y0 - 0.01, inward * 0.12), g);
  }
  const pane = mesh(new THREE.PlaneGeometry(w, h), glass, ...at(ca, cy, 0), g);
  if (!alongX) pane.rotation.y = Math.PI / 2;
  pane.userData.flat = true;
  pane.userData.glass = true;
  if (curtains) {
    for (const s of [-1, 1]) {
      const geo = alongX ? rbox(0.3, h + 0.35, 0.06, 0.03) : rbox(0.06, h + 0.35, 0.3, 0.03);
      mesh(geo, curtains, ...at(ca + s * (w / 2 + 0.12), cy - 0.05, inward * 0.16), g);
    }
    const val = alongX ? rbox(w + 0.75, 0.16, 0.08, 0.04) : rbox(0.08, 0.16, w + 0.75, 0.04);
    mesh(val, curtains, ...at(ca, o.y1 + 0.17, inward * 0.16), g);
  }
}

/** A darker band low on the inside of the walls, and the rail on it, as in an old flat (not under low openings). */
function band(room: L.Rect, side: Side, openings: L.Opening[], top: number, color: number, rail: number, g: THREE.Object3D) {
  const t = L.WALL_T;
  const alongX = side === "back" || side === "front";
  const fixed = side === "back" ? room.z0 + t / 2 : side === "front" ? room.z1 - t / 2 : side === "west" ? room.x0 + t / 2 : room.x1 - t / 2;
  const inward = side === "back" || side === "west" ? 1 : -1;
  const [start, end] = alongX ? [room.x0 + t / 2, room.x1 - t / 2] : [room.z0 + t / 2, room.z1 - t / 2];
  const low = openings.filter((o) => o.y0 < top).sort((a, b) => a.a0 - b.a0);
  const piece = (a0: number, a1: number) => {
    if (a1 - a0 < 0.02) return;
    const d = 0.02;
    const geo = alongX ? new THREE.BoxGeometry(a1 - a0, top, d) : new THREE.BoxGeometry(d, top, a1 - a0);
    const n = fixed + inward * d / 2;
    if (alongX) mesh(geo, mat(color, 0.9), (a0 + a1) / 2, top / 2, n, g);
    else mesh(geo, mat(color, 0.9), n, top / 2, (a0 + a1) / 2, g);
    const rg = alongX ? new THREE.BoxGeometry(a1 - a0, 0.05, 0.04) : new THREE.BoxGeometry(0.04, 0.05, a1 - a0);
    if (alongX) mesh(rg, mat(rail, 0.6), (a0 + a1) / 2, top, fixed + inward * 0.02, g);
    else mesh(rg, mat(rail, 0.6), fixed + inward * 0.02, top, (a0 + a1) / 2, g);
  };
  let cur = start;
  for (const o of low) {
    piece(cur, o.a0);
    cur = Math.max(cur, o.a1);
  }
  piece(cur, end);
}

type ShellLook = { inner: number; outer: number; band: number; rail: number; ceiling: number; curtains: boolean };

/** A room's shell: four walls with their openings, windows, a band inside, a ceiling. Returns the walls (they block a view). */
function shell(room: L.Rect, openings: L.Openings, look: ShellLook, glass: Mat, g: THREE.Object3D): THREE.Mesh[] {
  const walls: THREE.Mesh[] = [];
  const inner = mat(look.inner, 0.92);
  const outer = mat(look.outer, 0.9);
  const curtains = look.curtains ? mat(C.curtain, 0.95) : null;
  for (const side of ["back", "front", "west", "east"] as const) {
    wallRun(room, side, openings[side], wallFaces(side, inner, outer), g, walls);
    for (const o of openings[side]) if (o.glass) windowIn(room, side, o, glass, curtains, g);
    band(room, side, openings[side], 0.85, look.band, look.rail, g);
  }
  // The door's frame.
  for (const o of openings.front.filter((x) => !x.glass)) {
    const frame = mat(C.white, 0.55);
    for (const a of [o.a0 - 0.04, o.a1 + 0.04]) mesh(new THREE.BoxGeometry(0.08, o.y1, L.WALL_T + 0.05), frame, a, o.y1 / 2, room.z1, g);
    mesh(new THREE.BoxGeometry(o.a1 - o.a0 + 0.16, 0.08, L.WALL_T + 0.05), frame, (o.a0 + o.a1) / 2, o.y1 + 0.04, room.z1, g);
  }
  // The ceiling, and the skirting where the walls meet the floor.
  const ceiling = mesh(
    new THREE.PlaneGeometry(room.x1 - room.x0, room.z1 - room.z0),
    own({ color: look.ceiling, roughness: 0.95, emissive: new THREE.Color(look.ceiling), emissiveIntensity: 0.32 }),
    (room.x0 + room.x1) / 2,
    L.WALL_H - 0.002,
    (room.z0 + room.z1) / 2,
    g,
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.userData.flat = true;
  return walls;
}

/** Home's roof: two slopes and a ridge, with the gables in the wall's colour. */
function gableRoof(room: L.Rect, color: number, gable: number, g: THREE.Object3D) {
  const over = 0.4;
  const rise = 1.45;
  const half = (room.z1 - room.z0) / 2 + over;
  const len = Math.hypot(half, rise);
  const angle = Math.atan2(rise, half);
  const cz = (room.z0 + room.z1) / 2;
  const cx = (room.x0 + room.x1) / 2;
  const w = room.x1 - room.x0 + over * 2;
  const tiles = mat(color, 0.8);
  for (const s of [-1, 1]) {
    const slope = mesh(rbox(w, 0.14, len, 0.04), tiles, cx, L.WALL_H + rise / 2, cz + (s * half) / 2, g);
    slope.rotation.x = s * angle;
    // Rows of tiles.
    for (let k = 1; k < 6; k++) {
      const f = k / 6;
      const row = mesh(rbox(w + 0.02, 0.04, 0.05, 0.015), mat(color, 0.8), cx, L.WALL_H + rise * (1 - f) + 0.09, cz + s * half * f, g);
      row.rotation.x = s * angle;
    }
  }
  mesh(rbox(w + 0.04, 0.12, 0.22, 0.05), mat(color, 0.75), cx, L.WALL_H + rise + 0.05, cz, g);
  const shape = new THREE.Shape();
  shape.moveTo(-(half - over), 0);
  shape.lineTo(half - over, 0);
  shape.lineTo(0, rise);
  shape.closePath();
  for (const x of [room.x0, room.x1]) {
    const tri = mesh(new THREE.ExtrudeGeometry(shape, { depth: L.WALL_T, bevelEnabled: false }), mat(gable, 0.9), x - L.WALL_T / 2, L.WALL_H, cz, g);
    tri.rotation.y = Math.PI / 2;
  }
  // A round window up in the west gable.
  const win = mesh(new THREE.CircleGeometry(0.28, 24), mat(0xffffff, 0.5), room.x0 - L.WALL_T / 2 - 0.01, L.WALL_H + 0.55, cz, g);
  win.rotation.y = -Math.PI / 2;
}

export type Home = { group: THREE.Group; walls: THREE.Mesh[]; shade: THREE.MeshStandardMaterial; light: THREE.MeshStandardMaterial };

export function home(glass: Mat, tint: string): Home {
  const g = new THREE.Group();
  const r = L.HOME;
  // The floor, a little above the grass.
  slab({ x0: r.x0 - 0.12, x1: r.x1 + 0.12, z0: r.z0 - 0.12, z1: r.z1 + 0.12 }, 0, 0.06, mat(0xd9c9b4, 0.85), 0.02, g);
  const floor = own({ map: planks([(r.x1 - r.x0) / 2.4, (r.z1 - r.z0) / 2.4]), roughness: 0.7 });
  plane(r, 0.062, floor, g);
  const walls = shell(r, L.HOME_OPENINGS, { inner: C.wallHome, outer: 0xf8e2d0, band: C.wainscot, rail: 0xfffaf1, ceiling: 0xfbf8f2, curtains: true }, glass, g);
  gableRoof(r, 0xd27f62, 0xf8e2d0, g);
  // A light in the ceiling.
  const light = own({ color: 0xffffff, emissive: new THREE.Color(0xfff0d8), emissiveIntensity: 0.3, roughness: 0.6 });
  const lamp = mesh(new THREE.CylinderGeometry(0.38, 0.42, 0.08, 32), light, 6.6, L.WALL_H - 0.05, -3.6, g);
  lamp.userData.glow = true;
  // A painting over the television.
  mesh(rbox(1.0, 0.64, 0.05, 0.02), mat(C.walnut, 0.7), 6.7, 2.12, r.z0 + 0.12, g);
  const art = mesh(new THREE.PlaneGeometry(0.86, 0.5), own({ map: painting(), roughness: 0.9 }), 6.7, 2.12, r.z0 + 0.15, g);
  art.userData.flat = true;
  // The rug in the learner's tint.
  plane(L.RUG, 0.066, own({ map: rug(tint), roughness: 1 }), g);
  // A bookshelf against the west wall.
  const sh = L.SHELF_HOME;
  slab(sh, 0.06, 1.25, mat(C.oak, 0.75), 0.03, g);
  const rnd = random(9);
  const books = [C.sky, C.violet, C.peach, C.pink, 0x9fd8b4, 0xf3d27a, C.blue];
  for (const y of [0.3, 0.72, 1.12]) {
    slab({ x0: sh.x0 + 0.02, x1: sh.x1 + 0.01, z0: sh.z0 + 0.05, z1: sh.z1 - 0.05 }, y - 0.06, 0.025, mat(C.oakDark, 0.75), 0.01, g);
    let z = sh.z0 + 0.12;
    while (z < sh.z1 - 0.15) {
      const t = 0.07 + rnd() * 0.07;
      const h = 0.22 + rnd() * 0.12;
      mesh(rbox(0.26, h, t, 0.015), mat(books[Math.floor(rnd() * books.length)], 0.8), sh.x0 + 0.22, y + h / 2 - 0.035, z + t / 2, g);
      z += t + 0.012;
    }
  }
  put(pottedPlant(), L.PLANT.x, 0, L.PLANT.z, g);
  // A floor lamp whose shade lights up in the evening.
  const lp = L.LAMP;
  mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.05, 20), mat(C.metal, 0.5, 0.4), lp.x, 0.09, lp.z, g);
  mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.45, 8), mat(C.metal, 0.5, 0.4), lp.x, 0.8, lp.z, g);
  const shade = own({ color: 0xfff1d8, roughness: 0.9, emissive: new THREE.Color(0xffc98a), emissiveIntensity: 0, side: THREE.DoubleSide });
  const sm = mesh(new THREE.CylinderGeometry(0.17, 0.28, 0.34, 22, 1, true), shade, lp.x, 1.62, lp.z, g);
  sm.userData.glow = true;
  // A mat inside the door.
  plane({ x0: L.HOME_DOOR.x0 + 0.1, x1: L.HOME_DOOR.x1 - 0.1, z0: -0.75, z1: -0.2 }, 0.068, mat(C.mint, 1), g);
  // Outside: a lamp by the door and a little mailbox.
  mesh(rbox(0.16, 0.22, 0.1, 0.03), mat(0x3b4558, 0.5, 0.2), L.HOME_DOOR.x1 + 0.35, 2.0, r.z1 + 0.12, g);
  mesh(rbox(0.3, 0.24, 0.2, 0.05), mat(C.peach, 0.6), L.HOME_DOOR.x0 - 0.5, 1.25, r.z1 + 0.16, g);
  return { group: g, walls, shade, light };
}

export type Store = { group: THREE.Group; walls: THREE.Mesh[]; doors: [THREE.Object3D, THREE.Object3D]; light: THREE.MeshStandardMaterial };

export function store(glass: Mat, glow: Mat, signGlow: Mat): Store {
  const g = new THREE.Group();
  const r = L.STORE;
  slab({ x0: r.x0 - 0.12, x1: r.x1 + 0.12, z0: r.z0 - 0.12, z1: r.z1 + 0.12 }, 0, 0.06, mat(0xc9d2dc, 0.8), 0.02, g);
  const floor = own({ map: tiles([(r.x1 - r.x0) / 1.2, (r.z1 - r.z0) / 1.2]), roughness: 0.55 });
  plane(r, 0.062, floor, g);
  const walls = shell(r, L.STORE_OPENINGS, { inner: C.wallStore, outer: 0xffffff, band: 0xe7eef7, rail: 0xffffff, ceiling: 0xf9fbfd, curtains: false }, glass, g);
  // The shop's colours along the walls inside, and its band outside under the roof.
  for (const [y, color] of [
    [2.12, C.sky],
    [1.97, C.mint],
  ] as const) {
    slab({ x0: r.x0 + 0.1, x1: r.x1 - 0.1, z0: r.z0 + 0.09, z1: r.z0 + 0.12 }, y, 0.14, mat(color, 0.7), 0.005, g);
  }
  slab({ x0: r.x0 - 0.15, x1: r.x1 + 0.15, z0: r.z1 + 0.02, z1: r.z1 + 0.14 }, 2.32, 0.38, mat(C.sky, 0.6), 0.03, g);
  slab({ x0: r.x0 - 0.15, x1: r.x1 + 0.15, z0: r.z1 + 0.02, z1: r.z1 + 0.15 }, 2.25, 0.08, mat(C.mint, 0.6), 0.02, g);
  // A flat roof with its edge.
  slab({ x0: r.x0 - 0.2, x1: r.x1 + 0.2, z0: r.z0 - 0.2, z1: r.z1 + 0.2 }, L.WALL_H, 0.18, mat(0xdfe5ee, 0.85), 0.04, g);
  for (const rr of [
    { x0: r.x0 - 0.2, x1: r.x1 + 0.2, z0: r.z0 - 0.2, z1: r.z0 - 0.05 },
    { x0: r.x0 - 0.2, x1: r.x1 + 0.2, z0: r.z1 + 0.05, z1: r.z1 + 0.2 },
    { x0: r.x0 - 0.2, x1: r.x0 - 0.05, z0: r.z0 - 0.2, z1: r.z1 + 0.2 },
    { x0: r.x1 + 0.05, x1: r.x1 + 0.2, z0: r.z0 - 0.2, z1: r.z1 + 0.2 },
  ])
    slab(rr, L.WALL_H + 0.18, 0.22, mat(0xffffff, 0.8), 0.03, g);
  // Lights in the ceiling: long panels.
  const light = own({ color: 0xffffff, emissive: new THREE.Color(0xf2f8ff), emissiveIntensity: 0.7, roughness: 0.5 });
  for (const z of [-5.2, -2.6]) {
    const panel = mesh(rbox(3.6, 0.05, 0.35, 0.02), light, 17.6, L.WALL_H - 0.03, z, g);
    panel.userData.glow = true;
  }
  // The drinks fridge: glowing inside, bottles in rows, glass in front.
  const f = L.FRIDGE;
  slab(f, 0.06, 2.1, mat(C.white, 0.5), 0.05, g);
  const back = mesh(new THREE.PlaneGeometry(f.x1 - f.x0 - 0.3, 1.7), glow, (f.x0 + f.x1) / 2, 1.12, f.z1 + 0.005, g);
  back.userData.flat = true;
  back.userData.glow = true;
  const bottle = [C.sky, 0xf2a541, 0x9fd8b4, C.pink, 0xffffff, C.violet];
  for (let row = 0; row < 3; row++) {
    slab({ x0: f.x0 + 0.15, x1: f.x1 - 0.15, z0: f.z1 - 0.02, z1: f.z1 + 0.18 }, 0.36 + row * 0.55, 0.03, mat(0xdfe7f0, 0.4), 0.01, g);
    for (let i = 0; i < 14; i++) {
      const x = f.x0 + 0.3 + i * 0.27;
      mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.3, 10), mat(bottle[(i + row) % bottle.length], 0.35), x, 0.54 + row * 0.55, f.z1 + 0.09, g);
    }
  }
  for (let i = 0; i <= 4; i++) {
    const x = f.x0 + 0.2 + i * ((f.x1 - f.x0 - 0.4) / 4);
    mesh(rbox(0.04, 1.8, 0.04, 0.01), mat(C.white, 0.4), x, 1.12, f.z1 + 0.24, g);
  }
  const pane = mesh(new THREE.PlaneGeometry(f.x1 - f.x0 - 0.4, 1.8), own({ color: 0xe8f4ff, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.16 }), (f.x0 + f.x1) / 2, 1.12, f.z1 + 0.25, g);
  pane.userData.flat = true;
  pane.userData.glass = true;
  // A sign at the front corner, facing the street.
  mesh(rbox(0.12, 2.3, 0.12, 0.03), mat(C.metal, 0.5, 0.4), r.x0 - 0.45, 1.2, 0.55, g);
  mesh(rbox(0.9, 0.9, 0.1, 0.06), mat(C.sky, 0.6), r.x0 - 0.45, 2.05, 0.65, g);
  const face = mesh(new THREE.PlaneGeometry(0.78, 0.39), signGlow, r.x0 - 0.45, 2.05, 0.706, g);
  face.userData.flat = true;
  face.userData.glow = true;
  // A plant by the counter.
  mesh(new THREE.CylinderGeometry(0.2, 0.16, 0.36, 16), mat(C.white, 0.6), 13.45, 0.24, -6.5, g);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const leaf = mesh(new THREE.SphereGeometry(0.14, 10, 8), mat(C.leaf, 0.85, 0, true), 13.45 + Math.cos(a) * 0.12, 0.62 + (i % 2) * 0.12, -6.5 + Math.sin(a) * 0.12, g);
    leaf.scale.set(0.6, 1.5, 0.4);
    leaf.rotation.set(Math.sin(a) * 0.5, -a, Math.cos(a) * 0.5);
  }
  plane({ x0: L.STORE_DOOR.x0 + 0.1, x1: L.STORE_DOOR.x1 - 0.1, z0: -0.75, z1: -0.2 }, 0.068, mat(0x9fb6d6, 1), g);
  // Sliding glass doors (they open as the learner comes near).
  const half = (L.STORE_DOOR.x1 - L.STORE_DOOR.x0) / 2;
  const door = (x: number) => {
    const d = new THREE.Group();
    mesh(rbox(half, 2.28, 0.06, 0.02), own({ color: 0xe8f4ff, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.22 }), 0, 1.14, 0, d).userData.glass = true;
    for (const s of [-1, 1]) mesh(new THREE.BoxGeometry(0.05, 2.28, 0.08), mat(0xc9d2dc, 0.4, 0.3), (s * half) / 2, 1.14, 0, d);
    mesh(new THREE.BoxGeometry(half, 0.06, 0.08), mat(0xc9d2dc, 0.4, 0.3), 0, 0.03, 0, d);
    mesh(new THREE.BoxGeometry(half, 0.06, 0.08), mat(0xc9d2dc, 0.4, 0.3), 0, 2.25, 0, d);
    return put(d, x, 0, r.z1);
  };
  const doors: [THREE.Object3D, THREE.Object3D] = [door(L.STORE_DOOR.x0 + half / 2), door(L.STORE_DOOR.x1 - half / 2)];
  for (const d of doors) d.userData.x = d.position.x;
  return { group: g, walls, doors, light };
}

/** A shop shelf, full of goods that are not this world's words (only the things on top are). */
export function shelf(r: L.Rect, h: number): THREE.Group {
  const g = new THREE.Group();
  slab(r, 0.06, h - 0.06, mat(C.white, 0.6), 0.04, g);
  const rnd = random(Math.floor(r.z0 * 100));
  const goods = [C.sky, C.violet, C.peach, C.pink, 0x9fd8b4, 0xf3d27a, 0xf2a541, 0xffffff];
  for (const side of [-1, 1]) {
    const z = side < 0 ? r.z0 - 0.005 : r.z1 + 0.005;
    for (const y of [0.25, 0.6]) {
      slab({ x0: r.x0 + 0.05, x1: r.x1 - 0.05, z0: z - (side < 0 ? 0.12 : 0), z1: z + (side > 0 ? 0.12 : 0) }, y - 0.04, 0.03, mat(0xdfe6ee, 0.5), 0.01, g);
      let x = r.x0 + 0.12;
      while (x < r.x1 - 0.2) {
        const w = 0.12 + rnd() * 0.12;
        const hh = 0.14 + rnd() * 0.14;
        mesh(rbox(w, hh, 0.14, 0.02), mat(goods[Math.floor(rnd() * goods.length)], 0.6), x + w / 2, y + hh / 2 - 0.01, z + side * 0.07, g);
        x += w + 0.03;
      }
    }
  }
  // Goods on top at the far end (the near end is where this world's things sit).
  let x = r.x1 - 0.2;
  for (let i = 0; i < 5; i++) {
    const w = 0.22;
    const hh = 0.18 + (i % 2) * 0.1;
    mesh(rbox(w, hh, 0.24, 0.03), mat(goods[(i * 3) % goods.length], 0.6), x - w / 2, h + hh / 2, (r.z0 + r.z1) / 2, g);
    x -= w + 0.08;
  }
  return g;
}

// ---------------------------------------------------------------------------
// Furniture that can be tapped (kept apart from the merged town)
// ---------------------------------------------------------------------------

export function bed(r: L.Rect, quilt: number): THREE.Group {
  const g = new THREE.Group();
  const wood = mat(C.oak, 0.7);
  slab(r, 0.06, 0.34, wood, 0.06, g);
  slab({ x0: r.x0 + 0.06, x1: r.x1 - 0.06, z0: r.z0 + 0.18, z1: r.z1 - 0.06 }, 0.38, 0.2, mat(C.white, 0.95), 0.08, g);
  slab({ x0: r.x0 + 0.02, x1: r.x1 - 0.02, z0: r.z0 + 1.05, z1: r.z1 - 0.02 }, 0.5, 0.14, mat(quilt, 0.95), 0.07, g);
  slab({ x0: r.x0 + 0.02, x1: r.x1 - 0.02, z0: r.z0 + 0.95, z1: r.z0 + 1.18 }, 0.52, 0.13, mat(0xffffff, 0.95), 0.06, g);
  slab({ x0: r.x0 + 0.28, x1: r.x1 - 0.28, z0: r.z0 + 0.25, z1: r.z0 + 0.8 }, 0.56, 0.16, mat(0xffffff, 0.95), 0.08, g);
  slab({ x0: r.x0, x1: r.x1, z0: r.z0, z1: r.z0 + 0.16 }, 0.06, 1.05, wood, 0.06, g);
  return g;
}

export function sofa(r: L.Rect): THREE.Group {
  const g = new THREE.Group();
  const cloth = mat(C.sofa, 0.95);
  const dark = mat(0x7b99c6, 0.95);
  slab(r, 0.06, 0.3, dark, 0.08, g);
  for (let i = 0; i < 2; i++) {
    const w = (r.x1 - r.x0 - 0.5) / 2;
    slab({ x0: r.x0 + 0.25 + i * w + 0.02, x1: r.x0 + 0.25 + (i + 1) * w - 0.02, z0: r.z0 + 0.04, z1: r.z1 - 0.3 }, 0.36, 0.14, cloth, 0.07, g);
  }
  slab({ x0: r.x0 + 0.05, x1: r.x1 - 0.05, z0: r.z1 - 0.32, z1: r.z1 }, 0.3, 0.62, cloth, 0.12, g);
  for (const x of [r.x0, r.x1 - 0.26]) slab({ x0: x, x1: x + 0.26, z0: r.z0, z1: r.z1 }, 0.06, 0.62, dark, 0.1, g);
  mesh(rbox(0.36, 0.34, 0.12, 0.06), mat(C.peach, 0.95), r.x0 + 0.55, 0.62, r.z1 - 0.4, g).rotation.z = 0.2;
  return g;
}

/** The television: a dark screen, and a picture that lights up once it is on. */
export function television(stand: L.Rect): { group: THREE.Group; screen: THREE.MeshStandardMaterial } {
  const g = new THREE.Group();
  slab(stand, 0.06, 0.5, mat(C.oak, 0.7), 0.05, g);
  for (const x of [stand.x0 + 0.55, stand.x1 - 0.55]) mesh(rbox(0.5, 0.3, 0.02, 0.02), mat(C.oakDark, 0.75), x, 0.31, stand.z1 + 0.005, g);
  const cx = (stand.x0 + stand.x1) / 2;
  const cz = (stand.z0 + stand.z1) / 2;
  mesh(rbox(0.5, 0.04, 0.24, 0.02), mat(C.ink2, 0.4, 0.3), cx, 0.58, cz, g);
  mesh(rbox(0.07, 0.18, 0.05, 0.02), mat(C.ink2, 0.4, 0.3), cx, 0.67, cz, g);
  mesh(rbox(1.75, 1.0, 0.08, 0.04), mat(C.ink, 0.35, 0.3), cx, 1.25, cz, g);
  const screen = own({ color: 0x0b1020, roughness: 0.25, metalness: 0.2, emissive: new THREE.Color(0xffffff), emissiveIntensity: 0 });
  const s = mesh(new THREE.PlaneGeometry(1.62, 0.88), screen, cx, 1.25, cz + 0.042, g);
  s.userData.flat = true;
  return { group: g, screen };
}

/** The clock on the wall, its hour hand turning as time goes by. */
export function wallClock(at: L.P3): { group: THREE.Group; hand: THREE.Object3D } {
  const g = new THREE.Group();
  const rim = mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.08, 32), mat(C.walnut, 0.6), at.x, at.y, at.z + 0.06, g);
  rim.rotation.x = Math.PI / 2;
  const face = mesh(new THREE.CircleGeometry(0.255, 32), own({ map: faceTexture(), roughness: 0.6 }), at.x, at.y, at.z + 0.101, g);
  face.userData.flat = true;
  const minute = mesh(rbox(0.02, 0.2, 0.01, 0.005), mat(C.ink, 0.5), at.x, at.y + 0.09, at.z + 0.11, g);
  minute.userData.flat = true;
  const hand = put(new THREE.Object3D(), at.x, at.y, at.z + 0.115, g);
  const hourHand = mesh(rbox(0.03, 0.14, 0.01, 0.005), mat(C.ink, 0.5), 0, 0.06, 0, hand);
  hourHand.userData.flat = true;
  mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.02, 10), mat(C.ink, 0.5), at.x, at.y, at.z + 0.12, g).rotation.x = Math.PI / 2;
  return { group: g, hand };
}

let clockTex: THREE.Texture | null = null;
function faceTexture() {
  if (!clockTex) {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const x = c.getContext("2d")!;
    x.fillStyle = "#fcfbf8";
    x.fillRect(0, 0, 128, 128);
    x.strokeStyle = "#172033";
    x.lineCap = "round";
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const r0 = i % 3 === 0 ? 0.3 : 0.37;
      x.lineWidth = i % 3 === 0 ? 6 : 3;
      x.beginPath();
      x.moveTo(64 + Math.sin(a) * 128 * r0, 64 - Math.cos(a) * 128 * r0);
      x.lineTo(64 + Math.sin(a) * 128 * 0.44, 64 - Math.cos(a) * 128 * 0.44);
      x.stroke();
    }
    clockTex = new THREE.CanvasTexture(c);
    clockTex.colorSpace = THREE.SRGBColorSpace;
  }
  return clockTex;
}

export function table(r: L.Rect, h: number): THREE.Group {
  const g = new THREE.Group();
  const wood = mat(C.oak, 0.65);
  slab(r, h - 0.08, 0.08, wood, 0.04, g);
  for (const [x, z] of [
    [r.x0 + 0.14, r.z0 + 0.14],
    [r.x1 - 0.14, r.z0 + 0.14],
    [r.x0 + 0.14, r.z1 - 0.14],
    [r.x1 - 0.14, r.z1 - 0.14],
  ]) {
    mesh(new THREE.CylinderGeometry(0.045, 0.035, h - 0.08, 10), mat(C.oakDark, 0.7), x, (h - 0.08) / 2 + 0.06, z, g);
  }
  // A runner down the middle.
  slab({ x0: r.x0 + 0.25, x1: r.x1 - 0.25, z0: (r.z0 + r.z1) / 2 - 0.22, z1: (r.z0 + r.z1) / 2 + 0.22 }, h, 0.006, mat(C.cream, 1), 0.002, g);
  return g;
}

export function chair(r: L.Rect, facing: 1 | -1): THREE.Group {
  const g = new THREE.Group();
  const wood = mat(C.oak, 0.7);
  slab(r, 0.44, 0.06, wood, 0.03, g);
  slab({ x0: r.x0 + 0.04, x1: r.x1 - 0.04, z0: r.z0 + 0.04, z1: r.z1 - 0.04 }, 0.5, 0.05, mat(C.peach, 0.95), 0.025, g);
  const bx = facing > 0 ? r.x0 : r.x1 - 0.06;
  slab({ x0: bx, x1: bx + 0.06, z0: r.z0, z1: r.z1 }, 0.5, 0.5, wood, 0.03, g);
  for (const [x, z] of [
    [r.x0 + 0.05, r.z0 + 0.05],
    [r.x1 - 0.05, r.z0 + 0.05],
    [r.x0 + 0.05, r.z1 - 0.05],
    [r.x1 - 0.05, r.z1 - 0.05],
  ]) {
    mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.4, 8), mat(C.oakDark, 0.7), x, 0.26, z, g);
  }
  return g;
}

/** The kitchen counter: cupboards below, a worktop, a little tiled wall behind. */
export function kitchen(r: L.Rect, h: number): THREE.Group {
  const g = new THREE.Group();
  slab(r, 0.06, h - 0.1, mat(0xf3f0ea, 0.7), 0.03, g);
  slab({ x0: r.x0 - 0.04, x1: r.x1 + 0.02, z0: r.z0 - 0.02, z1: r.z1 + 0.02 }, h - 0.05, 0.05, mat(C.oak, 0.5), 0.02, g);
  const doors = 3;
  const len = r.z1 - r.z0;
  for (let i = 0; i < doors; i++) {
    const z0 = r.z0 + (len / doors) * i + 0.05;
    const z1 = r.z0 + (len / doors) * (i + 1) - 0.05;
    slab({ x0: r.x0 - 0.015, x1: r.x0 + 0.01, z0, z1 }, 0.14, h - 0.32, mat(C.mint, 0.6), 0.015, g);
    slab({ x0: r.x0 - 0.04, x1: r.x0 - 0.01, z0: (z0 + z1) / 2 - 0.12, z1: (z0 + z1) / 2 + 0.12 }, h - 0.32, 0.03, mat(C.metal, 0.4, 0.5), 0.01, g);
  }
  return g;
}

export function counter(r: L.Rect, h: number, register: { x: number; z: number }): THREE.Group {
  const g = new THREE.Group();
  slab(r, 0.06, h - 0.1, mat(C.white, 0.5), 0.05, g);
  slab({ x0: r.x1 - 0.01, x1: r.x1 + 0.015, z0: r.z0 + 0.1, z1: r.z1 - 0.1 }, 0.4, 0.12, mat(C.sky, 0.6), 0.01, g);
  slab({ x0: r.x0 - 0.04, x1: r.x1 + 0.08, z0: r.z0 - 0.04, z1: r.z1 + 0.04 }, h - 0.05, 0.05, mat(0xdfe6ee, 0.4), 0.02, g);
  mesh(rbox(0.36, 0.14, 0.32, 0.04), mat(C.ink2, 0.5, 0.2), register.x, h + 0.07, register.z, g);
  const screen = mesh(rbox(0.3, 0.2, 0.04, 0.02), mat(C.ink, 0.3, 0.2), register.x, h + 0.25, register.z - 0.08, g);
  screen.rotation.x = -0.4;
  mesh(rbox(0.26, 0.15, 0.01, 0.01), own({ color: 0x7fd3ff, emissive: new THREE.Color(0x7fd3ff), emissiveIntensity: 0.6, roughness: 0.3 }), register.x, h + 0.26, register.z - 0.055, g).rotation.x = -0.4;
  return g;
}

/** A building across the sidewalk: walls, roof, windows lit at night, a striped awning, a sign, a door, a shutter. */
export function facade(r: L.Rect, h: number, doorX: number, kind: "gym" | "cafeteria", windows: Mat, signGlow: Mat) {
  const g = new THREE.Group();
  const gym = kind === "gym";
  const wall = gym ? C.gymWall : C.cafeWall;
  const roof = gym ? C.gymRoof : C.cafeRoof;
  const w = r.x1 - r.x0;
  const d = r.z1 - r.z0;
  const cx = (r.x0 + r.x1) / 2;
  const cz = (r.z0 + r.z1) / 2;
  mesh(rbox(w, h, d, 0.1), mat(wall, 0.9), cx, h / 2, cz, g);
  mesh(rbox(w + 0.06, 0.32, d + 0.06, 0.05), mat(gym ? 0xc7d3e4 : 0xe3cdb2, 0.9), cx, 0.16, cz, g);
  mesh(rbox(w + 0.36, 0.22, d + 0.36, 0.08), mat(roof, 0.8), cx, h + 0.11, cz, g);
  mesh(rbox(w - 0.6, 0.3, d - 0.6, 0.08), mat(roof, 0.8), cx, h + 0.32, cz, g);
  const front = r.z1;
  for (const x of [r.x0 + 0.9, r.x1 - 0.9]) {
    mesh(rbox(1.2, 1.05, 0.08, 0.03), mat(C.white, 0.6), x, 1.25, front + 0.03, g);
    const pane = mesh(new THREE.PlaneGeometry(1.04, 0.89), windows, x, 1.25, front + 0.072, g);
    pane.userData.flat = true;
    pane.userData.glow = true;
    mesh(rbox(1.2, 0.07, 0.2, 0.02), mat(C.white, 0.6), x, 0.69, front + 0.1, g);
  }
  // The door frame (its panel slides, so it is separate).
  mesh(rbox(1.2, 1.75, 0.1, 0.03), mat(C.white, 0.6), doorX, 0.9, front + 0.03, g);
  // The awning over the door.
  const awning = mesh(rbox(1.9, 0.06, 0.8, 0.02), own({ map: stripes(gym ? C.sky : 0xf29e5c, 0xfdfbf6), roughness: 0.95 }), doorX, 2.05, front + 0.38, g);
  awning.rotation.x = 0.32;
  for (const s of [-1, 1]) mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.5, 6), mat(C.metal, 0.5, 0.4), doorX + s * 0.88, 1.95, front + 0.62, g).rotation.x = 0.9;
  // The sign above.
  mesh(rbox(1.7, 0.62, 0.1, 0.05), mat(gym ? C.blue : 0xd8733f, 0.6), cx, h - 0.42, front + 0.04, g);
  const face = mesh(new THREE.PlaneGeometry(1.5, 0.5), signGlow, cx, h - 0.42, front + 0.095, g);
  face.userData.flat = true;
  face.userData.glow = true;
  // Planters at the front.
  for (const x of [r.x0 + 0.3, r.x1 - 0.3]) {
    mesh(rbox(0.4, 0.32, 0.4, 0.06), mat(C.white, 0.7), x, 0.16, front + 0.28, g);
    put(bush(0.6, Math.floor(x * 3)), x, 0.3, front + 0.28, g);
  }
  if (!gym) {
    // A chimney.
    mesh(rbox(0.45, 0.8, 0.45, 0.06), mat(0xb7a28c, 0.9), r.x1 - 1.0, h + 0.55, r.z0 + 1.0, g);
  }
  const panel = mesh(rbox(0.96, 1.6, 0.05, 0.02), own({ color: 0x2f3d57, roughness: 0.2, metalness: 0.3 }), doorX, 0.86, front + 0.08);
  const shutter = mesh(rbox(1.08, 1.68, 0.05, 0.02), own({ map: slats(), roughness: 0.6, metalness: 0.2 }), doorX, 0.9, front + 0.12);
  return { group: g, panel, shutter };
}

/** The park: a picket fence with a gate, a lawn, a path, trees, a pond, a bench, flowers, a lamp and its sign. */
export function park(r: L.Rect, gate: { x0: number; x1: number }, lampGlow: Mat, signGlow: Mat) {
  const g = new THREE.Group();
  slab({ x0: r.x0 + 0.05, x1: r.x1 - 0.05, z0: r.z0 + 0.05, z1: r.z1 - 0.05 }, 0, 0.04, mat(C.grassLight, 0.95), 0.02, g);
  const pave = mat(0xe2d8c5, 0.9);
  const gx = (gate.x0 + gate.x1) / 2;
  slab({ x0: gx - 0.5, x1: gx + 0.5, z0: -4.2, z1: r.z1 - 0.05 }, 0.04, 0.02, pave, 0.01, g);
  mesh(new THREE.CylinderGeometry(1.05, 1.05, 0.02, 32), pave, gx, 0.05, -4.6, g);
  // A pond.
  const pond = L.POND;
  mesh(new THREE.CylinderGeometry(pond.r, pond.r, 0.05, 32), own({ color: C.water, roughness: 0.08, metalness: 0.15 }), pond.x, 0.05, pond.z, g);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    mesh(new THREE.DodecahedronGeometry(0.1 + (i % 3) * 0.03, 0), mat(C.rock, 0.9, 0, true), pond.x + Math.cos(a) * (pond.r + 0.07), 0.08, pond.z + Math.sin(a) * (pond.r + 0.07), g);
  }
  // A white picket fence.
  const white = mat(C.white, 0.7);
  const picket = (x: number, z: number) => mesh(rbox(0.08, 0.62, 0.05, 0.02), white, x, 0.31, z, g);
  const rail = (rr: L.Rect, y: number) => slab(rr, y, 0.05, white, 0.015, g);
  for (let x = r.x0; x <= r.x1 + 0.01; x += 0.3) {
    picket(x, r.z0);
    if (x < gate.x0 - 0.05 || x > gate.x1 + 0.05) picket(x, r.z1);
  }
  for (let z = r.z0; z <= r.z1 + 0.01; z += 0.3) {
    picket(r.x0, z);
    picket(r.x1, z);
  }
  for (const y of [0.18, 0.44]) {
    rail({ x0: r.x0, x1: r.x1, z0: r.z0 - 0.02, z1: r.z0 + 0.02 }, y);
    rail({ x0: r.x0, x1: gate.x0, z0: r.z1 - 0.02, z1: r.z1 + 0.02 }, y);
    rail({ x0: gate.x1, x1: r.x1, z0: r.z1 - 0.02, z1: r.z1 + 0.02 }, y);
    rail({ x0: r.x0 - 0.02, x1: r.x0 + 0.02, z0: r.z0, z1: r.z1 }, y);
    rail({ x0: r.x1 - 0.02, x1: r.x1 + 0.02, z0: r.z0, z1: r.z1 }, y);
  }
  for (const x of [gate.x0, gate.x1]) mesh(rbox(0.14, 0.85, 0.14, 0.03), white, x, 0.43, r.z1, g);
  // Trees, a bench and flowers.
  for (const t of L.PARK_TREES) put(tree(t.s, treeSeed.park(t)), t.x, 0, t.z, g);
  const b = L.BENCHES[1];
  put(bench(), b.x, 0.04, b.z, g).rotation.y = b.turn;
  flowers(41, 40, { x0: r.x0 + 0.3, x1: r.x1 - 0.3, z0: r.z1 - 0.7, z1: r.z1 - 0.25 }, g);
  flowers(43, 24, { x0: r.x0 + 1.6, x1: r.x1 - 1.4, z0: r.z0 + 0.3, z1: r.z0 + 0.7 }, g);
  // A lamp and the sign by the gate.
  mesh(new THREE.CylinderGeometry(0.05, 0.07, 2.0, 10), mat(C.metal, 0.5, 0.4), gx - 1.2, 1.0, -4.6, g);
  const head = mesh(new THREE.SphereGeometry(0.15, 16, 12), lampGlow, gx - 1.2, 2.05, -4.6, g);
  head.userData.glow = true;
  mesh(rbox(0.06, 1.3, 0.06, 0.02), mat(C.oakDark, 0.8), gate.x1 + 0.7, 0.65, r.z1 + 0.05, g);
  mesh(rbox(0.86, 0.46, 0.06, 0.04), mat(0x5ea463, 0.7), gate.x1 + 0.7, 1.35, r.z1 + 0.08, g);
  const face = mesh(new THREE.PlaneGeometry(0.76, 0.38), signGlow, gate.x1 + 0.7, 1.35, r.z1 + 0.115, g);
  face.userData.flat = true;
  face.userData.glow = true;
  // The gate's two leaves (they open, so they are separate).
  const leafW = (gate.x1 - gate.x0) / 2 - 0.08;
  const leaf = () => {
    const l = new THREE.Group();
    for (let i = 0; i < 3; i++) mesh(rbox(0.07, 0.55, 0.04, 0.02), white, (i - 1) * (leafW / 3), 0.3, 0, l);
    mesh(rbox(leafW, 0.05, 0.04, 0.015), white, 0, 0.18, 0, l);
    mesh(rbox(leafW, 0.05, 0.04, 0.015), white, 0, 0.44, 0, l);
    return l;
  };
  const left = put(leaf(), gate.x0 + 0.08, 0, r.z1 + leafW / 2);
  left.rotation.y = Math.PI / 2;
  const right = put(leaf(), gate.x1 - 0.08, 0, r.z1 + leafW / 2);
  right.rotation.y = -Math.PI / 2;
  g.add(left, right);
  return { group: g };
}

export function signTexture(kind: "gym" | "cafeteria" | "park" | "store") {
  const bg = { gym: C.blue, cafeteria: 0xd8733f, park: 0x5ea463, store: C.sky }[kind];
  return sign(kind, bg);
}

// ---------------------------------------------------------------------------
// Things (a little larger than life, so a finger finds them)
// ---------------------------------------------------------------------------

export const THING_SCALE = 1.5;
/** Things that are hot, and steam. */
export const HOT: ReadonlySet<Food> = new Set(["coffee", "ramen"]);

export function thing(id: Food, color?: Color): THREE.Group {
  const g = new THREE.Group();
  const white = mat(C.white, 0.45);
  const cup = (rt: number, rb: number, h: number, side: number, top: number, y: number, x = 0, z = 0, seg = 24) =>
    mesh(new THREE.CylinderGeometry(rt, rb, h, seg), [mat(side, 0.45), mat(top, 0.3), mat(side, 0.45)], x, y, z, g);
  switch (id) {
    case "bread": {
      const loaf = mesh(new THREE.CapsuleGeometry(0.1, 0.2, 8, 16), mat(0xd9a05e, 0.75), 0, 0.1, 0, g);
      loaf.rotation.z = Math.PI / 2;
      loaf.scale.set(1, 1, 0.92);
      for (const x of [-0.08, 0, 0.08]) {
        const cut = mesh(rbox(0.022, 0.012, 0.13, 0.005), mat(0xf2d3a2, 0.8), x, 0.19, 0, g);
        cut.rotation.y = 0.35;
      }
      break;
    }
    case "coffee": {
      cup(0.1, 0.085, 0.17, C.white, 0x5e3f2e, 0.085);
      const handle = mesh(new THREE.TorusGeometry(0.048, 0.014, 8, 16, Math.PI), white, 0.1, 0.09, 0, g);
      handle.rotation.z = -Math.PI / 2;
      break;
    }
    case "apple": {
      // Red or green: the same apple, so the only difference is the colour.
      const skin = color === "green" ? 0x9ccf4f : 0xd9443a;
      const body = mesh(new THREE.SphereGeometry(0.12, 28, 20), mat(skin, 0.42), 0, 0.12, 0, g);
      body.scale.set(1, 0.92, 1);
      mesh(new THREE.CylinderGeometry(0.008, 0.01, 0.07, 6), mat(0x6b4a2c, 0.8), 0.005, 0.25, 0, g).rotation.z = -0.25;
      const leaf = mesh(new THREE.SphereGeometry(0.035, 10, 6), mat(0x5fa64a, 0.7, 0, true), 0.04, 0.26, 0, g);
      leaf.scale.set(1.3, 0.35, 0.7);
      leaf.rotation.z = 0.5;
      break;
    }
    case "juice": {
      cup(0.09, 0.078, 0.25, 0xf3a640, 0xf8c27a, 0.125);
      const straw = mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.22, 8), mat(C.pink, 0.5), 0.03, 0.3, 0, g);
      straw.rotation.z = -0.25;
      mesh(new THREE.TorusGeometry(0.03, 0.012, 6, 12), mat(0xffd36e, 0.5), -0.07, 0.25, 0, g).rotation.y = Math.PI / 2;
      break;
    }
    case "water":
      cup(0.08, 0.08, 0.28, 0xcfe6fb, 0xcfe6fb, 0.14);
      cup(0.083, 0.083, 0.08, 0xffffff, 0xffffff, 0.14);
      cup(0.04, 0.08, 0.07, 0xcfe6fb, 0xcfe6fb, 0.315);
      cup(0.042, 0.042, 0.045, C.blue, C.blue, 0.37);
      break;
    case "milk": {
      mesh(rbox(0.2, 0.27, 0.2, 0.02), mat(C.white, 0.5), 0, 0.135, 0, g);
      mesh(rbox(0.204, 0.08, 0.204, 0.015), mat(C.sky, 0.5), 0, 0.12, 0, g);
      const roof = mesh(rbox(0.13, 0.13, 0.2, 0.015), mat(C.white, 0.5), 0, 0.27, 0, g);
      roof.rotation.z = Math.PI / 4;
      mesh(rbox(0.04, 0.02, 0.21, 0.005), mat(C.white, 0.5), 0, 0.37, 0, g);
      break;
    }
    case "banana": {
      const yellow = mat(0xf3cf4f, 0.55);
      for (const [i, yaw] of [
        [0, -0.25],
        [1, 0.05],
        [2, 0.35],
      ] as const) {
        const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(-0.17, 0.09, 0), new THREE.Vector3(0, -0.04, 0), new THREE.Vector3(0.17, 0.1, 0));
        const tube = new THREE.TubeGeometry(curve, 24, 0.042, 10, false);
        // Thicker in the middle, thin at the ends.
        const pos = tube.getAttribute("position");
        const p = new THREE.Vector3();
        for (let v = 0; v < pos.count; v++) {
          p.fromBufferAttribute(pos, v);
          const along = Math.min(1, Math.abs(p.x) / 0.17);
          const k = 1 - along * along * 0.55;
          const c = curve.getPoint((p.x + 0.17) / 0.34);
          pos.setXYZ(v, p.x, c.y + (p.y - c.y) * k, c.z + (p.z - c.z) * k);
        }
        tube.computeVertexNormals();
        const b = mesh(tube, yellow, 0, 0.05 + i * 0.03, (i - 1) * 0.075, g);
        b.rotation.y = yaw;
        b.rotation.x = (i - 1) * 0.2;
        for (const s of [-1, 1]) mesh(new THREE.SphereGeometry(0.02, 8, 6), mat(0x5a4526, 0.8), s * 0.17, 0.09, 0, b);
      }
      mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.07, 8), mat(0x7a6332, 0.8), 0.19, 0.16, 0, g).rotation.z = 0.9;
      break;
    }
    case "sandwich": {
      const layer = (r: number, h: number, color: number, y: number) => {
        const m = mesh(new THREE.CylinderGeometry(r, r, h, 3), mat(color, 0.8), 0, y, 0, g);
        m.rotation.y = Math.PI / 6;
      };
      layer(0.17, 0.045, 0xf2dcae, 0.0225);
      layer(0.185, 0.02, 0x8cc05a, 0.055);
      layer(0.178, 0.018, 0xe8574a, 0.072);
      layer(0.17, 0.045, 0xf2dcae, 0.103);
      break;
    }
    case "kimbap":
      cup(0.25, 0.23, 0.025, C.white, C.white, 0.012);
      for (let i = 0; i < 5; i++) {
        const x = -0.15 + i * 0.075;
        cup(0.06, 0.06, 0.07, 0x26302b, 0xf7f4ea, 0.06, x, 0, 16);
        cup(0.022, 0.022, 0.072, 0xf0a640, 0xf0a640, 0.061, x, 0, 8);
        cup(0.012, 0.012, 0.073, 0x8cc05a, 0x8cc05a, 0.061, x + 0.025, 0.01, 6);
      }
      break;
    case "ramen": {
      cup(0.2, 0.12, 0.15, 0xd25a45, 0xe8ae60, 0.075);
      mesh(new THREE.TorusGeometry(0.2, 0.012, 6, 32), mat(C.white, 0.5), 0, 0.15, 0, g).rotation.x = Math.PI / 2;
      mesh(new THREE.SphereGeometry(0.05, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat(C.white, 0.5), 0.07, 0.15, 0.03, g);
      cup(0.026, 0.026, 0.01, 0xf0b532, 0xf0b532, 0.2, 0.07, 0.03, 12);
      mesh(rbox(0.1, 0.12, 0.012, 0.004), mat(0x26302b, 0.8), -0.08, 0.17, -0.12, g);
      for (let i = 0; i < 6; i++) mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.006, 8), mat(0x8cc05a, 0.6), -0.02 + (i % 3) * 0.04, 0.153, 0.06 - Math.floor(i / 3) * 0.04, g);
      const sticks = mesh(rbox(0.012, 0.012, 0.42, 0.004), mat(C.oak, 0.6), 0.16, 0.2, 0, g);
      sticks.rotation.x = 0.15;
      break;
    }
    case "iceCream": {
      cup(0.06, 0.07, 0.04, 0xe9eef5, 0xe9eef5, 0.02);
      const cone = mesh(new THREE.ConeGeometry(0.075, 0.2, 16), mat(0xe2ac66, 0.7), 0, 0.14, 0, g);
      cone.rotation.x = Math.PI;
      mesh(new THREE.SphereGeometry(0.09, 20, 14), mat(0xf6bcd0, 0.6), 0, 0.27, 0, g);
      mesh(new THREE.SphereGeometry(0.075, 18, 12), mat(0xfdf3e2, 0.6), 0, 0.37, 0, g);
      break;
    }
    case "tofu":
      mesh(rbox(0.25, 0.05, 0.18, 0.015), mat(0xe9eef5, 0.4), 0, 0.025, 0, g);
      mesh(rbox(0.2, 0.08, 0.13, 0.02), mat(0xfdfcf6, 0.6), 0, 0.08, 0, g);
      mesh(rbox(0.2, 0.004, 0.13, 0.002), mat(C.sky, 0.5), 0, 0.124, 0, g);
      break;
    case "snack":
      mesh(rbox(0.22, 0.28, 0.08, 0.03), mat(C.violet, 0.5), 0, 0.14, 0, g);
      mesh(rbox(0.23, 0.03, 0.085, 0.01), mat(0x8a72e8, 0.5), 0, 0.275, 0, g);
      mesh(rbox(0.23, 0.03, 0.085, 0.01), mat(0x8a72e8, 0.5), 0, 0.005, 0, g);
      mesh(new THREE.CircleGeometry(0.06, 24), mat(C.white, 0.6), 0, 0.14, 0.041, g);
      mesh(new THREE.CircleGeometry(0.04, 24), mat(0xffd36e, 0.6), 0, 0.14, 0.042, g);
      break;
  }
  g.scale.setScalar(THING_SCALE);
  return g;
}

// ---------------------------------------------------------------------------
// The learner
// ---------------------------------------------------------------------------

export type Figure = {
  root: THREE.Group;
  /** Tipped back to lie down. */
  body: THREE.Group;
  hand: THREE.Object3D;
  mouth: THREE.Object3D;
  head: THREE.Group;
  eyes: THREE.Object3D[];
  arms: [THREE.Object3D, THREE.Object3D];
  legs: [THREE.Object3D, THREE.Object3D];
  torso: THREE.Object3D;
};

/** The learner: round and small, in their accent colour. */
export function figure(accent: THREE.Color): Figure {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const skin = mat(0xffe0c9, 0.75);
  const shirt = own({ color: accent, roughness: 0.85 });
  const pants = mat(0x34405a, 0.9);
  const legs: THREE.Object3D[] = [];
  for (const s of [-1, 1]) {
    const hip = put(new THREE.Group(), s * 0.12, 0.44, 0, body);
    mesh(new THREE.CapsuleGeometry(0.085, 0.2, 6, 12), pants, 0, -0.19, 0, hip);
    mesh(rbox(0.16, 0.1, 0.25, 0.045), mat(C.white, 0.6), 0, -0.38, 0.03, hip);
    legs.push(hip);
  }
  const torso = mesh(rbox(0.5, 0.46, 0.36, 0.16, 4), shirt, 0, 0.66, 0, body);
  const arms: THREE.Object3D[] = [];
  for (const s of [-1, 1]) {
    const shoulder = put(new THREE.Group(), s * 0.3, 0.82, 0, body);
    mesh(new THREE.CapsuleGeometry(0.07, 0.2, 6, 12), shirt, 0, -0.16, 0, shoulder);
    mesh(new THREE.SphereGeometry(0.075, 14, 10), skin, 0, -0.32, 0, shoulder);
    arms.push(shoulder);
  }
  const head = put(new THREE.Group(), 0, 1.14, 0, body);
  mesh(new THREE.SphereGeometry(0.31, 32, 24), skin, 0, 0, 0, head);
  const hair = mesh(new THREE.SphereGeometry(0.33, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.52), mat(0x3a2b26, 0.8), 0, 0.02, -0.02, head);
  hair.rotation.x = -0.32;
  const tuft = mesh(new THREE.ConeGeometry(0.05, 0.16, 10), mat(0x3a2b26, 0.8), 0.04, 0.36, 0.02, head);
  tuft.rotation.z = -0.5;
  const eyes: THREE.Object3D[] = [];
  for (const s of [-1, 1]) {
    const eye = put(new THREE.Group(), s * 0.105, -0.02, 0.275, head);
    const e = mesh(new THREE.SphereGeometry(0.042, 14, 10), mat(0x1c1a22, 0.3), 0, 0, 0, eye);
    e.scale.set(0.85, 1.25, 0.6);
    mesh(new THREE.SphereGeometry(0.013, 8, 6), mat(0xffffff, 0.2), 0.012, 0.02, 0.024, eye);
    eyes.push(eye);
    const cheek = mesh(new THREE.SphereGeometry(0.05, 14, 10), own({ color: 0xf6a3b4, roughness: 0.9, transparent: true, opacity: 0.75 }), s * 0.18, -0.1, 0.24, head);
    cheek.scale.set(1, 0.6, 0.4);
  }
  const hand = put(new THREE.Object3D(), 0, 0.66, 0.4, body);
  const mouth = put(new THREE.Object3D(), 0, 1.02, 0.32, body);
  return { root, body, hand, mouth, head, eyes, arms: arms as [THREE.Object3D, THREE.Object3D], legs: legs as [THREE.Object3D, THREE.Object3D], torso };
}

// ---------------------------------------------------------------------------
// Life: a car, and rings on the ground
// ---------------------------------------------------------------------------

export function car(color: number, lights: Mat): THREE.Group {
  const g = new THREE.Group();
  mesh(rbox(1.7, 0.42, 0.9, 0.16, 4), mat(color, 0.45, 0.1), 0, 0.42, 0, g);
  mesh(rbox(1.0, 0.36, 0.82, 0.14, 4), mat(color, 0.45, 0.1), -0.12, 0.78, 0, g);
  const glass = mat(0x2a3a55, 0.15, 0.3);
  mesh(rbox(1.02, 0.24, 0.84, 0.1), glass, -0.12, 0.8, 0, g);
  for (const [x, z] of [
    [-0.55, -0.42],
    [0.55, -0.42],
    [-0.55, 0.42],
    [0.55, 0.42],
  ]) {
    const w = mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.12, 16), mat(0x23262e, 0.8), x, 0.2, z, g);
    w.rotation.x = Math.PI / 2;
  }
  for (const z of [-0.28, 0.28]) {
    const l = mesh(new THREE.SphereGeometry(0.07, 10, 8), lights, 0.86, 0.46, z, g);
    l.userData.glow = true;
  }
  return g;
}

export function ring(color: THREE.Color): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.RingGeometry(0.3, 0.37, 48),
    new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, opacity: 0, toneMapped: false }),
  );
  m.rotation.x = -Math.PI / 2;
  m.renderOrder = 5;
  return m;
}

