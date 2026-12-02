import type { SpotId } from "@/lib/sekai/world";

export type BedId = "bed" | "sofa";
/** Places with a door to tap (the gym and the cafeteria) or a way in to walk through (the store, the park). */
export type PlaceId = "gym" | "cafeteria" | "park" | "store";

// Where everything is, in metres (x to the east, z to the south). One row of places faces a street, like a little town
// on an island in the clouds: the gym, the park, home, the store and the cafeteria. Home and the store are rooms with
// windows and a ceiling, walked through in the first person; the others are buildings with a door. The learner walks
// inside, along the sidewalk and across the street.

export type V2 = { x: number; z: number };
/** A footprint on the ground. */
export type Rect = { x0: number; x1: number; z0: number; z1: number };
export type P3 = { x: number; y: number; z: number };

export const inside = (r: Rect, p: V2, margin = 0) =>
  p.x >= r.x0 - margin && p.x <= r.x1 + margin && p.z >= r.z0 - margin && p.z <= r.z1 + margin;

/** The island the town stands on. */
export const ISLAND: Rect = { x0: -14, x1: 31, z0: -9.5, z1: 8.6 };
/** How far the learner can walk. */
export const BOUNDS: Rect = { x0: -12.8, x1: 29.8, z0: -7, z1: 5.15 };
/** Where the camera may look (its target, x only: it follows along the street). */
export const VIEW = { x0: -8.5, x1: 25.5 };

export const WALL_H = 2.7;
export const WALL_T = 0.18;
export const DOOR_H = 2.2;
/** The learner's eyes, in the first person. */
export const EYE = 1.5;

export const SIDEWALK: Rect = { x0: ISLAND.x0, x1: ISLAND.x1, z0: 0, z1: 1.1 };
export const ROAD: Rect = { x0: ISLAND.x0, x1: ISLAND.x1, z0: 1.1, z1: 4.3 };
export const SIDEWALK_SOUTH: Rect = { x0: ISLAND.x0, x1: ISLAND.x1, z0: 4.3, z1: 5.35 };

export const HOME: Rect = { x0: 2, x1: 11, z0: -7, z1: 0 };
export const STORE: Rect = { x0: 13, x1: 21, z0: -7, z1: 0 };
/** Gaps in the front walls. */
export const HOME_DOOR = { x0: 5.6, x1: 6.9 };
export const STORE_DOOR = { x0: 14.0, x1: 15.3 };

/** A room's walls as footprints (for walking): all four, the front one with its door. */
function walls(room: Rect, door: { x0: number; x1: number }): Rect[] {
  const t = WALL_T / 2;
  return [
    { x0: room.x0 - t, x1: room.x1 + t, z0: room.z0 - t, z1: room.z0 + t },
    { x0: room.x0 - t, x1: room.x0 + t, z0: room.z0, z1: room.z1 },
    { x0: room.x1 - t, x1: room.x1 + t, z0: room.z0, z1: room.z1 },
    { x0: room.x0 - t, x1: door.x0, z0: room.z1 - t, z1: room.z1 + t },
    { x0: door.x1, x1: room.x1 + t, z0: room.z1 - t, z1: room.z1 + t },
  ];
}
export const WALLS: Rect[] = [...walls(HOME, HOME_DOOR), ...walls(STORE, STORE_DOOR)];

/** A hole in a wall: a window (or the door), along the wall (x for back and front, z for the sides), and up it. */
export type Opening = { a0: number; a1: number; y0: number; y1: number; glass?: boolean };
export type Openings = { back: Opening[]; front: Opening[]; west: Opening[]; east: Opening[] };
export const HOME_OPENINGS: Openings = {
  back: [{ a0: 2.85, a1: 4.05, y0: 1.2, y1: 2.15, glass: true }],
  front: [
    { a0: 2.9, a1: 4.6, y0: 0.85, y1: 2.05, glass: true },
    { a0: HOME_DOOR.x0, a1: HOME_DOOR.x1, y0: 0, y1: DOOR_H },
    { a0: 7.9, a1: 9.9, y0: 0.85, y1: 2.05, glass: true },
  ],
  west: [{ a0: -2.95, a1: -1.75, y0: 1.4, y1: 2.2, glass: true }],
  east: [{ a0: -5.3, a1: -4.0, y0: 1.0, y1: 2.05, glass: true }],
};
export const STORE_OPENINGS: Openings = {
  back: [],
  front: [
    { a0: 13.25, a1: 13.85, y0: 0.45, y1: 2.3, glass: true },
    { a0: STORE_DOOR.x0, a1: STORE_DOOR.x1, y0: 0, y1: 2.3 },
    { a0: 15.45, a1: 20.7, y0: 0.45, y1: 2.3, glass: true },
  ],
  west: [{ a0: -6.1, a1: -5.0, y0: 1.3, y1: 2.15, glass: true }],
  east: [],
};

