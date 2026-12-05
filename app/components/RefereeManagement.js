"use client";

import { useState, useEffect } from "react";
import { db } from "@/lib/firebase";

import {
  collection,
  onSnapshot,
  query,
  where,
  doc,
  updateDoc,
  writeBatch,
  arrayUnion
} from "firebase/firestore";

import {
  FileSpreadsheet,
  Trash2,
  MessageSquare,
  Key,
  Lock,
  Database
} from "lucide-react";

import * as XLSX from "xlsx";
import Swal from "sweetalert2";
import { authFetch } from "@/lib/authFetch";

export default function RefereeManagement({
  user,
  tournaments,
  isDemo
}) {

  // =========================================================
  // STATE
  // =========================================================

  const [referees, setReferees] = useState([]);

  const [refForm, setRefForm] = useState({
    name: "",
    email: "",
    password: "",
    phone: ""
  });

  // Excel Wizard
  const [showWizard, setShowWizard] = useState(false);
  const [excelRows, setExcelRows] = useState([]);
  const [headers, setHeaders] = useState([]);

  const [mapping, setMapping] = useState({
    name: "",
    email: "",
    phone: "",
    password: ""
  });

  // Liste görünümü
  const [showAdd, setShowAdd] = useState(false);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [page, setPage] = useState(0);
  const [selectedIds, setSelectedIds] = useState([]);
  const [openId, setOpenId] = useState(null);

  // =========================================================
  // LOAD REFEREES
  // =========================================================

  useEffect(() => {

    if (!user) return;

    const qR = query(
      collection(db, "users"),
      where("role", "==", "referee"),
      where("ownerUid", "==", user.uid)
    );

    return onSnapshot(qR, (snap) => {
      setReferees(
        snap.docs.map(d => ({
          id: d.id,
          ...d.data()
        }))
      );
    });

  }, [user]);

  // =========================================================
  // CREATE REFEREE API
  // =========================================================

  const callCreateRefAPI = async (
    name,
    email,
    password,
    phone
  ) => {

    const res = await authFetch("/api/create-referee", {
      name,
      email,
      password,
      phone: phone || ""
    });

    const data = await res.json();

    if (!res.ok) {
      throw new Error(data.error || "Sunucu hatası");
    }

    return data;
  };

  // =========================================================
  // SINGLE REFEREE ADD
  // =========================================================

  const handleAddReferee = async () => {

    // Demo limit
    if (isDemo && referees.length >= 2) {
      return Swal.fire(
        "Demo Sınırı",
        "En fazla 2 hakem ekleyebilirsiniz.",
        "warning"
      );
    }

    // Validation
    if (
      !refForm.name ||
      !refForm.email ||
      !refForm.password
    ) {
      return Swal.fire(
        "Hata",
        "Ad, Email ve Şifre zorunludur.",
        "error"
      );
    }

    Swal.fire({
      title: "Hakem Kaydediliyor...",
      allowOutsideClick: false,
      didOpen: () => Swal.showLoading()
    });

    try {

      await callCreateRefAPI(
        refForm.name,
        refForm.email,
        refForm.password,
        refForm.phone
      );

      setRefForm({
        name: "",
        email: "",
        password: "",
        phone: ""
      });

      Swal.fire(
        "Başarılı",
        "Hakem oluşturuldu.",
        "success"
      );

    } catch (e) {

      Swal.fire(
        "Hata",
        e.message,
        "error"
      );

    }
  };

  // =========================================================
  // EXCEL FILE SELECT
  // =========================================================

  const handleFileSelect = (e) => {

    // Demo block
    if (isDemo) {
      return Swal.fire(
        "Kilitli Özellik",
        "Excel yükleme sadece PRO sürüm içindir.",
        "warning"
      );
    }

    const file = e.target.files[0];

    // File selected?
    if (!file) return;

    const reader = new FileReader();

    reader.onload = (evt) => {

      const bstr = evt.target.result;

      const wb = XLSX.read(bstr, {
        type: "binary"
      });

      const ws = wb.Sheets[wb.SheetNames[0]];

      const data = XLSX.utils.sheet_to_json(ws);

      if (data.length > 0) {

        setExcelRows(data);

        setHeaders(
          Object.keys(data[0])
        );

        setShowWizard(true);
      }

      e.target.value = null;
    };

    reader.readAsBinaryString(file);
  };

  // =========================================================
  // FINALIZE IMPORT
  // =========================================================

  const finalizeImport = async () => {

    if (!mapping.name || !mapping.email) {
      return Swal.fire(
        "Hata",
        "Lütfen İSİM ve EMAIL sütunlarını eşleştirin.",
        "error"
      );
    }

    Swal.fire({
      title: "İşlem Başladı",
      text: "Hakemler kontrol ediliyor...",
      allowOutsideClick: false,
      didOpen: () => Swal.showLoading()
    });

    let successCount = 0;
    let skippedCount = 0;
    let failedCount = 0;
    let lastError = "";

    for (const row of excelRows) {

      const name = row[mapping.name];

      const email = String(
        row[mapping.email] || ""
      ).trim();

      const phone = mapping.phone
        ? String(row[mapping.phone] || "")
        : "";

      const pass = mapping.password
        ? String(row[mapping.password] || "")
        : "123456";

      // Empty row check
      if (!name || !email) {
        continue;
      }

      try {

        await callCreateRefAPI(
          String(name),
          email,
          pass,
          phone
        );

        successCount++;

      } catch (e) {

        const errMsg = e.message.toLowerCase();

        // Duplicate user check
        if (
          errMsg.includes("already") ||
          errMsg.includes("use") ||
          errMsg.includes("kayıtlı")
        ) {

          skippedCount++;

        } else {

          failedCount++;
          lastError = e.message;

          console.error(
            "Import Error:",
            e.message
          );

        }
      }
    }

    setShowWizard(false);

    Swal.fire({
      title: "İşlem Tamamlandı",
      html: `
        <div style="text-align:center">
          <p style="color:#10b981;font-weight:bold;">
            ✅ ${successCount} hakem eklendi
          </p>

          <p style="color:#f59e0b;font-weight:bold;">
            ℹ️ ${skippedCount} hakem zaten kayıtlı
          </p>
        </div>
      `,
      footer: failedCount
        ? `${failedCount} satır eklenemedi. Son hata: ${lastError.replace(/[<>&]/g, "")}`
        : undefined,
      icon: successCount > 0 ? "success" : failedCount ? "error" : "info",
      confirmButtonColor: "#4f46e5"
    });
  };

  // =========================================================
  // RESET PASSWORD
  // =========================================================

  const resetPassword = async (ref) => {

    const { value: newPass } = await Swal.fire({

      title: "Geçici Şifre Ata",

      text: `${ref.name} için yeni bir geçici şifre belirleyin.`,

      input: "text",

      inputPlaceholder:
        "Yeni geçici şifreyi yazın...",

      showCancelButton: true,

      confirmButtonText: "Şifreyi Güncelle",

      cancelButtonText: "Vazgeç",

      background: "#1e293b",

      color: "#fff",

      inputValidator: (value) => {

        if (!value) {
          return "Lütfen bir şifre yazın!";
        }

        if (value.length < 6) {
          return "En az 6 karakter olmalı!";
        }
      }
    });

    if (newPass) {

      Swal.fire({
        title: "Güncelleniyor...",
        allowOutsideClick: false,
        didOpen: () => Swal.showLoading()
      });

      try {

        const res = await authFetch("/api/reset-password", {
          uid: ref.id,
          newPassword: newPass
        });

        if (!res.ok) {

          const data = await res.json();

          throw new Error(
            data.error || "API Hatası"
          );
        }

        Swal.fire(
          "Başarılı",
          `Şifre "${newPass}" olarak güncellendi.`,
          "success"
        );

      } catch (e) {

        Swal.fire(
          "Hata",
          e.message,
          "error"
        );
      }
    }
  };

  // =========================================================
  // WHATSAPP
  // =========================================================

  const sendWhatsApp = (ref) => {

    if (!ref.phone) {
      return Swal.fire(
        "Hata",
        "Telefon numarası yok.",
        "error"
      );
    }

    let clean = ref.phone.replace(/\D/g, "");

    if (clean.startsWith("0")) {
      clean = "90" + clean.substring(1);
    }

    const msg =
      `Merhaba ${ref.name}, ` +
      `turnuva paneliniz: ` +
      `${window.location.origin}/referee-login`;

    window.open(
      `https://wa.me/${
        clean.startsWith("90")
          ? clean
          : "90" + clean
      }?text=${encodeURIComponent(msg)}`
    );
  };

  // =========================================================
  // UPDATE AUTHORITY
  // =========================================================

  const updateRefAuthority = async (
    refId,
    tIds,
    tableMap,
    extra = {}
  ) => {

    await updateDoc(
      doc(db, "users", refId),
      {
        assignedTournaments: tIds,
        tournamentTables: tableMap,
        ...extra
      }
    );

    Swal.fire({
      title: "Güncellendi",
      icon: "success",
      timer: 600,
      showConfirmButton: false
    });
  };

  // =========================================================
  // DELETE REFEREE
  // =========================================================

  const deleteReferee = async (ref) => {

    const confirm = await Swal.fire({
      title: "Emin misiniz?",
      text: `${ref.name}: giriş yetkisi dahil her şey silinecek!`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Sil",
      cancelButtonText: "Vazgeç"
    });

    if (!confirm.isConfirmed) return;

    try {

      const res = await authFetch("/api/delete-user", { uid: ref.id });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "API Hatası");
      }

    } catch (e) {
      Swal.fire("Hata", e.message, "error");
    }
  };

  // =========================================================
  // BULK ACTIONS
  // =========================================================

  const bulkUpdate = async (changes) => {

    const ids = referees
      .filter(r => selectedIds.includes(r.id))
      .map(r => r.id);

    try {

      const batch = writeBatch(db);
      ids.forEach(id => batch.update(doc(db, "users", id), changes));
      await batch.commit();

      setSelectedIds([]);

      Swal.fire({
        title: `${ids.length} hakem güncellendi`,
        icon: "success",
        timer: 900,
        showConfirmButton: false
      });

    } catch (e) {
      Swal.fire("Hata", e.message, "error");
    }
  };

  // =========================================================
  // LIST VIEW
  // =========================================================

  const PAGE_SIZE = 10;

  const lower = (v) => String(v || "").toLocaleLowerCase("tr");

  const assignedOf = (ref) =>
    tournaments.filter(t => ref.assignedTournaments?.includes(t.id));

  const FILTERS = [
    { id: "all", label: "Tümü", test: () => true },
    { id: "active", label: "Aktif", test: r => r.status !== "suspended" },
    { id: "suspended", label: "Askıda", test: r => r.status === "suspended" },
    { id: "unassigned", label: "Atanmamış", test: r => assignedOf(r).length === 0 }
  ];

  const activeFilter = FILTERS.find(f => f.id === filter);

  const found = referees
    .filter(r =>
      activeFilter.test(r) &&
      lower(`${r.name} ${r.email} ${r.phone || ""}`).includes(lower(search))
    )
    .sort((a, b) => String(a.name).localeCompare(String(b.name), "tr", { numeric: true }));

  const pageCount = Math.max(1, Math.ceil(found.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount - 1);
  const pageRows = found.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE);

  const opened = referees.find(r => r.id === openId) || pageRows[0];

  const selectedCount = referees.filter(r => selectedIds.includes(r.id)).length;

  const pageSelected =
    pageRows.length > 0 && pageRows.every(r => selectedIds.includes(r.id));

  const togglePageSelection = () => {
    const ids = pageRows.map(r => r.id);
    setSelectedIds(
      pageSelected
        ? selectedIds.filter(id => !ids.includes(id))
        : [...new Set([...selectedIds, ...ids])]
    );
  };

  const toggleTournament = (ref, tId) => {
    const current = ref.assignedTournaments || [];
    updateRefAuthority(
      ref.id,
      current.includes(tId)
        ? current.filter(id => id !== tId)
        : [...current, tId],
      ref.tournamentTables || {}
    );
  };

  const saveTables = (ref, tId, text) => {
    const val = text.split(",").map(x => x.trim()).filter(x => x !== "");
    const old = ref.tournamentTables?.[tId] || [];

    if (val.join(",") === old.join(",")) return;

    updateRefAuthority(
      ref.id,
      ref.assignedTournaments || [],
      { ...(ref.tournamentTables || {}), [tId]: val }
    );
  };

  const inputClass =
    "h-11 px-3 bg-white rounded-xl border border-slate-300 text-sm text-slate-800 outline-none focus:border-indigo-500";

  // =========================================================
  // UI
  // =========================================================

  return (

    <div className="max-w-7xl animate-in fade-in p-2">

      {/* ===================================================== */}
      {/* EXCEL WIZARD */}
      {/* ===================================================== */}

      {showWizard && (

        <div className="fixed inset-0 bg-slate-950/95 backdrop-blur-xl z-[600] flex items-center justify-center p-4">

          <div className="bg-white w-full max-w-xl rounded-[3rem] p-10 shadow-2xl">

            <h3 className="text-xl font-black mb-6 flex items-center gap-2 uppercase tracking-tight text-slate-800">
              <Database className="text-indigo-600" />
              Sütun Eşleştirme
            </h3>

            <div className="grid grid-cols-1 gap-3 mb-8">

              {["name", "email", "phone", "password"].map(field => (

                <div
                  key={field}
                  className="flex items-center gap-4 bg-slate-50 p-3 rounded-2xl"
                >

                  <label className="w-24 text-[10px] font-black text-slate-400 uppercase">

                    {field === "name"
                      ? "İSİM"
                      : field}

                  </label>

                  <select
                    className="flex-1 p-2 bg-white rounded-xl text-xs font-bold outline-none border border-slate-200"
                    onChange={(e) =>
                      setMapping({
                        ...mapping,
                        [field]: e.target.value
                      })
                    }
                  >

                    <option value="">
                      --- Excel Sütunu ---
                    </option>

                    {headers.map(h => (
                      <option
                        key={h}
                        value={h}
                      >
                        {h}
                      </option>
                    ))}

                  </select>
                </div>
              ))}

            </div>

            <div className="flex gap-2">

              <button
                onClick={finalizeImport}
                className="flex-1 bg-indigo-600 text-white py-4 rounded-2xl font-black uppercase text-xs shadow-lg shadow-indigo-100"
              >
                AKTARIMI BAŞLAT
              </button>

              <button
                onClick={() => setShowWizard(false)}
                className="px-6 bg-slate-100 text-slate-400 py-4 rounded-2xl font-bold uppercase text-[10px]"
              >
                İPTAL
              </button>

            </div>

          </div>
        </div>
      )}

      {/* ===================================================== */}
      {/* BAŞLIK */}
      {/* ===================================================== */}

      <div className="flex flex-wrap items-center justify-between gap-3 mb-4 text-left">

        <div>
          <h2 className="text-2xl font-black text-slate-800">Hakem Listesi</h2>
          <p className="text-sm text-slate-600">
            {referees.length} hakem, {referees.filter(FILTERS[1].test).length} aktif,{" "}
            {referees.filter(FILTERS[2].test).length} askıda,{" "}
            {referees.filter(FILTERS[3].test).length} atanmamış
          </p>
        </div>

        <div className="flex flex-wrap gap-2">

          <label
            className={`h-11 px-4 flex items-center gap-2 rounded-xl border text-sm font-bold ${
              isDemo
                ? "bg-slate-50 border-slate-200 text-slate-400 cursor-not-allowed"
                : "bg-white border-emerald-600 text-emerald-700 cursor-pointer hover:bg-emerald-50"
            }`}
          >
            <FileSpreadsheet size={18} />
            Excel listesi yükle
            {isDemo && <Lock size={14} />}
            {!isDemo && (
              <input type="file" className="hidden" onChange={handleFileSelect} />
            )}
          </label>

          <button
            onClick={() => setShowAdd(!showAdd)}
            aria-expanded={showAdd}
            className="h-11 px-4 rounded-xl bg-indigo-600 text-white text-sm font-bold"
          >
            {showAdd ? "Formu kapat" : "+ Hakem ekle"}
          </button>

        </div>
      </div>

      {showAdd && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleAddReferee();
          }}
          className="flex flex-wrap gap-2 p-3 mb-4 bg-white border border-indigo-200 rounded-2xl"
        >
          {[
            ["name", "Ad Soyad"],
            ["email", "E-posta"],
            ["password", "Şifre"],
            ["phone", "Telefon (905...)"]
          ].map(([field, label]) => (
            <input
              key={field}
              aria-label={label}
              placeholder={label}
              value={refForm[field]}
              onChange={(e) => setRefForm({ ...refForm, [field]: e.target.value })}
              className={`${inputClass} flex-1 min-w-[150px]`}
            />
          ))}
          <button type="submit" className="h-11 px-5 rounded-xl bg-slate-800 text-white text-sm font-bold">
            Kaydet
          </button>
        </form>
      )}

      {/* ===================================================== */}
      {/* ARAMA VE FİLTRELER */}
      {/* ===================================================== */}

      <div className="flex flex-wrap items-center gap-2 mb-3">

        <input
          aria-label="Hakem ara"
          placeholder="Ad, e-posta veya telefon ara"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(0);
          }}
          className={`${inputClass} w-full max-w-xs`}
        />

        {FILTERS.map(f => (
          <button
            key={f.id}
            aria-pressed={filter === f.id}
            onClick={() => {
              setFilter(f.id);
              setPage(0);
            }}
            className={`h-11 px-4 rounded-full border text-sm ${
              filter === f.id
                ? "bg-slate-800 border-slate-800 text-white"
                : "bg-white border-slate-300 text-slate-700"
            }`}
          >
            {f.label}
          </button>
        ))}

      </div>

      {selectedCount > 0 && (
        <div className="flex flex-wrap items-center gap-2 p-3 mb-3 rounded-xl bg-slate-800 text-white text-sm">

          <strong>{selectedCount} hakem seçildi</strong>

          <select
            aria-label="Seçilenlere turnuva ata"
            value=""
            onChange={(e) =>
              e.target.value &&
              bulkUpdate({ assignedTournaments: arrayUnion(e.target.value) })
            }
            className="h-11 px-3 rounded-lg bg-white text-slate-800"
          >
            <option value="">Turnuvaya ata...</option>
            {tournaments.map(t => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </select>

          <button onClick={() => bulkUpdate({ status: "suspended" })} className="h-11 px-3 rounded-lg bg-white text-slate-800">
            Askıya al
          </button>

          <button onClick={() => bulkUpdate({ status: "active" })} className="h-11 px-3 rounded-lg bg-white text-slate-800">
            Yetkiyi aç
          </button>

          <button onClick={() => setSelectedIds([])} className="h-11 px-3 rounded-lg border border-white">
            Seçimi temizle
          </button>

        </div>
      )}

      {/* ===================================================== */}
      {/* LİSTE + AYRINTI PANELİ */}
      {/* ===================================================== */}

      <div className="flex flex-wrap items-start gap-3 text-left">

        <div className="flex-[999_1_520px] min-w-0 overflow-x-auto bg-white border border-slate-200 rounded-2xl">

          <table className="w-full min-w-[520px] text-sm text-slate-800">

            <thead>
              <tr className="text-xs text-slate-600">
                <th className="w-10 p-3">
                  <input
                    type="checkbox"
                    aria-label="Bu sayfadaki hakemlerin tümünü seç"
                    checked={pageSelected}
                    onChange={togglePageSelection}
                    className="w-4 h-4"
                  />
                </th>
                <th className="p-3 text-left">Hakem</th>
                <th className="p-3 text-left">Turnuva ve masalar</th>
                <th className="p-3 text-left">Durum</th>
              </tr>
            </thead>

            <tbody>

              {pageRows.map(ref => (
                <tr
                  key={ref.id}
                  onClick={() => setOpenId(ref.id)}
                  className={`border-t border-slate-100 cursor-pointer ${
                    opened?.id === ref.id ? "bg-indigo-50" : "hover:bg-slate-50"
                  }`}
                >
                  <td className="p-3 text-center" onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      aria-label={`${ref.name} seç`}
                      checked={selectedIds.includes(ref.id)}
                      onChange={() =>
                        setSelectedIds(
                          selectedIds.includes(ref.id)
                            ? selectedIds.filter(id => id !== ref.id)
                            : [...selectedIds, ref.id]
                        )
                      }
                      className="w-4 h-4"
                    />
                  </td>
                  <td className="px-3 py-2">
                    <button className="block text-left font-bold">{ref.name}</button>
                    <span className="text-xs text-slate-600">{ref.phone || ref.email}</span>
                  </td>
                  <td className="px-3 py-2">
                    {assignedOf(ref).length === 0 ? (
                      <span className="text-slate-500">Atanmamış</span>
                    ) : (
                      <div className="flex flex-wrap gap-1">
                        {assignedOf(ref).map(t => (
                          <span key={t.id} className="px-2 py-1 rounded-lg bg-slate-100 text-xs">
                            {t.name}
                            {ref.tournamentTables?.[t.id]?.length
                              ? ` (masa ${ref.tournamentTables[t.id].join(", ")})`
                              : ""}
                          </span>
                        ))}
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-2">
                    <span
                      className={`px-3 py-1 rounded-full text-xs ${
                        ref.status === "suspended"
                          ? "bg-slate-200 text-slate-700"
                          : "bg-blue-100 text-blue-900"
                      }`}
                    >
                      {ref.status === "suspended" ? "Askıda" : "Aktif"}
                    </span>
                  </td>
                </tr>
              ))}

              {pageRows.length === 0 && (
                <tr>
                  <td colSpan={4} className="p-8 text-center text-slate-500">
                    {referees.length === 0 ? "Henüz hakem eklenmedi." : "Aramaya uyan hakem yok."}
                  </td>
                </tr>
              )}

            </tbody>
          </table>

          <div className="flex flex-wrap items-center justify-between gap-2 p-3 border-t border-slate-200 text-sm text-slate-600">
            <span>{found.length} sonuç, sayfa {currentPage + 1} / {pageCount}</span>
            <span className="flex gap-2">
              <button
                onClick={() => setPage(currentPage - 1)}
                disabled={currentPage === 0}
                className="h-11 px-4 rounded-lg border border-slate-300 bg-white disabled:opacity-40"
              >
                Önceki
              </button>
              <button
                onClick={() => setPage(currentPage + 1)}
                disabled={currentPage >= pageCount - 1}
                className="h-11 px-4 rounded-lg border border-slate-300 bg-white disabled:opacity-40"
              >
                Sonraki
              </button>
            </span>
          </div>

        </div>

        {opened && (
          <aside className="flex-[1_1_290px] min-w-0 sticky top-4 max-h-[calc(100vh-2rem)] overflow-auto p-4 bg-white border border-slate-200 rounded-2xl space-y-3 text-slate-800">

            <div className="break-words">
              <h3 className="text-xl font-black">{opened.name}</h3>
              <p className="text-sm text-slate-600">{opened.email}</p>
              <p className="text-sm text-slate-600">{opened.phone || "Telefon yok"}</p>
            </div>

            <div className="flex gap-2">
              <button
                onClick={() => sendWhatsApp(opened)}
                className="flex-1 h-11 flex items-center justify-center gap-2 rounded-lg bg-emerald-100 text-emerald-800 text-sm"
              >
                <MessageSquare size={16} /> WhatsApp
              </button>
              <button
                onClick={() => resetPassword(opened)}
                className="flex-1 h-11 flex items-center justify-center gap-2 rounded-lg bg-amber-100 text-amber-900 text-sm"
              >
                <Key size={16} /> Şifre ata
              </button>
            </div>

            <h4 className="font-bold text-sm">Turnuva ataması</h4>

            {tournaments.length === 0 && (
              <p className="text-sm text-slate-500">Henüz turnuva yok.</p>
            )}

            {tournaments.map(t => {

              const isAssigned = opened.assignedTournaments?.includes(t.id);

              return (
                <div
                  key={`${opened.id}-${t.id}`}
                  className={`flex flex-wrap items-center gap-2 p-2 rounded-xl border ${
                    isAssigned ? "border-indigo-500" : "border-slate-200"
                  }`}
                >
                  <label className="flex flex-[1_1_110px] items-center gap-2 min-h-[44px] text-sm cursor-pointer">
                    <input
                      type="checkbox"
                      checked={!!isAssigned}
                      onChange={() => toggleTournament(opened, t.id)}
                      className="w-4 h-4"
                    />
                    {t.name}
                  </label>

                  {isAssigned && (
                    <input
                      aria-label={`${t.name} masaları`}
                      placeholder="Masalar: 1, 2"
                      defaultValue={opened.tournamentTables?.[t.id]?.join(", ") || ""}
                      onBlur={(e) => saveTables(opened, t.id, e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && e.target.blur()}
                      className={`${inputClass} w-32`}
                    />
                  )}
                </div>
              );
            })}

            <button
              onClick={() =>
                updateRefAuthority(
                  opened.id,
                  opened.assignedTournaments || [],
                  opened.tournamentTables || {},
                  { status: opened.status === "suspended" ? "active" : "suspended" }
                )
              }
              className="w-full h-11 rounded-lg border border-slate-300 text-sm"
            >
              {opened.status === "suspended" ? "Yetkiyi aç" : "Askıya al"}
            </button>

            <button
              onClick={() => deleteReferee(opened)}
              className="w-full h-11 flex items-center justify-center gap-2 text-sm text-rose-700"
            >
              <Trash2 size={16} /> Hakemi sil
            </button>

          </aside>
        )}

      </div>
    </div>
  );
}
