// Çalıştır: node tests/playerImport.test.mjs
// lib/playerImport.js (Excel/yapıştırma ile oyuncu aktarımı) için testler. Firebase gerekmez.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");
// lib/playerImport.js ESM yazıldığı halde package.json'da "type":"module" yok; geçici klasörde kopyalayıp çalıştırıyoruz.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "pimport-"));
fs.copyFileSync(path.join(root, "lib", "playerImport.js"), path.join(tmp, "playerImport.js"));
fs.writeFileSync(path.join(tmp, "package.json"), '{"type":"module"}');
const L = await import(pathToFileURL(path.join(tmp, "playerImport.js")).href);
const xm = await import(pathToFileURL(path.join(root, "node_modules", "xlsx", "xlsx.mjs")).href);
const XLSX = xm.utils ? xm : xm.default;

const { NAME_MODES: M } = L;
let n = 0;
const test = (name, fn) => { fn(); n++; console.log("✓", name); };

// Kısayol: aoa -> sayfa hazırlığı -> satırlar -> değerlendirme
const run = (aoa, { mode, upper = true, existing = [], headerOverride } = {}) => {
  const prep = L.prepareSheet(aoa, headerOverride);
  const nameMode = mode ?? prep.nameMode;
  const rows = L.parseRows({ aoa, headerIndex: prep.headerIndex, mapping: prep.mapping, nameMode, upper, rowOffset: 0 });
  return { prep, rows, ev: L.evaluateRows(rows, { existing, upper }) };
};

test("trUpper: i->İ, ı->I", () => {
  assert.equal(L.trUpper("Yahşi"), "YAHŞİ");
  assert.equal(L.trUpper("ılgaz"), "ILGAZ");
  assert.equal(L.trUpper("iğdir"), "İĞDİR");
  assert.equal(L.trUpper("  ali   rıza "), "ALİ RIZA");
});

test("composeName: ayrı sütun -> SOYAD AD", () => {
  const r = L.composeName({ mode: M.AYRI, first: "Ali Rıza", last: "Yılmaz" });
  assert.equal(r.name, "YILMAZ ALİ RIZA");
  assert.equal(r.last, "YILMAZ");
  assert.equal(r.first, "ALİ RIZA");
});

test("composeName: Ad Soyad -> son kelime başa", () => {
  const r = L.composeName({ mode: M.AD_SOYAD, full: "Ali Rıza Yılmaz" });
  assert.deepEqual([r.last, r.first, r.name], ["YILMAZ", "ALİ RIZA", "YILMAZ ALİ RIZA"]);
  assert.equal(r.rawName, "Ali Rıza Yılmaz");
});

test("composeName: tek kelime ve boş", () => {
  assert.equal(L.composeName({ mode: M.AD_SOYAD, full: "Mert" }).name, "MERT");
  assert.equal(L.composeName({ mode: M.AD_SOYAD, full: "   " }).name, "");
  assert.equal(L.composeName({ mode: M.AYRI, first: "", last: "" }).name, "");
});

test("composeName: hazır SOYAD AD sırası ve yazımı değişmez", () => {
  const a = L.composeName({ mode: M.SOYAD_AD, full: "Yılmaz   Ali Rıza", upper: true });
  assert.deepEqual([a.last, a.first, a.name], ["YILMAZ", "ALİ RIZA", "YILMAZ ALİ RIZA"]);
  const b = L.composeName({ mode: M.SOYAD_AD, full: "Yılmaz  Ali", upper: false });
  assert.equal(b.name, "Yılmaz Ali");
  assert.equal(b.nameSource, "hazir-soyad-ad");
  // zaten büyük harfli, Türkçe karakterli kayıt aynen kalır
  assert.equal(L.composeName({ mode: M.SOYAD_AD, full: "ŞAHİN ÇAĞLA", upper: true }).name, "ŞAHİN ÇAĞLA");
});

