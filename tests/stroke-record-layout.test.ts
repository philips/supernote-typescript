import * as fs from "fs"
import { describe, test, expect } from 'vitest'
import { SupernoteX } from "../src/parsing"

/** One TOTALPATH record walked with the complete layout in
 * specs/totalpath.md -- the order `trail_to_data` writes it in. A record may
 * stop after any field from `m_eraseLineTrailNum` on (older firmware wrote
 * fewer tail fields), but never in the middle of one. */
interface WalkedRecord {
  uid: number; status: number; copy: number; color: number;
  predictName: string; points: number; lastField: string; leftover: number;
  trailFather?: number; eraseLineTrailNum?: number[]; trailType?: number;
}

function walkRecords(buf: Uint8Array | null): WalkedRecord[] {
  if (!buf || buf.length < 8) return [];
  const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const out: WalkedRecord[] = [];
  let next = 4;
  for (let n = v.getUint32(0, true); n > 0; n--) {
    const start = next + 4, end = start + v.getUint32(next, true);
    next = end;
    let p = start + 208;
    const i32 = () => { p += 4; return v.getInt32(p - 4, true); };
    const vec = (size: number) => { const count = v.getUint32(p, true); p += 4 + count * size; return count; };
    let predictName = "";
    for (let k = start + 48; buf[k]; k++) predictName += String.fromCharCode(buf[k]);
    const r: WalkedRecord = { uid: 0, status: 0, copy: 0, color: v.getInt32(start + 4, true), predictName, points: 0, lastField: "", leftover: 0 };
    const fields: [string, () => void][] = [
      ["disableAreaList", () => vec(24)],
      ["m_points", () => { r.points = vec(8); }],
      ["pressures", () => vec(2)], ["angles", () => vec(4)], ["flagDraw", () => vec(1)],
      ["epaPoints", () => vec(8)], ["epaGrays", () => vec(4)],
      ["m_trailStatus..m_afterShiftRect", () => { r.status = i32(); r.copy = i32(); r.uid = i32(); p += 40; }],
      ["m_controlNums", () => vec(4)],
      ["m_groupNum..m_renderFlag", () => { p += 10; }],
      ["m_contours", () => { for (let rings = v.getUint32((p += 4) - 4, true); rings > 0; rings--) vec(8); }],
      ["m_hierarchy", () => vec(16)],
      ["m_trailFather..m_rotateAngle", () => { r.trailFather = i32(); p += 13; }],
      ["m_eraseLineTrailNum", () => { const count = v.getUint32(p, true); p += 4; r.eraseLineTrailNum = Array.from({ length: count }, i32); }],
      ["m_redrawWidth..m_trailType", () => { p += 8; r.trailType = i32(); }],
      ["m_recognFlag", () => { p += 1; }],
      ["m_linkInfo", () => vec(1)], ["m_linkImageString", () => vec(1)], ["m_customString", () => vec(1)],
      ["m_drawVersion", () => { p += 4; }],
      ["markPenDFillDir", () => vec(8)],
      ["m_userData", () => vec(1)],
      ["m_flagDrawUseCont", () => { p += 1; }],
    ];
    for (const [name, read] of fields) {
      if (p >= end) break;
      read();
      r.lastField = name;
    }
    r.leftover = end - p;
    out.push(r);
  }
  return out;
}

describe("TOTALPATH record layout (specs/totalpath.md)", () => {
  const pages: { fixture: string; page: number; note: SupernoteX; records: WalkedRecord[] }[] = [];
  for (const fixture of fs.readdirSync("tests/input").filter((name) => name.endsWith(".note")).sort()) {
    const note = new SupernoteX(new Uint8Array(fs.readFileSync(`tests/input/${fixture}`)));
    note.pages.forEach((page, i) => pages.push({ fixture, page: i + 1, note, records: walkRecords(page.totalPathBuffer) }));
  }
  const all = pages.flatMap((p) => p.records);

  test("every record ends exactly on a field boundary", () => {
    expect(all.length).toBeGreaterThan(3000);
    expect(all.filter((r) => r.leftover !== 0)).toEqual([]);
    // The five tail lengths in the corpus, oldest firmware first.
    expect([...new Set(all.map((r) => r.lastField))].sort()).toEqual(
      ["m_redrawWidth..m_trailType", "m_drawVersion", "markPenDFillDir", "m_userData", "m_flagDrawUseCont"].sort(),
    );
  });

  test("a Heading rect carries its TITLESTYLE in m_trailType", () => {
    let checked = 0;
    for (const { note, page, records } of pages) {
      const prefix = String(page).padStart(4, "0");
      const footer = Object.entries(note.titles).filter(([key]) => key.startsWith(prefix))
        .flatMap(([, titles]) => titles.map((t) => Number(t.TITLESTYLE))).sort();
      const live = records.filter((r) => r.predictName === "0001" && r.status === 0);
      for (const r of live) expect(r.trailType! >= 1000000 && r.trailType! <= 1255255).toBe(true);
      if (!footer.length) continue;
      expect(live.map((r) => r.trailType).sort()).toEqual(footer);
      checked += footer.length;
    }
    expect(checked).toBeGreaterThan(8);
  });

  test("m_trailFather names the partially erased stroke a fragment was cut from", () => {
    let checked = 0;
    for (const { records } of pages) {
      const byUid = new Map(records.map((r) => [r.uid, r]));
      for (const r of records) {
        const parent = r.trailFather !== undefined && r.trailFather !== -1 ? byUid.get(r.trailFather) : undefined;
        if (!parent) continue;
        expect(r.points).toBe(0);
        expect(parent.status).toBe(-4);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(50);
  });

  test("m_eraseLineTrailNum lists the line-eraser records that crossed a stroke", () => {
    let checked = 0;
    for (const { records } of pages) {
      const byUid = new Map(records.map((r) => [r.uid, r]));
      for (const r of records) {
        for (const uid of r.eraseLineTrailNum ?? []) {
          const eraser = byUid.get(uid);
          if (!eraser) continue;
          expect([eraser.color, eraser.copy]).toEqual([255, 602]);
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(200);
  });
});
