import Dexie, { type Table } from "dexie";
import type { Entry } from "./types";

class FocusBroDB extends Dexie {
  entries!: Table<Entry, string>;

  constructor() {
    super("focusbro");
    this.version(1).stores({
      entries: "id, date, sport",
    });
  }
}

export const db = new FocusBroDB();
