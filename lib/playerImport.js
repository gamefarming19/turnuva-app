// lib/playerImport.js
// Oyuncu içe aktarma yardımcıları (saf fonksiyonlar, Firebase'siz; arayüz ve testler aynı kodu kullanır).
// Kayıt kuralı: sistemde "name" her zaman "SOYAD AD" sırasındadır (eşleştirme motoru ve çıktılar buna güvenir).

export const NAME_MODES = {
  AYRI: "ayri", // Ad ve Soyad ayrı sütunlarda -> SOYAD AD olarak birleştirilir
  AD_SOYAD: "adsoyad", // tek sütun "Ad Soyad": son kelime soyad, başa alınır
  SOYAD_AD: "soyadad", // tek sütun, zaten "SOYAD AD": sıra ve yazım değişmez
};

export const cleanText = (s) => String(s ?? "").replace(/\s+/g, " ").trim();

// Türkçe büyük harf: i -> İ, ı -> I
export const trUpper = (s) => cleanText(s).toLocaleUpperCase("tr-TR");

const TR_MAP = { "ç": "c", "ğ": "g", "ı": "i", "ö": "o", "ş": "s", "ü": "u", "â": "a", "î": "i", "û": "u" };
export const normKey = (s) =>
  cleanText(s)
    .toLocaleLowerCase("tr-TR")
    .replace(/[çğıöşüâîû]/g, (c) => TR_MAP[c])
    .replace(/[^a-z0-9]/g, "");

export const colLetter = (c) => {
  let n = c + 1;
  let s = "";
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
};

// ---------- T.C. kimlik no ----------
export const tcDigits = (s) => String(s ?? "").replace(/\D/g, "");
export const tcValid = (s) => {
  const t = tcDigits(s);
  if (t.length !== 11 || t[0] === "0") return false;
  const d = t.split("").map(Number);
  const odd = d[0] + d[2] + d[4] + d[6] + d[8];
  const even = d[1] + d[3] + d[5] + d[7];
  const d10 = (((odd * 7 - even) % 10) + 10) % 10;
  const d11 = d.slice(0, 10).reduce((a, b) => a + b, 0) % 10;
  return d[9] === d10 && d[10] === d11;
};

// ---------- Sütun başlığı tanıma ----------
const SYN = {
  firstName: ["ad", "adi", "isim", "ismi", "firstname", "givenname", "ilkad", "ogrenciadi"],
  lastName: ["soyad", "soyadi", "soyisim", "soyismi", "surname", "lastname", "familyname", "ogrencisoyadi"],
  fullName: [
    "adsoyad", "adisoyadi", "adsoyadi", "adisoyad", "isimsoyisim", "isimsoyad", "ogrenciadsoyad",
    "ogrenciadisoyadi", "ogrenciadisoyad", "ogrenci", "katilimci", "katilimciadi", "oyuncu", "oyuncuadi",
    "fullname", "name", "tamad", "soyadad", "soyadiadi", "soyadiad", "soyisimisim",
  ],
  tc: ["tc", "tckn", "tcno", "tckimlik", "tckimlikno", "kimlikno"],
  school: ["okul", "okulu", "okuladi", "kurum", "kurumadi", "school"],
  category: ["kategori", "category", "yasgrubu"],
  level: ["kademe", "seviye", "level"],
  city: ["il", "sehir", "city"],
  district: ["ilce", "district"],
};
const ALL_SYN = new Set(Object.values(SYN).flat());
const isNumericLike = (v) => /^[\d.,\s]+$/.test(String(v));

export const emptyMapping = () => ({
  fullName: -1, firstName: -1, lastName: -1, tc: -1, school: -1, category: -1, level: -1, city: -1, district: -1,
});

export const autoMapColumns = (rawHeaders) => {
  const m = emptyMapping();
  const keys = rawHeaders.map(normKey);
  Object.keys(SYN).forEach((k) => {
    const i = keys.findIndex((h, idx) => h && SYN[k].includes(h) && !Object.values(m).includes(idx));
    if (i >= 0) m[k] = i;
  });
  // yalnız "İsim/Ad" sütunu varsa o tam ad sütunudur
  if (m.firstName >= 0 && m.lastName < 0 && m.fullName < 0) {
    m.fullName = m.firstName;
    m.firstName = -1;
  }
  // ayrı Ad ve Soyad sütunları varsa tam ad sütunu kullanılmaz
  if (m.firstName >= 0 && m.lastName >= 0) m.fullName = -1;
  return m;
};