test("composeName: tek sütunda virgül temizlenir (Ad Soyad ve SOYAD AD modları)", () => {
  const a = L.composeName({ mode: M.AD_SOYAD, full: "Ali Rıza, Yılmaz" });
  assert.equal(a.name, "YILMAZ ALİ RIZA");
  assert.equal(a.rawName, "Ali Rıza, Yılmaz"); // özgün yazım önizlemede kalır
  const b = L.composeName({ mode: M.SOYAD_AD, full: "Yılmaz, Ali Rıza" });
  assert.equal(b.name, "YILMAZ ALİ RIZA");
  assert.equal(L.composeName({ mode: M.SOYAD_AD, full: "Yılmaz,Ali," }).name, "YILMAZ ALİ");
  assert.equal(L.composeName({ mode: M.AD_SOYAD, full: " , ,  " }).name, ""); // yalnız virgül -> boş
  // ayrı sütunlara dokunulmaz
  assert.equal(L.composeName({ mode: M.AYRI, first: "Ali", last: "Yılmaz" }).name, "YILMAZ ALİ");
});

test("evaluateRows: virgül temizlenen satıra not düşer", () => {
  const aoa = [["Soyadı Adı"], ["Yılmaz, Ali"], ["Çelik Zeynep"]];
  const { ev } = run(aoa);
  assert.equal(ev[0].name, "YILMAZ ALİ");
  assert.ok(ev[0].notes.includes("Virgül temizlendi"));
  assert.equal(ev[0].status, "uyari");
  assert.deepEqual(ev[1].notes, []);
  assert.equal(ev[0].include, true); // uyarı aktarımı engellemez
});

test("buildManualName: kayıt masası Ad Soyad -> SOYAD AD", () => {
  const r = L.buildManualName("ayşe nur yıldız");
  assert.equal(r.name, "YILDIZ AYŞE NUR");
  assert.equal(r.nameSource, "elle");
});

test("splitSurnameFirst", () => {
  assert.deepEqual(L.splitSurnameFirst("YILMAZ ALİ RIZA"), { last: "YILMAZ", first: "ALİ RIZA" });
  assert.deepEqual(L.splitSurnameFirst("MERT"), { last: "MERT", first: "" });
});

test("detectHeaderRow: üstte başlık/boş satır varsa bulur", () => {
  const aoa = [["2026 Okullar Arası Satranç"], [], ["Sıra", "Soyadı", "Adı", "Okul"], [1, "Yılmaz", "Ali", "X Okulu"]];
  assert.equal(L.detectHeaderRow(aoa), 2);
});

test("detectHeaderRow: başlık yoksa -1 (ilk satır veri sayılır)", () => {
  const aoa = [["Ali Yılmaz", "X Okulu"], ["Veli Kaya", "Y Okulu"]];
  assert.equal(L.detectHeaderRow(aoa), -1);
});

test("autoMapColumns: Türkçe başlıklar", () => {
  const m = L.autoMapColumns(["Sıra", "Adı", "Soyadı", "Okul Adı", "T.C. Kimlik No", "İlçe", "Sınıf"]);
  assert.equal(m.firstName, 1);
  assert.equal(m.lastName, 2);
  assert.equal(m.school, 3);
  assert.equal(m.tc, 4);
  assert.equal(m.district, 5);
  assert.equal(m.fullName, -1);
});

test("autoMapColumns: tek 'Ad Soyad' sütunu fullName olur; yalnız 'İsim' de fullName", () => {
  assert.equal(L.autoMapColumns(["Ad Soyad", "Okul"]).fullName, 0);
  const m = L.autoMapColumns(["İsim", "Okul"]);
  assert.equal(m.fullName, 0);
  assert.equal(m.firstName, -1);
});