// Home
export const BED: Rect = { x0: 2.3, x1: 4.4, z0: -6.88, z1: -3.85 };
export const TV_STAND: Rect = { x0: 5.6, x1: 7.8, z0: -6.9, z1: -6.4 };
export const SOFA: Rect = { x0: 5.5, x1: 7.9, z0: -4.75, z1: -3.8 };
export const RUG: Rect = { x0: 5.1, x1: 8.3, z0: -6.25, z1: -3.3 };
export const TABLE: Rect = { x0: 7.9, x1: 10.3, z0: -3.2, z1: -2.0 };
export const CHAIRS: Rect[] = [
  { x0: 7.25, x1: 7.75, z0: -2.85, z1: -2.35 },
  { x0: 10.45, x1: 10.9, z0: -2.85, z1: -2.35 },
];
export const SHELF_HOME: Rect = { x0: 2.09, x1: 2.5, z0: -3.3, z1: -1.4 };
export const PLANT = { x: 5.0, z: -6.5, r: 0.28 };
export const LAMP = { x: 10.55, z: -6.5, r: 0.22 };
export const TABLE_H = 0.75;
/** A kitchen counter along the east wall, things on top. */
export const KITCHEN: Rect = { x0: 10.28, x1: 10.92, z0: -6.0, z1: -3.55 };
export const KITCHEN_H = 0.9;
/** The painting over the television (for its name). */
export const PICTURE: Rect = { x0: 6.2, x1: 7.2, z0: -6.95, z1: -6.8 };
export const CLOCK_AT = { approach: { x: 9.5, z: -6.15 }, face: { x: 9.5, y: 1.95, z: -6.9 } };

// Store
export const COUNTER: Rect = { x0: 13.3, x1: 14.1, z0: -4.8, z1: -2.3 };
export const COUNTER_H = 0.95;
export const SHELF_A: Rect = { x0: 16.0, x1: 20.0, z0: -5.7, z1: -5.0 };
export const SHELF_B: Rect = { x0: 16.0, x1: 20.0, z0: -3.0, z1: -2.3 };
export const SHELF_H = 1.0;
export const FRIDGE: Rect = { x0: 16.2, x1: 20.4, z0: -6.92, z1: -6.35 };

// Buildings and the park
export const GYM: Rect = { x0: -11, x1: -6, z0: -6, z1: -1 };
export const CAFETERIA: Rect = { x0: 23, x1: 28, z0: -6, z1: -1 };
export const FACADE_H = 2.7;
export const PARK: Rect = { x0: -4.6, x1: 0.8, z0: -6.6, z1: -1.0 };
export const PARK_GATE = { x0: -2.5, x1: -1.3 };

/** Where things sit. */
export const SPOTS: Record<SpotId, { at: V2; y: number }> = {
  table1: { at: { x: 8.3, z: -2.6 }, y: TABLE_H },
  table2: { at: { x: 8.9, z: -2.6 }, y: TABLE_H },
  table3: { at: { x: 9.5, z: -2.6 }, y: TABLE_H },
  table4: { at: { x: 10.05, z: -2.6 }, y: TABLE_H },
  kitchen1: { at: { x: 10.6, z: -5.6 }, y: KITCHEN_H },
  kitchen2: { at: { x: 10.6, z: -5.0 }, y: KITCHEN_H },
  kitchen3: { at: { x: 10.6, z: -4.45 }, y: KITCHEN_H },
  kitchen4: { at: { x: 10.6, z: -3.9 }, y: KITCHEN_H },
  shelfA1: { at: { x: 16.5, z: -5.35 }, y: SHELF_H },
  shelfA2: { at: { x: 17.25, z: -5.35 }, y: SHELF_H },
  shelfA3: { at: { x: 18.0, z: -5.35 }, y: SHELF_H },
  shelfA4: { at: { x: 18.75, z: -5.35 }, y: SHELF_H },
  shelfB1: { at: { x: 16.5, z: -2.65 }, y: SHELF_H },
  shelfB2: { at: { x: 17.25, z: -2.65 }, y: SHELF_H },
  shelfB3: { at: { x: 18.0, z: -2.65 }, y: SHELF_H },
  shelfB4: { at: { x: 18.75, z: -2.65 }, y: SHELF_H },
};

/** Trees along the back of the town and at its ends, and in the park; benches; the pond. */
export const TREES: { x: number; z: number; s: number }[] = [
  ...Array.from({ length: 16 }, (_, i) => ({ x: ISLAND.x0 + 1.4 + i * 2.85 + (i % 2) * 0.4, z: -9.0 + (i % 2) * 0.2, s: 0.95 + (i % 3) * 0.12 })),
  { x: -13, z: -2.5, s: 1.1 },
  { x: -12.8, z: 6.5, s: 0.9 },
  { x: 30, z: -2.8, s: 1.15 },
  { x: 29.8, z: 6.8, s: 0.95 },
];
export const PARK_TREES: { x: number; z: number; s: number }[] = [
  { x: PARK.x0 + 0.9, z: PARK.z0 + 0.9, s: 1.15 },
  { x: PARK.x1 - 0.9, z: PARK.z0 + 1.0, s: 1.25 },
  { x: PARK.x1 - 0.8, z: -3.0, s: 0.95 },
  { x: PARK.x0 + 0.8, z: -2.4, s: 0.85 },
];
export const BENCHES: { x: number; z: number; turn: number }[] = [
  { x: -1.2, z: 5.0, turn: 0 },
  { x: -0.55, z: -4.6, turn: -Math.PI / 2 },
];
export const POND = { x: -3.6, z: -5.5, r: 0.85 };