// ---------- Başlık satırını otomatik bulma ----------
// Dönen: başlık satırının dizin numarası (0 tabanlı), bulunamazsa -1 (başlık yok)
export const detectHeaderRow = (aoa) => {
  const limit = Math.min(aoa.length, 30);
  let best = -1;
  let bestScore = 0;
  for (let i = 0; i < limit; i++) {
    const cells = (aoa[i] || []).map(cleanText);
    const filled = cells.filter(Boolean);
    if (!filled.length) continue;
    const hits = cells.filter((c) => ALL_SYN.has(normKey(c))).length;
    if (hits === 0) continue;
    const texts = filled.filter((c) => !isNumericLike(c)).length;
    const score = hits * 10 + texts;
    if (score > bestScore) {
      best = i;
      bestScore = score;
    }
  }
  if (best >= 0) return best;
  // tanınan başlık yoksa: başlık yok say (ilk satır veri sayılır; hiçbir satır sessizce başlık diye atlanmaz)
  return -1;
};

// Başlıktan ad sütunu bulunamazsa: çoğunlukla "iki kelimeli, rakamsız" metin içeren sütun
export const guessNameColumn = (aoa, start, width) => {
  let best = -1;
  let bestScore = 0;
  for (let c = 0; c < width; c++) {
    let score = 0;
    for (let i = start; i < Math.min(aoa.length, start + 40); i++) {
      const v = cleanText((aoa[i] || [])[c]);
      if (!v || isNumericLike(v)) continue;
      score += v.split(" ").length >= 2 ? 2 : 1;
    }
    if (score > bestScore) {
      best = c;
      bestScore = score;
    }
  }
  return best;
};

// ---------- Ad sırası ipucu (yalnızca öneri; seçimi kullanıcı yapar) ----------
const GIVEN = new Set(
  (
    "ahmet mehmet mustafa ali veli hasan huseyin ibrahim ismail yusuf omer osman murat kemal fatma ayse emine hatice " +
    "zeynep elif merve esra busra seda selin ece ebru derya gamze hande irem melis naz nehir ozge pinar rabia sevgi sila " +
    "tugba yagmur yasemin zehra asli aylin bahar beyza buse cansu damla dilara duygu eylul feyza gizem gul gulsen hilal " +
    "ipek kubra leyla meryem nisa nur nurten rumeysa sena sevda sibel sumeyye tuba ulku abdullah adem adnan alparslan " +
    "arda atakan baran baris batuhan berk berkay bilal burak caner cem cenk cihan efe emir emirhan enes eren erdem erkan " +
    "ferhat furkan gokhan halil harun hakan hamza ilker kadir kerem koray levent mahmut mahir metin mucahit necati nihat " +
    "onur orhan oguz ozan recep resul riza salih samet selim serdar serkan sinan suleyman taha talha tarik tolga turgut " +
    "ugur utku volkan yasin yigit yunus zafer ziya emrah fatih fikret ferdi gorkem ilyas ismet kenan mesut muhammet " +
    "muhammed naci nazim nuri selcuk tayfun yagiz kuzey aras asaf ayaz miran poyraz ruzgar hira ravza defne zeliha"
  ).split(" ")
);

export const suggestNameMode = (values) => {
  let ad = 0;
  let soyad = 0;
  let decided = 0;
  for (const v of values) {
    const parts = cleanText(v).split(" ").filter(Boolean);
    if (parts.length < 2) continue;
    const f = GIVEN.has(normKey(parts[0]));
    const l = GIVEN.has(normKey(parts[parts.length - 1]));
    if (f && !l) { ad++; decided++; }
    else if (l && !f) { soyad++; decided++; }
  }
  if (decided < 3) return null;
  const mode = ad >= soyad ? NAME_MODES.AD_SOYAD : NAME_MODES.SOYAD_AD;
  const ratio = Math.max(ad, soyad) / decided;
  return { mode, ratio, decided, ad, soyad, strong: ratio >= 0.8 && decided >= 4 };
};