test("Örnek 1 (ayrı sütun): Soyadı + Adı -> SOYAD AD", () => {
  const aoa = [["Adı", "Soyadı", "Okul"], ["ali rıza", "yılmaz", "A Okulu"], ["Zeynep", "Çelik", "B Okulu"]];
  const { prep, ev } = run(aoa);
  assert.equal(prep.nameMode, M.AYRI);
  assert.deepEqual(ev.map((r) => r.name), ["YILMAZ ALİ RIZA", "ÇELİK ZEYNEP"]);
  assert.equal(ev[0].school, "A Okulu");
});

test("Örnek 2 (tek sütun Ad Soyad): son kelime başa alınır", () => {
  const aoa = [["Ad Soyad", "Okul"], ["Ali Rıza Yılmaz", "A"], ["Zeynep Çelik", "B"], ["Mehmet Kaya", "C"], ["Fatma Demir", "D"]];
  const { prep, ev } = run(aoa);
  assert.equal(prep.nameMode, M.AD_SOYAD);
  assert.deepEqual(ev.map((r) => r.name), ["YILMAZ ALİ RIZA", "ÇELİK ZEYNEP", "KAYA MEHMET", "DEMİR FATMA"]);
});

test("Örnek 3 (hazır SOYAD AD): başlık 'Soyadı Adı' ise sıra değişmez", () => {
  const aoa = [["Soyadı Adı", "Okul"], ["YILMAZ ALİ RIZA", "A"], ["ÇELİK ZEYNEP", "B"]];
  const { prep, ev } = run(aoa);
  assert.equal(prep.nameMode, M.SOYAD_AD);
  assert.equal(prep.autoPicked, true);
  assert.deepEqual(ev.map((r) => r.name), ["YILMAZ ALİ RIZA", "ÇELİK ZEYNEP"]);
  assert.ok(ev.every((r) => r.nameSource === "hazir-soyad-ad"));
});

test("suggestNameMode: yalnızca ipucu; az veride null", () => {
  assert.equal(L.suggestNameMode(["Ali Yılmaz", "Zeynep Çelik"]), null);
  const soyadAd = L.suggestNameMode(["Yılmaz Ali", "Çelik Zeynep", "Kaya Mehmet", "Demir Fatma", "Aksoy Ayşe"]);
  assert.equal(soyadAd.mode, M.SOYAD_AD);
  const adSoyad = L.suggestNameMode(["Ali Yılmaz", "Zeynep Çelik", "Mehmet Kaya", "Fatma Demir"]);
  assert.equal(adSoyad.mode, M.AD_SOYAD);
});

test("tcValid", () => {
  assert.equal(L.tcValid("10000000146"), true);
  assert.equal(L.tcValid("10000000147"), false);
  assert.equal(L.tcValid("123"), false);
  assert.equal(L.tcValid("01234567890"), false);
});

test("evaluateRows: boş, tek kelime, 4+ kelime, TC geçersiz, dosya içi tekrar, kayıtlı tekrar", () => {
  const aoa = [
    ["Ad Soyad", "Okul", "TC"],
    ["Ali Yılmaz", "A", "10000000146"],
    ["", "A", ""],
    ["Mert", "A", ""],
    ["Ali Veli Can Hasan Yılmaz", "A", ""],
    ["Zeynep Çelik", "B", "12345"],
    ["ali yılmaz", "A", "10000000146"],
    ["Kaya Mehmet", "C", ""],
  ];
  const existing = [{ name: "KAYA MEHMET", school: "C", tc: "", bNo: 7 }];
  const { ev } = run(aoa, { mode: M.AD_SOYAD, existing });
  assert.equal(ev[1].status, "bos");
  assert.equal(ev[1].include, false);
  assert.ok(ev[2].notes.some((x) => x.startsWith("Tek kelime")));
  assert.ok(ev[3].notes.some((x) => x.startsWith("4+ kelime")));
  assert.ok(ev[4].notes.includes("TC geçersiz"));
  assert.equal(ev[5].status, "tekrar");
  assert.match(ev[5].dup, /Dosyada tekrar/);
  assert.equal(ev[5].include, false);
  assert.equal(ev[0].status, "tamam");
  const s = L.summarize(ev);
  assert.equal(s.empty, 1);
  assert.ok(s.duplicates >= 1);
});

