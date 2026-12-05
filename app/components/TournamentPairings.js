"use client";
import { useState } from "react";
import { db, auth } from "@/lib/firebase";
import { 
  collection, doc, writeBatch, increment, getDocs, query, where 
} from "firebase/firestore";
import { Info, X, RotateCcw, RefreshCw, Edit3 } from "lucide-react";
import Swal from "sweetalert2";
import { submitMatchResult } from "../swiss/matchActions";
import { withdrawPlayer } from "../swiss/withdrawActions";
import { recomputePlayerState } from "../swiss/playerState";
import ResultModal from "./ResultModal";
export default function TournamentPairings({ selectedT, players, calculatedPlayers, matches, user }) {
  const [activeInfoId, setActiveInfoId] = useState(null); 
  const [selectedMatch, setSelectedMatch] = useState(null);
  const [details, setDetails] = useState({});
  const [openRounds, setOpenRounds] = useState({});

  // Turlar en yeniden eskiye; yalnızca son turun kartlarına müdahale edilebilir.
  const rounds = [...new Set(matches.map(m => m.round))].sort((a, b) => b - a);
  const lastRound = rounds[0];

  const handleCardClick = (match) => {
    if (match.round !== lastRound) {
      Swal.fire({
        title: "Kilitli Tur",
        text: "Bu, oynanan tur olmadığı için sonuçları değiştiremezsiniz.",
        icon: "warning",
        confirmButtonText: "Tamam"
      });
      return;
    }
    setSelectedMatch(match);
  };


  // --- 🛠️ 1. SON TURU İPTAL ET (Rollback) ---
  const deleteLastRound = async () => {
    if (matches.length === 0) return;
    const maxRound = Math.max(...matches.map(m => m.round));
    const confirm = await Swal.fire({
      title: `${maxRound}. Turu İptal Et?`,
      text: "Tüm puanlar geri alınacak ve eşleşmeler silinecektir!",
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Evet, Geri Al',
      confirmButtonColor: '#e67e22'
    });

    if (confirm.isConfirmed) {
      Swal.fire({ title: 'Geri alınıyor...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });
      const batch = writeBatch(db);
      const roundMatches = matches.filter(m => m.round === maxRound);
      const remaining = matches.filter(m => m.round !== maxRound);

      // Puan, renk sayaçları, renk geçmişi ve bye işareti kalan maçlardan YENİDEN hesaplanır.
      // (Eskiden yalnızca puan geri alınıyor, renk ve bye durumu bozuk kalıyordu.)
      const rebuilt = recomputePlayerState(players, remaining);
      roundMatches.forEach(m => batch.delete(doc(db, "matches", m.id)));
      players.forEach(p => {
        const s = rebuilt.get(p.id);
        if (!s) return;
        batch.update(doc(db, "players", p.id), {
          points: s.points, win_count: s.win_count, whiteCount: s.whiteCount,
          blackCount: s.blackCount, colorHistory: s.colorHistory, receivedBye: s.receivedBye
        });
      });
      await batch.commit();
      Swal.fire("Başarılı", "Tur geri alındı.", "success");
    }
  };

  // --- 🛠️ 2. TÜMÜNÜ SIFIRLA ---
 // app/components/TournamentPairings.js içinde bu fonksiyonu bul ve değiştir:

const resetAllMatches = async () => {
  const confirm = await Swal.fire({
    title: 'TÜM TURNUVAYI SIFIRLA?',
    text: 'Herkesin puanı, renk geçmişi ve tüm verileri temizlenecek!',
    icon: 'error',
    showCancelButton: true,
    confirmButtonText: 'Evet, Her Şeyi Sil',
    confirmButtonColor: '#ef4444'
  });

  if (confirm.isConfirmed) {
    Swal.fire({ title: 'Sıfırlanıyor...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });
    
    const batch = writeBatch(db);

    // 1. Tüm Maçları Sil
    matches.forEach(m => batch.delete(doc(db, "matches", m.id)));

    // 2. Oyuncuların Tüm Swiss Verilerini Temizle (KRİTİK BÖLÜM ✅)
    players.forEach(p => {
      batch.update(doc(db, "players", p.id), { 
        points: 0, 
        win_count: 0,
        colorHistory: "",      // Renk geçmişini metin olarak siler
        whiteCount: 0,         // Beyaz oynama sayısını sıfırlar
        blackCount: 0,         // Siyah oynama sayısını sıfırlar
        receivedBye: false,    // Daha önce BYE aldığı bilgisini siler
        lastColor: "",         // Son oynadığı rengi siler
        bh_c1: 0,              // Averajları sıfırlar
        sb: 0,
        bh_sum: 0
      });
    });

    await batch.commit();
    Swal.fire("Sıfırlandı", "Turnuva ilk haline döndürüldü.", "success");
  }
};

  // --- 🛠️ 3. KOORDİNATÖR SONUÇ GİRİŞİ ---
  const handleResult = async (match, score, winnerName, forfeit = false) => {
    const res = await Swal.fire({
      title: forfeit
        ? (score === "0-0"
            ? "İkisi de gelmedi mi? (çift hükmen, iki tarafa da puan verilmez)"
            : `${score === "1-0" ? match.p2 : match.p1} gelmedi, ${winnerName} hükmen galip sayılsın mı?`)
        : (score === "0.5-0.5" ? "Berabere mi?" : `${winnerName} Kazandı mı?`),
      showCancelButton: true,
      confirmButtonText: 'Evet',
      background: '#fff'
    });

    if (!res.isConfirmed) return;

    try {
      // Mevcut detayları Modal'dan gelen detaylarla (details state'i) birleştir
      const finalDetails = {
        ...match.details,
        ...details
      };

      // Merkezi kayıt fonksiyonu (swiss/matchActions.js)
      await submitMatchResult({
        match: match,
        score: score,
        forfeit: forfeit,
        refereeName: "KOORDİNATÖR (" + user.name + ")",
        refereeId: user.uid,
        details: finalDetails
      });

      // State'leri temizle
      setSelectedMatch(null);
      setDetails({});

      // Gelmeyen sporcu: sonraki turlarda eşleştirilsin mi? (çıkarılmazsa her tur birine bedava puan gider)
      if (forfeit) {
        const absentIds = score === "0-0" ? [match.p1_id, match.p2_id] : [score === "1-0" ? match.p2_id : match.p1_id];
        for (const pid of absentIds) {
          const pl = players.find(x => x.id === pid);
          if (!pl || pl.withdrawn) continue;
          const ask = await Swal.fire({
            title: `${pl.name} sonraki turlarda eşleştirilsin mi?`,
            text: "Çıkarılmazsa program onu her tur yeniden eşleştirir ve her tur birine bedava puan gider.",
            icon: "question",
            showDenyButton: true,
            confirmButtonText: "Turnuvadan çıkar",
            denyButtonText: "Kalsın",
            confirmButtonColor: "#e11d48"
          });
          if (ask.isConfirmed) await withdrawPlayer(pid, (match.round || 0) + 1);
        }
      }

      Swal.fire({
        title: "Kaydedildi",
        icon: "success",
        timer: 1500,
        showConfirmButton: false
      });

    } catch (e) {
      console.error(e);
      Swal.fire("Hata", e.message || "Sonuç kaydedilemedi", "error");
    }
  };

  return (
    <div className="space-y-8 animate-in fade-in">
      
      {/* 🛡️ YÖNETİM BUTONLARI (MISSING BUTTONS) 🛡️ */}
      <div className="flex gap-4 justify-end px-4">
          <button onClick={deleteLastRound} className="flex items-center gap-2 bg-amber-50 text-amber-600 px-6 py-3 rounded-2xl font-black text-[10px] hover:bg-amber-600 hover:text-white transition-all shadow-sm border border-amber-100 uppercase tracking-tighter italic">
              <RotateCcw size={16}/> SON TURU İPTAL ET
          </button>
          <button onClick={resetAllMatches} className="flex items-center gap-2 bg-red-50 text-red-600 px-6 py-3 rounded-2xl font-black text-[10px] hover:bg-red-600 hover:text-white transition-all shadow-sm border border-red-100 uppercase tracking-tighter italic">
              <RefreshCw size={16}/> TÜMÜNÜ SIFIRLA
          </button>
      </div>

      {/* MAÇ KARTLARI LİSTESİ (TURLARA GÖRE) */}
      <div className="space-y-6">
        {rounds.map(round => {
          const roundMatches = matches.filter(m => m.round === round);
          const done = roundMatches.filter(m => m.status === 'completed').length;
          const isLast = round === lastRound;
          const isOpen = openRounds[round] ?? isLast;
          return (
          <section key={round} className={`p-4 rounded-3xl border ${isLast ? 'bg-blue-50 border-blue-600' : 'bg-slate-100 border-slate-400'}`}>
            <button type="button" aria-expanded={isOpen} onClick={() => setOpenRounds(prev => ({ ...prev, [round]: !isOpen }))} className="w-full flex items-center gap-3 text-left">
              <span className={`px-4 py-2 rounded-xl text-white font-black text-sm ${isLast ? 'bg-blue-600' : 'bg-slate-600'}`}>{round}. TUR</span>
              <span className="text-[11px] font-black uppercase text-slate-600">{done === roundMatches.length ? 'Tamamlandı' : 'Devam ediyor'} · {done}/{roundMatches.length}{isLast ? '' : ' · Kilitli'}</span>
              <span className={`flex-1 h-0.5 ${isLast ? 'bg-blue-600' : 'bg-slate-400'}`}></span>
              <span className="text-[11px] font-black uppercase text-slate-600">{isOpen ? '▲ Gizle' : '▼ Göster'}</span>
            </button>
            {isOpen && (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 mt-4">
          {roundMatches.map(m => (
              <div key={m.id} onClick={m.round !== lastRound ? () => handleCardClick(m) : undefined} className={`px-4 py-3 min-h-[120px] rounded-2xl border border-t-4 bg-white flex flex-col justify-between transition-all relative overflow-hidden
               ${m.round === lastRound ? 'border-blue-300 border-t-blue-600 shadow-md' : 'border-slate-300 border-t-slate-500 cursor-not-allowed'}`}
               >
                  <div className="flex justify-between items-start mb-3 text-left relative z-10">
                      <span className="text-[9px] font-black bg-slate-900 text-white px-4 py-1.5 rounded-full uppercase italic tracking-widest leading-none">TUR {m.round} — {(m.isBye || m.p2_id === "BYE") ? "BYE" : `Masa ${m.tableNumber}`}</span>
                      {m.status === 'completed' && (
                          <button onClick={(e)=>{ e.stopPropagation(); setActiveInfoId(activeInfoId === m.id ? null : m.id); }} className={`p-1.5 rounded-xl transition-all ${activeInfoId === m.id ? 'bg-indigo-600 text-white' : 'bg-indigo-50 text-indigo-500'}`}><Info size={16} /></button>
                      )}
                  </div>

                  {/* KART İÇİ ANALİZ PANELİ */}
                  {activeInfoId === m.id && (
                      <div onClick={(e)=>e.stopPropagation()} className="absolute inset-0 bg-slate-950 text-white p-3 rounded-xl z-20 flex flex-col cursor-default">
                          <div className="flex justify-between items-center mb-1 border-b border-white/10 shrink-0"><p className="font-black text-indigo-400 uppercase text-[9px]">HAKEM: {m.details?.refereeName || 'Admin'}</p><button onClick={()=>setActiveInfoId(null)} className="p-1"><X size={14}/></button></div>
                          <div className="overflow-y-auto flex-1 text-[9px] space-y-1 mt-2">
                                   <div className="flex justify-between items-center text-[8px] bg-amber-500/10 p-1.5 rounded-lg border border-amber-500/20 mb-2 font-black text-amber-500 uppercase italic">
                <span>MAÇ İHTARLARI:</span>
                  <span className="text-[10px]">{m.p1_warnings || 0} — {m.p2_warnings || 0}</span>
              
            </div>
                              {selectedT.customFields?.map((f, idx) => ( 
                                <div key={idx} className="flex justify-between border-b border-white/5 pb-1">
                                    <span className="text-slate-400 uppercase">{f.label}:</span>
                                    <span className="font-black">{m.details?.[`p1_${f.label}`] || 0} — {m.details?.[`p2_${f.label}`] || 0}</span></div> ))}
                          </div>
                      </div>
                  )}

                  <div onClick={m.round === lastRound ? () => handleCardClick(m) : undefined} className={`flex justify-between items-center font-black text-slate-800 leading-tight gap-2 text-center overflow-hidden ${m.round === lastRound ? 'cursor-pointer group' : ''}`}>
                      <div className="flex-1 min-w-0 text-left"><span className="text-[8px] text-indigo-500 block mb-1 uppercase opacity-50">B.NO: {m.p1_bNo}</span><span className="truncate block text-sm tracking-tighter uppercase font-black" title={m.p1}>{m.p1}</span></div>
                      <div className={`px-3 py-1.5 rounded-full text-[10px] shrink-0 font-black text-white transition-all ${m.round !== lastRound ? 'bg-slate-500' : m.status==='pending' ? 'bg-blue-600 group-hover:bg-[#F07D1D] shadow' : 'bg-[#F07D1D] shadow'}`}>{m.status==='pending' ? (m.round === lastRound ? 'GİRİŞ' : '—') : (m.forfeit ? `${m.result} (H)` : m.result)}</div>
                      <div className="flex-1 min-w-0 text-right"><span className="text-[8px] text-indigo-500 block mb-1 uppercase opacity-50">B.NO: {m.p2_bNo}</span><span className="truncate block text-sm tracking-tighter uppercase font-black" title={m.p2}>{m.p2}</span></div>
                  </div>

                  {/* KART ÜZERİNDEN HIZLI DİNAMİK VERİ GİRİŞİ (KOORDİNATÖRÜN TANIMLADIĞI ALANLAR) */}
                  {!(m.isBye || m.p2_id === "BYE") && selectedT?.customFields?.length > 0 && m.round === lastRound && m.status === 'pending' && (
                    <div onClick={(e) => e.stopPropagation()} className="mt-3 pt-2.5 border-t border-slate-100 space-y-1.5">
                      {selectedT.customFields.map((f, idx) => (
                        <div key={idx} className="flex items-center justify-between gap-2 text-[10px]">
                          <input
                            type="number"
                            placeholder="0"
                            defaultValue={m.details?.[`p1_${f.label}`] ?? ""}
                            onBlur={(e) => updateDoc(doc(db, "matches", m.id), { [`details.p1_${f.label}`]: e.target.value })}
                            className="w-12 bg-slate-50 border border-slate-200 rounded-lg py-1 text-center font-black text-slate-700 outline-none focus:border-indigo-500"
                          />
                          <span className="text-[9px] font-black text-slate-400 uppercase tracking-wider truncate flex-1 text-center">{f.label}</span>
                          <input
                            type="number"
                            placeholder="0"
                            defaultValue={m.details?.[`p2_${f.label}`] ?? ""}
                            onBlur={(e) => updateDoc(doc(db, "matches", m.id), { [`details.p2_${f.label}`]: e.target.value })}
                            className="w-12 bg-slate-50 border border-slate-200 rounded-lg py-1 text-center font-black text-slate-700 outline-none focus:border-indigo-500"
                          />
                        </div>
                      ))}
                    </div>
                  )}
              </div>
          ))}
      </div>
            )}
          </section>
          );
        })}
      </div>

      {/* 📊 ADMIN SONUÇ MODALI */}
   {selectedMatch && (
        <ResultModal 
          match={selectedMatch}
          customFields={selectedT?.customFields}
          onClose={() => { setSelectedMatch(null); setDetails({}); }}
          onSubmit={handleResult} // Artık yukarıdaki yeni isimle eşleşiyor
          details={details}
          setDetails={setDetails}
        />
      )}
    </div>
  );
}