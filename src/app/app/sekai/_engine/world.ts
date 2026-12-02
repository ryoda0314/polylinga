import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { GTAOPass } from "three/examples/jsm/postprocessing/GTAOPass.js";
import { OutlinePass } from "three/examples/jsm/postprocessing/OutlinePass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { PLACED, TV_PROGRAM } from "@/lib/sekai/world";
import { FOOD_VERB, PHASES, type At, type Color, type Deed, type Food, type NounId, type Phase, type To } from "@/lib/sekai/words";
import * as L from "./layout";
import * as M from "./models";
import { NavGrid } from "./nav";
import { clouds, Sky } from "./sky";
import { C, dot, LOOK, own, program, type Look } from "./style";

// The world on a canvas, walked through in the first person. The learner moves themselves (a stick on a phone, the
// keys on a PC) and looks around by dragging. A tap points: anything pointed at says its name; something within reach
// is used. A thing within reach is taken (it comes into view); tapped again in hand, it is eaten or drunk, wherever
// the learner is; taken to the counter, bought. A bed, the sofa, the television, the clock and the doors across the
// street are used from close by. Whatever is done, the world says it as it happened (what, where, when: ./words.ts),
// through `said`; while it is done the camera steps out and shows the learner doing it.

export type Anchor = { kind: "figure" } | { kind: "point"; x: number; y: number; z: number };

export type WorldEvents = {
  /** A name to show and say: something pointed at (for a while), or the thing in hand (while it is held). */
  name(key: string, noun: NounId, color: Color | undefined, anchor: Anchor, lasting: boolean): void;
  /** A lasting name to take away (the thing was used or put back). */
  unname(key: string): void;
  /** Something was done: the world says it. */
  said(deed: Deed): void;
  hold(food: Food | null): void;
  phase(phase: Phase): void;
  /** Once a frame, after drawing: anchors can be placed on the page with `screenOf`. */
  frame(): void;
  /** The mouse captured to look round (a PC), or set free; and whether it can be captured here at all. */
  look(locked: boolean, can: boolean): void;
  /** While captured: what the middle of the view is on (to use, or to name), or nothing. */
  aim(on: "use" | "name" | null): void;
  /** While captured, a click at the middle of the view (page coordinates): true when a name floating there took it. */
  pressName(x: number, y: number): boolean;
};

export type WorldOptions = { accent: string; tint: string; reduceMotion: boolean; events: WorldEvents };

type Item = {
  food: Food;
  color?: Color;
  group: THREE.Group;
  spot: (typeof L.SPOTS)[keyof typeof L.SPOTS];
  shelf: boolean;
  state: "spot" | "held" | "gone";
  bought: boolean;
  /** When a thing used up is back in its place. */
  back: number;
  steam: THREE.Sprite[];
};

type Target =
  | { kind: "item"; item: Item }
  | { kind: "bed"; id: L.BedId }
  | { kind: "tv" }
  | { kind: "clock" }
  | { kind: "counter" }
  | { kind: "door"; id: "gym" | "cafeteria" }
  | { kind: "noun"; id: NounId };

type Tween = { start: number; dur: number; fn: (k: number) => void; resolve: () => void };
type Mix = {
  top: THREE.Color;
  horizon: THREE.Color;
  bottom: THREE.Color;
  sun: THREE.Color;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  glass: THREE.Color;
  cloud: THREE.Color;
  sunDir: THREE.Vector3;
  sunI: number;
  hemi: number;
  env: number;
  lamps: number;
  bloom: number;
};

const SPEED = 2.4;
/** Running, against walking. */
const RUN = 1.9;
/** How far a hand reaches, from where the learner stands. */
const REACH = 2.1;
/** The edge of a thing the mouse is over that a tap would only name. */
const HOVER_NAME = new THREE.Color(0xffffff);
/** How far the view turns for a pixel of a captured mouse. */
const LOOK_K = 0.0024;
const ease = (k: number) => (k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2);
const HOUR: Record<Phase, number> = { morning: 8, noon: 12, evening: 6, night: 10 };
const handAngle = (p: Phase) => -((HOUR[p] % 12) / 12) * Math.PI * 2;
const headingTo = (from: L.V2, to: L.V2) => Math.atan2(to.x - from.x, to.z - from.z);
const wrap = (a: number) => {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};
const toRect = (p: L.V2, r: L.Rect) => Math.hypot(Math.max(r.x0 - p.x, 0, p.x - r.x1), Math.max(r.z0 - p.z, 0, p.z - r.z1));
/** Where the thing in hand sits in view: low on the right, a little ahead. */
const HAND_IN_VIEW = new THREE.Vector3(0.3, -0.3, -0.72);

function mixOf(l: Look): Mix {
  return {
    top: new THREE.Color(l.top),
    horizon: new THREE.Color(l.horizon),
    bottom: new THREE.Color(l.bottom),
    sun: new THREE.Color(l.sun),
    hemiSky: new THREE.Color(l.hemiSky),
    hemiGround: new THREE.Color(l.hemiGround),
    glass: new THREE.Color(l.glass),
    cloud: new THREE.Color(l.cloud),
    sunDir: new THREE.Vector3(...l.sunDir).normalize(),
    sunI: l.sunI,
    hemi: l.hemi,
    env: l.env,
    lamps: l.lamps,
    bloom: l.bloom,
  };
}

function lerpMix(out: Mix, a: Mix, b: Mix, k: number) {
  for (const key of ["top", "horizon", "bottom", "sun", "hemiSky", "hemiGround", "glass", "cloud"] as const) out[key].lerpColors(a[key], b[key], k);
  out.sunDir.lerpVectors(a.sunDir, b.sunDir, k).normalize();
  for (const key of ["sunI", "hemi", "env", "lamps", "bloom"] as const) out[key] = a[key] + (b[key] - a[key]) * k;
}

export class SekaiWorld {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  /** The thing in hand, drawn over the world so it never sinks into a wall. */
  private readonly overlay = new THREE.Scene();
  /** The sky, drawn first and apart, so the shading of corners never takes it for a wall. */
  private readonly skyScene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(70, 1, 0.05, 900);
  private composer: EffectComposer | null = null;
  private bloom: UnrealBloomPass | null = null;
  private gtao: GTAOPass | null = null;
  private outline: OutlinePass | null = null;
  /** The edge of what the mouse is over: the accent when a tap would use it, white when it would only say its name. */
  private hoverLine: OutlinePass | null = null;
  private mouse: { x: number; y: number } | null = null;
  private readonly quality: { ao: boolean; shadow: number; ratio: number };
  private readonly raycaster = new THREE.Raycaster();
  private readonly nav: NavGrid;
  private readonly fig: M.Figure;
  private readonly items: Item[] = [];
  private readonly pickables: THREE.Object3D[] = [];
  /** Walls and buildings, as boxes: a tap does not reach through them, nor does a camera stepping out look through them. */
  private readonly blockers: THREE.Box3[] = [];
  /** And furniture, for a camera stepping out: it should not look at the learner through a counter or a shelf. */
  private readonly furniture: THREE.Box3[] = [];
  private readonly tweens: Tween[] = [];
  private readonly ripples: { mesh: THREE.Mesh; start: number }[] = [];
  private readonly accent: THREE.Color;
  private readonly sky = new Sky();
  private readonly drift: { o: THREE.Object3D; speed: number; span: number }[];
  private readonly hemi: THREE.HemisphereLight;
  private readonly sun: THREE.DirectionalLight;
  private readonly overlayHemi: THREE.HemisphereLight;
  private readonly overlaySun: THREE.DirectionalLight;
  private readonly lights: { homeCeiling: THREE.PointLight; homeFill: THREE.PointLight; homeLamp: THREE.PointLight; store: THREE.PointLight; street: THREE.PointLight[] };
  private readonly glow: {
    lamp: THREE.MeshStandardMaterial;
    windows: THREE.MeshStandardMaterial;
    signs: THREE.MeshStandardMaterial[];
    car: THREE.MeshStandardMaterial;
    shade: THREE.MeshStandardMaterial;
    homeLight: THREE.MeshStandardMaterial;
  };
  private readonly cloudMat: THREE.MeshStandardMaterial;
  private readonly look: Mix = mixOf(LOOK.morning);
  private readonly tv: { screen: THREE.MeshStandardMaterial; on: boolean; textures: Map<string, THREE.Texture> };
  private readonly clockHand: THREE.Object3D;
  private readonly doors: Record<"gym" | "cafeteria", { panel: THREE.Object3D; shutter: THREE.Object3D }>;
  private readonly storeDoors: [THREE.Object3D, THREE.Object3D];
  private storeOpen = 0;
  private readonly cars: { g: THREE.Group; lane: number; dir: 1 | -1; speed: number }[] = [];
  private readonly fireflies: THREE.Points;
  private readonly fireflyBase: Float32Array;
  private readonly zzz: THREE.Sprite[] = [];
  private readonly viewHand = new THREE.Group();
  private readonly dotTexture: THREE.Texture;
  /** Things that can be used, for the glow round what is within reach. */
  private readonly usables: { o: THREE.Object3D; near: () => boolean }[] = [];

  private width = 1;
  private height = 1;
  private raf = 0;
  private last = 0;
  private disposed = false;

  private phase: Phase = "morning";
  private pos: L.V2 = { ...L.START };
  private heading = headingTo(L.START, L.START_LOOK);
  private pitch = -0.2;
  private baseY = 0;
  private walkCycle = 0;
  private moving = false;
  private posture: "stand" | "sit" | "lie" = "stand";
  private busy = false;
  private held: Item | null = null;
  private holdIn: "view" | "figure" = "view";
  /** Where the learner is now (home, the store, the park, the street), and when each place was last gone into. */
  private area: At = "home";
  private readonly wentAt = new Map<To, number>();
  private sleeping = false;
  private blinkAt = 2;
  private readonly keys = new Set<string>();
  private stick = { x: 0, y: 0, run: false };
  /** Running: Shift held or W pressed twice (a PC), the stick pulled past its ring (a phone). */
  private running = false;
  private runK = 0;
  private wTwice = false;
  private wUpAt = -Infinity;
  private baseFov = 70;