test("evaluateRows: aynı dosya ikinci kez yüklenirse hepsi 'Zaten kayıtlı' olur", () => {
  const aoa = [["Soyadı", "Adı", "Okul"], ["Yılmaz", "Ali", "A"], ["Çelik", "Zeynep", "B"]];
  const first = run(aoa).ev;
  const { docs } = L.planImport(first, [], { importBatchId: "imp_1", tournamentId: "T" });
  const second = run(aoa, { existing: docs }).ev;
  assert.ok(second.every((r) => r.status === "tekrar" && r.include === false));
  assert.match(second[0].dup, /Zaten kayıtlı/);
});

test("evaluateRows: elle düzenleme ve dahil etme", () => {
  const aoa = [["Ad Soyad"], ["Ali Rıza Yılmaz"]];
  const { rows } = run(aoa, { mode: M.AD_SOYAD });
  const ev = L.evaluateRows(rows, { edits: { 0: { last: "yılmaz ali", first: "rıza" } } });
  assert.equal(ev[0].name, "YILMAZ ALİ RIZA");
  assert.equal(ev[0].edited, true);
  assert.equal(ev[0].nameSource, "elle");
  const off = L.evaluateRows(rows, { edits: { 0: { include: false } } });
  assert.equal(off[0].include, false);
});

test("planImport: B.NO soyada göre alfabetik (Türkçe sıralama), mevcut en büyük B.NO'dan devam", () => {
  const names = ["ŞAHİN ALİ", "SARI ZEYNEP", "İNCE AYŞE", "IŞIK EMRE", "ÇELİK CAN", "CAN DENİZ"];
  const aoa = [["Soyadı Adı"], ...names.map((x) => [x])];
  const { ev } = run(aoa);
  const { docs } = L.planImport(ev, [{ bNo: 3 }, { bNo: 10 }], { importBatchId: "imp_5", tournamentId: "T1" });
  assert.deepEqual(docs.map((d) => d.name), ["CAN DENİZ", "ÇELİK CAN", "IŞIK EMRE", "İNCE AYŞE", "SARI ZEYNEP", "ŞAHİN ALİ"]);
  assert.deepEqual(docs.map((d) => d.bNo), [11, 12, 13, 14, 15, 16]);
  assert.ok(docs.every((d) => d.tournamentId === "T1" && d.importBatchId === "imp_5" && d.points === 0 && d.warnings === 0));
  assert.equal(docs[0].lastName, "CAN");
  assert.equal(docs[0].firstName, "DENİZ");
});

test("planImport: atlanan satırlar nedenleriyle raporlanır", () => {
  const aoa = [["Ad Soyad", "Okul"], ["Ali Yılmaz", "A"], ["", "A"], ["Ali Yılmaz", "A"], ["Veli Kaya", "B"]];
  const { ev } = run(aoa, { mode: M.AD_SOYAD });
  ev[3] = { ...ev[3], include: false }; // elle çıkarıldı
  const { docs, skipped } = L.planImport(ev, [], { importBatchId: "imp_1", tournamentId: "T" });
  assert.equal(docs.length, 1);
  assert.equal(docs[0].name, "YILMAZ ALİ");
  assert.equal(skipped.length, 3);
  assert.deepEqual(skipped.map((s) => [s.rowNo, s.reason]), [[3, "Ad bilgisi yok"], [4, "Dosyada tekrar (satır 2)"], [5, "Elle çıkarıldı"]]);
});

test("chunk: 950 kayıt 400'lük gruplara bölünür", () => {
  const parts = L.chunk(Array.from({ length: 950 }, (_, i) => i), 400);
  assert.deepEqual(parts.map((x) => x.length), [400, 400, 150]);
});

