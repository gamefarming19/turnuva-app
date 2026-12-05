// Hakem içe aktarma yardımcıları (saf fonksiyonlar, Firebase'siz).
import { cleanText, normKey, colLetter, trUpper } from "./playerImport.js";

export const NAME_MODES = {
  TEK: "tek", // tek sütun: ad olduğu gibi kaydedilir
  AYRI: "ayri", // Ad ve Soyad ayrı sütunlarda -> "Ad Soyad"
};

const SYN = {
  fullName: ["adsoyad", "adisoyadi", "adsoyadi", "adisoyad", "isimsoyisim", "isimsoyad", "hakem", "hakemadi", "hakemadsoyad", "hakemadisoyadi", "name", "fullname"],
  firstName: ["ad", "adi", "isim", "ismi", "firstname"],
  lastName: ["soyad", "soyadi", "soyisim", "soyismi", "surname", "lastname"],
  email: ["email", "eposta", "mail", "emailadresi", "epostaadresi", "mailadresi"],
  phone: ["telefon", "tel", "telno", "telefonno", "telefonnumarasi", "ceptelefonu", "cep", "gsm", "phone", "whatsapp"],
  password: ["sifre", "parola", "password", "gecicisifre"],
};
const ALL_SYN = new Set(Object.values(SYN).flat());

export const emptyMapping = () => ({ fullName: -1, firstName: -1, lastName: -1, email: -1, phone: -1, password: -1 });

export const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v));

// 05xx / 5xx / +90 5xx -> 905xx...
export const normalizePhone = (v) => {
  // "9.05321E+11" gibi bilimsel yazımda rakamlar kaybolmuştur; yanlış numara üretme
  if (/\de\+\d/i.test(String(v ?? ""))) return "";
  let d = String(v ?? "").replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.length === 11 && d.startsWith("0")) d = "90" + d.slice(1);
  else if (d.length === 10 && d.startsWith("5")) d = "90" + d;
  return d;
};

// Excel 12+ haneli sayıları (905...) bilimsel gösterir; okumadan önce tam sayı biçimine çevir
export const keepLongNumbers = (wb) => {
  wb.SheetNames.forEach((n) => {
    Object.values(wb.Sheets[n] || {}).forEach((cell) => {
      if (cell && cell.t === "n" && Number.isInteger(cell.v) && Math.abs(cell.v) >= 1e11) {
        cell.z = "0";
        delete cell.w;
      }
    });
  });
  return wb;
};

export const autoMapColumns = (headers) => {
  const keys = headers.map(normKey);
  const m = emptyMapping();
  Object.keys(SYN).forEach((k) => {
    m[k] = keys.findIndex((h) => h && SYN[k].includes(h));
  });
  // yalnız "Ad/İsim" sütunu varsa o tam ad sütunudur
  if (m.firstName >= 0 && m.lastName < 0) {
    if (m.fullName < 0) m.fullName = m.firstName;
    m.firstName = -1;
  }
  return m;
};

export const detectHeaderRow = (aoa) => {
  let best = -1;
  let bestHits = 0;
  for (let i = 0; i < Math.min(aoa.length, 30); i++) {
    const hits = (aoa[i] || []).filter((c) => ALL_SYN.has(normKey(c))).length;
    if (hits > bestHits) {
      best = i;
      bestHits = hits;
    }
  }
  return best;
};

// Başlıktan bulunamayan e-posta, telefon ve ad sütunlarını içeriğe bakarak tahmin et
const guessColumns = (aoa, start, width, mapping) => {
  const m = { ...mapping };
  const sample = aoa.slice(start, start + 40);
  const pick = (test) => {
    let best = -1;
    let bestScore = 0;
    for (let c = 0; c < width; c++) {
      if (Object.values(m).includes(c)) continue;
      const score = sample.filter((r) => test(cleanText((r || [])[c]))).length;
      if (score > bestScore) {
        best = c;
        bestScore = score;
      }
    }
    return best;
  };
  if (m.email < 0) m.email = pick(isEmail);
  if (m.phone < 0) m.phone = pick((v) => /^[+\d\s()-]{10,}$/.test(v));
  if (m.fullName < 0 && (m.firstName < 0 || m.lastName < 0)) m.fullName = pick((v) => /\p{L}{2,}\s+\p{L}{2,}/u.test(v) && !v.includes("@"));
  return m;
};

