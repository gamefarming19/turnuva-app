// Çalıştır: node tests/standings.test.mjs
// Sunum (Online Swiss Eşlendirme Eğitimi) örneklerini standings.js ile doğrular.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

// app/swiss dosyaları ESM yazıldığı halde package.json'da "type":"module" yok; geçici klasörde kopyalayıp çalıştırıyoruz.
const here = path.dirname(fileURLToPath(import.meta.url));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "tazof-"));
for (const f of ["standings.js", "playerState.js"]) fs.copyFileSync(path.join(here, "..", "app", "swiss", f), path.join(tmp, f));
fs.writeFileSync(path.join(tmp, "package.json"), '{"type":"module"}');
const { computeStandings, resolveSystem, findDrawGroups } = await import(pathToFileURL(path.join(tmp, "standings.js")).href);

const M = (round, a, b, result, extra = {}) => ({ round, p1_id: a, p2_id: b, result, status: "completed", ...extra });
const BYE = (round, a) => ({ round, p1_id: a, p2_id: "BYE", result: "1-0", status: "completed", isBye: true });
const mk = (ids) => ids.map((id, i) => ({ id, name: id, bNo: i + 1 }));
const get = (rows, id) => rows.find((r) => r.id === id);
let n = 0;
const test = (name, fn) => { fn(); n++; console.log("✓", name); };

test("Slayt 1-2: bay geçen Zeynep — kendi hayali rakibi 2, rakiplerin gözünde 3½, bay WIN'e sayılır", () => {
  const players = mk(["Z", "A", "B", "C", "D"]);
  const matches = [BYE(1, "Z"), M(2, "Z", "A", "1-0"), M(3, "Z", "B", "1-0"), M(4, "Z", "C", "1-0"), M(5, "D", "Z", "1-0")];
  const rows = computeStandings(players, matches, { detail: true });
  const z = get(rows, "Z");
  assert.equal(z.points, 4);
  assert.equal(z.contribs.find((c) => c.kind === "bye").bh, 2);
  assert.equal(z.contribs.find((c) => c.kind === "bye").sb, 2);
  assert.equal(get(rows, "A").contribs.find((c) => c.opp === "Z").bh, 3.5);
  assert.equal(z.winCount, 4); // 3 oynanan galibiyet + bay (hükmen galibiyet ise sayılmaz)
});

test("Slayt 2: hayali rakip = önceki puan + ½ × kalan tur (bay 3. turda)", () => {
  const players = mk(["Ahmet", "X", "Y", "Z"]);
  const matches = [M(1, "Ahmet", "X", "1-0"), M(2, "Ahmet", "Y", "0-1"), BYE(3, "Ahmet"), M(4, "Ahmet", "Z", "0.5-0.5"), M(5, "Ahmet", "X", "0.5-0.5")];
  const c = get(computeStandings(players, matches, { detail: true }), "Ahmet").contribs.find((x) => x.kind === "bye");
  assert.equal(c.round, 3);
  assert.equal(c.bh, 1 + 0.5 * 2);
});

const mertScenario = () => {
  const players = mk(["Mert", "Ayse", "Can", "P1", "P2", "P3", "P4", "P5", "P6", "P7", "P8", "P9"]);
  const matches = [
    M(1, "Ayse", "Mert", "1-0", { forfeit: true }), M(1, "P1", "P2", "1-0"), M(1, "P3", "P4", "1-0"), M(1, "P5", "P6", "1-0"), M(1, "P7", "P8", "1-0"), M(1, "P9", "Can", "0-1"),
    M(2, "Can", "Mert", "1-0", { forfeit: true }), M(2, "Ayse", "P1", "0.5-0.5"), M(2, "P3", "P5", "1-0"), M(2, "P7", "P2", "0-1"), M(2, "P9", "P4", "1-0"), M(2, "P6", "P8", "0.5-0.5"),
    BYE(3, "P9"), M(3, "Ayse", "Can", "0.5-0.5"), M(3, "P1", "P3", "1-0"), M(3, "P5", "P7", "1-0"), M(3, "P2", "P6", "0-1"), M(3, "P4", "P8", "1-0"),
    BYE(4, "P8"), M(4, "Ayse", "P3", "1-0"), M(4, "Can", "P1", "0-1"), M(4, "P5", "P6", "1-0"), M(4, "P2", "P4", "1-0"), M(4, "P7", "P9", "0-1"),
    BYE(5, "P7"), M(5, "Ayse", "P5", "1-0"), M(5, "Can", "P3", "1-0"), M(5, "P1", "P6", "0.5-0.5"), M(5, "P2", "P9", "1-0"), M(5, "P4", "P8", "1-0"),
  ];
  return computeStandings(players, matches, { detail: true });
};

