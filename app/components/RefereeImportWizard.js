"use client";

import { useState, useMemo } from "react";
import { Database, X } from "lucide-react";
import Swal from "sweetalert2";
import { cleanText } from "@/lib/playerImport";
import {
  NAME_MODES, prepareSheet, parseRows, evaluateRows, summarize, skipReason
} from "@/lib/refereeImport";

const MODE_INFO = [
  { mode: NAME_MODES.TEK, title: "Ad Soyad tek sütunda", desc: "Ad olduğu gibi kaydedilir" },
  { mode: NAME_MODES.AYRI, title: "Ad ve Soyad ayrı sütunlarda", desc: "\"Ad Soyad\" olarak birleştirilir" }
];

const STATUS = {
  tamam: { t: "Tamam", c: "bg-emerald-100 text-emerald-800" },
  uyari: { t: "Uyarı", c: "bg-amber-100 text-amber-800" },
  tekrar: { t: "Tekrar", c: "bg-red-100 text-red-700" },
  hata: { t: "Hata", c: "bg-red-100 text-red-700" }
};

const downloadSkipped = (skipped) => {
  // Hücre =,+,-,@ ile başlıyorsa Excel formül sanmasın
  const esc = (v) => {
    const s = String(v ?? "");
    return `"${(/^[=+\-@]/.test(s) ? "'" + s : s).replace(/"/g, '""')}"`;
  };
  const lines = [["Satır", "Ad Soyad", "E-posta", "Neden"], ...skipped.map(s => [s.rowNo, s.name, s.email, s.reason])]
    .map(l => l.map(esc).join(";"));
  const url = URL.createObjectURL(new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "atlanan-hakemler.csv";
  a.click();
  URL.revokeObjectURL(url);
};

export default function RefereeImportWizard({ fileName, sheets, existing, createReferee, onClose }) {
  const [sheetIdx, setSheetIdx] = useState(0);
  const [headerOverride, setHeaderOverride] = useState(null); // null = otomatik
  const [first] = useState(() => prepareSheet(sheets[0].aoa));
  const [mapping, setMapping] = useState(first.mapping);
  const [nameMode, setNameMode] = useState(first.nameMode);
  const [upper, setUpper] = useState(false);
  const [defaultPassword, setDefaultPassword] = useState("123456");
  const [edits, setEdits] = useState({});
  const [progress, setProgress] = useState(null); // { done, total, rows }

  const sh = sheets[sheetIdx];
  const prep = useMemo(() => prepareSheet(sh.aoa, headerOverride), [sh, headerOverride]);

  const rows = useMemo(
    () => parseRows({ aoa: sh.aoa, headerIndex: prep.headerIndex, mapping, nameMode, upper, rowOffset: sh.rowOffset }),
    [sh, prep, mapping, nameMode, upper]
  );
  const liveRows = useMemo(
    () => evaluateRows(rows, { edits, existing, defaultPassword }),
    [rows, edits, existing, defaultPassword]
  );
  // Aktarım sürerken liste sabit kalsın (yeni eklenenler "tekrar" görünmesin)
  const evaluated = progress ? progress.rows : liveRows;
  const sum = summarize(evaluated);

  const importing = !!progress;
  const columnsReady =
    mapping.email >= 0 &&
    (nameMode === NAME_MODES.AYRI ? mapping.firstName >= 0 && mapping.lastName >= 0 : mapping.fullName >= 0);
  const canImport = columnsReady && sum.included > 0 && !importing;

  const apply = (index, override) => {
    const p = prepareSheet(sheets[index].aoa, override);
    setSheetIdx(index);
    setHeaderOverride(override);
    setMapping(p.mapping);
    setNameMode(p.nameMode);
    setEdits({});
  };

  const setRowEdit = (idx, patch) =>
    setEdits(prev => ({ ...prev, [idx]: { ...prev[idx], ...patch } }));

  const finalizeImport = async () => {
    if (!canImport) return;
    const list = liveRows;
    const included = list.filter(r => r.include);
    const skipped = list.filter(r => !r.include).map(r => ({ ...r, reason: skipReason(r) }));

    const ok = await Swal.fire({
      title: `${included.length} hakem aktarılsın mı?`,
      text: skipped.length ? `${skipped.length} satır atlanacak.` : "",
      icon: "question",
      showCancelButton: true,
      confirmButtonText: "Aktar",
      cancelButtonText: "Vazgeç"
    });
    if (!ok.isConfirmed) return;

    const importBatchId = `imp_${Date.now()}`;
    let added = 0;
    let linked = 0;

    for (let i = 0; i < included.length; i++) {
      const r = included[i];
      setProgress({ done: i, total: included.length, rows: list });
      try {
        const res = await createReferee(r.name, r.email, r.password, r.phone, importBatchId);
        if (res?.linked) linked++;
        else added++;
      } catch (e) {
        skipped.push({ ...r, reason: e.message });
      }
    }

    onClose();

    const res = await Swal.fire({
      title: "Aktarım tamamlandı",
      text:
        `${added} yeni hakem eklendi.` +
        (linked ? ` ${linked} hakem başka koordinatörde kayıtlı olduğu için listenize bağlandı (şifre ve bilgileri değişmedi).` : "") +
        (skipped.length ? ` ${skipped.length} satır atlandı.` : ""),
      icon: added + linked > 0 ? "success" : "warning",
      confirmButtonText: "Tamam",
      showDenyButton: skipped.length > 0,
      denyButtonText: "Atlananları indir"
    });
    if (res.isDenied) downloadSkipped(skipped);
  };

  const selectClass = "w-full h-11 px-3 bg-white rounded-xl text-sm border border-slate-300 text-slate-800";
  const labelClass = "block text-xs font-bold text-slate-600";

  const colSelect = (key, label) => (
    <label key={key} className={labelClass}>
      {label}
      <select
        className={`${selectClass} mt-1`}
        value={mapping[key]}
        onChange={(e) => {
          setMapping({ ...mapping, [key]: Number(e.target.value) });
          setEdits({});
        }}
      >
        <option value={-1}>— seçilmedi —</option>
        {prep.labels.map((l, i) => <option key={i} value={i}>{l}</option>)}
      </select>
    </label>
  );

  // Hücre düzenleme: değer odak ayrılınca kaydedilir
  const cellInput = (r, key, value, width, placeholder = "") => (
    <input
      key={`${key}-${r.idx}-${value}`}
      aria-label={`Satır ${r.rowNo} ${key}`}
      defaultValue={value}
      placeholder={placeholder}
      onBlur={(e) => e.target.value !== value && setRowEdit(r.idx, { [key]: e.target.value })}
      className={`${width} w-full p-2 bg-slate-50 rounded-lg border border-slate-200 outline-none focus:border-indigo-500`}
    />
  );

  return (
    <div className="fixed inset-0 bg-slate-950/95 z-[600] flex items-center justify-center p-4">
      <div className="bg-white w-full max-w-6xl rounded-3xl p-6 md:p-8 shadow-2xl overflow-y-auto max-h-[94vh] text-left text-slate-800">

        <div className="flex justify-between items-start mb-5">
          <div>
            <h3 className="text-2xl font-black flex items-center gap-3">
              <Database className="text-indigo-600" /> Hakem Aktarım Sihirbazı
            </h3>
            <p className="text-xs text-slate-500 mt-1">{fileName}</p>
          </div>
          <button aria-label="Kapat" onClick={onClose} disabled={importing} className="p-2 text-slate-400 hover:text-slate-700 disabled:opacity-30">
            <X size={24} />
          </button>
        </div>

        <fieldset disabled={importing} className="min-w-0">

          {/* Sayfa ve başlık satırı */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-5">
            {sheets.length > 1 && (
              <label className={labelClass}>
                Sayfa
                <select className={`${selectClass} mt-1`} value={sheetIdx} onChange={(e) => apply(Number(e.target.value), null)}>
                  {sheets.map((s, i) => <option key={i} value={i}>{s.name}</option>)}
                </select>
              </label>
            )}
            <label className={labelClass}>
              Başlık satırı
              <select
                className={`${selectClass} mt-1`}
                value={headerOverride === null ? "auto" : String(headerOverride)}
                onChange={(e) => apply(sheetIdx, e.target.value === "auto" ? null : Number(e.target.value))}
              >
                <option value="auto">
                  Otomatik ({prep.autoHeader >= 0 ? `satır ${sh.rowOffset + prep.autoHeader + 1}` : "başlık bulunamadı, ilk satır veri"})
                </option>
                <option value="-1">Başlık yok (ilk satır da veri)</option>
                {sh.aoa.slice(0, 30).map((r, i) => (
                  <option key={i} value={i}>
                    Satır {sh.rowOffset + i + 1}: {(r || []).map(cleanText).filter(Boolean).slice(0, 4).join(" | ").slice(0, 50) || "(boş)"}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <p className="text-xs font-black text-indigo-600 uppercase mb-2">1 · Ad biçimi</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-2">
            {MODE_INFO.map(m => (
              <button
                key={m.mode}
                aria-pressed={nameMode === m.mode}
                onClick={() => { setNameMode(m.mode); setEdits({}); }}
                className={`p-3 rounded-2xl text-left border-2 ${nameMode === m.mode ? "border-indigo-600 bg-indigo-50" : "border-slate-200"}`}
              >
                <span className="block text-sm font-bold">{m.title}</span>
                <span className="block text-xs text-slate-500">{m.desc}</span>
              </button>
            ))}
          </div>
          <label className="flex items-center gap-2 text-sm mb-5">
            <input type="checkbox" checked={upper} onChange={(e) => { setUpper(e.target.checked); setEdits({}); }} />
            Türkçe büyük harfe çevir (i → İ, ı → I)
          </label>

          <p className="text-xs font-black text-indigo-600 uppercase mb-2">2 · Sütunlar</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 bg-slate-50 p-4 rounded-2xl mb-3">
            {nameMode === NAME_MODES.AYRI
              ? <>{colSelect("firstName", "Ad sütunu")}{colSelect("lastName", "Soyad sütunu")}</>
              : colSelect("fullName", "Ad Soyad sütunu")}
            {colSelect("email", "E-posta sütunu")}
            {colSelect("phone", "Telefon sütunu")}
            {colSelect("password", "Şifre sütunu")}
            <label className={labelClass}>
              Şifresi boş satırlar için geçici şifre
              <input value={defaultPassword} onChange={(e) => setDefaultPassword(e.target.value)} className={`${selectClass} mt-1`} />
            </label>
          </div>
          {!columnsReady && (
            <p className="text-sm font-bold text-red-600 mb-3">Ad ve e-posta sütunlarını seçin.</p>
          )}

          <p className="text-xs font-black text-indigo-600 uppercase mb-2">3 · Önizleme (hücreleri düzeltebilirsiniz)</p>
          <div className="text-sm font-bold text-slate-600 mb-2 flex flex-wrap gap-x-5 gap-y-1">
            <span>Toplam: {sum.total}</span>
            <span className="text-emerald-700">Aktarılacak: {sum.included}</span>
            <span className="text-amber-700">Uyarı: {sum.warned}</span>
            <span className="text-red-600">Tekrar: {sum.duplicates}</span>
            <span className="text-red-600">Hata: {sum.errors}</span>
          </div>

          <div className="border border-slate-200 rounded-2xl overflow-auto max-h-[36vh] mb-5">
            <table className="w-full text-sm">
              <thead className="bg-slate-100 text-xs text-slate-600 sticky top-0">
                <tr>
                  {["Aktar", "Satır", "Ad Soyad", "E-posta", "Telefon", "Şifre", "Durum"].map(h => (
                    <th key={h} className="p-2 text-left">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {evaluated.map(r => (
                  <tr key={r.idx} className="border-t border-slate-100">
                    <td className="p-2">
                      <input
                        type="checkbox"
                        aria-label={`Satır ${r.rowNo} aktar`}
                        checked={r.include}
                        disabled={r.blocked}
                        onChange={(e) => setRowEdit(r.idx, { include: e.target.checked })}
                      />
                    </td>
                    <td className="p-2 text-slate-500">{r.rowNo}</td>
                    <td className="p-1">{cellInput(r, "name", r.name, "min-w-[150px]")}</td>
                    <td className="p-1">{cellInput(r, "email", r.email, "min-w-[190px]")}</td>
                    <td className="p-1">{cellInput(r, "phone", r.phone, "min-w-[120px]")}</td>
                    <td className="p-1">{cellInput(r, "password", r.ownPassword, "min-w-[100px]", "geçici")}</td>
                    <td className="p-2">
                      <span className={`px-2 py-1 rounded-lg text-xs font-bold ${STATUS[r.status].c}`}>{STATUS[r.status].t}</span>
                      {(r.errors.length > 0 || r.dup || r.notes.length > 0) && (
                        <span className="block text-xs text-slate-500 mt-1">
                          {[...r.errors, r.dup, ...r.notes].filter(Boolean).join(" · ")}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </fieldset>

        {importing && (
          <p className="text-sm text-slate-600 mb-2" role="status">Bu pencereyi ve sayfayı kapatmayın.</p>
        )}

        <div className="flex gap-3">
          <button
            onClick={finalizeImport}
            disabled={!canImport}
            className="flex-1 bg-slate-900 text-white py-4 rounded-2xl font-black uppercase text-sm disabled:opacity-40"
          >
            {importing ? `Aktarılıyor... ${progress.done + 1} / ${progress.total}` : `${sum.included} hakemi aktar`}
          </button>
          <button onClick={onClose} disabled={importing} className="px-8 bg-slate-100 text-slate-600 py-4 rounded-2xl font-bold uppercase text-xs disabled:opacity-40">
            Vazgeç
          </button>
        </div>
      </div>
    </div>
  );
}