/** Where the learner lies down: feet here, facing `yaw`, then tipped back onto the bed (the head lies the other way). */
export const BEDS_AT: Record<BedId, { approach: V2; lie: V2; y: number; yaw: number; label: P3; hint: P3 }> = {
  bed: { approach: { x: 4.95, z: -5.1 }, lie: { x: 3.35, z: -4.2 }, y: 0.6, yaw: 0, label: { x: 3.35, y: 1.6, z: -5.3 }, hint: { x: 3.35, y: 0.62, z: -5.0 } },
  sofa: { approach: { x: 6.7, z: -5.45 }, lie: { x: 7.5, z: -4.3 }, y: 0.48, yaw: Math.PI / 2, label: { x: 6.7, y: 1.5, z: -4.3 }, hint: { x: 6.7, y: 0.5, z: -4.3 } },
};

/** The television: where to stand to turn it on, and where to sit to watch it (on the sofa, facing it). */
export const TV_AT = {
  approach: { x: 6.7, z: -5.45 },
  seat: { x: 6.7, z: -4.35 },
  seatY: 0.44,
  label: { x: 6.7, y: 1.45, z: -6.55 },
  hint: { x: 6.7, y: 0.03, z: -5.9 },
};
export const COUNTER_AT = { place: { x: 13.75, y: COUNTER_H, z: -3.3 }, register: { x: 13.7, z: -4.15 } };

/** Doors along the street: where to stand outside, the way in, and where the word floats. */
export const PLACES_AT: Record<PlaceId, { approach: V2; door: V2; inside: V2; label: P3 }> = {
  gym: { approach: { x: -8.5, z: -0.25 }, door: { x: -8.5, z: GYM.z1 }, inside: { x: -8.5, z: -2.0 }, label: { x: -8.5, y: 3.35, z: GYM.z1 } },
  park: { approach: { x: -1.9, z: -0.25 }, door: { x: -1.9, z: PARK.z1 }, inside: { x: -1.9, z: -3.3 }, label: { x: -1.9, y: 1.75, z: PARK.z1 } },
  store: { approach: { x: 14.65, z: 0.75 }, door: { x: 14.65, z: 0 }, inside: { x: 14.65, z: -1.3 }, label: { x: 14.65, y: 1.6, z: 0 } },
  cafeteria: { approach: { x: 25.5, z: -0.25 }, door: { x: 25.5, z: CAFETERIA.z1 }, inside: { x: 25.5, z: -2.0 }, label: { x: 25.5, y: 3.35, z: CAFETERIA.z1 } },
};

/** Where the learner starts, looking at the table. */
export const START: V2 = { x: 6.4, z: -1.5 };
export const START_LOOK: V2 = { x: 9.1, z: -2.6 };

/** Everything the learner walks around, as footprints. */
export function obstacles(): Rect[] {
  const fence = (r: Rect, gate: { x0: number; x1: number }, t = 0.12): Rect[] => [
    { x0: r.x0, x1: r.x1, z0: r.z0, z1: r.z0 + t },
    { x0: r.x0, x1: r.x0 + t, z0: r.z0, z1: r.z1 },
    { x0: r.x1 - t, x1: r.x1, z0: r.z0, z1: r.z1 },
    { x0: r.x0, x1: gate.x0, z0: r.z1 - t, z1: r.z1 },
    { x0: gate.x1, x1: r.x1, z0: r.z1 - t, z1: r.z1 },
  ];
  const round = (c: { x: number; z: number; r: number }): Rect => ({ x0: c.x - c.r, x1: c.x + c.r, z0: c.z - c.r, z1: c.z + c.r });
  return [
    ...WALLS,
    BED,
    TV_STAND,
    SOFA,
    TABLE,
    ...CHAIRS,
    SHELF_HOME,
    KITCHEN,
    round(PLANT),
    round(LAMP),
    COUNTER,
    SHELF_A,
    SHELF_B,
    FRIDGE,
    GYM,
    CAFETERIA,
    ...fence(PARK, PARK_GATE),
    round(POND),
    ...PARK_TREES.map((t) => round({ x: t.x, z: t.z, r: 0.22 })),
    ...BENCHES.map((b) => round({ x: b.x, z: b.z, r: 0.55 })),
  ];
}