test("Slayt 3-4: Mert'in kendi Buchholz'u 3+2½+2+1½+1 = 10, puanı 0, hiçbir turda hayali rakip kimseyi cezalandırmaz", () => {
  const mert = get(mertScenario(), "Mert");
  assert.deepEqual(mert.contribs.map((c) => c.bh), [3, 2.5, 2, 1.5, 1]);
  assert.equal(mert.bh, 10);
  assert.equal(mert.points, 0);
});

test("Slayt 4: hükmen galip Ayşe (1. tur) 2, Can (2. tur) 2½; SB tam eklenir; hükmen galibiyet WIN'e girmez", () => {
  const rows = mertScenario();
  const a = get(rows, "Ayse").contribs.find((c) => c.round === 1);
  const c = get(rows, "Can").contribs.find((x) => x.round === 2);
  assert.deepEqual([a.bh, a.sb, c.bh, c.sb], [2, 2, 2.5, 2.5]);
  assert.equal(get(rows, "Ayse").winCount, 2); // 4. ve 5. tur; hükmen sayılmaz
});

test("Slayt 4 (BHBH istisnası): hükmen turda eşleşilen rakibin (Mert) Buchholz'u eklenir", () => {
  const rows = mertScenario();
  const ayse = get(rows, "Ayse");
  const expected = ayse.contribs.reduce((s, c) => s + (c.kind === "bye" ? 0 : c.kind === "absent" ? 0 : get(rows, c.opp).bh), 0);
  assert.equal(ayse.bh_sum, expected);
  assert.ok(ayse.bh_sum >= get(rows, "Mert").bh);
});

test("Çift hükmen (0-0): iki tarafa da puan verilmez", () => {
  const rows = computeStandings(mk(["A", "B"]), [M(1, "A", "B", "0-0", { forfeit: true })]);
  assert.equal(get(rows, "A").points, 0);
  assert.equal(get(rows, "B").points, 0);
});

// 4 sporcu, hepsi herkesle oynadı. A>B, B>C, C>A döngüsü; D hepsine yenildi -> A, B, C tüm ölçütlerde eşit.
const cycle = [M(1, "A", "B", "1-0"), M(1, "C", "D", "0-1"), M(2, "B", "C", "1-0"), M(2, "A", "D", "1-0"), M(3, "C", "A", "1-0"), M(3, "B", "D", "1-0")];
cycle[1] = M(1, "D", "C", "0-1"); // C, D'yi yener

test("Kura: eşitliği hiçbir ölçüt bozmuyorsa needsDraw işaretlenir ve grup bulunur (İsviçre)", () => {
  const rows = computeStandings(mk(["A", "B", "C", "D"]), cycle, { system: "swiss" });
  assert.deepEqual(rows.slice(0, 3).map((r) => r.needsDraw), [true, true, true]);
  assert.equal(rows[3].id, "D");
  const g = findDrawGroups(rows);
  assert.equal(g.length, 1);
  assert.deepEqual([g[0].from, g[0].to], [1, 3]);
});