// ---------- Sayfa hazırlama ----------
export const prepareSheet = (aoa, headerOverride) => {
  const autoHeader = detectHeaderRow(aoa);
  const headerIndex = headerOverride === undefined || headerOverride === null ? autoHeader : headerOverride;
  const width = aoa.reduce((m, r) => Math.max(m, (r || []).length), 0);
  const rawHeaders = Array.from({ length: width }, (_, c) => (headerIndex >= 0 ? cleanText((aoa[headerIndex] || [])[c]) : ""));
  const labels = rawHeaders.map((h, c) => (headerIndex >= 0 ? `${colLetter(c)} · ${h || "başlıksız"}` : `${colLetter(c)} sütunu`));
  const start = headerIndex + 1;
  const mapping = headerIndex >= 0 ? autoMapColumns(rawHeaders) : emptyMapping();
  if (mapping.fullName < 0 && mapping.firstName < 0 && mapping.lastName < 0) {
    const g = guessNameColumn(aoa, start, width);
    if (g >= 0) mapping.fullName = g;
  }
  let nameMode = mapping.firstName >= 0 && mapping.lastName >= 0 ? NAME_MODES.AYRI : NAME_MODES.AD_SOYAD;
  let hint = null;
  let autoPicked = false;
  if (nameMode !== NAME_MODES.AYRI && mapping.fullName >= 0) {
    const values = [];
    for (let i = start; i < aoa.length; i++) values.push(cleanText((aoa[i] || [])[mapping.fullName]));
    hint = suggestNameMode(values);
    if (hint && hint.mode === NAME_MODES.SOYAD_AD && hint.strong) {
      nameMode = NAME_MODES.SOYAD_AD;
      autoPicked = true;
    }
    // başlık "Soyad Ad / Soyadı Adı" ise sıra zaten belli
    if (headerIndex >= 0 && /^(soyad|soyisim)/.test(normKey(rawHeaders[mapping.fullName] || ""))) {
      nameMode = NAME_MODES.SOYAD_AD;
      autoPicked = true;
    }
  }
  return { headerIndex, autoHeader, rawHeaders, labels, width, mapping, nameMode, hint, autoPicked };
};

// ---------- Ad oluşturma ----------
const up = (s, upper) => (upper ? trUpper(s) : cleanText(s));

export const composeName = ({ mode, full = "", first = "", last = "", upper = true }) => {
  if (mode === NAME_MODES.AYRI) {
    const l = up(last, upper);
    const f = up(first, upper);
    return { last: l, first: f, name: `${l} ${f}`.trim(), nameSource: "ayri-sutun", rawName: cleanText(`${first} ${last}`) };
  }
  // Tek sütunda virgül temizlenir ("Yılmaz, Ali" -> "Yılmaz Ali"); önizlemede özgün yazım (rawName) görünür kalır
  const raw = cleanText(full);
  const cleaned = cleanText(raw.replace(/,/g, " "));
  if (!cleaned) return { last: "", first: "", name: "", nameSource: mode === NAME_MODES.SOYAD_AD ? "hazir-soyad-ad" : "ad-soyad-cevrildi", rawName: raw };
  const parts = up(cleaned, upper).split(" ");
  if (mode === NAME_MODES.AD_SOYAD) {
    if (parts.length === 1) return { last: parts[0], first: "", name: parts[0], nameSource: "ad-soyad-cevrildi", rawName: raw };
    const l = parts[parts.length - 1];
    const f = parts.slice(0, -1).join(" ");
    return { last: l, first: f, name: `${l} ${f}`, nameSource: "ad-soyad-cevrildi", rawName: raw };
  }
  // SOYAD_AD: sıra ve yazım değişmez (yalnız fazla boşluk temizlenir, istenirse Türkçe büyük harf)
  return { last: parts[0], first: parts.slice(1).join(" "), name: parts.join(" "), nameSource: "hazir-soyad-ad", rawName: raw };
};

// Kayıt masası (tek isim kutusu): her zaman "Ad Soyad" -> "SOYAD AD"
export const buildManualName = (raw, upper = true) => {
  const r = composeName({ mode: NAME_MODES.AD_SOYAD, full: raw, upper });
  return { ...r, nameSource: "elle" };
};

// Kayıtlı bir ad "SOYAD AD" sırasındadır: ilk kelime soyad, kalanı ad
export const splitSurnameFirst = (name) => {
  const parts = cleanText(name).split(" ").filter(Boolean);
  return { last: parts[0] || "", first: parts.slice(1).join(" ") };
};

