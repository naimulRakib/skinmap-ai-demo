import { describe, expect, it } from "vitest";
import type { ExpertLabel, Lesion } from "@/contracts";
import { consensus, lesionF1, matchLesions, statusOf } from "./agreement";

const L = (x: number, y: number, cls: Lesion["cls"] = "papule"): Lesion => ({ x, y, r: 0.02, cls });
const E = (o: Partial<ExpertLabel> = {}): ExpertLabel => ({ usable: true, severity: 1, fitzpatrick: 4, lesions: [L(0.3, 0.3), L(0.6, 0.6)], note: "", expertId: "a", labeledAt: "", ...o });

describe("labelling agreement", () => {
  it("matches lesions one to one", () => {
    expect(matchLesions([L(0.3, 0.3)], [L(0.301, 0.3), L(0.31, 0.3)])).toEqual([[0, 0]]);
    expect(lesionF1([], [])).toBe(1);
    expect(lesionF1([L(0.1, 0.1)], [])).toBe(0);
  });
  it("needs two agreeing experts, or a third to settle a dispute", () => {
    expect(statusOf([])).toBe("needs_first");
    expect(statusOf([E()])).toBe("needs_second");
    expect(statusOf([E(), E()])).toBe("ready");
    expect(statusOf([E(), E({ severity: 3 })])).toBe("disputed");
    expect(statusOf([E(), E({ lesions: [L(0.9, 0.9)] })])).toBe("disputed");
    expect(statusOf([E(), E({ usable: false })])).toBe("disputed");
    expect(statusOf([E(), E({ severity: 3 }), E()])).toBe("ready");
    expect(statusOf([E({ usable: false }), E({ usable: false })])).toBe("rejected");
    expect(statusOf([E(), E({ usable: false }), E({ usable: false })])).toBe("rejected");
  });
  it("keeps only lesions at least two experts marked, with the majority class", () => {
    const c = consensus([E(), E({ lesions: [L(0.304, 0.3, "pustule"), L(0.9, 0.9)] }), E({ severity: 2, lesions: [L(0.3, 0.3, "pustule")] })]);
    expect(c.lesions.length).toBe(1);
    expect(c.lesions[0].cls).toBe("pustule");
    expect(c.severity).toBe(1);
  });
});