test("Döner sistem: Buchholz kullanılmaz (BH-1 ve BHBH 0), DE × SB × WIN × Kura", () => {
  const rows = computeStandings(mk(["A", "B", "C", "D"]), cycle, { system: "berger" });
  assert.ok(rows.every((r) => r.bh_c1 === 0 && r.bh_sum === 0));
  assert.deepEqual(rows.slice(0, 3).map((r) => r.needsDraw), [true, true, true]);
});

test("Sistem seçimi: varsayılan İsviçre (otomatik Döner yok), yalnızca açık seçim Döner yapar", () => {
  assert.equal(resolveSystem({}, 6), "swiss");
  assert.equal(resolveSystem({}, 40), "swiss");
  assert.equal(resolveSystem(undefined, 3), "swiss");
  assert.equal(resolveSystem({ system: "berger" }, 40), "berger");
  assert.equal(resolveSystem({ system: "swiss" }, 6), "swiss");
});

test("Turnuva başlamadan (tamamlanmış maç yok) liste B.NO sırasıyla gelir", () => {
  const players = [
    { id: "z", name: "ZEYNEP", bNo: 3 }, { id: "a", name: "AHMET", bNo: 2 }, { id: "m", name: "MERT", bNo: 1 },
  ];
  assert.deepEqual(computeStandings(players, []).map((r) => r.bNo), [1, 2, 3]);
  assert.deepEqual(computeStandings(players, [{ round: 1, p1_id: "z", p2_id: "a", status: "pending" }]).map((r) => r.bNo), [1, 2, 3]);
  assert.deepEqual(computeStandings(players, [], { rules: "fide" }).map((r) => r.bNo), [1, 2, 3]);
});

// Gerçek Swiss-Manager (TAZOF, "counted as a game against a virtual opponent") ile karşılaştırılmış gerçek turnuva verisi: 17 sporcu, 3 tur (her turda 1 bay).
// Maç: [tur, p1 B.NO, p2 B.NO (null = bay), sonuç]. Beklenen: B.NO -> [puan, BH-1, SB, BHBH]
const SM_MATCHES = [[1, 1, 9, "1-0"], [1, 10, 2, "0-1"], [1, 3, 11, "1-0"], [1, 12, 4, "0.5-0.5"], [1, 5, 13, "1-0"], [1, 14, 6, "0-1"], [1, 7, 15, "1-0"], [1, 16, 8, "0.5-0.5"], [1, 17, null, "1-0"], [2, 6, 1, "1-0"], [2, 2, 5, "0-1"], [2, 17, 3, "1-0"], [2, 4, 7, "0.5-0.5"], [2, 8, 12, "1-0"], [2, 9, 16, "0-1"], [2, 13, 10, "1-0"], [2, 11, 14, "0.5-0.5"], [2, 15, null, "1-0"], [3, 5, 17, "1-0"], [3, 16, 6, "0-1"], [3, 7, 8, "1-0"], [3, 1, 4, "0.5-0.5"], [3, 15, 2, "1-0"], [3, 3, 13, "0-1"], [3, 12, 11, "1-0"], [3, 14, 9, "0.5-0.5"], [3, 10, null, "1-0"]];
const SM_AFTER_2 = {"5": [2.0, 1.0, 2.0, 4.0], "6": [2.0, 1.0, 1.5, 4.5], "17": [2.0, 1.0, 1.5, 3.0], "8": [1.5, 1.5, 1.25, 4.0], "16": [1.5, 1.5, 0.75, 4.5], "7": [1.5, 1.0, 1.0, 4.5], "1": [1.0, 2.0, 0.0, 4.0], "2": [1.0, 2.0, 0.0, 4.0], "13": [1.0, 2.0, 0.0, 4.0], "4": [1.0, 1.5, 1.0, 4.0], "3": [1.0, 1.5, 0.5, 3.5], "15": [1.0, 1.5, 0.0, 2.5], "14": [0.5, 2.0, 0.25, 3.0], "12": [0.5, 1.5, 0.5, 4.0], "11": [0.5, 1.0, 0.25, 4.5], "9": [0.0, 1.5, 0.0, 3.5], "10": [0.0, 1.0, 0.0, 4.0]};
const SM_AFTER_3 = {"5": [3.0, 3.5, 4.5, 15.0], "6": [3.0, 3.0, 4.0, 14.0], "7": [2.5, 3.0, 3.75, 16.0], "17": [2.0, 4.0, 2.0, 10.0], "13": [2.0, 4.0, 1.5, 13.0], "15": [2.0, 3.5, 1.5, 11.0], "1": [1.5, 4.5, 1.25, 13.5], "16": [1.5, 4.5, 1.25, 13.5], "4": [1.5, 4.0, 2.75, 13.0], "8": [1.5, 4.0, 2.25, 13.0], "12": [1.5, 3.0, 1.25, 14.5], "2": [1.0, 4.5, 0.5, 14.0], "3": [1.0, 3.5, 0.5, 13.5], "14": [1.0, 3.5, 0.5, 11.5], "10": [1.0, 3.0, 0.0, 11.0], "9": [0.5, 3.0, 0.5, 14.0], "11": [0.5, 2.5, 0.5, 11.5]};