// ---------- Satırları okuma ----------
export const parseRows = ({ aoa, headerIndex, mapping, nameMode, upper = true, rowOffset = 0 }) => {
  const cell = (r, i) => (i >= 0 ? cleanText(r[i]) : "");
  const out = [];
  for (let i = headerIndex + 1; i < aoa.length; i++) {
    const r = aoa[i] || [];
    if (!r.some((c) => cleanText(c))) continue; // tamamen boş satırı yok say
    const n = composeName({
      mode: nameMode,
      full: cell(r, mapping.fullName),
      first: cell(r, mapping.firstName),
      last: cell(r, mapping.lastName),
      upper,
    });
    out.push({
      rowNo: rowOffset + i + 1,
      rawName: n.rawName,
      last: n.last,
      first: n.first,
      name: n.name,
      nameSource: n.nameSource,
      school: cell(r, mapping.school),
      tc: cell(r, mapping.tc),
      category: cell(r, mapping.category),
      level: cell(r, mapping.level),
      city: cell(r, mapping.city),
      district: cell(r, mapping.district),
    });
  }
  return out;
};

// ---------- Uyarı, tekrar ve seçim durumu ----------
const nameSchoolKey = (name, school) => {
  const n = normKey(name);
  return n ? `${n}|${normKey(school)}` : "";
};
const samePerson = (aTc, aKey, bTc, bKey) => {
  if (aTc && bTc) return aTc === bTc;
  return !!aKey && aKey === bKey;
};

export const evaluateRows = (rows, { edits = {}, existing = [], upper = true } = {}) => {
  const known = existing.map((p) => ({
    tc: tcDigits(p.tc).length >= 10 ? tcDigits(p.tc) : "",
    key: nameSchoolKey(p.name, p.school),
    label: `Zaten kayıtlı (B.NO ${p.bNo ?? "?"})`,
  }));
  return rows.map((row, idx) => {
    const e = edits[idx] || {};
    const nameEdited = e.last !== undefined || e.first !== undefined;
    let { last, first, name, nameSource } = row;
    if (nameEdited) {
      last = up(e.last ?? row.last, upper);
      first = up(e.first ?? row.first, upper);
      name = `${last} ${first}`.trim();
      nameSource = "elle";
    }
    const empty = !name;
    const notes = [];
    if (empty) notes.push("Ad bilgisi yok");
    else {
      const wc = name.split(" ").length;
      if (wc === 1) notes.push("Tek kelime (ad veya soyad eksik olabilir)");
      if (wc >= 4) notes.push("4+ kelime (çift soyad/ad olabilir)");
    }
    if (!nameEdited && row.nameSource !== "ayri-sutun" && String(row.rawName).includes(",")) notes.push("Virgül temizlendi");
    if (row.tc && !tcValid(row.tc)) notes.push("TC geçersiz");

    let dup = null;
    const tc = tcDigits(row.tc).length >= 10 ? tcDigits(row.tc) : "";
    const key = nameSchoolKey(name, row.school);
    if (!empty) {
      const hit = known.find((k) => samePerson(tc, key, k.tc, k.key));
      if (hit) dup = hit.label;
      else known.push({ tc, key, label: `Dosyada tekrar (satır ${row.rowNo})` });
    }
    const include = empty ? false : e.include !== undefined ? !!e.include : !dup;
    const status = empty ? "bos" : dup ? "tekrar" : notes.length ? "uyari" : "tamam";
    return { ...row, idx, last, first, name, nameSource, edited: nameEdited, empty, notes, dup, include, status };
  });
};

export const summarize = (evaluated) => ({
  total: evaluated.length,
  included: evaluated.filter((r) => r.include).length,
  warned: evaluated.filter((r) => r.status === "uyari").length,
  duplicates: evaluated.filter((r) => r.status === "tekrar").length,
  empty: evaluated.filter((r) => r.status === "bos").length,
});

// ---------- Sıralama ve aktarım planı ----------
export const sortAlphabetical = (rows) =>
  [...rows].sort((a, b) => a.name.localeCompare(b.name, "tr") || a.rowNo - b.rowNo);

