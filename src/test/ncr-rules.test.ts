import { describe, expect, it } from "vitest";

import {
  copySections,
  findDuplicates,
  nextSeq,
  seqRange,
  splitPhotos,
  validate,
  affectedText,
} from "@/lib/ncr/logic";
import { emptyMeta, newRecord } from "@/lib/ncr/types";

const meta = emptyMeta();

describe("document numbering", () => {
  it("start 008, end 020 generates 13 documents", () => {
    const r = seqRange("008", "020");
    expect(r).toHaveLength(13);
    expect(r[0]).toBe("008");
    expect(r[12]).toBe("020");
  });

  it("suggests the number after the last used one", () => {
    const recs = ["008", "009", "010"].map((docSeq) => newRecord(meta, { docSeq }));
    expect(nextSeq(recs, "MRPL-GRPL-QMS-NCR-", "008")).toBe("011");
    expect(nextSeq([], "MRPL-GRPL-QMS-NCR-", "008")).toBe("008");
  });

  it("flags a document number that is already used", () => {
    const a = newRecord(meta, { docSeq: "008" });
    const b = newRecord(meta, { docSeq: "008" });
    expect(findDuplicates([a, b], "MRPL-GRPL-QMS-NCR-008", b.id)).toEqual([a]);
    expect(validate(b, [a, b]).some((i) => i.level === "error" && i.step === 0)).toBe(true);
  });

  it("keeps the NC number separate from the document number", () => {
    const r = newRecord(meta, { docSeq: "008" });
    expect(r.ncNo).toBe("");
  });
});

describe("photograph boxes", () => {
  it("splits photos between the two boxes", () => {
    expect(splitPhotos(1)).toEqual([1, 0]);
    expect(splitPhotos(2)).toEqual([1, 1]);
    expect(splitPhotos(3)).toEqual([2, 1]);
    expect(splitPhotos(4)).toEqual([2, 2]);
    expect(splitPhotos(6)).toEqual([3, 3]);
  });
});

describe("reusing an earlier NCR", () => {
  it("copies problems and photos only when chosen", () => {
    const src = newRecord(meta, {
      problems: [{ id: "p", text: "Column damage" }],
      photos: [{ id: "x", dataUrl: "d", width: 4, height: 3, caption: "c", mode: "fit" }],
      drawingNo: "WRTL-2607-ELE-LAY-13C",
    });
    const target = newRecord(meta, { problems: [] });
    const a = copySections(src, target, ["details"]);
    expect(a.drawingNo).toBe("WRTL-2607-ELE-LAY-13C");
    expect(a.problems).toHaveLength(0);
    expect(a.photos).toHaveLength(0);
    const b = copySections(src, target, ["problems", "photos"]);
    expect(b.problems[0]?.text).toBe("Column damage");
    expect(b.photos).toHaveLength(1);
  });
});

describe("affected locations", () => {
  it("joins several ROW numbers and skips empty optional fields", () => {
    const r = newRecord(meta, { rowNos: ["55", "56", "57"], tableNo: "19", columnPostNo: "8" });
    expect(affectedText(r)).toBe("ROW no.-55,56,57, Table no.-19, Column post no.-8");
    expect(affectedText(newRecord(meta, { rowNos: ["23"] }))).toBe("ROW no.-23");
  });
});

describe("new NCR defaults", () => {
  it("starts with the standard work activity and contractor", async () => {
    const { emptyMeta, newRecord } = await import("@/lib/ncr/types");
    const r = newRecord(emptyMeta());
    expect(r.workActivity).toBe("Pile column including cap");
    expect(r.contractor).toBe("WAREERTL");
  });
});

describe("new NCR dates", () => {
  it("start on today's date and stay editable values", async () => {
    const { vi } = await import("vitest");
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 16, 5, 32));
    try {
      const r = newRecord(emptyMeta());
      expect(r.docDate).toBe("16-12-2026");
      expect(r.ncDate).toBe("16.12.2026");
      expect(newRecord(emptyMeta(), { ncDate: "01.01.2027" }).ncDate).toBe("01.01.2027");
    } finally {
      vi.useRealTimers();
    }
  });
});
