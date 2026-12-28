import { describe, expect, it } from "vitest";
import { groupByDay, kudosSentence } from "@/lib/community/wall";

const people = ["alex", "luc", "sophie", "tom", "mathis"].map((n) => ({ user_id: n, username: n, display_name: "" }));

describe("mur d'activité", () => {
  it("dit qui a dit bravo, moi d'abord", () => {
    expect(kudosSentence([], people, "alex")).toBe("");
    expect(kudosSentence(["luc"], people, "alex")).toBe("Bravo de luc");
    expect(kudosSentence(["luc", "alex"], people, "alex")).toBe("Bravo de toi et luc");
    expect(kudosSentence(["luc", "sophie", "alex"], people, "alex")).toBe("Bravo de toi, luc et sophie");
    expect(kudosSentence(["luc", "sophie", "tom", "alex"], people, "alex")).toBe("Bravo de toi, luc et 2 autres");
    expect(kudosSentence(["inconnu"], people, "alex")).toBe("Bravo de Anonyme");
  });

  it("range les séances par jour, à l'heure de Paris", () => {
    const now = new Date("2026-12-28T09:00:00Z");
    const items = ["2026-12-28T07:00:00Z", "2026-12-27T23:30:00Z", "2026-12-27T10:00:00Z", "2026-12-25T10:00:00Z"].map((performed_at) => ({ performed_at }));
    expect(groupByDay(items, now).map((g) => [g.label, g.items.length])).toEqual([
      ["Aujourd'hui", 2],
      ["Hier", 1],
      ["Vendredi 25 décembre", 1],
    ]);
  });
});
