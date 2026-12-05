// Çalıştır: node tests/refereeImport.test.mjs
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "rimport-"));
for (const f of ["playerImport.js", "refereeImport.js"]) fs.copyFileSync(path.join(root, "lib", f), path.join(tmp, f));
fs.writeFileSync(path.join(tmp, "package.json"), '{"type":"module"}');
const L = await import(pathToFileURL(path.join(tmp, "refereeImport.js")).href);

// başlıklı dosya, üstte başlık yazısı
const aoa = [
  ["Hakem listesi"],
  ["Adı", "Soyadı", "E-Posta", "Cep Telefonu", "Şifre"],
  ["Ali", "Yılmaz", "Ali@Ornek.com", "0532 111 22 33", ""],
  ["Ayşe", "Kaya", "ali@ornek.com", "5321112244", "abcdef"],
  ["Can", "Demir", "bozuk", "", "123"],
  ["", "", "", "", ""],
  ["Ece", "Ak", "kayitli@ornek.com", "123", ""],
];
const p = L.prepareSheet(aoa);
assert.equal(p.headerIndex, 1);
assert.equal(p.nameMode, L.NAME_MODES.AYRI);
const rows = L.parseRows({ aoa, ...p });
assert.equal(rows.length, 4);
assert.equal(rows[0].name, "Ali Yılmaz");
assert.equal(rows[0].email, "ali@ornek.com");
assert.equal(rows[0].phone, "905321112233");
const ev = L.evaluateRows(rows, { existing: [{ email: "Kayitli@ornek.com" }], defaultPassword: "123456" });
assert.deepEqual(ev.map((r) => r.status), ["tamam", "tekrar", "hata", "tekrar"]);
assert.equal(ev[0].password, "123456");
assert.deepEqual(L.summarize(ev), { total: 4, included: 1, warned: 0, duplicates: 2, errors: 1 });

// elle düzeltme ve çıkarma
const fixed = L.evaluateRows(rows, { edits: { 0: { include: false }, 2: { email: "can@ornek.com", password: "gizli1" } }, defaultPassword: "123456" });
assert.equal(fixed[0].include, false);
assert.equal(fixed[2].include, true);

// başlıksız veri: sütunlar içerikten bulunur
const bare = [["Mehmet Can Öz", "m@ornek.com", "+90 533 000 00 00"]];
const b = L.prepareSheet(bare);
assert.equal(b.headerIndex, -1);
assert.deepEqual([b.mapping.fullName, b.mapping.email, b.mapping.phone], [0, 1, 2]);
assert.equal(L.parseRows({ aoa: bare, ...b, upper: true })[0].name, "MEHMET CAN ÖZ");

// 12 haneli sayısal telefon bozulmaz
const XLSX = (await import(pathToFileURL(path.join(root, "node_modules", "xlsx", "xlsx.mjs")).href));
const wb = { SheetNames: ["S"], Sheets: { S: { A1: { t: "n", v: 905321112233 }, "!ref": "A1:A1" } } };
assert.equal(XLSX.utils.sheet_to_json(L.keepLongNumbers(wb).Sheets.S, { header: 1, raw: false })[0][0], "905321112233");
assert.equal(L.normalizePhone("9.05321E+11"), "");

fs.rmSync(tmp, { recursive: true, force: true });
console.log("refereeImport testleri geçti");
