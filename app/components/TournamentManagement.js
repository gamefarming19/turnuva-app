"use client";
import { useState, useEffect, useMemo } from "react";
import { db, auth } from "@/lib/firebase";
import { 
  collection, onSnapshot, query, where, doc, 
  writeBatch, updateDoc, increment, getDocs 
} from "firebase/firestore";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { useRouter } from "next/navigation";
import Sidebar from "../components/Sidebar";
import { 
  Plus, X, ChevronLeft, Info, Check, ListOrdered, 
  Swords, UserPlus, Edit2, RotateCcw, RefreshCw, Trophy, Eye, MapPin, School, Lock 
} from "lucide-react";
import PlayerRegistration from "./PlayerRegistration";
import TournamentPairings from "./TournamentPairings";
import SpectatorSettings from "./SpectatorSettings";
import { runProfessionalSwiss } from "../swiss/pairingEngine";
import { runBergerPairing } from "../berger/bergerEngine";
import { submitMatchResult } from "../swiss/matchActions";
import { withdrawPlayer, reinstatePlayer } from "../swiss/withdrawActions";
import { computeStandings, resolveSystem, findDrawGroups } from "../swiss/standings";
import Swal from "sweetalert2";
import * as XLSX from "xlsx";

export default function TournamentManagement({ selectedT, setSelectedT, isDemo, onBack, user }) {
  const [activeSubTab, setActiveSubTab] = useState('standings'); 
  const [players, setPlayers] = useState([]);
  const [matches, setMatches] = useState([]);
  const [isEditing, setIsEditing] = useState(false);
  const [editNewField, setEditNewField] = useState("");
  const [editingPlayer, setEditingPlayer] = useState(null);

  // 1. VERİLERİ DİNLE
  useEffect(() => {
    if (!selectedT) return;
    const unsubP = onSnapshot(query(collection(db, "players"), where("tournamentId", "==", selectedT.id)), (snap) => setPlayers(snap.docs.map(d => ({ id: d.id, ...d.data() }))));
    const unsubM = onSnapshot(query(collection(db, "matches"), where("tournamentId", "==", selectedT.id)), (snap) => {
      const data = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      setMatches(data.sort((a, b) => b.round - a.round || a.tableNumber - b.tableNumber));
    });
    return () => { unsubP(); unsubM(); };
  }, [selectedT]);

  // 2. SIRALAMA VE AVERAJ MOTORU
  // Tek kaynak: swiss/standings.js (yönetici ve izleyici aynı hesabı kullanır).
  // Averajlar artık veritabanına yazılmıyor; her istemci kendi hesaplar.
  const roundsLimit = Number(selectedT?.maxRounds || 7);
  const standingsSystem = useMemo(() => resolveSystem(selectedT, players.length), [selectedT, players.length]);
  const calculatedPlayers = useMemo(
    () => computeStandings(players, matches, { maxRounds: roundsLimit, system: standingsSystem }),
    [players, matches, roundsLimit, standingsSystem]
  );
  // Eşleştirme motoru her zaman İsviçre sırasını görür (Döner eşleştirme henüz yok).
  const pairingStandings = useMemo(
    () => standingsSystem === 'swiss'
      ? calculatedPlayers
      : computeStandings(players, matches, { maxRounds: roundsLimit, system: 'swiss' }),
    [players, matches, roundsLimit, standingsSystem, calculatedPlayers]
  );
  // Kura yalnızca turnuva bittiğinde anlamlı (tüm maçlar bitti ve son tura ulaşıldı).
  const tournamentFinished = useMemo(
    () => matches.length > 0 && matches.every(m => m.status === 'completed') && Math.max(...matches.map(m => m.round || 0)) >= roundsLimit,
    [matches, roundsLimit]
  );
  const drawGroups = useMemo(() => (tournamentFinished ? findDrawGroups(calculatedPlayers) : []), [tournamentFinished, calculatedPlayers]);

  const handleSystemChange = async (e) => {
    const value = e.target.value;
    if (value === standingsSystem) return;
    try {
      await updateDoc(doc(db, "tournaments", selectedT.id), { system: value });
      setSelectedT?.({ ...selectedT, system: value });
    } catch (err) {
      console.error(err);
      Swal.fire("Hata", "Sistem seçimi kaydedilemedi.", "error");
    }
  };

  // --- 🛠️ FONKSİYONLAR ---
    const handlePairingRequest = async () => {
    const currentRound = matches.length > 0 ? Math.max(...matches.map(m => m.round)) : 0;
    
    // 🛑 DEMO KISITLAMASI: Maksimum 2 Tur
    if (isDemo && currentRound >= 2) {
      return Swal.fire({
        title: "Tur Sınırı",
        text: "Deneme sürümünde sadece 2 tur eşleştirebilirsiniz. Devam etmek için PRO lisans almalısınız.",
        icon: "warning",
        confirmButtonText: "Tamam",
        confirmButtonColor: "#4f46e5"
      });
    }

    // Son turda gelmediği (hükmen yenik) halde hâlâ aktif olan sporcu var mı?
    // Çıkarılmazsa her tur yeniden eşleştirilir ve her tur rakibine bedava puan gider.
    const hasPending = matches.some(m => m.status === 'pending');
    if (currentRound > 0 && !hasPending) {
      const lastForfeitLosers = matches
        .filter(m => m.round === currentRound && m.forfeit === true && m.status === 'completed' && m.p2_id !== "BYE")
        .flatMap(m => m.result === "1-0" ? [m.p2_id] : m.result === "0-1" ? [m.p1_id] : m.result === "0-0" ? [m.p1_id, m.p2_id] : []);
      const stillActive = players.filter(p => lastForfeitLosers.includes(p.id) && !p.withdrawn);
      if (stillActive.length > 0) {
        const r = await Swal.fire({
          title: "Gelmeyen sporcu hâlâ aktif",
          html: `<b>${stillActive.map(p => escHtml(p.name)).join(", ")}</b> son turda gelmedi (hükmen yenik) ama turnuvada aktif.<br><br>Çıkarılmazsa her tur yeniden eşleştirilir ve her tur rakibine bedava puan gider.`,
          icon: "warning",
          showDenyButton: true,
          showCancelButton: true,
          confirmButtonText: "Çıkar ve eşleştir",
          denyButtonText: "Aktif bırak, eşleştir",
          cancelButtonText: "Vazgeç",
          confirmButtonColor: "#e11d48"
        });
        if (r.isDismissed) return;
        if (r.isConfirmed) {
          try {
            await Promise.all(stillActive.map(p => withdrawPlayer(p.id, currentRound + 1)));
          } catch (e) {
            console.error(e);
            return Swal.fire("Hata", "Sporcular çıkarılamadı.", "error");
          }
        }
      }
    }

    if (matches.length === 0 && players.length >= 2) {
      const n = players.length;
      const warnings = [];
      if (n < 10) {
        if (standingsSystem === 'swiss') {
          warnings.push(`10'dan az sporcuda (${n} sporcu) Döner (Berger) sistem önerilir; şu an İsviçre sistemi seçili.`);
        } else if (roundsLimit !== totalBergerRounds) {
          warnings.push(`Döner (Berger) sistemde ${n} sporcu için ${totalBergerRounds} tur oynanır (şu an tur sayısı ${roundsLimit} ayarlı).`);
        }
      } else {
        if (standingsSystem === 'berger') {
          warnings.push(`10 ve üzeri sporcuda (${n} sporcu) İsviçre sistemi önerilir; şu an Döner (Berger) sistem seçili.`);
        } else {
          const minRec = n <= 16 ? 4 : n <= 32 ? 5 : n <= 64 ? 6 : 7;
          if (roundsLimit < minRec) {
            warnings.push(`${n} sporcu için en az ${minRec} tur önerilir (şu an ${roundsLimit} tur seçili).`);
          }
        }
      }
      if (warnings.length > 0) {
        const res = await Swal.fire({
          title: "Sistem / Tur Uyumsuzluğu",
          text: warnings.join(" "),
          icon: "warning",
          showCancelButton: true,
          confirmButtonText: "Bu şekilde eşleştireceğim",
          cancelButtonText: "Vazgeç",
          confirmButtonColor: "#4f46e5",
        });
        if (!res.isConfirmed) return;
      }
    }

    if (standingsSystem === 'berger') {
      runBergerPairing(selectedT);
    } else {
      runProfessionalSwiss(selectedT, players, pairingStandings, matches);
    }
  };
  // --- OYUNCUYU ÇIKAR / GERİ AL (gelmeyen veya çekilen sporcu) ---
  const escHtml = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const handleTogglePlayer = async (p) => {
    try {
      if (p.withdrawn) {
        const r = await Swal.fire({
          title: `${escHtml(p.name)} geri alınsın mı?`,
          text: "Oynamadığı turlar 0 puan ve “turda yok” olarak kalır. Bir sonraki turdan itibaren yeniden eşleştirilir.",
          icon: "question",
          showCancelButton: true,
          confirmButtonText: "Geri al",
          cancelButtonText: "Vazgeç"
        });
        if (r.isConfirmed) await reinstatePlayer(p.id);
        return;
      }

      const lastRound = matches.length > 0 ? Math.max(...matches.map(m => m.round || 0)) : 0;
      const pending = matches.find(m => m.status === 'pending' && (m.p1_id === p.id || m.p2_id === p.id));
      const activeAfter = players.filter(x => !x.withdrawn && x.id !== p.id).length;
      const info = `Kalan aktif oyuncu: <b>${activeAfter}</b> (${activeAfter % 2 === 0 ? "çift" : "tek"}).${activeAfter % 2 === 1 ? " Her tur bir oyuncuya BYE çıkar." : ""}`;

      if (pending && (pending.isBye || pending.p2_id === "BYE")) {
        return Swal.fire("Önce BYE sonucunu girin", "Bu sporcunun bekleyen BYE maçı var. Eşleştirmeler sekmesinden sonucu girdikten sonra çıkarın.", "info");
      }

      if (pending) {
        const r = await Swal.fire({
          title: `${escHtml(p.name)} gelmedi mi?`,
          html: `Bu turdaki maçı sonuçlanmamış. <b>Gelmedi say</b> derseniz rakibi hükmen galip olur (1 puan, WIN'e yazılmaz) ve sporcu turnuvadan çıkarılır.<br><br>${info}<br><br><small>İki sporcu da gelmediyse sonucu Eşleştirmeler sekmesinde “İkisi de gelmedi” ile girin.</small>`,
          icon: "warning",
          showCancelButton: true,
          confirmButtonText: "Gelmedi say ve çıkar",
          cancelButtonText: "Önce sonucu gireyim",
          confirmButtonColor: "#e11d48"
        });
        if (!r.isConfirmed) return;
        await submitMatchResult({
          match: pending,
          score: pending.p1_id === p.id ? "0-1" : "1-0",
          forfeit: true,
          refereeName: "KOORDİNATÖR (" + (user?.name || "") + ")",
          refereeId: user?.uid || "",
          details: pending.details || {}
        });
        await withdrawPlayer(p.id, (pending.round || lastRound) + 1);
        return;
      }

      const r = await Swal.fire({
        title: `${escHtml(p.name)} turnuvadan çıkarılsın mı?`,
        html: `Oynadığı turlar ve puanı korunur; sonraki turlarda eşleştirilmez.<br><br>${info}`,
        icon: "warning",
        showCancelButton: true,
        confirmButtonText: "Çıkar",
        cancelButtonText: "Vazgeç",
        confirmButtonColor: "#e11d48"
      });
      if (r.isConfirmed) await withdrawPlayer(p.id, lastRound + 1);
    } catch (e) {
      console.error(e);
      Swal.fire("Hata", e.message || "İşlem yapılamadı.", "error");
    }
  };

  const handleUpdatePlayer = async () => {
    if (!editingPlayer) return;
    const batch = writeBatch(db);
    batch.update(doc(db, "players", editingPlayer.id), {
        ...editingPlayer,
        name: editingPlayer.name.toUpperCase().trim()
    });
    matches.filter(m => m.p1_id === editingPlayer.id || m.p2_id === editingPlayer.id).forEach(m => {
        if(m.p1_id === editingPlayer.id) batch.update(doc(db, "matches", m.id), { p1: editingPlayer.name.toUpperCase() });
        if(m.p2_id === editingPlayer.id) batch.update(doc(db, "matches", m.id), { p2: editingPlayer.name.toUpperCase() });
    });
    await batch.commit();
    setEditingPlayer(null);
    Swal.fire({ title: "Güncellendi", icon: "success", timer: 1000, showConfirmButton: false });
  };

  const handleUpdateTournament = async () => {
    const payload = { name: selectedT.name, customFields: selectedT.customFields };
    if (matches.length === 0) {
      payload.maxRounds = Math.max(1, Number(selectedT.maxRounds || roundsLimit || 5));
    }
    await updateDoc(doc(db,"tournaments",selectedT.id), payload);
    setIsEditing(false);
  };

   const nextRound = matches.length > 0 ? Math.max(...matches.map(m => m.round || 0)) + 1 : 1;
  const totalBergerRounds = players.length >= 2 ? (players.length % 2 === 0 ? players.length - 1 : players.length) : 0;
  const effectiveMaxRounds = standingsSystem === 'berger' ? totalBergerRounds : roundsLimit;

  // --- 🛠️ excel çıktısı ---
const exportMatchesToExcel = () => {
    if (matches.length === 0) return Swal.fire("Hata", "Henüz oynanmış maç yok.", "error");

    const data = matches
      .sort((a, b) => a.round - b.round || a.tableNumber - b.tableNumber)
      .map((m) => {
        // 🚨 KRİTİK DÜZELTME: Maç bittiyse o turun rengini geçmişin başına ekle
        const isByeRow = m.isBye || m.p2_id === "BYE";
        const fullColorH1 = (m.status === 'completed' && !isByeRow) ? "W" + (m.p1_colorHistory || "") : (m.p1_colorHistory || "");
        const fullColorH2 = isByeRow ? "-" : (m.status === 'completed' ? "B" + (m.p2_colorHistory || "") : (m.p2_colorHistory || ""));

        const row = {
          "TUR": m.round,
          "MASA": (m.isBye || m.p2_id === "BYE") ? "BYE" : m.tableNumber,
          "OYUNCU 1": m.p1,
          "RENK1": fullColorH1, // Artık son maçı da içerir
          "SONUÇ": m.status === 'completed' ? (m.forfeit ? `${m.result} (H)` : m.result) : "Oynanıyor",
          "RENK2": fullColorH2, // Artık son maçı da içerir
          "OYUNCU 2": m.p2,
          "HAKEM": m.details?.refereeName || "-",
          "BİTİŞ SAATİ": m.details?.finishTime || "-"
        };

        selectedT.customFields?.forEach(field => {
            row[`P1 ${field.label}`] = m.details?.[`p1_${field.label}`] || 0;
            row[`P2 ${field.label}`] = m.details?.[`p2_${field.label}`] || 0;
        });

        return row;
      });

    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Maç Sonuçları");
    const standingsRows = calculatedPlayers.map((p, i) => ({
      "SIRA": i + 1,
      "B.NO": p.bNo,
      "AD SOYAD": p.name,
      "KURUM": p.school || "",
      "PUAN": p.points,
      "BH-1": standingsSystem === 'berger' ? "-" : p.bh_c1,
      "SB": p.sb,
      "BHBH": standingsSystem === 'berger' ? "-" : p.bh_sum,
      "DE": p.de == null ? "-" : p.de,
      "WIN": p.winCount,
      "KURA": tournamentFinished && p.needsDraw ? "KURA ÇEKİLMELİ" : ""
    }));
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(standingsRows), "Sıralama");
    XLSX.writeFile(workbook, `${selectedT.name.replace(/\s/g, "_")}_Sonuclar.xlsx`);
  };
  return (
    <div className="max-w-7xl animate-in slide-in-from-right duration-300">
      
      {/* 📝 OYUNCU DÜZENLEME MODAL (TAM LİSTE) 📝 */}
      {editingPlayer && (
        <div className="fixed inset-0 bg-slate-950/95 backdrop-blur-md z-[500] flex items-center justify-center p-4">
            <div className="bg-white w-full max-w-2xl rounded-[4rem] p-12 shadow-2xl animate-in zoom-in duration-200">
                <h3 className="text-xl font-black mb-8 border-l-4 border-indigo-600 pl-4 uppercase">Oyuncu Verilerini Güncelle</h3>
                <div className="space-y-4 text-left">
                    <input value={editingPlayer.name} onChange={e=>setEditingPlayer({...editingPlayer, name: e.target.value})} className="w-full p-4 bg-slate-50 rounded-2xl font-bold outline-none" placeholder="İsim Soyisim" />
                    <div className="grid grid-cols-2 gap-4">
                        <input value={editingPlayer.tc || ""} onChange={e=>setEditingPlayer({...editingPlayer, tc: e.target.value})} className="w-full p-4 bg-slate-50 rounded-2xl font-bold outline-none" placeholder="TC NO" />
                        <input value={editingPlayer.category || ""} onChange={e=>setEditingPlayer({...editingPlayer, category: e.target.value})} className="w-full p-4 bg-slate-50 rounded-2xl font-bold outline-none" placeholder="KATEGORİ" />
                    </div>
                    <input value={editingPlayer.school || ""} onChange={e=>setEditingPlayer({...editingPlayer, school: e.target.value})} className="w-full p-4 bg-slate-50 rounded-2xl font-bold outline-none" placeholder="OKUL" />
                    <div className="grid grid-cols-2 gap-4">
                        <input value={editingPlayer.city || ""} onChange={e=>setEditingPlayer({...editingPlayer, city: e.target.value})} className="w-full p-4 bg-slate-50 rounded-2xl font-bold outline-none" placeholder="İL" />
                        <input value={editingPlayer.district || ""} onChange={e=>setEditingPlayer({...editingPlayer, district: e.target.value})} className="w-full p-4 bg-slate-50 rounded-2xl font-bold outline-none" placeholder="İLÇE" />
                    </div>
                </div>
                <div className="flex gap-4 mt-10">
                    <button onClick={handleUpdatePlayer} className="flex-1 bg-indigo-600 text-white py-5 rounded-[2rem] font-black">KAYDET</button>
                    <button onClick={()=>setEditingPlayer(null)} className="px-8 bg-slate-100 text-slate-400 py-5 rounded-[2rem] font-bold">İPTAL</button>
                </div>
            </div>
        </div>
      )}

      {/* HEADER VE DİNAMİK ALAN AYARLARI */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6 mb-10 bg-white p-8 rounded-[3rem] shadow-sm border text-left">
        <div className="flex items-center gap-4">
          <button onClick={onBack} className="p-4 bg-slate-50 rounded-3xl hover:bg-slate-100 transition"><ChevronLeft/></button>
          {isEditing ? (
            <div className="flex flex-wrap gap-4 bg-white p-4 rounded-3xl border border-indigo-200">
                <input className="text-xl font-black outline-none px-2 block border-b" value={selectedT.name} onChange={e => setSelectedT({...selectedT, name: e.target.value})} />
                <div className="flex items-center gap-2 border-l pl-4">
                    {selectedT.customFields?.map((f, i) => ( 
                        <span key={i} className="bg-slate-100 p-2 rounded-lg text-xs font-bold flex items-center gap-2">
                            {f.label} <X size={12} className="text-red-400 cursor-pointer" onClick={() => setSelectedT({...selectedT, customFields: selectedT.customFields.filter((_,idx)=>idx!==i)})}/>
                        </span> 
                    ))}
                    <div className="flex gap-1 items-center">
                        <input value={editNewField} onChange={e=>setEditNewField(e.target.value)} placeholder="Yeni..." className="w-20 bg-slate-50 p-2 rounded-lg text-xs outline-none"/>
                        <button onClick={()=>{if(editNewField){setSelectedT({...selectedT, customFields: [...(selectedT.customFields||[]), {label: editNewField}]}); setEditNewField("");}}} className="bg-indigo-600 text-white p-2 rounded-lg hover:scale-110 transition-transform"><Plus size={14}/></button>
                    </div>
                </div>
                <div className="flex items-center gap-2 border-l pl-4">
                    <span className="text-[10px] font-black uppercase text-slate-400">Tur:</span>
                    <input
                        type="number"
                        min={1}
                        max={30}
                        disabled={matches.length > 0}
                        title={matches.length > 0 ? "Eşleştirme yapıldığı için tur sayısı değiştirilemez" : "Tur sayısını düzenle"}
                        className={`w-16 bg-slate-50 p-2 rounded-lg text-xs font-black text-center outline-none ${matches.length > 0 ? 'opacity-50 cursor-not-allowed' : 'border border-indigo-200'}`}
                        value={selectedT.maxRounds ?? roundsLimit}
                        onChange={e => setSelectedT({...selectedT, maxRounds: Number(e.target.value)})}
                    />
                </div>
                <button onClick={handleUpdateTournament} className="bg-indigo-600 text-white px-6 rounded-2xl font-black text-xs">Kaydet</button>
            </div>
          ) : ( <h2 className="text-4xl font-black text-slate-800 uppercase tracking-tighter cursor-pointer flex items-center gap-3" onClick={()=>setIsEditing(true)}>{selectedT.name} <Edit2 size={16} className="text-slate-300"/></h2> )}
        </div>
        <div className="flex bg-slate-100 p-1.5 rounded-[2rem] shadow-inner">
            {[ {id:'standings',label:'SIRALAMA',icon:ListOrdered}, {id:'pairings',label:'EŞLEŞTİRMELER',icon:Swords}, {id:'registration',label:'OYUNCU KAYDI',icon:UserPlus}, {id:'spectator',label:'İZLEYİCİ AYARI',icon:Eye} ].map(tab => (
                <button key={tab.id} onClick={() => setActiveSubTab(tab.id)} className={`flex items-center gap-2 px-6 py-3 rounded-[1.5rem] text-[11px] font-black transition-all ${activeSubTab === tab.id ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-400 hover:text-slate-700'}`}><tab.icon size={16}/> {tab.label}</button>
            ))}
        </div>
<button onClick={handlePairingRequest} className="bg-indigo-600 text-white px-8 py-4 rounded-[2rem] font-black shadow-xl uppercase tracking-widest text-xs flex items-center gap-2">
    {isDemo && <Lock size={14}/>} {nextRound > effectiveMaxRounds && effectiveMaxRounds > 0 ? "Tüm Turlar Eşleştirildi" : `${nextRound}. Turu Eşleştir`}
</button>     
<button onClick={exportMatchesToExcel} className="bg-indigo-600 text-white px-8 py-4 rounded-[2rem] font-black shadow-xl uppercase tracking-widest text-xs flex items-center gap-2">
    {isDemo && <Lock size={14}/>} İNDİR
</button>  
 </div>

      <div className="min-h-[600px]">
        {(activeSubTab === 'standings' || activeSubTab === 'pairings') && (
            <div className="mb-6 bg-white px-8 py-6 rounded-[2.5rem] shadow-sm border border-slate-100">
                <div className="flex flex-wrap items-center gap-3">
                    <span className="inline-block text-[10px] font-black uppercase tracking-widest px-4 py-2 rounded-xl bg-slate-900 text-white">
                        {standingsSystem === 'berger'
                            ? 'Eşitlik bozma: Döner sistem · DE › SB › WIN › Kura'
                            : 'Eşitlik bozma: İsviçre sistemi · BH-1 › SB › BHBH › DE › WIN › Kura'}
                    </span>
                    <select
                        value={standingsSystem}
                        onChange={handleSystemChange}
                        disabled={matches.length > 0}
                        title={matches.length > 0 ? "1. tur eşleştirmesi yapıldığı için sistem değiştirilemez" : "Eşleştirme sistemini seç"}
                        className={`text-[10px] font-black uppercase px-4 py-2 rounded-xl border border-slate-200 bg-white text-slate-600 ${matches.length > 0 ? 'opacity-60 cursor-not-allowed' : ''}`}
                    >
                        <option value="swiss">İsviçre sistemi</option>
                        <option value="berger">Döner sistem (Berger)</option>
                    </select>
                </div>
                {standingsSystem === 'swiss' && players.length > 0 && players.length < 10 && (
                    <div className="mt-4 p-4 rounded-3xl bg-slate-50 border border-slate-200 text-slate-500 text-[11px] font-bold">
                        ℹ️ 10&apos;dan az sporcuda Döner (Berger) sistem önerilir; sağdaki listeden seçebilirsiniz.
                    </div>
                )}
            </div>
        )}
        {activeSubTab === 'standings' && (
            <div className="bg-white p-10 rounded-[4rem] shadow-sm border border-slate-100 animate-in fade-in">
                {drawGroups.length > 0 && (
                    <div className="mb-6 p-5 rounded-3xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold">
                        ⚠️ Tüm ölçütlerde eşitlik sürüyor, kura çekilmeli: {drawGroups.map(g => `${g.from}-${g.to}. sıra (${g.players.map(x => x.name).join(', ')})`).join(' · ')}
                    </div>
                )}
                <table className="w-full text-xs border-collapse">
                    <thead>
                        <tr className="bg-slate-100 text-slate-500 uppercase font-black tracking-widest text-center border">
                            <th className="px-2.5 py-2 border">SIRA</th>
                            <th className="px-2.5 py-2 border">B.NO</th>
                            <th className="px-2.5 py-2 border text-left">AD SOYAD</th>
                            <th className="px-2.5 py-2 border text-left">KURUM</th>
                            <th className="px-2.5 py-2 border bg-indigo-50 text-indigo-600 text-sm">PUAN</th>
                            <th className="px-2.5 py-2 border text-blue-500 italic">BH-1</th>
                            <th className="px-2.5 py-2 border text-slate-400 font-medium">SB</th>
                            <th className="px-2.5 py-2 border text-slate-400 font-medium">BHBH</th>
                            <th className="px-2.5 py-2 border text-slate-400 font-medium">DE</th>
                            <th className="px-2.5 py-2 border">WIN</th>
                            <th className="px-2.5 py-2 border text-slate-400">RENK (DENGESİ)</th>
                            <th className="px-2.5 py-2 border text-red-400">OYUNCU DURUMU</th>
                        </tr>
                    </thead>
                    <tbody className="font-bold text-slate-700 text-center uppercase">
                        {calculatedPlayers.map((p, i) => (
                            <tr key={p.id} className={`even:bg-slate-50 hover:bg-indigo-50 border-b last:border-0 transition-colors ${p.withdrawn ? 'opacity-50' : ''}`}>
                                <td className="px-2.5 py-1.5 font-black text-sm">{i + 1}</td>
                                <td className="px-2.5 py-1.5 opacity-40">{p.bNo}</td>
                                <td className="px-2.5 py-1.5 text-left font-black text-sm truncate max-w-[280px]">{p.name}{p.withdrawn && <span title="Turnuvadan çıkarıldı: eşleştirilmez, oynadığı turlar ve puanı korunur" className="ml-2 text-[9px] font-black px-2 py-1 rounded-lg bg-slate-700 text-white">ÇIKARILDI{p.withdrawnRound ? ` (${p.withdrawnRound}. TURDAN)` : ''}</span>}{tournamentFinished && p.needsDraw && <span title="Tüm ölçütlerde eşit: kura çekilmeli" className="ml-2 text-[9px] font-black px-2 py-1 rounded-lg bg-amber-500 text-white">KURA</span>}</td>
                                <td className="px-2.5 py-1.5 text-left text-[9px] text-slate-600 truncate max-w-[220px]">{p.school || '-'}</td><td className="px-2.5 py-1.5 text-indigo-600 bg-indigo-50/20 text-sm font-black">{p.points}</td>
                                <td className="px-2.5 py-1.5 text-blue-500">{standingsSystem === 'berger' ? '-' : p.bh_c1.toFixed(1)}</td>
                                <td className="px-2.5 py-1.5 opacity-60 font-medium">{p.sb.toFixed(1)}</td>
                                <td className="px-2.5 py-1.5 opacity-60 font-medium">{standingsSystem === 'berger' ? '-' : p.bh_sum.toFixed(1)}</td>
                                <td className="px-2.5 py-1.5 opacity-60 font-medium">{p.de == null ? '-' : p.de.toFixed(1)}</td>
                                <td className="px-2.5 py-1.5 font-medium">{p.winCount}</td>
                                <td className="px-2.5 py-1.5 border text-[10px]">
  <span className={Math.abs((p.whiteCount||0)-(p.blackCount||0)) >= 2 ? 'text-red-500 font-black' : 'text-slate-400'}>
    {(p.whiteCount||0) - (p.blackCount||0) > 0 ? '+' : ''}{(p.whiteCount||0) - (p.blackCount||0)}
  </span>
  <span className="ml-1 opacity-40 font-mono">({p.colorHistory || '-'})</span>
</td>
                                <td className="px-2.5 py-1.5 text-center"><button title={p.withdrawn ? "Geri al" : "Turnuvadan çıkar (eşleştirilmez, oynadığı turlar korunur)"} onClick={() => handleTogglePlayer(p)} className={`text-[9px] font-black px-3 py-1 rounded-lg whitespace-nowrap ${p.withdrawn ? 'bg-amber-500 text-white' : 'bg-slate-100 text-slate-500 hover:bg-red-500 hover:text-white'}`}>{p.withdrawn ? 'ÇIKARILDI · GERİ AL' : 'OYUNCUYU ÇIKAR'}</button></td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        )}

        {activeSubTab === 'pairings' && (
            <TournamentPairings selectedT={selectedT} players={players} calculatedPlayers={pairingStandings} matches={matches} user={user} />
        )}

{activeSubTab === 'registration' && (
    <PlayerRegistration 
        selectedT={selectedT} 
        players={players} 
        setEditingPlayer={setEditingPlayer} 
        isDemo={isDemo} // 👈 Bunu ekle
        playersCount={players.length} // 👈 12 sınırını kontrol etmesi için bunu ekle
        hasPairings={matches.length > 0} // eşleştirme varsa oyuncu eklenemez/silinemez
    />
)}

        {activeSubTab === 'spectator' && (
            <SpectatorSettings selectedT={selectedT} matches={matches} />
        )}
      </div>
    </div>
  );
}