export const planImport = (evaluated, existingPlayers, { importBatchId, tournamentId }) => {
  const included = sortAlphabetical(evaluated.filter((r) => r.include));
  const maxNo = existingPlayers.reduce((m, p) => Math.max(m, Number(p.bNo) || 0), 0);
  const docs = included.map((r, i) => ({
    name: r.name,
    lastName: r.last,
    firstName: r.first,
    nameSource: r.nameSource,
    rawName: r.rawName,
    importBatchId,
    sourceRow: r.rowNo,
    school: r.school,
    tc: r.tc,
    category: r.category,
    level: r.level,
    city: r.city,
    district: r.district,
    tournamentId,
    points: 0,
    warnings: 0,
    bNo: maxNo + i + 1,
    extraData: {},
  }));
  const skipped = evaluated
    .filter((r) => !r.include)
    .map((r) => ({
      rowNo: r.rowNo,
      rawName: r.rawName,
      name: r.name,
      reason: r.empty ? "Ad bilgisi yok" : r.dup ? r.dup : "Elle çıkarıldı",
    }));
  return { docs, skipped };
};

export const chunk = (arr, size) => {
  const out = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
};

// Yapıştırılan metin (Excel'den kopyalanan sekmeli satırlar) -> tablo
export const pasteToAoa = (text) =>
  String(text ?? "")
    .replace(/\r/g, "")
    .split("\n")
    .map((line) => line.split("\t"))
    .filter((r) => r.some((c) => cleanText(c)));

// Son aktarım (geri alma için): en yeni importBatchId
export const latestImportBatch = (players) => {
  const ids = players.filter((p) => p.importBatchId).map((p) => p.importBatchId);
  if (!ids.length) return null;
  const stamp = (id) => Number(String(id).replace(/^imp_/, "")) || 0;
  const latest = ids.reduce((a, b) => (stamp(b) > stamp(a) ? b : a));
  const members = players.filter((p) => p.importBatchId === latest);
  return { id: latest, ids: members.map((p) => p.id), count: members.length };
};

// ---------- Excel okuma (xlsx kütüphanesi dışarıdan verilir; arayüz ve testler aynı yolu kullanır) ----------
export const sheetToAoa = (XLSX, ws) => {
  if (!ws || !ws["!ref"]) return { aoa: [], rowOffset: 0 };
  const range = XLSX.utils.decode_range(ws["!ref"]);
  const aoa = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "", raw: false, blankrows: true });
  return { aoa, rowOffset: range.s.r };
};

export const sheetsFromWorkbook = (XLSX, wb) =>
  wb.SheetNames.map((name) => ({ name, ...sheetToAoa(XLSX, wb.Sheets[name]) })).filter((sh) =>
    sh.aoa.some((r) => (r || []).some((c) => cleanText(c)))
  );

// CSV/metin dosyası baytlarını çöz: önce UTF-8, olmazsa Windows-1254 (Türkçe Excel'in "CSV" kaydı)
export const decodeText = (bytes) => {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes).replace(/^\uFEFF/, "");
  } catch {
    return new TextDecoder("windows-1254").decode(bytes);
  }
};

// CSV / TSV metnini tabloya çevirir: ayırıcıyı (sekme, ; veya ,) ilk satırdan seçer, tırnaklı alanları destekler.
// Boş satırlar korunur (satır numaraları dosyayla uyumlu kalsın); yalnız sondaki boş satırlar atılır.
export const parseDelimited = (text) => {
  const t = String(text ?? "").replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const first = t.split("\n").find((l) => l.trim()) || "";
  const counts = ["\t", ";", ","].map((d) => first.split(d).length - 1);
  const max = Math.max(...counts);
  const delim = max > 0 ? ["\t", ";", ","][counts.indexOf(max)] : ",";
  const rows = [];
  let row = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) {
      if (c === '"') {
        if (t[i + 1] === '"') { cur += '"'; i++; } else q = false;
      } else cur += c;
    } else if (c === '"') q = true;
    else if (c === delim) { row.push(cur); cur = ""; }
    else if (c === "\n") { row.push(cur); rows.push(row); row = []; cur = ""; }
    else cur += c;
  }
  row.push(cur);
  rows.push(row);
  while (rows.length && !rows[rows.length - 1].some((c) => cleanText(c))) rows.pop();
  return rows;
};
