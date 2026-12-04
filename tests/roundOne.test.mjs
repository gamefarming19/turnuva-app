// Çalıştır: node tests/roundOne.test.mjs
// 1. tur dağıtımı ve Renk no. 1 (başlangıç rengi) seçimi.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "r1-"));
fs.copyFileSync(path.join(here, "..", "app", "swiss", "roundOnePairing.js"), path.join(tmp, "roundOnePairing.js"));
fs.writeFileSync(path.join(tmp, "package.json"), '{"type":"module"}');
const { generateRoundOne } = await import(pathToFileURL(path.join(tmp, "roundOnePairing.js")).href);

const mk = (n) => Array.from({ length: n }, (_, i) => ({ id: `p${i + 1}`, name: `OYUNCU ${String(i + 1).padStart(2, "0")}`, bNo: i + 1 }));
let n = 0;
const test = (name, fn) => { fn(); n++; console.log("✓", name); };
const pairs = (r) => r.matches.map((m) => [m.p1_bNo, m.p2_bNo]); // [beyaz, siyah]

test("Varsayılan (parametresiz) = Beyaz: eski davranış aynen korunur (1-5 WB, 6-2 BW, 3-7 WB, 8-4 BW)", () => {
  const r = generateRoundOne(mk(8), "dutch", "T");
  assert.deepEqual(pairs(r), [[1, 5], [6, 2], [3, 7], [8, 4]]);
  assert.deepEqual(pairs(generateRoundOne(mk(8), "dutch", "T", "W")), pairs(r));
});

test("Siyah: tüm masalar tersine döner, B.NO 1 siyah oynar", () => {
  const r = generateRoundOne(mk(8), "dutch", "T", "B");
  assert.deepEqual(pairs(r), [[5, 1], [2, 6], [7, 3], [4, 8]]);
  assert.equal(r.matches[0].p2_bNo, 1);
});

test("Geçersiz değer Beyaz sayılır", () => {
  assert.deepEqual(pairs(generateRoundOne(mk(4), "dutch", "T", "X")), pairs(generateRoundOne(mk(4), "dutch", "T", "W")));
});

test("Her maça seçilen başlangıç rengi yazılır (sonraki turlar buradan okur)", () => {
  assert.ok(generateRoundOne(mk(6), "dutch", "T", "B").matches.every((m) => m.initialColor === "B"));
  assert.ok(generateRoundOne(mk(6), "dutch", "T").matches.every((m) => m.initialColor === "W"));
});

test("Tek sayıda oyuncu: bye en alttaki, renk seçimi masaları etkilemez bye'ı değil", () => {
  const w = generateRoundOne(mk(7), "dutch", "T", "W");
  const b = generateRoundOne(mk(7), "dutch", "T", "B");
  assert.equal(w.bye.bNo, 7);
  assert.equal(b.bye.bNo, 7);
  assert.equal(w.matches.length, 3);
  assert.deepEqual(pairs(b), pairs(w).map(([x, y]) => [y, x]));
});

test("Her oyuncu tam bir kez oynar; beyaz/siyah farkı en çok 1 masa (her iki renkte)", () => {
  for (const c of ["W", "B"]) {
    const r = generateRoundOne(mk(20), "dutch", "T", c);
    const seen = r.matches.flatMap((m) => [m.p1_bNo, m.p2_bNo]);
    assert.equal(new Set(seen).size, 20);
    const s1White = r.matches.filter((m) => m.p1_bNo <= 10).length;
    assert.equal(s1White, 5); // 10 masanın 5'inde üst yarı beyaz
  }
});

fs.rmSync(tmp, { recursive: true, force: true });
console.log(`\n${n} test geçti`);