export const prepareSheet = (aoa, headerOverride = null) => {
  const autoHeader = detectHeaderRow(aoa);
  const headerIndex = headerOverride === null ? autoHeader : headerOverride;
  const width = aoa.reduce((w, r) => Math.max(w, (r || []).length), 0);
  const headers = Array.from({ length: width }, (_, c) => (headerIndex >= 0 ? cleanText((aoa[headerIndex] || [])[c]) : ""));
  const labels = headers.map((h, c) => (headerIndex >= 0 ? `${colLetter(c)} · ${h || "başlıksız"}` : `${colLetter(c)} sütunu`));
  const base = headerIndex >= 0 ? autoMapColumns(headers) : emptyMapping();
  const mapping = guessColumns(aoa, headerIndex + 1, width, base);
  const nameMode = mapping.firstName >= 0 && mapping.lastName >= 0 ? NAME_MODES.AYRI : NAME_MODES.TEK;
  return { autoHeader, headerIndex, labels, mapping, nameMode };
};

export const parseRows = ({ aoa, headerIndex, mapping, nameMode, upper = false, rowOffset = 0 }) => {
  const cell = (r, i) => (i >= 0 ? cleanText(r[i]) : "");
  const out = [];
  for (let i = headerIndex + 1; i < aoa.length; i++) {
    const r = aoa[i] || [];
    if (!r.some((c) => cleanText(c))) continue;
    const raw = nameMode === NAME_MODES.AYRI
      ? cleanText(`${cell(r, mapping.firstName)} ${cell(r, mapping.lastName)}`)
      : cell(r, mapping.fullName);
    out.push({
      rowNo: rowOffset + i + 1,
      name: upper ? trUpper(raw) : raw,
      email: cell(r, mapping.email).toLowerCase(),
      phone: normalizePhone(cell(r, mapping.phone)),
      password: cell(r, mapping.password),
    });
  }
  return out;
};

// edits: { satırSırası: { name, email, phone, password, include } }
export const evaluateRows = (rows, { edits = {}, existing = [], defaultPassword = "" } = {}) => {
  const registered = new Set(existing.map((r) => cleanText(r.email).toLowerCase()).filter(Boolean));
  const seen = new Map();
  return rows.map((row, idx) => {
    const e = edits[idx] || {};
    const name = cleanText(e.name ?? row.name);
    const email = cleanText(e.email ?? row.email).toLowerCase();
    const phone = e.phone !== undefined ? normalizePhone(e.phone) : row.phone;
    const ownPassword = cleanText(e.password ?? row.password);
    const password = ownPassword || cleanText(defaultPassword);

    const errors = [];
    if (!name) errors.push("Ad yok");
    if (!email) errors.push("E-posta yok");
    else if (!isEmail(email)) errors.push("E-posta geçersiz");
    if (password.length < 6) errors.push("Şifre en az 6 karakter olmalı");

    const notes = [];
    if (!phone) notes.push("Telefon yok");
    else if (phone.length < 11 || phone.length > 15) notes.push("Telefon eksik veya hatalı olabilir");

    let dup = null;
    if (email && registered.has(email)) dup = "Zaten kayıtlı";
    else if (email && seen.has(email)) dup = `Dosyada tekrar (satır ${seen.get(email)})`;
    else if (email && !errors.length) seen.set(email, row.rowNo);

    const blocked = errors.length > 0 || !!dup;
    const include = !blocked && e.include !== false;
    const status = errors.length ? "hata" : dup ? "tekrar" : notes.length ? "uyari" : "tamam";
    return { rowNo: row.rowNo, idx, name, email, phone, ownPassword, password, errors, notes, dup, blocked, include, status };
  });
};

export const summarize = (rows) => ({
  total: rows.length,
  included: rows.filter((r) => r.include).length,
  warned: rows.filter((r) => r.status === "uyari").length,
  duplicates: rows.filter((r) => r.status === "tekrar").length,
  errors: rows.filter((r) => r.status === "hata").length,
});

export const skipReason = (r) => r.errors.join(", ") || r.dup || "Elle çıkarıldı";