test("latestImportBatch: en yeni aktarım", () => {
  const players = [
    { id: "a", importBatchId: "imp_100" }, { id: "b", importBatchId: "imp_100" },
    { id: "c", importBatchId: "imp_200" }, { id: "d" },
  ];
  assert.deepEqual(L.latestImportBatch(players), { id: "imp_200", ids: ["c"], count: 1 });
  assert.equal(L.latestImportBatch([{ id: "x" }]), null);
});

test("pasteToAoa: sekmeli yapıştırma, boş satırlar atılır", () => {
  assert.deepEqual(L.pasteToAoa("Adı\tSoyadı\r\nAli\tYılmaz\r\n\r\n"), [["Adı", "Soyadı"], ["Ali", "Yılmaz"]]);
});

test("parseDelimited: ; ayırıcı, tırnaklı alan, sondaki boş satır atılır", () => {
  const aoa = L.parseDelimited('Adı;Soyadı;Okul\nAli;Yılmaz;"A; B Okulu"\n\n');
  assert.deepEqual(aoa, [["Adı", "Soyadı", "Okul"], ["Ali", "Yılmaz", "A; B Okulu"]]);
  assert.deepEqual(L.parseDelimited("a,b\n1,2"), [["a", "b"], ["1", "2"]]);
});

test("decodeText: UTF-8 ve Windows-1254 (Türkçe CSV)", () => {
  assert.equal(L.decodeText(new TextEncoder().encode("Şahin Çağla")), "Şahin Çağla");
  const w1254 = Uint8Array.from([0xDE, 0x61, 0x68, 0x69, 0x6E]); // "Şahin" (Ş = 0xDE)
  assert.equal(L.decodeText(w1254), "Şahin");
});

test("Excel okuma: çok sayfalı çalışma kitabı, ofsetli tablo, satır numaraları", () => {
  const wb = XLSX.utils.book_new();
  const ws1 = XLSX.utils.aoa_to_sheet([["Soyadı", "Adı", "Okul"], ["Yılmaz", "Ali", "A"]], { origin: "A3" }); // tablo 3. satırdan başlar
  ws1["!ref"] = XLSX.utils.encode_range({ s: { r: 2, c: 0 }, e: { r: 3, c: 2 } }); // aralık A3'ten başlar
  XLSX.utils.book_append_sheet(wb, ws1, "Liste");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([]), "Boş");
  const sheets = L.sheetsFromWorkbook(XLSX, wb);
  assert.equal(sheets.length, 1); // boş sayfa atlanır
  assert.equal(sheets[0].rowOffset, 2);
  const prep = L.prepareSheet(sheets[0].aoa);
  const rows = L.parseRows({ aoa: sheets[0].aoa, headerIndex: prep.headerIndex, mapping: prep.mapping, nameMode: prep.nameMode, upper: true, rowOffset: sheets[0].rowOffset });
  assert.equal(rows[0].name, "YILMAZ ALİ");
  assert.equal(rows[0].rowNo, 4); // Excel'de 4. satır
});

test("prepareSheet: başlık yoksa sütun tahmini (iki kelimeli metin sütunu ad sayılır)", () => {
  const aoa = [["Ali Yılmaz", "A Okulu"], ["Veli Kaya", "B Okulu"], ["Ayşe Demir", "C Okulu"]];
  const prep = L.prepareSheet(aoa);
  assert.equal(prep.headerIndex, -1);
  assert.equal(prep.mapping.fullName >= 0, true);
  const { ev } = run(aoa, { mode: M.AD_SOYAD });
  assert.equal(ev.length, 3); // ilk satır başlık diye atlanmaz
  assert.equal(ev[0].name, "YILMAZ ALİ");
});

fs.rmSync(tmp, { recursive: true, force: true });
console.log(`\n${n} test geçti`);
