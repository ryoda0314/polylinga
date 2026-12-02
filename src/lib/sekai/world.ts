import type { Color, Food, Phase, Program } from "./words";

// What is where in ことのせかい. Things are there all day: whatever is done with them, wherever and whenever, the world
// says it (./words.ts). Home has a table and a kitchen counter; the store sells from its shelves (bought at the
// counter before it is used).

export type { Phase } from "./words";
export { PHASES } from "./words";

/** A place a thing sits. */
export type SpotId =
  | "table1"
  | "table2"
  | "table3"
  | "table4"
  | "kitchen1"
  | "kitchen2"
  | "kitchen3"
  | "kitchen4"
  | "shelfA1"
  | "shelfA2"
  | "shelfA3"
  | "shelfA4"
  | "shelfB1"
  | "shelfB2"
  | "shelfB3"
  | "shelfB4";

export type Placed = { food: Food; color?: Color; spot: SpotId };

export const PLACED: readonly Placed[] = [
  // The table at home.
  { food: "bread", spot: "table1" },
  { food: "coffee", spot: "table2" },
  { food: "apple", color: "red", spot: "table3" },
  { food: "apple", color: "green", spot: "table4" },
  // The kitchen counter.
  { food: "milk", spot: "kitchen1" },
  { food: "banana", spot: "kitchen2" },
  { food: "ramen", spot: "kitchen3" },
  { food: "water", spot: "kitchen4" },
  // The store's shelves.
  { food: "water", spot: "shelfA1" },
  { food: "juice", spot: "shelfA2" },
  { food: "milk", spot: "shelfA3" },
  { food: "iceCream", spot: "shelfA4" },
  { food: "kimbap", spot: "shelfB1" },
  { food: "sandwich", spot: "shelfB2" },
  { food: "snack", spot: "shelfB3" },
  { food: "tofu", spot: "shelfB4" },
];

/** What is on the television at each time of day. */
export const TV_PROGRAM: Record<Phase, Program> = { morning: "news", noon: "cooking", evening: "news", night: "drama" };