const smPlayers = Array.from({ length: 17 }, (_, i) => ({ id: i + 1, name: `P${i + 1}`, bNo: i + 1 }));
const smMatches = (maxRound) => SM_MATCHES.filter(([r]) => r <= maxRound).map(([r, a, b, res]) =>
  b === null ? BYE(r, a) : M(r, a, b, res));
const compareWithSwissManager = (maxRound, expected) => {
  const rows = computeStandings(smPlayers, smMatches(maxRound));
  for (const [bNo, [pts, bh1, sb, bhbh]] of Object.entries(expected)) {
    const r = rows.find((x) => x.bNo === Number(bNo));
    assert.deepEqual([r.points, r.bh_c1, r.sb, r.bh_sum], [pts, bh1, sb, bhbh], `B.NO ${bNo}`);
  }
};

test("Gerçek Swiss-Manager (2 tur sonrası): puan, BH-1, SB ve BHBH 17 sporcuda birebir aynı", () => compareWithSwissManager(2, SM_AFTER_2));
test("Gerçek Swiss-Manager (3 tur sonrası): puan, BH-1, SB ve BHBH 17 sporcuda birebir aynı", () => compareWithSwissManager(3, SM_AFTER_3));

const SM_MATCHES_4 = [[4, 6, 5, "1-0"], [4, 13, 7, "0-1"], [4, 17, 15, "1-0"], [4, 8, 1, "0.5-0.5"], [4, 4, 16, "1-0"], [4, 2, 12, "0-1"], [4, 10, 14, "1-0"], [4, 9, 3, "0.5-0.5"], [4, 11, null, "1-0"]];
// B.NO -> [puan, BH-1, SB, BHBH, WIN]
const SM_AFTER_4 = {"6": [4.0, 6.5, 7.5, 36.0, 4], "7": [3.5, 6.5, 6.75, 37.5, 3], "5": [3.0, 8.5, 5.5, 33.5, 3], "17": [3.0, 6.0, 4.5, 27.0, 3], "4": [2.5, 8.0, 5.5, 33.5, 1], "12": [2.5, 5.5, 3.25, 34.5, 2], "1": [2.0, 8.5, 3.25, 32.5, 1], "8": [2.0, 8.0, 4.25, 33.5, 1], "13": [2.0, 8.0, 3.0, 30.0, 2], "15": [2.0, 7.0, 2.0, 26.5, 2], "10": [2.0, 4.0, 1.5, 27.5, 2], "16": [1.5, 8.5, 2.0, 32.5, 1], "3": [1.5, 5.5, 1.5, 30.5, 1], "11": [1.5, 5.0, 1.0, 22.5, 1], "2": [1.0, 7.0, 1.5, 31.0, 1], "14": [1.0, 6.5, 1.0, 26.5, 0], "9": [1.0, 5.0, 1.25, 33.0, 0]};
test("Gerçek Swiss-Manager (4 tur sonrası): puan, BH-1, SB, BHBH ve WIN 17 sporcuda birebir aynı", () => {
  const rows = computeStandings(smPlayers, [...smMatches(3), ...SM_MATCHES_4.map(([r, a, b, res]) => (b === null ? BYE(r, a) : M(r, a, b, res)))]);
  for (const [bNo, [pts, bh1, sb, bhbh, win]] of Object.entries(SM_AFTER_4)) {
    const r = rows.find((x) => x.bNo === Number(bNo));
    assert.deepEqual([r.points, r.bh_c1, r.sb, r.bh_sum, r.winCount], [pts, bh1, sb, bhbh, win], `B.NO ${bNo}`);
  }
  assert.deepEqual(rows.map((r) => r.bNo), [6, 7, 5, 17, 4, 12, 1, 8, 13, 15, 10, 16, 3, 11, 2, 14, 9]); // Swiss-Manager sırası
});

