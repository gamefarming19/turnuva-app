"use client";
import { useState, useMemo } from "react";
import { db } from "@/lib/firebase";
import { collection, addDoc, doc, writeBatch, deleteDoc, query, where, getDocs, limit } from "firebase/firestore";
import {
  FileSpreadsheet, Clipboard, Trash2, School, MapPin, Edit2, Database,
  Fingerprint, Tag, Layers, X, UserPlus, Repeat, RotateCcw
} from "lucide-react";
import * as XLSX from "xlsx";
import Swal from "sweetalert2";
import {
  NAME_MODES, cleanText, buildManualName, prepareSheet, parseRows, evaluateRows, summarize,
  planImport, chunk, pasteToAoa, latestImportBatch, sheetsFromWorkbook, decodeText, parseDelimited, emptyMapping
} from "@/lib/playerImport";

const MODE_INFO = [
  { mode: NAME_MODES.AYRI, title: "Ad ve Soyad ayrı sütunlarda", desc: "SOYAD AD olarak birleştirilir" },
  { mode: NAME_MODES.AD_SOYAD, title: "Tek sütun: Ad Soyad", desc: "Son kelime soyad sayılır, başa alınır" },
  { mode: NAME_MODES.SOYAD_AD, title: "Tek sütun: zaten SOYAD AD", desc: "Sıra ve yazım değişmez" },
];

const STATUS = {
  tamam: { t: "Tamam", c: "bg-emerald-100 text-emerald-700" },
  uyari: { t: "Uyarı", c: "bg-amber-100 text-amber-700" },
  tekrar: { t: "Tekrar", c: "bg-red-100 text-red-600" },
  bos: { t: "Boş", c: "bg-slate-200 text-slate-500" },
};

const OTHER_FIELDS = [
  ["tc", "TC No"], ["school", "Okul / Kurum"], ["category", "Kategori"],
  ["level", "Kademe"], ["city", "İl"], ["district", "İlçe"],
];

const LOCK_MSG = "Eşleştirme yapıldığı için oyuncu eklenemez veya silinemez. Gerekirse önce Eşleştirme sekmesinden turnuvayı sıfırlayın.";