  /** The camera: the learner's eyes, or stepped out to show them (a shot); moving from one to the other. */
  private shot: { pos: THREE.Vector3; look: THREE.Vector3 } | null = null;
  private readonly camFrom = { pos: new THREE.Vector3(), quat: new THREE.Quaternion() };
  private camK = 1;
  private camStart = 0;
  private camDur = 0.7;
  /** Development only: time runs faster in a slow test browser. */
  private timeScale = 1;
  /** Frame times, to lighten the drawing on a device that cannot keep up. */
  private frames: number[] = [];
  private lightened = 0;
  private lastFrame = 0;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly opts: WorldOptions,
  ) {
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    const small = Math.min(window.innerWidth, window.innerHeight) < 700;
    this.quality = { ao: !coarse && !small, shadow: coarse || small ? 1024 : 2048, ratio: Math.min(window.devicePixelRatio || 1, coarse ? 1.5 : 2) };

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(this.quality.ratio);
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 0.95;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.accent = new THREE.Color(opts.accent);
    this.dotTexture = dot();

    // Light: the sky's, the sun's (with soft shadows), and a room's reflections for everything soft and round.
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    this.scene.environment = env;
    this.overlay.environment = env;
    this.scene.fog = new THREE.Fog(0xffffff, 70, 280);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
    this.sun = new THREE.DirectionalLight(0xffffff, 3);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(this.quality.shadow, this.quality.shadow);
    const sc = this.sun.shadow.camera;
    sc.left = -17;
    sc.right = 17;
    sc.top = 17;
    sc.bottom = -17;
    sc.near = 1;
    sc.far = 100;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.035;
    this.sun.shadow.radius = 3;
    this.scene.add(this.hemi, this.sun, this.sun.target);
    this.skyScene.add(this.sky.dome);
    this.overlayHemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
    this.overlaySun = new THREE.DirectionalLight(0xffffff, 2);
    this.overlay.add(this.overlayHemi, this.overlaySun, this.overlaySun.target, this.viewHand);

    const point = (color: number, x: number, y: number, z: number, distance: number) => {
      const p = new THREE.PointLight(color, 0, distance, 2);
      p.position.set(x, y, z);
      this.scene.add(p);
      return p;
    };
    this.lights = {
      homeCeiling: point(0xffe2bd, 6.6, 2.35, -3.6, 14),
      homeFill: point(0xffe9cf, 3.6, 2.3, -5.4, 10),
      homeLamp: point(0xffc98a, L.LAMP.x, 1.7, L.LAMP.z + 0.1, 8),
      store: point(0xf2f8ff, 17.4, 2.4, -3.8, 16),
      street: [point(0xffd59a, 6.2, 2.4, 4.4, 12), point(0xffd59a, 16.2, 2.4, 4.4, 12), point(0xffd59a, -2.0, 2.4, 2.0, 12)],
    };

    // Materials that change with the time of day.
    const glass = own({ color: 0xe6f2ff, transparent: true, opacity: 0.14, roughness: 0.04, metalness: 0.1, depthWrite: false });
    const lampGlow = own({ color: 0xfff6e2, emissive: new THREE.Color(0xffd28a), emissiveIntensity: 0.2 });
    const windows = own({ color: LOOK.morning.glass, roughness: 0.18, metalness: 0.25, emissive: new THREE.Color(0xffd48a), emissiveIntensity: 0 });
    const fridgeGlow = own({ color: 0xf3faff, emissive: new THREE.Color(0xe8f4ff), emissiveIntensity: 0.6 });
    const signs: THREE.MeshStandardMaterial[] = [];
    const signMat = (kind: "gym" | "cafeteria" | "park" | "store") => {
      const tex = M.signTexture(kind);
      const m = own({ map: tex, emissive: new THREE.Color(0xffffff), emissiveMap: tex, emissiveIntensity: 0.2, roughness: 0.5 });
      signs.push(m);
      return m;
    };
    const carLights = own({ color: 0xfffbea, emissive: new THREE.Color(0xfff0c0), emissiveIntensity: 0.2 });

    // The town. What never moves is merged into a few meshes; what moves or can be used stays on its own.
    const statics = new THREE.Group();
    statics.add(M.island(), M.street(lampGlow));
    const home = M.home(glass, opts.tint);
    const store = M.store(glass, fridgeGlow, signMat("store"));
    statics.add(home.group, store.group);
    statics.add(M.shelf(L.SHELF_A, L.SHELF_H), M.shelf(L.SHELF_B, L.SHELF_H), M.table(L.TABLE, L.TABLE_H), M.kitchen(L.KITCHEN, L.KITCHEN_H));
    L.CHAIRS.forEach((c, i) => statics.add(M.chair(c, i === 0 ? 1 : -1)));
    const gym = M.facade(L.GYM, L.FACADE_H, L.PLACES_AT.gym.door.x, "gym", windows, signMat("gym"));
    const cafe = M.facade(L.CAFETERIA, L.FACADE_H, L.PLACES_AT.cafeteria.door.x, "cafeteria", windows, signMat("cafeteria"));
    const park = M.park(L.PARK, L.PARK_GATE, lampGlow, signMat("park"));
    statics.add(gym.group, cafe.group, park.group);
    this.merge(statics);
    gym.shutter.visible = false;
    cafe.shutter.visible = false;
    this.scene.add(gym.panel, cafe.panel, ...store.doors);
    for (const o of [gym.panel, cafe.panel, ...store.doors]) o.userData.x = o.position.x;
    this.doors = { gym: { panel: gym.panel, shutter: gym.shutter }, cafeteria: { panel: cafe.panel, shutter: cafe.shutter } };
    this.storeDoors = store.doors;
    this.glow = { lamp: lampGlow, windows, signs, car: carLights, shade: home.shade, homeLight: home.light };

    const box = (r: L.Rect, h: number, y0 = 0) => new THREE.Box3(new THREE.Vector3(r.x0, y0, r.z0), new THREE.Vector3(r.x1, h, r.z1));
    for (const w of L.WALLS) this.blockers.push(box(w, L.WALL_H));
    this.blockers.push(box(L.GYM, L.FACADE_H), box(L.CAFETERIA, L.FACADE_H));
    for (const r of [L.HOME, L.STORE]) this.blockers.push(box(r, L.WALL_H + 2, L.WALL_H));
    for (const [r, h] of [
      [L.COUNTER, L.COUNTER_H + 0.35],
      [L.SHELF_A, L.SHELF_H + 0.3],
      [L.SHELF_B, L.SHELF_H + 0.3],
      [L.FRIDGE, 2.2],
      [L.TABLE, L.TABLE_H + 0.1],
      [L.KITCHEN, L.KITCHEN_H + 0.3],
      [L.SOFA, 0.95],
      [L.BED, 1.1],
      [L.TV_STAND, 1.8],
      [L.SHELF_HOME, 1.35],
    ] as const)
      this.furniture.push(box(r, h));

    // Furniture that can be used.
    const bed = M.bed(L.BED, C.quilt);
    const sofa = M.sofa(L.SOFA);
    const television = M.television(L.TV_STAND);
    const clock = M.wallClock(L.CLOCK_AT.face);
    const counter = M.counter(L.COUNTER, L.COUNTER_H, L.COUNTER_AT.register);
    this.clockHand = clock.hand;
    this.clockHand.rotation.z = handAngle(this.phase);
    this.tv = { screen: television.screen, on: false, textures: new Map() };
    const near = (r: L.Rect, d = REACH + 0.3) => () => toRect(this.pos, r) <= d;
    for (const [o, t, isNear] of [
      [bed, { kind: "bed", id: "bed" }, near(L.BED)],
      [sofa, { kind: "bed", id: "sofa" }, near(L.SOFA)],
      [television.group, { kind: "tv" }, near(L.TV_STAND, REACH + 0.6)],
      [clock.group, { kind: "clock" }, () => Math.hypot(this.pos.x - L.CLOCK_AT.face.x, this.pos.z - L.CLOCK_AT.face.z) <= REACH + 0.4],
      [counter, { kind: "counter" }, near(L.COUNTER)],
    ] as const) {
      this.shadows(o);
      this.scene.add(o);
      this.pickable(o, t as Target);
      this.usables.push({ o, near: isNear });
    }
    this.usables.push(
      { o: gym.panel, near: () => this.nearDoor("gym") },
      { o: cafe.panel, near: () => this.nearDoor("cafeteria") },
    );

    // Everything else has a name too: unseen shapes over it, to point at. They are drawn only as the edge
    // round what the mouse is over, so each follows its thing: a box for a boxy thing, the round ones round,
    // and trees, benches and the plant made again (a little larger, so they are never taken to be behind themselves).
    const hide = (o: THREE.Object3D, id: NounId) => {
      o.visible = false;
      this.scene.add(o);
      this.pickable(o, { kind: "noun", id });
    };
    const named = (id: NounId, r: L.Rect, h: number, y0 = 0) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(r.x1 - r.x0, h - y0, r.z1 - r.z0));
      m.position.set((r.x0 + r.x1) / 2, (y0 + h) / 2, (r.z0 + r.z1) / 2);
      hide(m, id);
    };
    /** Cylinders, each [top radius, bottom radius, from, to]. */
    const rounded = (id: NounId, x: number, z: number, parts: [number, number, number, number][]) => {
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      for (const [top, bottom, y0, y1] of parts) {
        const m = new THREE.Mesh(new THREE.CylinderGeometry(top, bottom, y1 - y0, 20));
        m.position.y = (y0 + y1) / 2;
        g.add(m);
      }
      hide(g, id);
    };
    const again = (o: THREE.Object3D, x: number, y: number, z: number, turn = 0) => {
      o.position.set(x, y, z);
      o.rotation.y = turn;
      o.scale.setScalar(1.04);
      return o;
    };
    named("table", L.TABLE, L.TABLE_H + 0.02);
    L.CHAIRS.forEach((c) => named("chair", c, 1.0));
    named("book", L.SHELF_HOME, 1.32);
    const plant = again(M.pottedPlant(), L.PLANT.x, 0, L.PLANT.z);
    // Its leaves leave gaps: a solid shape within, to be pointed at but never drawn (not even as the edge).
    const solid = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.24, 1.3, 12));
    solid.position.y = 0.65;
    solid.visible = false;
    plant.add(solid);
    hide(plant, "plant");
    rounded("lamp", L.LAMP.x, L.LAMP.z, [[0.22, 0.23, 0, 0.12], [0.08, 0.08, 0.1, 1.45], [0.19, 0.3, 1.43, 1.81]]);
    named("picture", L.PICTURE, 2.45, 1.78);
    named("shelf", L.KITCHEN, L.KITCHEN_H + 0.02);
    named("shelf", L.SHELF_A, L.SHELF_H + 0.02);
    named("shelf", L.SHELF_B, L.SHELF_H + 0.02);
    named("fridge", L.FRIDGE, 2.2);
    const t = L.WALL_T;
    for (const [room, openings] of [
      [L.HOME, L.HOME_OPENINGS],
      [L.STORE, L.STORE_OPENINGS],
    ] as const) {
      for (const o of openings.back) named(o.glass ? "window" : "door", { x0: o.a0, x1: o.a1, z0: room.z0 - t, z1: room.z0 + t }, o.y1, o.y0);
      for (const o of openings.front) if (o.glass) named("window", { x0: o.a0, x1: o.a1, z0: room.z1 - t, z1: room.z1 + t }, o.y1, o.y0);
      for (const o of openings.west) named("window", { x0: room.x0 - t, x1: room.x0 + t, z0: o.a0, z1: o.a1 }, o.y1, o.y0);
      for (const o of openings.east) named("window", { x0: room.x1 - t, x1: room.x1 + t, z0: o.a0, z1: o.a1 }, o.y1, o.y0);
    }
    named("door", { x0: L.HOME_DOOR.x0, x1: L.HOME_DOOR.x1, z0: -t, z1: t }, L.DOOR_H);
    named("store", { x0: L.STORE_DOOR.x0, x1: L.STORE_DOOR.x1, z0: 0.05, z1: 0.35 }, 2.3);
    named("home", { x0: L.HOME.x0 - 0.2, x1: L.HOME.x1 + 0.2, z0: L.HOME.z0 - 0.2, z1: L.HOME.z1 + 0.2 }, L.WALL_H + 1.6);
    named("store", { x0: L.STORE.x0 - 0.2, x1: L.STORE.x1 + 0.2, z0: L.STORE.z0 - 0.2, z1: L.STORE.z1 + 0.2 }, L.WALL_H + 0.5);
    named("park", { x0: L.PARK.x0, x1: L.PARK.x1, z0: L.PARK.z0, z1: L.PARK.z1 + 0.1 }, 0.7);
    L.TREES.forEach((tr, i) => hide(again(M.tree(tr.s, M.treeSeed.town(i)), tr.x, 0, tr.z), "tree"));
    for (const tr of L.PARK_TREES) hide(again(M.tree(tr.s, M.treeSeed.park(tr)), tr.x, 0, tr.z), "tree");
    L.BENCHES.forEach((b, i) => hide(again(M.bench(), b.x, i ? 0.04 : 0.06, b.z, b.turn), "bench"));
    rounded("pond", L.POND.x, L.POND.z, [[L.POND.r + 0.12, L.POND.r + 0.12, 0, 0.14]]);
    named("road", L.ROAD, 0.03);
    named("flower", { x0: L.PARK.x0 + 0.3, x1: L.PARK.x1 - 0.3, z0: L.PARK.z1 - 0.7, z1: L.PARK.z1 - 0.25 }, 0.3);

    // The doors across the street: used from close by.
    const door = (id: "gym" | "cafeteria") => {
      const r = id === "gym" ? L.GYM : L.CAFETERIA;
      const m = new THREE.Mesh(new THREE.BoxGeometry(r.x1 - r.x0, L.FACADE_H + 0.6, r.z1 - r.z0));
      m.position.set((r.x0 + r.x1) / 2, (L.FACADE_H + 0.6) / 2, (r.z0 + r.z1) / 2);
      m.visible = false;
      this.scene.add(m);
      this.pickable(m, { kind: "door", id });
    };
    door("gym");
    door("cafeteria");

    // Things, and steam from the hot ones.
    for (const p of PLACED) {
      const group = M.thing(p.food, p.color);
      const spot = L.SPOTS[p.spot];
      group.position.set(spot.at.x, spot.y, spot.at.z);
      this.shadows(group);
      this.scene.add(group);
      const steam: THREE.Sprite[] = [];
      if (M.HOT.has(p.food)) {
        for (let i = 0; i < 3; i++) {
          const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.dotTexture, color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }));
          s.scale.setScalar(0.08);
          group.add(s);
          steam.push(s);
        }
      }
      const item: Item = { food: p.food, color: p.color, group, spot, shelf: p.spot.startsWith("shelf"), state: "spot", bought: false, back: 0, steam };
      this.items.push(item);
      this.pickable(group, { kind: "item", item });
      this.usables.push({ o: group, near: () => item.state === "spot" && Math.hypot(this.pos.x - spot.at.x, this.pos.z - spot.at.z) <= REACH });
    }

    // The learner, seen only when the camera steps out.
    this.fig = M.figure(this.accent);
    this.shadows(this.fig.root);
    this.fig.root.visible = false;
    this.scene.add(this.fig.root);
    for (let i = 0; i < 3; i++) {
      const z = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.dotTexture, color: 0xcfe0ff, transparent: true, opacity: 0, depthWrite: false }));
      z.scale.setScalar(0.12);
      this.scene.add(z);
      this.zzz.push(z);
    }

    // Life: clouds, two cars, fireflies in the park at night. Clouds and cars have their names too.
    this.cloudMat = own({ color: 0xffffff, roughness: 1, emissive: new THREE.Color(0xffffff), emissiveIntensity: 0.45 });
    const sea = clouds(this.cloudMat, new THREE.Vector3(8.5, 0, -0.5));
    this.scene.add(sea.group);
    this.drift = sea.drift;
    for (const c of sea.drift) this.pickable(c.o, { kind: "noun", id: "cloud" });
    for (const [color, lane, dir] of [
      [C.peach, 2.0, 1],
      [C.sky, 3.4, -1],
    ] as const) {
      const g = M.car(color, carLights);
      this.shadows(g);
      g.position.set(dir > 0 ? -14 : 31, 0.02, lane);
      g.rotation.y = dir > 0 ? 0 : Math.PI;
      this.scene.add(g);
      this.cars.push({ g, lane, dir, speed: 4 });
      this.pickable(g, { kind: "noun", id: "car" });
    }
    const count = 28;
    this.fireflyBase = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      this.fireflyBase[i * 3] = L.PARK.x0 + 0.4 + Math.random() * (L.PARK.x1 - L.PARK.x0 - 0.8);
      this.fireflyBase[i * 3 + 1] = 0.4 + Math.random() * 1.4;
      this.fireflyBase[i * 3 + 2] = L.PARK.z0 + 0.4 + Math.random() * (L.PARK.z1 - L.PARK.z0 - 0.8);
    }
    const fg = new THREE.BufferGeometry();
    fg.setAttribute("position", new THREE.BufferAttribute(this.fireflyBase.slice(), 3));
    this.fireflies = new THREE.Points(
      fg,
      new THREE.PointsMaterial({ map: this.dotTexture, color: 0xfff1a0, size: 0.16, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, toneMapped: false }),
    );
    this.scene.add(this.fireflies);

    this.nav = new NavGrid(L.BOUNDS, 0.2, L.obstacles(), 0.28);
    this.applyPhase(this.phase);
    this.applyLook();

    this.setupComposer();
    // The first view: the island from above, then down into the learner's eyes.
    if (!opts.reduceMotion) {
      this.camera.position.set(this.pos.x + 9, 13, this.pos.z + 21);
      this.camera.lookAt(this.pos.x + 1, 0.5, this.pos.z - 3);
      this.camFrom.pos.copy(this.camera.position);
      this.camFrom.quat.copy(this.camera.quaternion);
      this.camK = 0;
      this.camStart = this.now();
      this.camDur = 2.6;
    }

    canvas.addEventListener("pointerdown", this.onDown);
    canvas.addEventListener("pointermove", this.onMove);
    canvas.addEventListener("pointerup", this.onUp);
    canvas.addEventListener("pointercancel", this.onCancel);
    canvas.addEventListener("pointerleave", this.onLeave);
    window.addEventListener("keydown", this.onKey);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("blur", this.onBlur);
    document.addEventListener("pointerlockchange", this.onLockChange);
    document.addEventListener("pointerlockerror", this.onLockError);
    this.canvas.style.cursor = this.lockable() ? "pointer" : "grab";
    opts.events.look(false, this.lockable());
    this.last = performance.now() / 1000;
    this.raf = requestAnimationFrame(this.loop);
  }

  // -------------------------------------------------------------------------
  // Building

  private shadows(o: THREE.Object3D) {
    o.traverse((x) => {
      const m = x as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = !m.userData.flat && !m.userData.glass;
      m.receiveShadow = !m.userData.glass;
    });
  }

  private pickable(o: THREE.Object3D, target: Target) {
    o.userData.target = target;
    this.pickables.push(o);
  }

  /** Merge what never moves into one mesh per material (and per casting a shadow or not); glass stays apart. */
  private merge(root: THREE.Object3D) {
    root.updateMatrixWorld(true);
    const buckets = new Map<string, { material: THREE.Material; cast: boolean; geos: THREE.BufferGeometry[] }>();
    const keep: THREE.Mesh[] = [];
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      if (m.userData.glass) {
        keep.push(m);
        return;
      }
      const geo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      geo.applyMatrix4(m.matrixWorld);
      for (const name of Object.keys(geo.attributes)) if (name !== "position" && name !== "normal" && name !== "uv") geo.deleteAttribute(name);
      if (!geo.getAttribute("uv")) geo.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(geo.getAttribute("position").count * 2), 2));
      if (!geo.getAttribute("normal")) geo.computeVertexNormals();
      const cast = !m.userData.flat;
      const materials = Array.isArray(m.material) ? m.material : [m.material];
      const parts =
        Array.isArray(m.material) && geo.groups.length
          ? geo.groups.map((gr) => ({ material: materials[gr.materialIndex ?? 0], start: gr.start, count: gr.count }))
          : [{ material: materials[0], start: 0, count: geo.getAttribute("position").count }];
      for (const p of parts) {
        if (!p.material || p.count === 0) continue;
        const piece = p.start === 0 && p.count === geo.getAttribute("position").count ? geo : slice(geo, p.start, p.count);
        piece.clearGroups();
        const key = `${p.material.uuid}|${cast}`;
        const b = buckets.get(key) ?? { material: p.material, cast, geos: [] };
        b.geos.push(piece);
        buckets.set(key, b);
      }
    });
    for (const b of buckets.values()) {
      const merged = mergeGeometries(b.geos, false);
      if (!merged) continue;
      const mesh = new THREE.Mesh(merged, b.material);
      mesh.castShadow = b.cast;
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      this.scene.add(mesh);
      for (const g of b.geos) g.dispose();
    }
    for (const m of keep) {
      m.matrixWorld.decompose(m.position, m.quaternion, m.scale);
      m.castShadow = false;
      m.receiveShadow = false;
      this.scene.add(m);
    }
  }

  private setupComposer() {
    try {
      const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
      const w = Math.max(1, size.x);
      const h = Math.max(1, size.y);
      const target = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4 });
      const composer = new EffectComposer(this.renderer, target);
      composer.addPass(new RenderPass(this.skyScene, this.camera));
      const world = new RenderPass(this.scene, this.camera);
      world.clear = false;
      composer.addPass(world);
      if (this.quality.ao) {
        const gtao = new GTAOPass(this.scene, this.camera, w, h);
        gtao.updateGtaoMaterial({ radius: 0.45, distanceExponent: 1.5, thickness: 1.0, scale: 1.0, samples: 16 });
        gtao.blendIntensity = 0.8;
        // Steam, sleep, glass, rings and the boxes that carry names are not surfaces: keep them out of the shading.
        const pass = gtao as unknown as { scene: THREE.Scene; _visibilityCache: THREE.Object3D[]; _overrideVisibility: () => void };
        pass._overrideVisibility = () => {
          pass.scene.traverse((o) => {
            const material = (o as THREE.Mesh).material;
            const clear = material && !Array.isArray(material) && (material as THREE.Material).transparent;
            if ((o instanceof THREE.Points || o instanceof THREE.Line || o instanceof THREE.Sprite || clear) && o.visible) {
              o.visible = false;
              pass._visibilityCache.push(o);
            }
          });
        };
        composer.addPass(gtao);
        this.gtao = gtao;
      }
      // What can be used within reach glows at its edges.
      const outline = new OutlinePass(new THREE.Vector2(w, h), this.scene, this.camera);
      outline.visibleEdgeColor.copy(this.accent);
      outline.hiddenEdgeColor.copy(this.accent).multiplyScalar(0.35);
      outline.edgeStrength = 4;
      outline.edgeGlow = 0.6;
      outline.edgeThickness = 1.6;
      outline.pulsePeriod = this.opts.reduceMotion ? 0 : 2.2;
      composer.addPass(outline);
      this.outline = outline;
      // What the mouse is over: its edge drawn steady. A thing that only carries a name has an invisible box, shown for this edge alone.
      const hover = new OutlinePass(new THREE.Vector2(w, h), this.scene, this.camera);
      hover.edgeStrength = 5;
      hover.edgeGlow = 0.4;
      hover.edgeThickness = 1.2;
      const draw = hover.render.bind(hover);
      hover.render = (...args: Parameters<OutlinePass["render"]>) => {
        const boxes = hover.selectedObjects.filter((o) => !o.visible);
        for (const o of boxes) o.visible = true;
        draw(...args);
        for (const o of boxes) o.visible = false;
      };
      composer.addPass(hover);
      this.hoverLine = hover;
      const hand = new RenderPass(this.overlay, this.camera);
      hand.clear = false;
      hand.clearDepth = true;
      composer.addPass(hand);
      this.bloom = new UnrealBloomPass(new THREE.Vector2(w / 2, h / 2), this.look.bloom, 0.45, 1.15);
      composer.addPass(this.bloom);
      composer.addPass(new OutputPass());
      this.composer = composer;
    } catch {
      this.composer = null;
    }
  }

  // -------------------------------------------------------------------------
  // Page

  resize(width: number, height: number) {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.renderer.setSize(this.width, this.height, false);
    const aspect = this.width / this.height;
    // About 78 degrees across, whatever the shape of the screen.
    const h = THREE.MathUtils.degToRad(aspect < 1 ? 74 : 80);
    this.baseFov = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(h / 2) / aspect)), 48, 88);
    this.camera.fov = this.baseFov;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    if (this.composer) {
      this.composer.setPixelRatio(this.quality.ratio);
      this.composer.setSize(this.width, this.height);
      const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
      this.gtao?.setSize(size.x, size.y);
      this.outline?.setSize(size.x, size.y);
      this.hoverLine?.setSize(size.x, size.y);
      this.bloom?.setSize(size.x / 2, size.y / 2);
    }
  }

  /** Walking with the stick on a phone: x to the right, y forward, each -1 to 1. */
  setStick(x: number, y: number, run = false) {
    this.stick = { x, y, run };
  }

  /** Where an anchor is on the canvas, in CSS pixels; null when it is behind or out of sight. */
  screenOf(anchor: Anchor): { x: number; y: number } | null {
    let v: THREE.Vector3;
    if (anchor.kind === "figure") {
      v = new THREE.Vector3();
      if (this.held && this.holdIn === "view") {
        this.held.group.getWorldPosition(v);
        v.y += 0.22;
      } else {
        this.fig.root.getWorldPosition(v);
        v.y += 1.75;
      }
    } else {
      v = new THREE.Vector3(anchor.x, anchor.y, anchor.z);
    }
    const toPoint = v.clone().sub(this.camera.position);
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
    if (toPoint.dot(forward) <= 0.05) return null;
    v.project(this.camera);
    if (v.x < -1.15 || v.x > 1.15 || v.y < -1.15 || v.y > 1.15) return null;
    return { x: ((v.x + 1) / 2) * this.width, y: ((1 - v.y) / 2) * this.height };
  }

  get time(): Phase {
    return this.phase;
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.canvas.removeEventListener("pointerdown", this.onDown);
    this.canvas.removeEventListener("pointermove", this.onMove);
    this.canvas.removeEventListener("pointerup", this.onUp);
    this.canvas.removeEventListener("pointercancel", this.onCancel);
    this.canvas.removeEventListener("pointerleave", this.onLeave);
    window.removeEventListener("keydown", this.onKey);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("blur", this.onBlur);
    document.removeEventListener("pointerlockchange", this.onLockChange);
    document.removeEventListener("pointerlockerror", this.onLockError);
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
    for (const t of this.tweens.splice(0)) t.resolve();
    for (const scene of [this.scene, this.overlay, this.skyScene]) {
      scene.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
        for (const m of mats) {
          for (const key of ["map", "emissiveMap"] as const) (m as THREE.MeshStandardMaterial)[key]?.dispose();
          m.dispose();
        }
      });
    }
    this.scene.environment?.dispose();
    for (const t of this.tv.textures.values()) t.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
  }

  /** For tests in development: what the world is doing, where things are on the canvas, and ways to set it up. */
  debug() {
    return {
      phase: this.phase,
      pos: { ...this.pos },
      heading: this.heading,
      area: this.area,
      held: this.held ? `${this.held.food}${this.held.color ? `-${this.held.color}` : ""}` : null,
      bought: this.held?.bought ?? false,
      busy: this.busy,
      posture: this.posture,
      shot: this.shot !== null,
      locked: this.locked,
      aimed: this.aimed,
      tap: (x: number, y: number) => this.tap(x, y),
      place: (x: number, z: number, look?: { x: number; z: number }, pitch = -0.15) => {
        this.pos = { x, z };
        if (look) this.heading = headingTo(this.pos, look);
        this.pitch = pitch;
        this.camK = 1;
        this.area = this.areaAt(this.pos);
      },
      time: (p: Phase) => this.changeTime(p, 0.01),
      speed: (k: number) => {
        this.timeScale = k;
      },
      stick: (x: number, y: number, run = false) => this.setStick(x, y, run),
      running: this.running,
      /** The clouds beneath the island (world positions), to point at through the floor in a test. */
      cloudsBelow: () =>
        this.drift
          .map((c) => c.o.getWorldPosition(new THREE.Vector3()))
          .filter((p) => p.y < -3 && p.x > L.BOUNDS.x0 + 1 && p.x < L.BOUNDS.x1 - 1 && p.z > L.BOUNDS.z0 + 1 && p.z < L.BOUNDS.z1 - 1)
          .map((p) => ({ x: p.x, y: p.y, z: p.z })),
      screen: (x: number, y: number, z: number) => this.screenOf({ kind: "point", x, y, z }),
      /** Turns the view so its middle is on a thing (an item's key), `up` metres above it. */
      aimAt: (key: string, up = 0) => {
        const [food, color] = key.split("-");
        const item = this.items.find((i) => i.food === food && (i.color ?? "") === (color ?? "") && i.state === "spot");
        if (!item) return false;
        const p = item.group.getWorldPosition(new THREE.Vector3());
        this.heading = headingTo(this.pos, { x: p.x, z: p.z });
        this.pitch = Math.atan2(p.y + up - (this.baseY + L.EYE), Math.hypot(p.x - this.pos.x, p.z - this.pos.z));
        return true;
      },
      glowing: () => this.outline?.selectedObjects.length ?? 0,
      hovered: () => {
        const o = this.hoverLine?.selectedObjects[0];
        if (!o) return null;
        const t = o.userData.target as Target | undefined;
        const what = !t ? "panel" : t.kind === "item" ? `item:${t.item.food}` : t.kind === "noun" ? `noun:${t.id}` : t.kind === "bed" || t.kind === "door" ? `${t.kind}:${t.id}` : t.kind;
        return { what, usable: this.hoverLine?.visibleEdgeColor.equals(this.accent) ?? false, cursor: this.canvas.style.cursor };
      },
      pick: (x: number, y: number) => {
        const hit = this.pick(x, y);
        if (!hit) return null;
        const t = hit.target;
        return t.kind === "item" ? `item:${t.item.food}` : t.kind === "noun" ? `noun:${t.id}` : t.kind === "bed" || t.kind === "door" ? `${t.kind}:${t.id}` : t.kind;
      },
      where: (key: string) => {
        const [food, color] = key.split("-");
        const item = this.items
          .filter((i) => i.food === food && (i.color ?? "") === (color ?? "") && i.state !== "gone" && i.state !== "held")
          .sort((a, b) => Math.hypot(this.pos.x - a.spot.at.x, this.pos.z - a.spot.at.z) - Math.hypot(this.pos.x - b.spot.at.x, this.pos.z - b.spot.at.z))[0];
        if (item) {
          const p = new THREE.Vector3();
          item.group.getWorldPosition(p);
          return this.screenOf({ kind: "point", x: p.x, y: p.y + 0.12, z: p.z });
        }
        const points: Record<string, L.P3> = {
          bed: { x: 3.35, y: 0.6, z: -5.2 },
          sofa: { x: 6.7, y: 0.5, z: -4.3 },
          tv: { x: 6.7, y: 1.25, z: -6.6 },
          clock: L.CLOCK_AT.face,
          counter: { x: 13.7, y: 0.9, z: -3.2 },
          gym: { x: L.PLACES_AT.gym.door.x, y: 1.0, z: L.GYM.z1 },
          cafeteria: { x: L.PLACES_AT.cafeteria.door.x, y: 1.0, z: L.CAFETERIA.z1 },
          table: { x: 9.1, y: 0.7, z: -2.2 },
          plant: { x: L.PLANT.x, y: 0.9, z: L.PLANT.z },
          lamp: { x: L.LAMP.x, y: 1.6, z: L.LAMP.z },
        };
        if (key === "held" && this.held) {
          const v = new THREE.Vector3();
          this.held.group.getWorldPosition(v);
          return this.screenOf({ kind: "point", x: v.x, y: v.y + 0.05, z: v.z });
        }
        return points[key] ? this.screenOf({ kind: "point", ...points[key] }) : null;
      },
    };
  }

  // -------------------------------------------------------------------------
  // Looking and pointing

  private down: { id: number; x: number; y: number; lx: number; ly: number; t: number; drag: boolean } | null = null;

  // On a PC the mouse looks round as in a block game, without a button held: a click on the world captures it, Esc
  // sets it free (for the list beside, or a name's sheet). While captured, a click is on the middle of the view, where
  // a small mark is. Where capturing is refused (twice), the mouse drags to look and clicks where it points, as on a phone.
  private locked = false;
  private lockFails = 0;
  private unlockedAt = -Infinity;
  private aimed: "use" | "name" | null = null;

  /** Whether the mouse can be captured here. */
  private lockable() {
    return typeof this.canvas.requestPointerLock === "function" && this.lockFails < 2 && window.matchMedia("(pointer: fine)").matches;
  }

  private lock() {
    // Just after Esc a browser refuses for a moment: that is no failure.
    if (performance.now() - this.unlockedAt < 1300) return;
    try {
      void Promise.resolve(this.canvas.requestPointerLock()).catch(this.onLockError);
    } catch {
      this.onLockError();
    }
  }

  private readonly onLockChange = () => {
    const locked = document.pointerLockElement === this.canvas;
    if (locked === this.locked) return;
    this.locked = locked;
    this.lockFails = 0;
    // The click that captured the mouse does nothing more.
    this.down = null;
    this.mouse = null;
    this.lastHover = 0;
    if (!locked) {
      this.unlockedAt = performance.now();
      if (this.hoverLine) this.hoverLine.selectedObjects = [];
      this.aim(null);
    }
    this.canvas.style.cursor = locked ? "none" : this.lockable() ? "pointer" : "grab";
    this.opts.events.look(locked, this.lockable());
  };

  private readonly onLockError = () => {
    this.lockFails++;
    if (!this.lockable()) {
      this.canvas.style.cursor = "grab";
      this.opts.events.look(false, false);
    }
  };

  private aim(on: "use" | "name" | null) {
    if (on === this.aimed) return;
    this.aimed = on;
    this.opts.events.aim(on);
  }

  private readonly onDown = (e: PointerEvent) => {
    if (this.locked) {
      if (e.button !== 0) return;
      // A name floating at the middle of the view is opened by the page; anything else there is tapped.
      const rect = this.canvas.getBoundingClientRect();
      if (this.opts.events.pressName(rect.left + this.width / 2, rect.top + this.height / 2)) return;
      void this.tap(this.width / 2, this.height / 2);
      return;
    }
    if (this.down) return;
    if (e.pointerType === "mouse" && this.lockable()) {
      if (e.button === 0) this.lock();
      if (performance.now() - this.unlockedAt < 1300) return;
    }
    this.down = { id: e.pointerId, x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, t: performance.now(), drag: false };
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
      // Not capturable (an old browser): looking still works while the pointer stays on the world.
    }
  };

  private readonly onMove = (e: PointerEvent) => {
    if (this.locked) {
      // Some browsers send one jump as the mouse is captured.
      if (this.shot || Math.abs(e.movementX) > 300 || Math.abs(e.movementY) > 300) return;
      this.heading -= e.movementX * LOOK_K;
      this.pitch = THREE.MathUtils.clamp(this.pitch - e.movementY * LOOK_K, -1.05, 0.8);
      return;
    }
    const d = this.down;
    if (!d || d.id !== e.pointerId) {
      if (e.pointerType === "mouse" && !this.lockable()) this.hover(e);
      return;
    }
    const dx = e.clientX - d.lx;
    const dy = e.clientY - d.ly;
    d.lx = e.clientX;
    d.ly = e.clientY;
    if (!d.drag && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8) {
      d.drag = true;
      if (this.hoverLine) this.hoverLine.selectedObjects = [];
    }
    if (d.drag && !this.shot) {
      const k = e.pointerType === "touch" ? 0.0068 : 0.0052;
      this.heading -= dx * k;
      this.pitch = THREE.MathUtils.clamp(this.pitch - dy * k * 0.85, -1.05, 0.8);
    }
  };

  private readonly onUp = (e: PointerEvent) => {
    const d = this.down;
    if (!d || d.id !== e.pointerId) return;
    this.down = null;
    if (d.drag || performance.now() - d.t > 700) return;
    const rect = this.canvas.getBoundingClientRect();
    void this.tap(e.clientX - rect.left, e.clientY - rect.top);
  };

  private readonly onCancel = () => {
    this.down = null;
  };
  private readonly onLeave = () => {
    if (this.locked) return;
    this.mouse = null;
    this.canvas.style.cursor = this.lockable() ? "pointer" : "grab";
    if (this.hoverLine) this.hoverLine.selectedObjects = [];
  };

  private readonly onKey = (e: KeyboardEvent) => {
    const el = e.target as HTMLElement | null;
    if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) return;
    const k = e.key.toLowerCase();
    if (["w", "a", "s", "d", "shift", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(k)) {
      // W again soon after letting it go: running, until it is let go.
      if (k === "w" && !e.repeat && performance.now() - this.wUpAt < 320) this.wTwice = true;
      this.keys.add(k);
      if (k.startsWith("arrow")) e.preventDefault();
    }
  };
  private readonly onKeyUp = (e: KeyboardEvent) => {
    const k = e.key.toLowerCase();
    this.keys.delete(k);
    if (k === "w") {
      this.wTwice = false;
      this.wUpAt = performance.now();
    }
  };
  private readonly onBlur = () => {
    this.keys.clear();
    this.wTwice = false;
  };

  private lastHover = 0;
  /** A mouse over something: where it is, looked at again as the learner walks (what is under it changes, and how near it is). */
  private hover(e: PointerEvent) {
    const rect = this.canvas.getBoundingClientRect();
    this.mouse = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    this.lastHover = 0;
    this.hoverNow();
  }

  /** What the mouse is over (captured: the middle of the view) gets its edge drawn: the accent when a tap would use it, white when a tap would say its name. */
  private hoverNow() {
    const now = performance.now();
    if (now - this.lastHover < 100) return;
    this.lastHover = now;
    const at = this.locked ? { x: this.width / 2, y: this.height / 2 } : this.mouse;
    const hit = at && !this.busy && !this.shot && this.camK >= 1 && !this.down?.drag ? this.pick(at.x, at.y) : null;
    const usable = hit ? this.usableNow(hit.target) : false;
    if (this.locked) this.aim(hit ? (usable ? "use" : "name") : null);
    else if (this.mouse) this.canvas.style.cursor = hit ? "pointer" : "grab";
    const line = this.hoverLine;
    if (!line) return;
    if (!hit || hit.object === this.sky.dome || (hit.target.kind === "item" && hit.target.item.state === "held")) {
      line.selectedObjects = [];
      return;
    }
    // A door across the street is used by its own panel; from afar its name is the whole building.
    const object = hit.target.kind === "door" && usable ? this.doors[hit.target.id].panel : hit.object;
    if (line.selectedObjects[0] !== object) this.lastGlow = 0;
    line.selectedObjects = [object];
    line.visibleEdgeColor.copy(usable ? this.accent : HOVER_NAME);
    line.hiddenEdgeColor.copy(usable ? this.accent : HOVER_NAME).multiplyScalar(0.3);
    // A thing to use stands out, steady and wide, from the others pulsing round it (it leaves their glow meanwhile);
    // a thing to name is only traced. Both stay under the bloom, which would tint the thing itself.
    line.edgeStrength = usable ? 5.5 : 2.2;
    line.edgeGlow = usable ? 1.0 : 0.2;
    line.edgeThickness = usable ? 3 : 1.0;
  }

  /** Whether a tap here would do something with it (and not only say its name). */
  private usableNow(target: Target): boolean {
    switch (target.kind) {
      case "item":
        if (target.item.state === "held") return !target.item.shelf || target.item.bought;
        return Math.hypot(this.pos.x - target.item.spot.at.x, this.pos.z - target.item.spot.at.z) <= REACH;
      case "counter":
        return Boolean(this.held?.shelf && !this.held.bought && toRect(this.pos, L.COUNTER) <= REACH + 0.3);
      case "bed":
        return toRect(this.pos, target.id === "bed" ? L.BED : L.SOFA) <= REACH + 0.3;
      case "tv":
        return toRect(this.pos, L.TV_STAND) <= REACH + 0.6;
      case "clock":
        return Math.hypot(this.pos.x - L.CLOCK_AT.face.x, this.pos.z - L.CLOCK_AT.face.z) <= REACH + 0.4;
      case "door":
        return this.nearDoor(target.id);
      case "noun":
        return false;
    }
  }

  private targetOf(o: THREE.Object3D | null): { target: Target; object: THREE.Object3D } | null {
    for (let x = o; x; x = x.parent) if (x.userData.target) return { target: x.userData.target as Target, object: x };
    return null;
  }

  private ndc(x: number, y: number) {
    return new THREE.Vector2((x / this.width) * 2 - 1, -(y / this.height) * 2 + 1);
  }

  /** What a tap points at, and where (for its name to float). Nothing through a wall. */
  private pick(x: number, y: number): { target: Target; object: THREE.Object3D; point: THREE.Vector3 } | null {
    this.raycaster.setFromCamera(this.ndc(x, y), this.camera);
    // The thing in hand first: it is drawn over everything, and gets a generous place to tap.
    if (this.held && this.holdIn === "view") {
      const v = new THREE.Vector3();
      this.held.group.getWorldPosition(v);
      const s = this.screenOf({ kind: "point", x: v.x, y: v.y + 0.08, z: v.z });
      if (this.raycaster.intersectObject(this.held.group, true).length || (s && Math.hypot(s.x - x, s.y - y) < Math.max(70, this.width * 0.09))) {
        return { target: { kind: "item", item: this.held }, object: this.held.group, point: v };
      }
    }
    const wallAt = this.wallDistance(this.raycaster.ray);
    // Nor through the ground: the clouds beneath the island are not touched through the floor.
    const solidAt = Math.min(wallAt, this.groundDistance(this.raycaster.ray));
    for (const hit of this.raycaster.intersectObjects(this.pickables, true)) {
      if (hit.distance > solidAt + 0.05) break;
      const t = this.targetOf(hit.object);
      if (!t) continue;
      if (t.target.kind === "item" && (!t.target.item.group.visible || t.target.item.state === "gone")) continue;
      return { ...t, point: hit.point };
    }
    // Small things: the nearest one within reach of a finger.
    let best: { target: Target; object: THREE.Object3D; point: THREE.Vector3 } | null = null;
    let bestD = 30;
    for (const item of this.items) {
      if (!item.group.visible || item.state !== "spot") continue;
      const p = new THREE.Vector3();
      item.group.getWorldPosition(p);
      p.y += 0.15;
      if (p.distanceTo(this.camera.position) > wallAt) continue;
      const s = this.screenOf({ kind: "point", x: p.x, y: p.y, z: p.z });
      if (!s) continue;
      const dist = Math.hypot(s.x - x, s.y - y);
      if (dist < bestD) {
        bestD = dist;
        best = { target: { kind: "item", item }, object: item.group, point: p };
      }
    }
    if (best) return best;
    // Up into the open: the sky.
    if (this.raycaster.ray.direction.y > 0.08 && !Number.isFinite(wallAt)) {
      return { target: { kind: "noun", id: "sky" }, object: this.sky.dome, point: this.raycaster.ray.at(9, new THREE.Vector3()) };
    }
    return null;
  }

  /** How far along a ray the island's ground is (Infinity past its edge, where the clouds below can be pointed at). */
  private groundDistance(ray: THREE.Ray): number {
    if (ray.direction.y > -1e-4) return Infinity;
    const t = ray.origin.y / -ray.direction.y;
    const x = ray.origin.x + ray.direction.x * t;
    const z = ray.origin.z + ray.direction.z * t;
    const r = L.ISLAND;
    return x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1 ? t : Infinity;
  }

  /** How far along a ray the first wall (or building, or ceiling) is. */
  private wallDistance(ray: THREE.Ray): number {
    let best = Infinity;
    const p = new THREE.Vector3();
    for (const b of this.blockers) {
      if (b.containsPoint(ray.origin)) continue;
      if (ray.intersectBox(b, p)) best = Math.min(best, p.distanceTo(ray.origin));
    }
    return best;
  }

  private nearDoor(id: "gym" | "cafeteria") {
    const d = L.PLACES_AT[id].door;
    return Math.hypot(this.pos.x - d.x, this.pos.z - d.z) <= REACH + 1.2;
  }

  private named(noun: NounId, point: THREE.Vector3, color?: Color) {
    this.opts.events.name(`${noun}${color ? `-${color}` : ""}`, noun, color, { kind: "point", x: point.x, y: point.y + 0.3, z: point.z }, false);
  }

  private async tap(x: number, y: number) {
    if (this.disposed) return;
    // A tap during the first view skips it.
    if (this.camK < 1 && !this.shot && !this.busy) {
      this.camK = 1;
      return;
    }
    if (this.busy) return;
    const hit = this.pick(x, y);
    if (!hit) return;
    const { target, point } = hit;
    this.ripple3(point);
    const usable = this.usableNow(target);
    switch (target.kind) {
      case "item": {
        const item = target.item;
        if (item.state === "held") return this.use(item);
        if (!usable) return this.named(item.food, point, item.color);
        this.putBack();
        return this.take(item);
      }
      case "counter":
        return usable && this.held ? this.buy(this.held) : this.named("counter", point);
      case "bed":
        return usable ? this.sleep(target.id) : this.named(target.id, point);
      case "tv":
        return usable ? this.watch() : this.named("tv", point);
      case "clock":
        return usable ? this.turnClock() : this.named("clock", point);
      case "door":
        return usable ? this.goInto(target.id) : this.named(target.id, point);
      case "noun":
        return this.named(target.id, point);
    }
  }

  // -------------------------------------------------------------------------
  // Acts

  /** Where the learner is, for a sentence: the room or place they are in. */
  private areaAt(p: L.V2): At {
    if (L.inside(L.HOME, p)) return "home";
    if (L.inside(L.STORE, p)) return "store";
    if (L.inside(L.PARK, p, -0.1)) return "park";
    return "street";
  }

  /** The camera steps out to a place chosen for the act, looking at `look`. */
  private stepOut(look: THREE.Vector3, pos: THREE.Vector3) {
    this.setShot({ pos, look });
  }

  /**
   * Where the camera can stand to show the learner from the front: not behind a wall or furniture, and not over a table
   * or a shelf with things right before the lens. Ahead of them if it can; otherwise round them, and `heading` is where
   * they turn to face it (a three-quarter view), when they may turn.
   */
  private clearShot(look: THREE.Vector3, distance: number, height: number, mayTurn: boolean): { pos: THREE.Vector3; heading: number | null } {
    const clear = (h: number, strict: boolean) => {
      const cand = new THREE.Vector3(look.x + Math.sin(h) * distance, height, look.z + Math.cos(h) * distance);
      if (cand.x < L.BOUNDS.x0 || cand.x > L.BOUNDS.x1) return null;
      const dir = cand.clone().sub(look);
      const len = dir.length();
      const ray = new THREE.Ray(look.clone(), dir.normalize());
      const hit = new THREE.Vector3();
      if (this.wallDistance(ray) <= len + 0.15) return null;
      if (this.furniture.some((b) => !b.containsPoint(look) && ray.intersectBox(b, hit) && hit.distanceTo(look) < len)) return null;
      if (strict) {
        const over = this.furniture.some((b) => cand.x > b.min.x - 0.3 && cand.x < b.max.x + 0.3 && cand.z > b.min.z - 0.3 && cand.z < b.max.z + 0.3);
        const things = this.items.some((i) => i.state === "spot" && i.group.visible && Math.hypot(i.spot.at.x - cand.x, i.spot.at.z - cand.z) < 0.9);
        if (over || things) return null;
      }
      return cand;
    };
    const ahead = [0.55, -0.55, 0.9, -0.9, 0.25, -0.25, 1.3, -1.3];
    for (const a of ahead) {
      const pos = clear(this.heading + a, true);
      if (pos) return { pos, heading: null };
    }
    if (mayTurn) {
      const round = Array.from({ length: 16 }, (_, i) => (i / 16) * Math.PI * 2).sort(
        (a, b) => Math.abs(wrap(a - this.heading)) - Math.abs(wrap(b - this.heading)),
      );
      for (const h of round) {
        const pos = clear(h, true);
        if (pos) return { pos, heading: h - 0.55 };
      }
    }
    for (const a of ahead) {
      const pos = clear(this.heading + a, false);
      if (pos) return { pos, heading: null };
    }
    return { pos: new THREE.Vector3(look.x + 0.4, look.y + 1.4, look.z + 0.6), heading: null };
  }

  private setShot(shot: { pos: THREE.Vector3; look: THREE.Vector3 } | null, dur = 0.75) {
    this.camFrom.pos.copy(this.camera.position);
    this.camFrom.quat.copy(this.camera.quaternion);
    this.shot = shot;
    this.camK = this.opts.reduceMotion ? 1 : 0;
    this.camStart = this.now();
    this.camDur = dur;
  }

  private async back() {
    this.setShot(null);
    await this.wait(this.opts.reduceMotion ? 0 : 0.7);
  }

  /** The thing in hand: in view (first person) or in the learner's hand (when the camera has stepped out). */
  private holdTo(where: "view" | "figure") {
    const item = this.held;
    this.holdIn = where;
    if (!item) return;
    const parent = where === "view" ? this.viewHand : this.fig.hand;
    parent.add(item.group);
    item.group.position.set(0, 0, 0);
    item.group.rotation.set(0, where === "view" ? -0.5 : 0, 0);
    item.group.scale.setScalar(where === "view" ? 0.95 : M.THING_SCALE);
  }

  private async take(item: Item) {
    this.busy = true;
    try {
      const from = new THREE.Vector3();
      item.group.getWorldPosition(from);
      this.scene.attach(item.group);
      await this.tween(0.38, (k) => {
        const to = this.viewHand.getWorldPosition(new THREE.Vector3());
        item.group.position.lerpVectors(from, to, k);
        item.group.position.y += Math.sin(k * Math.PI) * 0.2;
      });
      item.state = "held";
      this.held = item;
      this.holdTo("view");
      this.opts.events.hold(item.food);
      this.opts.events.name(`${item.food}${item.color ? `-${item.color}` : ""}`, item.food, item.color, { kind: "figure" }, true);
    } finally {
      this.busy = false;
    }
  }

  /** The thing held goes back where it was (a thing taken from the shelf and not bought is no longer the learner's). */
  private putBack() {
    const item = this.held;
    if (!item) return;
    this.scene.add(item.group);
    item.group.position.set(item.spot.at.x, item.spot.y, item.spot.at.z);
    item.group.rotation.set(0, 0, 0);
    item.group.scale.setScalar(M.THING_SCALE);
    item.state = "spot";
    item.bought = false;
    this.held = null;
    this.opts.events.unname(`${item.food}${item.color ? `-${item.color}` : ""}`);
    this.opts.events.hold(null);
  }

  private async use(item: Item) {
    if (this.busy) return;
    if (item.shelf && !item.bought) {
      // Not the learner's yet: the counter glows (see the loop); a ripple there too.
      this.ripple({ x: L.COUNTER_AT.place.x + 0.6, z: L.COUNTER_AT.place.z }, 1.2, L.COUNTER_H + 0.02);
      return;
    }
    const verb = FOOD_VERB[item.food];
    const at: At = this.posture === "sit" ? "sofa" : this.area;
    this.busy = true;
    const before = this.heading;
    try {
      const look = new THREE.Vector3(this.pos.x, this.baseY + 1.0, this.pos.z);
      const shot = this.clearShot(look, 1.9, this.baseY + 1.6, this.posture === "stand");
      this.stepOut(look, shot.pos);
      // At a table, the camera goes round to the open side and the learner turns to it.
      const turned = shot.heading;
      if (turned !== null) void this.tween(0.5, (k) => (this.heading = before + wrap(turned - before) * k));
      this.holdTo("figure");
      await this.wait(0.6);
      const start = item.group.position.clone();
      const mouth = this.fig.mouth.position.clone().sub(this.fig.hand.position);
      await this.tween(0.35, (k) => item.group.position.lerpVectors(start, mouth, k));
      this.opts.events.said({ verb, food: item.food, color: item.color, at, time: this.phase });
      await this.tween(1.1, (k) => {
        if (verb === "drink") {
          const tilt = Math.sin(Math.min(1, k * 1.5) * Math.PI);
          this.fig.head.rotation.x = -tilt * 0.35;
          item.group.rotation.x = -tilt * 0.9;
        } else {
          this.fig.head.rotation.x = Math.abs(Math.sin(k * Math.PI * 3)) * 0.2;
        }
        item.group.scale.setScalar(M.THING_SCALE * (1 - ease(Math.max(0, (k - 0.35) / 0.65))));
      });
      this.fig.head.rotation.x = 0;
      this.scene.add(item.group);
      item.group.visible = false;
      item.state = "gone";
      item.bought = false;
      item.back = this.now() + 6;
      this.held = null;
      this.opts.events.unname(`${item.food}${item.color ? `-${item.color}` : ""}`);
      this.opts.events.hold(null);
      await this.wait(0.7);
      // Back to their eyes, looking where they looked before.
      const now = this.heading;
      const turnBack = this.tween(0.5, (k) => (this.heading = now + wrap(before - now) * k));
      await this.back();
      await turnBack;
    } finally {
      this.busy = false;
    }
  }

  private async buy(item: Item) {
    this.busy = true;
    try {
      // From inside the shop, so the counter and the learner are both in view.
      this.heading = headingTo(this.pos, { x: L.COUNTER_AT.place.x, z: L.COUNTER_AT.place.z });
      this.stepOut(new THREE.Vector3(14.1, 0.95, -3.45), new THREE.Vector3(15.7, 1.8, -1.5));
      this.holdTo("figure");
      await this.wait(0.6);
      this.scene.attach(item.group);
      const from = item.group.position.clone();
      const to = new THREE.Vector3(L.COUNTER_AT.place.x, L.COUNTER_AT.place.y, L.COUNTER_AT.place.z);
      await this.tween(0.34, (k) => {
        item.group.position.lerpVectors(from, to, k);
        item.group.position.y += Math.sin(k * Math.PI) * 0.2;
      });
      this.ripple({ x: L.COUNTER_AT.register.x, z: L.COUNTER_AT.register.z }, 0.7, L.COUNTER_H + 0.2);
      this.opts.events.said({ verb: "buy", food: item.food, color: item.color, at: "store", time: this.phase });
      await this.wait(0.8);
      this.fig.hand.attach(item.group);
      const back = item.group.position.clone();
      await this.tween(0.34, (k) => {
        item.group.position.copy(back).multiplyScalar(1 - k);
        item.group.position.y += Math.sin(k * Math.PI) * 0.2;
      });
      item.group.position.set(0, 0, 0);
      item.bought = true;
      await this.wait(0.4);
      this.setShot(null);
      await this.wait(0.35);
      this.holdTo("view");
      await this.wait(0.35);
    } finally {
      this.busy = false;
    }
  }

  private async sleep(id: L.BedId) {
    const at = L.BEDS_AT[id];
    this.putBack();
    this.busy = true;
    try {
      const look = new THREE.Vector3(at.hint.x, at.y + 0.2, at.hint.z);
      const pos = id === "bed" ? new THREE.Vector3(4.75, 2.3, -3.55) : new THREE.Vector3(7.9, 2.15, -2.75);
      this.stepOut(look, pos);
      await this.wait(0.6);
      const from = { ...this.pos };
      const fromHeading = this.heading;
      await this.tween(0.65, (k) => {
        this.pos = { x: from.x + (at.lie.x - from.x) * k, z: from.z + (at.lie.z - from.z) * k };
        this.baseY = at.y * k + Math.sin(k * Math.PI) * 0.25;
        this.heading = fromHeading + wrap(at.yaw - fromHeading) * k;
        this.fig.body.rotation.x = (-Math.PI / 2) * k;
      });
      this.posture = "lie";
      this.sleeping = true;
      this.opts.events.said({ verb: "sleep", at: id, time: this.phase });
      await this.wait(1.4);
      if (this.phase !== "night") await this.changeTime("night", 0.9);
      await this.wait(0.8);
      await this.changeTime("morning", 1.4);
      this.sleeping = false;
      await this.tween(0.55, (k) => {
        this.pos = { x: at.lie.x + (at.approach.x - at.lie.x) * k, z: at.lie.z + (at.approach.z - at.lie.z) * k };
        this.baseY = at.y * (1 - k) + Math.sin(k * Math.PI) * 0.2;
        this.fig.body.rotation.x = (-Math.PI / 2) * (1 - k);
      });
      this.baseY = 0;
      this.fig.body.rotation.x = 0;
      this.posture = "stand";
      this.heading = headingTo(this.pos, { x: 8, z: -1.5 });
      this.pitch = -0.1;
      await this.back();
    } finally {
      this.sleeping = false;
      this.busy = false;
    }
  }

  private async watch() {
    this.busy = true;
    try {
      this.tvOn();
      this.stepOut(new THREE.Vector3(L.TV_AT.seat.x, 0.95, L.TV_AT.seat.z), new THREE.Vector3(7.85, 1.45, -6.05));
      await this.wait(0.55);
      const from = { ...this.pos };
      const fromHeading = this.heading;
      await this.tween(0.55, (k) => {
        this.pos = { x: from.x + (L.TV_AT.seat.x - from.x) * k, z: from.z + (L.TV_AT.seat.z - from.z) * k };
        this.baseY = L.TV_AT.seatY * k;
        this.heading = fromHeading + wrap(Math.PI - fromHeading) * k;
      });
      this.posture = "sit";
      this.opts.events.name(TV_PROGRAM[this.phase], TV_PROGRAM[this.phase], undefined, { kind: "point", ...L.TV_AT.label }, false);
      this.opts.events.said({ verb: "watch", program: TV_PROGRAM[this.phase], time: this.phase });
      await this.wait(1.6);
      this.pitch = -0.05;
      await this.back();
    } finally {
      this.busy = false;
    }
  }

  private async standUp() {
    if (this.posture !== "sit" || this.busy) return;
    this.busy = true;
    try {
      const from = { ...this.pos };
      const to = L.TV_AT.approach;
      await this.tween(0.35, (k) => {
        this.pos = { x: from.x + (to.x - from.x) * k, z: from.z + (to.z - from.z) * k };
        this.baseY = L.TV_AT.seatY * (1 - k);
      });
      this.baseY = 0;
      this.posture = "stand";
      this.tvOff();
    } finally {
      this.busy = false;
    }
  }

  private async turnClock() {
    this.busy = true;
    try {
      this.opts.events.name("clock", "clock", undefined, { kind: "point", x: L.CLOCK_AT.face.x, y: L.CLOCK_AT.face.y + 0.5, z: L.CLOCK_AT.face.z + 0.1 }, false);
      await this.changeTime(PHASES[(PHASES.indexOf(this.phase) + 1) % PHASES.length], 1.1);
    } finally {
      this.busy = false;
    }
  }

  /** Going into a building across the street: the camera steps out, the learner goes in, and comes back out. */
  private async goInto(id: "gym" | "cafeteria") {
    const at = L.PLACES_AT[id];
    this.putBack();
    this.busy = true;
    try {
      this.stepOut(new THREE.Vector3(at.door.x, 1.0, at.door.z), new THREE.Vector3(at.approach.x + 2.4, 1.75, at.approach.z + 3.6));
      const from = { ...this.pos };
      // Into place before the door, while the camera moves.
      await this.tween(0.6, (k) => {
        this.pos = { x: from.x + (at.approach.x - from.x) * k, z: from.z + (at.approach.z - from.z) * k };
      });
      const door = this.doors[id];
      await this.tween(0.35, (k) => {
        door.panel.position.x = door.panel.userData.x + 0.92 * k;
      });
      const start = { ...this.pos };
      this.heading = Math.PI;
      this.moving = true;
      await this.tween(1.0, (k) => {
        this.pos = { x: start.x + (at.inside.x - start.x) * k, z: start.z + (at.inside.z - start.z) * k };
        this.walkCycle += 0.15;
      });
      this.moving = false;
      this.opts.events.said({ verb: "go", to: id, time: this.phase });
      await this.wait(1.8);
      this.heading = 0;
      this.moving = true;
      await this.tween(1.0, (k) => {
        this.pos = { x: at.inside.x + (start.x - at.inside.x) * k, z: at.inside.z + (start.z - at.inside.z) * k };
        this.walkCycle += 0.15;
      });
      this.moving = false;
      await this.tween(0.35, (k) => {
        door.panel.position.x = door.panel.userData.x + 0.92 * (1 - k);
      });
      this.heading = 0;
      this.pitch = -0.05;
      this.area = this.areaAt(this.pos);
      await this.back();
    } finally {
      this.moving = false;
      this.busy = false;
    }
  }

  // -------------------------------------------------------------------------
  // Time of day

  private applyPhase(phase: Phase) {
    this.phase = phase;
    for (const item of this.items) if (item.state === "gone") item.back = Math.min(item.back, this.now() + 1);
    if (this.tv.on) this.tvOn();
    this.opts.events.phase(phase);
  }

  private applyLook() {
    const m = this.look;
    this.sky.set({ top: m.top, horizon: m.horizon, bottom: m.bottom, sun: m.sun }, m.sunDir, m.lamps);
    (this.scene.fog as THREE.Fog).color.copy(m.horizon);
    for (const [hemi, sun] of [
      [this.hemi, this.sun],
      [this.overlayHemi, this.overlaySun],
    ] as const) {
      hemi.color.copy(m.hemiSky);
      hemi.groundColor.copy(m.hemiGround);
      hemi.intensity = m.hemi;
      sun.color.copy(m.sun);
      sun.intensity = m.sunI;
    }
    this.overlaySun.position.copy(m.sunDir).multiplyScalar(10);
    this.scene.environmentIntensity = m.env;
    this.overlay.environmentIntensity = m.env + 0.15;
    if (this.bloom) this.bloom.strength = m.bloom;
    const lit = m.lamps;
    this.glow.lamp.emissiveIntensity = 0.15 + 3.4 * lit;
    this.glow.windows.color.copy(m.glass);
    this.glow.windows.emissiveIntensity = 1.5 * lit;
    for (const s of this.glow.signs) s.emissiveIntensity = 0.2 + 0.9 * lit;
    this.glow.car.emissiveIntensity = 0.2 + 3 * lit;
    this.glow.shade.emissiveIntensity = 2.4 * lit;
    // At night the room is lit from inside: warm, and a little lower than by day.
    this.glow.homeLight.emissiveIntensity = 0.3 + 0.7 * lit;
    this.lights.homeCeiling.intensity = 7 - 1.5 * lit;
    this.lights.homeFill.intensity = 4 - 1.5 * lit;
    this.lights.homeLamp.intensity = 4 * lit;
    this.lights.store.intensity = 8 + 3 * lit;
    for (const s of this.lights.street) s.intensity = 14 * lit;
    this.cloudMat.color.copy(m.cloud);
    this.cloudMat.emissive.copy(m.cloud);
  }

  private async changeTime(phase: Phase, dur: number) {
    const from = mixOf(LOOK.morning);
    lerpMix(from, this.look, this.look, 0);
    const to = mixOf(LOOK[phase]);
    const fromAngle = this.clockHand.rotation.z;
    let toAngle = handAngle(phase);
    while (toAngle > fromAngle - 0.01) toAngle -= Math.PI * 2;
    this.applyPhase(phase);
    await this.tween(dur, (k) => {
      lerpMix(this.look, from, to, k);
      this.applyLook();
      this.clockHand.rotation.z = fromAngle + (toAngle - fromAngle) * k;
    });
    lerpMix(this.look, to, to, 0);
    this.applyLook();
    this.clockHand.rotation.z = handAngle(phase);
  }

  private tvOn() {
    const id = TV_PROGRAM[this.phase];
    let texture = this.tv.textures.get(id);
    if (!texture) {
      texture = program(id);
      this.tv.textures.set(id, texture);
    }
    this.tv.screen.map = texture;
    this.tv.screen.emissiveMap = texture;
    this.tv.screen.color.set(0xffffff);
    this.tv.screen.emissiveIntensity = 1.15;
    this.tv.screen.needsUpdate = true;
    this.tv.on = true;
  }

  private tvOff() {
    if (!this.tv.on) return;
    this.tv.screen.map = null;
    this.tv.screen.emissiveMap = null;
    this.tv.screen.color.set(0x0b1020);
    this.tv.screen.emissiveIntensity = 0;
    this.tv.screen.needsUpdate = true;
    this.tv.on = false;
  }

  // -------------------------------------------------------------------------
  // Moving

  private now() {
    return (performance.now() / 1000) * this.timeScale;
  }

  private tween(dur: number, fn: (k: number) => void): Promise<void> {
    const d = this.opts.reduceMotion ? Math.min(dur, 0.12) : dur;
    return new Promise((resolve) => this.tweens.push({ start: this.now(), dur: Math.max(0.001, d), fn, resolve }));
  }

  private wait(s: number) {
    return new Promise<void>((resolve) => this.tweens.push({ start: this.now(), dur: Math.max(0.001, s), fn: () => {}, resolve }));
  }

  private ripple(p: L.V2, scale = 1, y = 0.08) {
    if (this.opts.reduceMotion) return;
    const m = M.ring(this.accent);
    m.position.set(p.x, y, p.z);
    m.scale.setScalar(scale);
    m.userData.scale = scale;
    this.scene.add(m);
    this.ripples.push({ mesh: m, start: this.now() });
  }

  /** A small ripple where a tap landed (on the floor beneath it). */
  private ripple3(p: THREE.Vector3) {
    if (p.distanceTo(this.camera.position) > 25) return;
    this.ripple({ x: p.x, z: p.z }, 0.45, Math.max(0.08, p.y < 1.4 ? p.y + 0.01 : 0.08));
  }

  private popIn(item: Item) {
    item.group.scale.setScalar(0.01);
    void this.tween(0.45, (k) => item.group.scale.setScalar(M.THING_SCALE * ease(k)));
  }

  private readonly loop = (ms: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const now = ms / 1000;
    const dt = Math.min(0.1, Math.max(0, now - this.last)) * this.timeScale;
    this.last = now;
    const t = this.now();

    this.walk(dt);
    this.runK += ((this.running ? 1 : 0) - this.runK) * Math.min(1, dt * 6);
    for (const tw of [...this.tweens]) {
      const k = Math.min(1, (t - tw.start) / tw.dur);
      tw.fn(ease(k));
      if (k >= 1) {
        this.tweens.splice(this.tweens.indexOf(tw), 1);
        tw.resolve();
      }
    }
    this.things(t);
    this.storeDoorway(dt);
    this.places();
    this.traffic(dt);
    this.poseFigure(t, dt);
    this.moveCamera();
    this.effects(t, dt);
    this.glowNear();
    if (this.mouse || this.locked) this.hoverNow();

    // The sun follows the learner, so its shadows are sharp wherever they are.
    const tx = Math.round(this.pos.x);
    const tz = Math.round(this.pos.z);
    this.sun.target.position.set(tx, 0, tz);
    this.sun.position.set(tx + this.look.sunDir.x * 45, Math.max(4, this.look.sunDir.y * 45), tz + this.look.sunDir.z * 45);
    this.sky.update(this.camera.position, t);

    this.keepUp(ms);
    if (this.composer) this.composer.render(dt);
    else {
      this.renderer.autoClear = true;
      this.renderer.render(this.skyScene, this.camera);
      this.renderer.autoClear = false;
      this.renderer.render(this.scene, this.camera);
      this.renderer.clearDepth();
      this.renderer.render(this.overlay, this.camera);
    }
    this.opts.events.frame();
  };

  /**
   * A device that cannot keep up (two seconds well under 30 frames a second) is spared, a step at a time: first the
   * shading of corners, then sharpness on a dense screen, then the glow.
   */
  private keepUp(ms: number) {
    if (this.lastFrame) this.frames.push(ms - this.lastFrame);
    this.lastFrame = ms;
    if (this.frames.length < 40 || this.lightened >= 3) return;
    const avg = this.frames.reduce((a, b) => a + b, 0) / this.frames.length;
    this.frames = [];
    if (avg < 34) return;
    this.lightened++;
    if (this.lightened === 1 && this.gtao) this.gtao.enabled = false;
    else if (this.lightened <= 2 && this.quality.ratio > 1) {
      this.quality.ratio = 1;
      this.renderer.setPixelRatio(1);
      this.resize(this.width, this.height);
    } else if (this.bloom) this.bloom.enabled = false;
  }

  /** Walking: the keys on a PC (forward and back, sideways, turning), the stick on a phone. */
  private walk(dt: number) {
    let f = this.stick.y;
    let s = this.stick.x;
    if (this.keys.has("w") || this.keys.has("arrowup")) f += 1;
    if (this.keys.has("s") || this.keys.has("arrowdown")) f -= 1;
    if (this.keys.has("a")) s -= 1;
    if (this.keys.has("d")) s += 1;
    if (this.keys.has("arrowleft")) this.heading += dt * 2.2;
    if (this.keys.has("arrowright")) this.heading -= dt * 2.2;
    const len = Math.hypot(f, s);
    this.running = false;
    if (len < 0.08 || this.busy || this.shot) {
      if (!this.busy) this.moving = false;
      return;
    }
    if (this.posture === "sit") {
      void this.standUp();
      return;
    }
    this.running = this.keys.has("shift") || this.wTwice || this.stick.run;
    const k = Math.min(1, len) * (this.running ? RUN : 1);
    const fx = Math.sin(this.heading);
    const fz = Math.cos(this.heading);
    const step = (SPEED * dt * k) / len;
    const dx = (fx * f - fz * s) * step;
    const dz = (fz * f + fx * s) * step;
    const nx = { x: this.pos.x + dx, z: this.pos.z };
    if (this.nav.free(nx)) this.pos = nx;
    const nz = { x: this.pos.x, z: this.pos.z + dz };
    if (this.nav.free(nz)) this.pos = nz;
    this.moving = true;
    this.walkCycle += dt * 10 * k;
  }

  /** Things used up come back after a while; hot ones steam. */
  private things(t: number) {
    for (const item of this.items) {
      if (item.state === "gone" && t >= item.back) {
        item.state = "spot";
        item.group.position.set(item.spot.at.x, item.spot.y, item.spot.at.z);
        item.group.rotation.set(0, 0, 0);
        item.group.visible = true;
        this.popIn(item);
      }
      item.steam.forEach((s, i) => {
        const k = (t * 0.45 + i / item.steam.length) % 1;
        s.position.set(Math.sin(t * 1.3 + i * 2) * 0.03, 0.2 + k * 0.32, Math.cos(t + i) * 0.02);
        s.scale.setScalar(0.05 + k * 0.07);
        (s.material as THREE.SpriteMaterial).opacity = 0.28 * Math.sin(k * Math.PI);
      });
    }
  }

  /** The store's glass doors slide open as the learner comes near. */
  private storeDoorway(dt: number) {
    const d = Math.hypot(this.pos.x - 14.65, this.pos.z - 0.05);
    const want = d < 2.0 ? 1 : 0;
    this.storeOpen += (want - this.storeOpen) * Math.min(1, dt * 6);
    const half = (L.STORE_DOOR.x1 - L.STORE_DOOR.x0) / 2;
    this.storeDoors[0].position.x = this.storeDoors[0].userData.x - half * 0.92 * this.storeOpen;
    this.storeDoors[1].position.x = this.storeDoors[1].userData.x + half * 0.92 * this.storeOpen;
  }

  /** Walking into home, the store or the park says so (once in a while, not at every step over the threshold). */
  private places() {
    const area = this.areaAt(this.pos);
    if (area === this.area) return;
    this.area = area;
    if (area === "street" || this.busy) return;
    const to: To = area === "home" ? "home" : area === "store" ? "store" : "park";
    const t = this.now();
    if (t - (this.wentAt.get(to) ?? -Infinity) < 20) return;
    this.wentAt.set(to, t);
    this.opts.events.name(to, to, undefined, { kind: "point", x: this.pos.x + Math.sin(this.heading) * 2, y: 2.0, z: this.pos.z + Math.cos(this.heading) * 2 }, false);
    this.opts.events.said({ verb: "go", to, time: this.phase });
  }

  /** Two cars go round the island; one waits while the learner is on the road ahead of it. */
  private traffic(dt: number) {
    for (const c of this.cars) {
      const ahead = (this.pos.x - c.g.position.x) * c.dir;
      const onRoad = this.pos.z > L.ROAD.z0 - 0.2 && this.pos.z < L.ROAD.z1 + 0.2 && Math.abs(this.pos.z - c.lane) < 1.4;
      const want = onRoad && ahead > 0 && ahead < 5 ? 0 : 4.2;
      c.speed += (want - c.speed) * Math.min(1, dt * 3);
      c.g.position.x += c.speed * c.dir * dt;
      if (c.dir > 0 && c.g.position.x > 33) c.g.position.x = -16;
      if (c.dir < 0 && c.g.position.x < -16) c.g.position.x = 33;
    }
  }

  private poseFigure(t: number, dt: number) {
    const r = this.fig.root;
    const bob = this.moving && !this.opts.reduceMotion ? Math.abs(Math.sin(this.walkCycle)) * 0.04 : 0;
    r.position.set(this.pos.x, this.baseY + bob, this.pos.z);
    r.rotation.y = this.heading;
    const swing = this.moving ? Math.sin(this.walkCycle) * 0.6 : 0;
    const settle = Math.min(1, dt * 10);
    const sitting = this.posture === "sit";
    this.fig.legs.forEach((leg, i) => {
      const want = sitting ? -1.45 : i ? swing : -swing;
      leg.rotation.x += (want - leg.rotation.x) * settle;
    });
    const holding = this.held !== null && this.holdIn === "figure";
    this.fig.arms.forEach((arm, i) => {
      const want = holding ? -1.15 : this.moving ? (i ? -swing : swing) * 0.8 : Math.sin(t * 1.6 + i) * 0.04;
      arm.rotation.x += (want - arm.rotation.x) * settle;
      arm.rotation.z = (i ? -1 : 1) * (holding ? -0.25 : 0.08);
    });
    this.fig.torso.scale.y = 1 + Math.sin(t * 2.2) * 0.012;
    const blink = t > this.blinkAt && t < this.blinkAt + 0.12;
    if (t > this.blinkAt + 0.12) this.blinkAt = t + 2.5 + Math.random() * 3;
    for (const e of this.fig.eyes) e.scale.y = this.sleeping || blink ? 0.12 : 1;
  }

  private moveCamera() {
    const sitting = this.posture === "sit";
    const bob = this.moving && !this.opts.reduceMotion ? Math.sin(this.walkCycle * 2) * (0.025 + 0.02 * this.runK) : 0;
    // Running widens the view a little, as speed does.
    const fov = this.baseFov * (1 + (this.opts.reduceMotion ? 0 : 0.08 * this.runK));
    if (Math.abs(this.camera.fov - fov) > 0.01) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
    const eye = new THREE.Vector3(this.pos.x, this.baseY + (sitting ? 0.98 : L.EYE) + bob, this.pos.z);
    const eyeQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(this.pitch, this.heading + Math.PI, 0, "YXZ"));
    let pos = eye;
    let quat = eyeQuat;
    if (this.shot) {
      pos = this.shot.pos;
      quat = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(this.shot.pos, this.shot.look, new THREE.Vector3(0, 1, 0)));
    }
    if (this.camK < 1) {
      this.camK = Math.min(1, (this.now() - this.camStart) / this.camDur);
      const k = ease(this.camK);
      this.camera.position.lerpVectors(this.camFrom.pos, pos, k);
      this.camera.quaternion.slerpQuaternions(this.camFrom.quat, quat, k);
    } else {
      this.camera.position.copy(pos);
      this.camera.quaternion.copy(quat);
    }
    // The learner is seen only once the camera has stepped away from their eyes.
    this.fig.root.visible = this.camera.position.distanceTo(eye) > 0.7;
    // The thing in hand stays low on the right of the view, swaying a little as they walk.
    this.viewHand.position.copy(HAND_IN_VIEW).applyQuaternion(this.camera.quaternion).add(this.camera.position);
    this.viewHand.quaternion.copy(this.camera.quaternion);
    if (this.moving) this.viewHand.position.y += Math.sin(this.walkCycle * 2) * 0.01;
    this.viewHand.visible = !this.shot && this.camK >= 0.6;
  }

  /** What can be used right now glows: what is within reach (and the counter, while something is still to be paid for). */
  private lastGlow = 0;
  private glowNear() {
    if (!this.outline) return;
    const now = performance.now();
    if (now - this.lastGlow < 150) return;
    this.lastGlow = now;
    if (this.busy || this.shot) {
      this.outline.selectedObjects = [];
      return;
    }
    const hovered = this.hoverLine?.selectedObjects[0];
    const near = this.usables.filter((u) => u.o.visible && u.near() && u.o !== hovered).map((u) => u.o);
    // The counter, when the thing in hand still has to be paid for.
    if (this.held?.shelf && !this.held.bought) {
      const counter = this.usables.find((u) => (u.o.userData.target as Target | undefined)?.kind === "counter");
      if (counter && !near.includes(counter.o)) near.push(counter.o);
    }
    this.outline.selectedObjects = near;
  }

  private effects(t: number, dt: number) {
    for (const r of [...this.ripples]) {
      const k = (t - r.start) / 0.75;
      if (k >= 1) {
        this.scene.remove(r.mesh);
        r.mesh.geometry.dispose();
        (r.mesh.material as THREE.Material).dispose();
        this.ripples.splice(this.ripples.indexOf(r), 1);
        continue;
      }
      r.mesh.scale.setScalar((r.mesh.userData.scale ?? 1) * (0.6 + k * 1.5));
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = 0.85 * (1 - k);
    }
    // The thing in hand breathes a little: tap it to use it.
    if (this.held && this.holdIn === "view") {
      const usable = !this.held.shelf || this.held.bought;
      this.held.group.scale.setScalar(0.95 * (usable && !this.opts.reduceMotion ? 1 + Math.sin(t * 3.2) * 0.035 : 1));
      this.held.group.rotation.y = -0.5 + Math.sin(t * 0.8) * 0.12;
    }
    for (const c of this.drift) {
      c.o.position.x += c.speed * dt;
      if (c.o.position.x > 8.5 + c.span / 2) c.o.position.x -= c.span;
    }
    const fm = this.fireflies.material as THREE.PointsMaterial;
    fm.opacity = Math.max(0, this.look.lamps - 0.2) * 1.1;
    if (fm.opacity > 0) {
      const p = this.fireflies.geometry.getAttribute("position") as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        p.setXYZ(
          i,
          this.fireflyBase[i * 3] + Math.sin(t * 0.6 + i * 1.7) * 0.4,
          this.fireflyBase[i * 3 + 1] + Math.sin(t * 0.9 + i) * 0.25,
          this.fireflyBase[i * 3 + 2] + Math.cos(t * 0.5 + i * 2.3) * 0.4,
        );
      }
      p.needsUpdate = true;
      fm.size = 0.14 + Math.sin(t * 3) * 0.03;
    }
    this.zzz.forEach((z, i) => {
      const m = z.material as THREE.SpriteMaterial;
      if (!this.sleeping) {
        m.opacity = 0;
        return;
      }
      const k = (t * 0.5 + i / 3) % 1;
      const head = this.fig.head.getWorldPosition(new THREE.Vector3());
      z.position.set(head.x + k * 0.3, head.y + 0.2 + k * 0.6, head.z + Math.sin(k * 6) * 0.05);
      z.scale.setScalar(0.06 + k * 0.12);
      m.opacity = 0.8 * Math.sin(k * Math.PI);
    });
  }
}

/** A run of vertices of a non-indexed geometry, as a geometry of its own. */
function slice(geo: THREE.BufferGeometry, start: number, count: number): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry();
  for (const name of ["position", "normal", "uv"]) {
    const a = geo.getAttribute(name) as THREE.BufferAttribute | undefined;
    if (!a) continue;
    out.setAttribute(name, new THREE.BufferAttribute((a.array as Float32Array).slice(start * a.itemSize, (start + count) * a.itemSize), a.itemSize));
  }
  return out;
}