const SM_MATCHES_5 = [[5, 7, 6, "1-0"], [5, 5, 4, "0-1"], [5, 12, 17, "1-0"], [5, 1, 10, "0.5-0.5"], [5, 15, 8, "1-0"], [5, 11, 13, "0-1"], [5, 3, 16, "1-0"], [5, 14, 2, "0.5-0.5"], [5, 9, null, "1-0"]];
const SM_AFTER_5 = {"7": [4.5, 13.0, 13.25, 68.5, 4], "6": [4.0, 11.5, 8.5, 66.0, 4], "4": [3.5, 13.5, 9.75, 66.5, 2], "12": [3.5, 9.5, 6.75, 69.0, 3], "5": [3.0, 13.0, 7.0, 67.5, 3], "13": [3.0, 12.0, 5.5, 63.0, 3], "17": [3.0, 11.5, 7.0, 50.0, 3], "15": [3.0, 10.5, 5.0, 58.5, 3], "1": [2.5, 11.5, 5.25, 64.0, 1], "10": [2.5, 8.5, 3.75, 51.0, 2], "3": [2.5, 8.5, 3.25, 64.0, 2], "8": [2.0, 13.0, 5.5, 65.0, 1], "9": [2.0, 8.0, 3.0, 48.5, 1], "16": [1.5, 12.0, 2.5, 62.5, 1], "2": [1.5, 11.0, 2.75, 59.0, 1], "11": [1.5, 10.5, 1.75, 45.5, 1], "14": [1.5, 9.0, 2.0, 60.0, 0]};
test("Gerçek Swiss-Manager (5 tur sonrası, final): puan, BH-1, SB, BHBH, WIN ve sıralama birebir aynı", () => {
  const all = [...SM_MATCHES, ...SM_MATCHES_4, ...SM_MATCHES_5].map(([r, a, b, res]) => (b === null ? BYE(r, a) : M(r, a, b, res)));
  const rows = computeStandings(smPlayers, all);
  for (const [bNo, [pts, bh1, sb, bhbh, win]] of Object.entries(SM_AFTER_5)) {
    const r = rows.find((x) => x.bNo === Number(bNo));
    assert.deepEqual([r.points, r.bh_c1, r.sb, r.bh_sum, r.winCount], [pts, bh1, sb, bhbh, win], `B.NO ${bNo}`);
  }
  assert.deepEqual(rows.map((r) => r.bNo), [7, 6, 4, 12, 5, 13, 17, 15, 1, 10, 3, 8, 9, 16, 2, 11, 14]);
});

fs.rmSync(tmp, { recursive: true, force: true });
console.log(`\n${n} test geçti`);