export default function PlayerRegistration({ selectedT, players, setEditingPlayer, isDemo, playersCount, hasPairings = false }) {
  const [pForm, setPForm] = useState({ name: "", school: "", tc: "", category: "", level: "", city: "", district: "" });

  // Sihirbaz durumu
  const [wiz, setWiz] = useState(null); // { fileName, sheets: [{ name, aoa, rowOffset }] }
  const [sheetIdx, setSheetIdx] = useState(0);
  const [headerOverride, setHeaderOverride] = useState(null); // null = otomatik
  const [mapping, setMapping] = useState(emptyMapping());
  const [nameMode, setNameMode] = useState(NAME_MODES.AD_SOYAD);
  const [upper, setUpper] = useState(true);
  const [edits, setEdits] = useState({});
  const [customMap, setCustomMap] = useState({});
  const [importing, setImporting] = useState(false);
  const [showPaste, setShowPaste] = useState(false);
  const [pasteText, setPasteText] = useState("");

  const sh = wiz ? wiz.sheets[sheetIdx] : null;
  const prep = useMemo(() => (sh ? prepareSheet(sh.aoa, headerOverride) : null), [sh, headerOverride]);

  // Sayfa veya başlık satırı değişince otomatik tanıma sonucunu uygula (olay işleyicilerinden çağrılır)
  const applyPrep = (pr) => {
    setMapping(pr.mapping);
    setNameMode(pr.nameMode);
    setEdits({});
    setCustomMap({});
  };
  const changeSheet = (i) => {
    setSheetIdx(i);
    setHeaderOverride(null);
    applyPrep(prepareSheet(wiz.sheets[i].aoa, null));
  };
  const changeHeader = (ov) => {
    setHeaderOverride(ov);
    applyPrep(prepareSheet(sh.aoa, ov));
  };

  const rows = useMemo(
    () => (sh && prep ? parseRows({ aoa: sh.aoa, headerIndex: prep.headerIndex, mapping, nameMode, upper, rowOffset: sh.rowOffset }) : []),
    [sh, prep, mapping, nameMode, upper]
  );
  const evaluated = useMemo(() => evaluateRows(rows, { edits, existing: players, upper }), [rows, edits, players, upper]);
  const sum = useMemo(() => summarize(evaluated), [evaluated]);

  const nameColsReady = nameMode === NAME_MODES.AYRI ? mapping.firstName >= 0 && mapping.lastName >= 0 : mapping.fullName >= 0;
  const canImport = nameColsReady && sum.included > 0 && !importing;

  const lastBatch = useMemo(() => latestImportBatch(players), [players]);

  // Eşleştirme yapıldıysa oyuncu eklenemez/silinemez. Ekrandaki durum gecikmiş olabilir,
  // bu yüzden işlemden hemen önce veritabanından da kontrol edilir.
  const blockIfPairings = async () => {
    let exists = hasPairings;
    if (!exists) {
      const snap = await getDocs(query(collection(db, "matches"), where("tournamentId", "==", selectedT.id), limit(1)));
      exists = !snap.empty;
    }
    if (exists) Swal.fire("Eşleştirme yapıldı", LOCK_MSG, "warning");
    return exists;
  };

  const deletePlayer = async (pl) => {
    if (await blockIfPairings()) return;
    const ok = await Swal.fire({
      title: "Oyuncu silinsin mi?", text: pl.name, icon: "warning",
      showCancelButton: true, confirmButtonColor: "#ef4444", confirmButtonText: "Sil", cancelButtonText: "Vazgeç"
    });
    if (ok.isConfirmed) await deleteDoc(doc(db, "players", pl.id));
  };

  // ---------- Kayıt masası ----------
  const addPlayer = async () => {
    if (await blockIfPairings()) return;
    if (isDemo && players.length >= 12) {
      return Swal.fire("Demo Sınırı", "Deneme sürümünde en fazla 12 oyuncu ekleyebilirsiniz.", "warning");
    }
    if (!cleanText(pForm.name)) return Swal.fire("Hata", "İsim girmelisiniz", "error");
    try {
      const n = buildManualName(pForm.name, true);
      const maxNo = players.reduce((m, x) => Math.max(m, Number(x.bNo) || 0), 0);
      await addDoc(collection(db, "players"), {
        ...pForm,
        name: n.name,
        lastName: n.last,
        firstName: n.first,
        nameSource: n.nameSource,
        rawName: n.rawName,
        tournamentId: selectedT.id,
        points: 0, warnings: 0, bNo: maxNo + 1, extraData: {}
      });
      setPForm({ name: "", school: "", tc: "", category: "", level: "", city: "", district: "" });
      Swal.fire({ title: "Eklendi", icon: "success", timer: 1000, showConfirmButton: false });
    } catch (e) { console.error(e); }
  };

  // ---------- Dosya / yapıştırma ----------
  const openWizard = (fileName, sheets) => {
    if (!sheets.length) {
      return Swal.fire("Veri bulunamadı", "Dosyada okunabilir satır yok.", "warning");
    }
    setHeaderOverride(null);
    setSheetIdx(0);
    applyPrep(prepareSheet(sheets[0].aoa, null));
    setWiz({ fileName, sheets });
  };

  const handleFileSelect = (e) => {
    if (hasPairings) {
      e.target.value = "";
      return Swal.fire("Eşleştirme yapıldı", LOCK_MSG, "warning");
    }
    if (isDemo) {
      e.target.value = "";
      return Swal.fire("PRO Özellik", "Excel ile toplu yükleme sadece PRO lisans sahiplerine açıktır.", "warning");
    }
    const input = e.target;
    const file = input.files[0];
    if (!file) return;
    const isText = /\.(csv|txt|tsv)$/i.test(file.name);
    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const bytes = new Uint8Array(evt.target.result);
        if (isText) {
          openWizard(file.name, [{ name: "Metin", aoa: parseDelimited(decodeText(bytes)), rowOffset: 0 }]);
        } else {
          const wb = XLSX.read(bytes, { type: "array" });
          openWizard(file.name, sheetsFromWorkbook(XLSX, wb));
        }
      } catch (err) {
        console.error(err);
        Swal.fire("Dosya okunamadı", "Dosya bozuk veya desteklenmeyen bir biçimde olabilir.", "error");
      }
    };
    reader.readAsArrayBuffer(file);
    input.value = "";
  };

  const openPaste = () => {
    if (hasPairings) return Swal.fire("Eşleştirme yapıldı", LOCK_MSG, "warning");
    if (isDemo) {
      return Swal.fire("PRO Özellik", "Toplu yükleme sadece PRO lisans sahiplerine açıktır.", "warning");
    }
    setPasteText("");
    setShowPaste(true);
  };

  const submitPaste = () => {
    const aoa = pasteToAoa(pasteText);
    if (!aoa.length) return Swal.fire("Boş", "Yapıştırılan metinde satır yok.", "warning");
    setShowPaste(false);
    openWizard("Yapıştırılan veri", [{ name: "Yapıştırma", aoa, rowOffset: 0 }]);
  };

  // ---------- Önizleme düzenleme ----------
  const setRowEdit = (idx, patch) => setEdits((prev) => ({ ...prev, [idx]: { ...prev[idx], ...patch } }));
  const setMap = (key, val) => setMapping((m) => ({ ...m, [key]: Number(val) }));

  // ---------- Aktarım ----------
  const downloadSkipped = (skipped) => {
    const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const lines = [["Satır", "Excel'deki ad", "Sistemdeki ad", "Neden"].map(esc).join(";")];
    skipped.forEach((s) => lines.push([s.rowNo, s.rawName, s.name, s.reason].map(esc).join(";")));
    const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "atlanan-satirlar.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const finalizeImport = async () => {
    if (!canImport) return;
    if (await blockIfPairings()) return;
    const importBatchId = `imp_${Date.now()}`;
    const { docs, skipped } = planImport(evaluated, players, { importBatchId, tournamentId: selectedT.id });
    if (!docs.length) return;
    const ok = await Swal.fire({
      title: `${docs.length} oyuncu aktarılsın mı?`,
      text: `B.NO ${docs[0].bNo} - ${docs[docs.length - 1].bNo} soyada göre alfabetik verilecek.` + (skipped.length ? ` ${skipped.length} satır atlanacak.` : ""),
      icon: "question", showCancelButton: true, confirmButtonText: "Aktar", cancelButtonText: "Vazgeç"
    });
    if (!ok.isConfirmed) return;

    (selectedT.customFields || []).forEach((f) => {
      const col = customMap[f.label];
      if (col === undefined || col < 0) return;
      docs.forEach((d) => {
        const r = sh.aoa[d.sourceRow - 1 - sh.rowOffset] || [];
        d.extraData[f.label] = cleanText(r[col]);
      });
    });

    setImporting(true);
    let written = 0;
    try {
      for (const part of chunk(docs, 400)) {
        const batch = writeBatch(db);
        part.forEach((d) => batch.set(doc(collection(db, "players")), d));
        await batch.commit();
        written += part.length;
      }
    } catch (err) {
      console.error(err);
      setImporting(false);
      return Swal.fire("Aktarım yarıda kaldı", `${written} oyuncu yazıldı, sonra hata oluştu. Yazılanlar "Son aktarımı geri al" ile geri alınabilir.`, "error");
    }
    setImporting(false);
    setWiz(null);
    const res = await Swal.fire({
      title: "Başarılı", text: `${written} oyuncu aktarıldı.` + (skipped.length ? ` ${skipped.length} satır atlandı.` : ""),
      icon: "success", confirmButtonText: "Tamam",
      showDenyButton: skipped.length > 0, denyButtonText: "Atlananları indir"
    });
    if (res.isDenied) downloadSkipped(skipped);
  };

  const undoLastImport = async () => {
    if (!lastBatch) return;
    const mSnap = await getDocs(query(collection(db, "matches"), where("tournamentId", "==", selectedT.id)));
    if (!mSnap.empty) {
      return Swal.fire("Geri alınamaz", "Bu turnuvada maç kaydı var. Maçlar oluştuktan sonra aktarım geri alınamaz.", "error");
    }
    const ok = await Swal.fire({
      title: "Son aktarım geri alınsın mı?", text: `${lastBatch.count} oyuncu silinecek.`,
      icon: "warning", showCancelButton: true, confirmButtonColor: "#ef4444", confirmButtonText: "Geri al", cancelButtonText: "Vazgeç"
    });
    if (!ok.isConfirmed) return;
    for (const part of chunk(lastBatch.ids, 400)) {
      const batch = writeBatch(db);
      part.forEach((id) => batch.delete(doc(db, "players", id)));
      await batch.commit();
    }
    Swal.fire({ title: "Geri alındı", icon: "success", timer: 1200, showConfirmButton: false });
  };

  const clearTournamentData = async () => {
    if (await blockIfPairings()) return;
    const confirm = await Swal.fire({ title: 'DİKKAT!', text: 'Tüm liste ve maçlar silinecek!', icon: 'warning', showCancelButton: true, confirmButtonColor: '#ef4444' });
    if (confirm.isConfirmed) {
      const pSnap = await getDocs(query(collection(db, "players"), where("tournamentId", "==", selectedT.id)));
      const mSnap = await getDocs(query(collection(db, "matches"), where("tournamentId", "==", selectedT.id)));
      const refs = [...pSnap.docs, ...mSnap.docs].map((d) => d.ref);
      for (const part of chunk(refs, 400)) {
        const batch = writeBatch(db);
        part.forEach((r) => batch.delete(r));
        await batch.commit();
      }
      Swal.fire("Sıfırlandı", "", "success");
    }
  };

  const colSelect = (key, label) => (
    <div key={key}>
      <p className="text-[9px] font-black text-slate-400 uppercase mb-1 tracking-widest">{label}</p>
      <select className="w-full p-3 bg-white rounded-xl text-xs font-bold border border-slate-100" value={mapping[key]} onChange={e => setMap(key, e.target.value)}>
        <option value={-1}>— seçilmedi —</option>
        {prep.labels.map((l, i) => <option key={i} value={i}>{l}</option>)}
      </select>
    </div>
  );

  return (
    <div className="grid grid-cols-12 gap-10 animate-in fade-in duration-500">

      {/* YAPIŞTIRMA PENCERESİ */}
      {showPaste && (
        <div className="fixed inset-0 bg-slate-950/95 backdrop-blur-xl z-[300] flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-2xl rounded-[3rem] p-10 shadow-2xl text-left">
            <h3 className="text-xl font-black mb-2 flex items-center gap-3"><Clipboard className="text-indigo-600"/> Excel&apos;den Yapıştır</h3>
            <p className="text-xs text-slate-500 mb-4">Excel&apos;de hücreleri kopyalayıp buraya yapıştırın. Başlık satırı varsa onunla birlikte kopyalayın.</p>
            <textarea value={pasteText} onChange={e => setPasteText(e.target.value)} rows={10} className="w-full p-4 bg-slate-50 rounded-2xl text-xs font-mono outline-none border border-slate-100" placeholder="Soyadı&#9;Adı&#9;Okul"/>
            <div className="flex gap-4 mt-6">
              <button onClick={submitPaste} className="flex-1 bg-slate-900 text-white py-4 rounded-[2rem] font-black hover:bg-indigo-600 transition-all uppercase tracking-widest text-xs">ÖNİZLE</button>
              <button onClick={() => setShowPaste(false)} className="px-8 bg-slate-100 text-slate-400 py-4 rounded-[2rem] font-bold uppercase text-xs">VAZGEÇ</button>
            </div>
          </div>
        </div>
      )}

      {/* EXCEL IMPORT SİHİRBAZI */}
      {wiz && sh && prep && (
        <div className="fixed inset-0 bg-slate-950/95 backdrop-blur-xl z-[300] flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-6xl rounded-[3rem] p-8 md:p-10 shadow-2xl overflow-y-auto max-h-[94vh] text-left">
            <div className="flex justify-between items-start mb-6">
              <div>
                <h3 className="text-2xl font-black flex items-center gap-3"><Database className="text-indigo-600"/> Aktarım Sihirbazı</h3>
                <p className="text-xs text-slate-400 font-bold mt-1">{wiz.fileName}</p>
              </div>
              <button onClick={() => setWiz(null)} className="p-2 text-slate-300 hover:text-slate-600"><X size={24}/></button>
            </div>

            {/* Sayfa ve başlık satırı */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
              {wiz.sheets.length > 1 && (
                <div>
                  <p className="text-[9px] font-black text-slate-400 uppercase mb-1 tracking-widest">Sayfa</p>
                  <select className="w-full p-3 bg-slate-50 rounded-xl text-xs font-bold" value={sheetIdx} onChange={e => changeSheet(Number(e.target.value))}>
                    {wiz.sheets.map((s, i) => <option key={i} value={i}>{s.name}</option>)}
                  </select>
                </div>
              )}
              <div>
                <p className="text-[9px] font-black text-slate-400 uppercase mb-1 tracking-widest">Başlık satırı</p>
                <select className="w-full p-3 bg-slate-50 rounded-xl text-xs font-bold" value={headerOverride === null ? "auto" : String(headerOverride)} onChange={e => changeHeader(e.target.value === "auto" ? null : Number(e.target.value))}>
                  <option value="auto">Otomatik ({prep.autoHeader >= 0 ? `satır ${sh.rowOffset + prep.autoHeader + 1}` : "başlık bulunamadı, ilk satır veri"})</option>
                  <option value="-1">Başlık yok (ilk satır da veri)</option>
                  {sh.aoa.slice(0, 30).map((r, i) => (
                    <option key={i} value={i}>Satır {sh.rowOffset + i + 1}: {(r || []).map(cleanText).filter(Boolean).slice(0, 4).join(" | ").slice(0, 50) || "(boş)"}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Ad biçimi */}
            <p className="text-[10px] font-black text-indigo-600 uppercase mb-2 tracking-widest">1 · Ad biçimi</p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-2">
              {MODE_INFO.map(m => (
                <button key={m.mode} onClick={() => setNameMode(m.mode)} className={`p-4 rounded-2xl text-left border-2 transition-all ${nameMode === m.mode ? "border-indigo-600 bg-indigo-50" : "border-slate-100 bg-slate-50 hover:border-indigo-200"}`}>
                  <span className="block text-xs font-black text-slate-800">{m.title}</span>
                  <span className="block text-[10px] text-slate-500 mt-1">{m.desc}</span>
                </button>
              ))}
            </div>
            <p className="text-[11px] text-slate-500 mb-2 min-h-[1.25rem]">
              {prep.autoPicked && "Sütun başlığına/içeriğe bakılarak \"zaten SOYAD AD\" seçildi. Yanlışsa değiştirin. "}
              {!prep.autoPicked && prep.hint && nameMode !== NAME_MODES.AYRI && (
                <>İçeriğe göre öneri: <b>{prep.hint.mode === NAME_MODES.SOYAD_AD ? "zaten SOYAD AD" : "Ad Soyad"}</b> (yalnızca ipucu, {prep.hint.decided} satırdan {Math.max(prep.hint.ad, prep.hint.soyad)} tanesi bu yönde).</>
              )}
            </p>
            <label className="flex items-center gap-2 text-xs font-bold text-slate-600 mb-6">
              <input type="checkbox" checked={upper} onChange={e => setUpper(e.target.checked)} /> Türkçe büyük harfe çevir (i → İ, ı → I)
            </label>

            {/* Sütunlar */}
            <p className="text-[10px] font-black text-indigo-600 uppercase mb-2 tracking-widest">2 · Sütunlar</p>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 bg-slate-50 p-4 rounded-[2rem] mb-6">
              {nameMode === NAME_MODES.AYRI ? (
                <>{colSelect("lastName", "Soyad sütunu")}{colSelect("firstName", "Ad sütunu")}</>
              ) : colSelect("fullName", nameMode === NAME_MODES.SOYAD_AD ? "Ad sütunu (SOYAD AD)" : "Ad Soyad sütunu")}
              {OTHER_FIELDS.map(([k, l]) => colSelect(k, l))}
              {(selectedT.customFields || []).map(f => (
                <div key={f.label}>
                  <p className="text-[9px] font-black text-slate-400 uppercase mb-1 tracking-widest">{f.label}</p>
                  <select className="w-full p-3 bg-white rounded-xl text-xs font-bold border border-slate-100" value={customMap[f.label] ?? -1} onChange={e => setCustomMap(c => ({ ...c, [f.label]: Number(e.target.value) }))}>
                    <option value={-1}>— seçilmedi —</option>
                    {prep.labels.map((l, i) => <option key={i} value={i}>{l}</option>)}
                  </select>
                </div>
              ))}
            </div>
            {!nameColsReady && <p className="text-xs font-bold text-red-500 mb-4">Seçili ad biçimi için gerekli ad sütun(lar)ı seçilmedi.</p>}

            {/* Önizleme */}
            <p className="text-[10px] font-black text-indigo-600 uppercase mb-2 tracking-widest">3 · Önizleme (B.NO soyada göre alfabetik verilecek)</p>
            <div className="text-[11px] font-bold text-slate-600 mb-2 flex flex-wrap gap-x-5 gap-y-1">
              <span>Toplam: {sum.total}</span>
              <span className="text-emerald-600">Aktarılacak: {sum.included}</span>
              <span className="text-amber-600">Uyarı: {sum.warned}</span>
              <span className="text-red-500">Tekrar: {sum.duplicates}</span>
              <span className="text-slate-400">Boş: {sum.empty}</span>
            </div>
            <div className="border border-slate-100 rounded-2xl overflow-auto max-h-[38vh] mb-6">
              <table className="w-full text-xs">
                <thead className="bg-slate-100 text-[9px] uppercase tracking-widest text-slate-500 sticky top-0">
                  <tr>
                    <th className="p-2 text-left">Aktar</th><th className="p-2 text-left">Satır</th><th className="p-2 text-left">Excel&apos;deki</th>
                    <th className="p-2 text-left">SOYAD</th><th className="p-2"></th><th className="p-2 text-left">AD</th>
                    <th className="p-2 text-left">Okul</th><th className="p-2 text-left">Durum</th>
                  </tr>
                </thead>
                <tbody>
                  {evaluated.map(r => (
                    <tr key={r.idx} className={`border-t border-slate-50 ${r.include ? "" : "opacity-50"}`}>
                      <td className="p-2"><input type="checkbox" checked={r.include} disabled={r.empty} onChange={e => setRowEdit(r.idx, { include: e.target.checked })} /></td>
                      <td className="p-2 text-slate-400">{r.rowNo}</td>
                      <td className="p-2 text-slate-500 max-w-[180px] truncate" title={r.rawName}>{r.rawName || "-"}</td>
                      <td className="p-2"><input key={`l-${r.idx}-${r.last}`} defaultValue={r.last} onBlur={e => { const v = e.target.value; if (v !== r.last) setRowEdit(r.idx, { last: v, first: r.first }); }} className="w-full min-w-[110px] p-2 bg-slate-50 rounded-lg font-bold outline-none"/></td>
                      <td className="p-1"><button title="Soyad ile adı yer değiştir" onClick={() => setRowEdit(r.idx, { last: r.first, first: r.last })} className="p-1 text-slate-300 hover:text-indigo-600"><Repeat size={14}/></button></td>
                      <td className="p-2"><input key={`f-${r.idx}-${r.first}`} defaultValue={r.first} onBlur={e => { const v = e.target.value; if (v !== r.first) setRowEdit(r.idx, { last: r.last, first: v }); }} className="w-full min-w-[110px] p-2 bg-slate-50 rounded-lg font-bold outline-none"/></td>
                      <td className="p-2 text-slate-500 max-w-[160px] truncate" title={r.school}>{r.school || "-"}</td>
                      <td className="p-2">
                        <span className={`px-2 py-1 rounded-lg text-[10px] font-black ${STATUS[r.status].c}`}>{STATUS[r.status].t}</span>
                        {(r.dup || r.notes.length > 0) && <span className="block text-[10px] text-slate-500 mt-1">{[r.dup, ...r.notes].filter(Boolean).join(" · ")}</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex gap-4">
              <button onClick={finalizeImport} disabled={!canImport} className="flex-1 bg-slate-900 text-white py-5 rounded-[2rem] font-black hover:bg-indigo-600 transition-all uppercase tracking-widest text-sm disabled:opacity-40 disabled:hover:bg-slate-900">
                {importing ? "AKTARILIYOR..." : `${sum.included} OYUNCUYU AKTAR`}
              </button>
              <button onClick={() => setWiz(null)} className="px-10 bg-slate-100 text-slate-400 py-5 rounded-[2rem] font-bold uppercase text-xs">VAZGEÇ</button>
            </div>
          </div>
        </div>
      )}

      {/* SOL PANEL: KAYIT FORMU */}
      <div className="col-span-12 lg:col-span-5 space-y-6">
        <div className="bg-white p-10 rounded-[4rem] shadow-xl border border-slate-100 text-left">
          <h4 className="font-black text-slate-800 text-xl uppercase mb-8 border-l-4 border-indigo-600 pl-4 italic">Kayıt Masası</h4>
          {hasPairings ? (
            <div className="p-6 bg-amber-50 border border-amber-100 rounded-[2rem]">
              <p className="font-black text-amber-700 text-sm uppercase tracking-widest mb-2">Liste kilitli</p>
              <p className="text-xs text-amber-700/80 leading-relaxed">Eşleştirme yapıldığı için oyuncu eklenemez veya silinemez. Gerekirse önce Eşleştirme sekmesinden turnuvayı sıfırlayın; eşleştirme kalmayınca kayıt yeniden açılır.</p>
            </div>
          ) : (
          <div className="space-y-4">
            <div className="flex gap-2">
                <UserPlus size={16} className="text-indigo-600 mt-4" />
                <input value={pForm.name} onChange={e=>setPForm({...pForm, name:e.target.value})} placeholder="Ad Soyad" className="w-full p-4 bg-slate-50 rounded-2xl font-bold border-none shadow-inner outline-none focus:ring-2 focus:ring-indigo-100"/>
            </div>
            <div className="grid grid-cols-2 gap-4">
                <div className="flex gap-2"><Fingerprint size={16} className="text-slate-400 mt-4"/><input value={pForm.tc} onChange={e=>setPForm({...pForm, tc:e.target.value})} placeholder="TC No" className="w-full p-3 bg-slate-50 rounded-xl font-bold outline-none border-none shadow-inner"/></div>
                <div className="flex gap-2"><Tag size={16} className="text-slate-400 mt-4"/><input value={pForm.category} onChange={e=>setPForm({...pForm, category:e.target.value})} placeholder="Kategori" className="w-full p-3 bg-slate-50 rounded-xl font-bold outline-none border-none shadow-inner"/></div>
            </div>
            <div className="flex gap-2">
                <Layers size={16} className="text-slate-400 mt-4" />
                <input value={pForm.level} onChange={e=>setPForm({...pForm, level:e.target.value})} placeholder="Kademe (İlkokul/Ortaokul)" className="w-full p-4 bg-slate-50 rounded-2xl font-bold border-none shadow-inner outline-none focus:ring-2 focus:ring-indigo-100"/>
            </div>
            <input value={pForm.school} onChange={e=>setPForm({...pForm, school:e.target.value})} placeholder="Kurum Adı" className="w-full p-4 bg-slate-50 rounded-2xl font-bold border-none shadow-inner outline-none focus:ring-2 focus:ring-indigo-100"/>
            <div className="flex gap-4"><input value={pForm.city} onChange={e=>setPForm({...pForm, city:e.target.value})} placeholder="İl" className="w-full p-4 bg-slate-50 rounded-2xl font-bold shadow-inner border-none outline-none"/><input value={pForm.district} onChange={e=>setPForm({...pForm, district:e.target.value})} placeholder="İlçe" className="w-full p-4 bg-slate-50 rounded-2xl font-bold shadow-inner border-none outline-none"/></div>

            <button onClick={addPlayer} className="w-full bg-slate-900 text-white py-5 rounded-[2rem] font-black shadow-2xl hover:bg-indigo-600 transition-all uppercase tracking-widest text-sm">SİSTEME KAYDET</button>
            <div className="h-px bg-slate-100 my-4"></div>
            <label className="flex items-center justify-center gap-3 w-full py-6 border-2 border-dashed border-indigo-200 rounded-[2.5rem] cursor-pointer hover:bg-indigo-50 transition-all text-indigo-600 font-black text-sm uppercase tracking-widest leading-none text-center">
                <FileSpreadsheet size={24}/> EXCEL SİHİRBAZINI AÇ <input type="file" accept=".xlsx,.xls,.csv,.tsv,.txt" className="hidden" onChange={handleFileSelect} />
            </label>
            <button onClick={openPaste} className="flex items-center justify-center gap-3 w-full py-4 bg-indigo-50 rounded-[2rem] text-indigo-600 font-black text-xs uppercase tracking-widest hover:bg-indigo-100 transition-all">
                <Clipboard size={18}/> EXCEL&apos;DEN YAPIŞTIR
            </button>
          </div>
          )}
        </div>
      </div>

      {/* SAĞ PANEL: LİSTE */}
      <div className="col-span-12 lg:col-span-7 bg-white p-10 rounded-[4rem] shadow-sm border max-h-[800px] overflow-auto border-slate-100 relative group">
        {!hasPairings && <button onClick={clearTournamentData} className="absolute top-8 right-10 p-3 bg-red-50 text-red-500 rounded-2xl hover:bg-red-500 hover:text-white transition-all shadow-md z-10"><Trash2 size={24}/></button>}
        <h4 className="font-black text-xl text-slate-800 mb-4 flex justify-between uppercase opacity-40 italic tracking-widest pr-20">Mevcut Liste <span>{players.length} Oyuncu</span></h4>
        {lastBatch && !hasPairings && (
          <button onClick={undoLastImport} className="mb-6 flex items-center gap-2 px-4 py-2 bg-amber-50 text-amber-700 rounded-xl text-[11px] font-black uppercase tracking-widest hover:bg-amber-100 transition-all">
            <RotateCcw size={14}/> Son aktarımı geri al ({lastBatch.count})
          </button>
        )}
        <div className="grid gap-1.5">
          {[...players].sort((a,b)=>a.bNo - b.bNo).map((p) => (
            <div key={p.id} className="px-3.5 py-2 bg-slate-50 rounded-xl border border-slate-100 flex justify-between items-center group/item hover:bg-white hover:shadow-xl transition-all">
              <div className="flex items-center gap-3 text-left text-slate-800">
                <span className="w-8 h-8 shrink-0 bg-indigo-600 text-white rounded-lg flex items-center justify-center font-black text-xs shadow">{p.bNo}</span>
                <div className="overflow-hidden">
                  <h5 className="font-black uppercase text-[13px] truncate max-w-[200px]">{p.name}</h5>
                  <div className="flex gap-4 mt-0.5 opacity-50 text-[9px] font-black uppercase tracking-widest leading-none italic">
                    <span className="flex items-center gap-1"><School size={12}/> {p.school || '-'}</span>
                    <span className="flex items-center gap-1"><MapPin size={12}/> {p.city || '-'}/{p.district || '-'}</span>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button onClick={() => setEditingPlayer(p)} className="p-1.5 text-indigo-300 hover:text-indigo-600 transition-all opacity-0 group-hover/item:opacity-100"><Edit2 size={16}/></button>
                {!hasPairings && <button onClick={() => deletePlayer(p)} className="p-1.5 text-red-200 hover:text-red-500 transition-all opacity-0 group-hover/item:opacity-100"><Trash2 size={16}/></button>}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
