"use client";
import { useState, useEffect } from "react";
import { db, auth } from "@/lib/firebase";
import { 
  collection, onSnapshot,arrayUnion, query, where, doc, 
  updateDoc, increment, getDocs, writeBatch, getDoc 
} from "firebase/firestore";
import { useRouter } from "next/navigation";
import { onAuthStateChanged, signOut } from "firebase/auth";
import Swal from "sweetalert2";
import { Trophy, AlertTriangle, LogOut, ChevronLeft, Hash, Edit3, ShieldCheck, User } from "lucide-react";
import { submitMatchResult } from "../swiss/matchActions";
import ResultModal from "../components/ResultModal";
export default function RefereePage() {
  const [ownerLock, setOwnerLock] = useState(null); // { ownerUid, active }
  const [user, setUser] = useState(null);
  const [refereePermissions, setRefereeData] = useState(null);
  const [tournaments, setTournaments] = useState([]);
  const [selectedT, setSelectedT] = useState(null);
  const [selectedOwner, setSelectedOwner] = useState(null); // seçilen koordinatörün uid'si
  const [ownerNames, setOwnerNames] = useState({});
  const [matches, setMatches] = useState([]);
  const [selectedMatch, setSelectedMatch] = useState(null);
  const [details, setDetails] = useState({});
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  // Kilit yalnız seçili turnuvanın koordinatörü için geçerli
  const isSystemActive = !selectedT?.ownerUid || ownerLock?.ownerUid !== selectedT.ownerUid || ownerLock.active;

  // 1. OTURUM VE HAKEM DURUMUNU CANLI DİNLE (KOVMA MEKANİZMASI)
  useEffect(() => {
    let unsubUser = () => {}; 

    const unsubAuth = onAuthStateChanged(auth, async (authUser) => {
      if (!authUser) { 
        router.push("/referee-login"); 
      } else {
        setUser(authUser);
        
        // 🛡️ HAKEM KENDİ DÖKÜMANINI DİNLE
        unsubUser = onSnapshot(doc(db, "users", authUser.uid), (userDoc) => {
          if (userDoc.exists()) {
            const userData = userDoc.data();
            
            // 🛑 KOVMA KONTROLÜ: Eğer admin askıya aldıysa anında at
            if (userData.status === "suspended") {
                signOut(auth);
                router.push("/referee-login");
                Swal.fire({ title: "Erişim Engellendi", text: "Hesabınız askıya alındı.", icon: "error" });
                return;
            }

            setRefereeData(userData);

            // Sistem kilidi seçilen turnuvanın koordinatörüne göre ayrı bir efektte izlenir
            setLoading(false);
          } else { 
            signOut(auth); 
            router.push("/referee-login"); 
          }
        });
      }
    });

    return () => { unsubAuth(); unsubUser(); };
  }, [router]);

  // 🔐 SEÇİLEN TURNUVANIN KOORDİNATÖRÜNÜN DURUMUNU DİNLE (SİSTEM KİLİDİ)
  // Hakem birden fazla koordinatörde görevli olabilir; kilit yalnız o turnuvanın koordinatörünü bağlar.
  useEffect(() => {
    const ownerUid = selectedT?.ownerUid;
    if (!ownerUid) return;
    return onSnapshot(doc(db, "users", ownerUid), (coordDoc) => {
      if (coordDoc.exists()) setOwnerLock({ ownerUid, active: coordDoc.data().systemActive !== false });
    });
  }, [selectedT?.ownerUid]);

  // YETKİ KONTROLÜ (TURNUVA BAZLI)
  useEffect(() => {
    if (selectedT && refereePermissions && refereePermissions.role !== "admin") {
      const isStillAuthorized = refereePermissions.assignedTournaments?.includes(selectedT.id);
      if (!isStillAuthorized) {
        setSelectedT(null); setSelectedMatch(null); setMatches([]);
      }
    }
  }, [refereePermissions, selectedT]);

  // TURNUVALARI LİSTELE
  useEffect(() => {
    if (!refereePermissions) return;
    let q;
    const assigned = refereePermissions.assignedTournaments || [];
    if (refereePermissions.role === "admin") {
        q = query(collection(db, "tournaments"), where("ownerUid", "==", auth.currentUser.uid));
    } else {
        if (assigned.length === 0) { setTournaments([]); return; }
        q = query(collection(db, "tournaments"), where("__name__", "in", assigned));
    }
    return onSnapshot(q, (snap) => setTournaments(snap.docs.map(d => ({ id: d.id, ...d.data() }))));
  }, [refereePermissions]);

  // KOORDİNATÖR AYRIMI: hakem birden fazla koordinatörde görevliyse önce koordinatör seçer,
  // yalnız seçilen koordinatörün turnuvaları görünür. Tek koordinatör varsa seçim ekranı çıkmaz.
  const ownerIds = [...new Set(tournaments.map(t => t.ownerUid || ""))];
  const ownerKey = ownerIds.join(",");
  const multiOwner = ownerIds.length > 1;
  const activeOwner = ownerIds.length === 1 ? ownerIds[0] : (ownerIds.includes(selectedOwner) ? selectedOwner : null);
  const visibleTournaments = activeOwner === null ? [] : tournaments.filter(t => (t.ownerUid || "") === activeOwner);
  const ownerLabel = (uid, i) => ownerNames[uid] || `Koordinatör ${i + 1}`;

  useEffect(() => {
    if (ownerKey.split(",").length < 2) return;
    let cancelled = false;
    ownerKey.split(",").filter(Boolean).forEach(async (uid) => {
      try {
        const d = (await getDoc(doc(db, "users", uid))).data();
        const name = d?.name || d?.displayName || d?.email || "";
        if (!cancelled && name) setOwnerNames(prev => ({ ...prev, [uid]: name }));
      } catch (e) { console.error("Koordinatör adı okunamadı:", e); }
    });
    return () => { cancelled = true; };
  }, [ownerKey]);

  // MAÇLARI GETİR
  useEffect(() => {
    if (!selectedT || !refereePermissions) return;
    const q = query(collection(db, "matches"), where("tournamentId", "==", selectedT.id), where("status", "==", "pending"));
    return onSnapshot(q, (snap) => {
      const data = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      let filtered = data;
      const allowed = (refereePermissions.tournamentTables?.[selectedT.id] || []).map(t => t.trim()).filter(t => t !== "");
      if (refereePermissions.role !== "admin" && allowed.length > 0) filtered = data.filter(m => allowed.includes(m.tableNumber?.toString()));
      setMatches(filtered.sort((a, b) => (a.tableNumber || 0) - (b.tableNumber || 0)));
    });
  }, [selectedT, refereePermissions]);

  const giveWarning = async (matchId, field, pName) => {
    if (!isSystemActive) return;
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, "matches", matchId), { [field]: increment(1) });
      const qP = query(collection(db, "players"), where("name", "==", pName), where("tournamentId", "==", selectedT.id));
      const snapP = await getDocs(qP);
      if (!snapP.empty) batch.update(doc(db, "players", snapP.docs[0].id), { warnings: increment(1) });
      await batch.commit();
      Swal.fire({ title: 'İhtar Verildi', icon: 'warning', timer: 800, showConfirmButton: false, background: '#0f172a', color: '#fff' });
    } catch (error) { console.error(error); }
  };

const handleResult = async (m, score, wName, forfeit = false) => {
  if (!isSystemActive) return Swal.fire("Hata", "Sistem kapalı!", "error");

  const res = await Swal.fire({ 
    title: forfeit ? (score === "0-0" ? "İkisi de gelmedi mi? (çift hükmen)" : `${score === "1-0" ? m.p2 : m.p1} gelmedi, ${wName} hükmen galip sayılsın mı?`) : (score === "0.5-0.5" ? "Berabere mi?" : `${wName} Kazandı mı?`), 
    icon: 'question', 
    showCancelButton: true, 
    background: '#0f172a', 
    color: '#fff',
    confirmButtonText: 'Evet, Kaydet'
  });

  if (res.isConfirmed) {
    try {
      // 🚀 MERKEZİ FONKSİYONU ÇAĞIR
      await submitMatchResult({
        match: m,
        score: score,
        forfeit: forfeit,
        refereeName: refereePermissions.name,
        refereeId: auth.currentUser.uid,
        details: details
      });

      // Görsel güncellemeleri burada yap
      setSelectedMatch(null); 
      setDetails({});
      Swal.fire({ title: 'Kaydedildi', icon: 'success', timer: 1000, showConfirmButton: false });

    } catch (e) { 
      console.error(e);
      Swal.fire("Hata", "Kayıt yapılamadı", "error"); 
    }
  }
};

  if (loading) return <div className="min-h-screen bg-slate-950 flex items-center justify-center text-white italic font-bold">YÜKLENİYOR...</div>;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-200 p-4 md:p-8 font-sans relative">
      
      {!isSystemActive && (
        <div className="fixed inset-0 bg-slate-950/95 backdrop-blur-2xl z-[300] flex flex-col items-center justify-center p-6 text-center animate-in zoom-in duration-500">
            <div className="bg-red-500/10 p-10 rounded-[4rem] border border-red-500/20 shadow-2xl">
                <ShieldCheck size={100} className="text-red-500 mb-8 mx-auto animate-pulse" />
                <h1 className="text-4xl font-black text-white uppercase tracking-tighter">SİSTEM KİLİTLİ</h1>
                <p className="text-slate-400 mt-4 max-w-xs mx-auto font-medium italic">Koordinatör oturumu kapattı.</p>
                <button onClick={() => signOut(auth).then(() => router.push("/referee-login"))} className="mt-10 bg-slate-900 text-slate-500 px-8 py-3 rounded-2xl font-bold uppercase text-[10px] tracking-widest border border-white/5 hover:text-white transition-all">Giriş Ekranına Dön</button>
            </div>
        </div>
      )}

      <div className="max-w-2xl mx-auto mb-10 bg-slate-900/60 p-6 rounded-[3rem] border border-slate-800 flex justify-between items-center shadow-2xl backdrop-blur-sm">
          <div className="flex items-center gap-4 text-left">
              <div className="w-14 h-14 bg-indigo-600 rounded-2xl flex items-center justify-center text-white shadow-xl"><User size={28} /></div>
              <div className="overflow-hidden text-left">
                  <h2 className="font-black text-white text-base uppercase truncate leading-tight">{refereePermissions?.name || 'Hakem'}</h2>
                  <p className="text-[10px] text-slate-500 font-bold truncate tracking-widest">{refereePermissions?.email}</p>
              </div>
          </div>
          <button onClick={() => signOut(auth).then(() => router.push("/referee-login"))} className="p-4 bg-slate-950 text-rose-500 rounded-3xl hover:bg-rose-500 transition-all border border-white/5"><LogOut size={24} /></button>
      </div>

      {!selectedT ? (
        <div className="max-w-md mx-auto py-4">
          {multiOwner && activeOwner === null ? (
            <>
              <h1 className="text-xs font-black text-center mb-10 text-slate-500 tracking-[0.4em] uppercase italic">Hangi Koordinatör İçin Çalışıyorsunuz?</h1>
              <div className="space-y-5">
                {ownerIds.map((uid, i) => (
                  <button key={uid || "none"} onClick={() => setSelectedOwner(uid)} className="w-full bg-slate-900 p-8 rounded-[3.5rem] text-left border border-slate-800 hover:border-indigo-500 transition-all flex justify-between items-center group shadow-2xl relative overflow-hidden">
                    <div className="z-10 text-left"><span className="block text-indigo-500 text-[9px] font-black uppercase mb-2 tracking-widest">Koordinatör</span><span className="text-2xl font-black text-white group-hover:text-indigo-400 transition-colors uppercase tracking-tighter">{ownerLabel(uid, i)}</span></div>
                    <ChevronLeft size={24} className="rotate-180 text-slate-700 group-hover:text-indigo-500 transition-all z-10"/>
                  </button>
                ))}
              </div>
            </>
          ) : (
            <>
              <h1 className="text-xs font-black text-center mb-4 text-slate-500 tracking-[0.4em] uppercase italic">Görevli Olduğunuz Turnuvalar</h1>
              {multiOwner && (
                <div className="flex items-center justify-between gap-3 mb-8 bg-slate-900/60 px-5 py-3 rounded-3xl border border-slate-800">
                  <span className="text-[11px] font-black text-slate-300 uppercase tracking-wider truncate">{ownerLabel(activeOwner, ownerIds.indexOf(activeOwner))}</span>
                  <button onClick={() => { setSelectedOwner(null); setSelectedT(null); setMatches([]); }} className="text-[10px] font-black text-indigo-400 uppercase tracking-widest shrink-0">Koordinatör değiştir</button>
                </div>
              )}
              {!multiOwner && <div className="mb-6" />}
              <div className="space-y-5">
                {visibleTournaments.map(t => (
                    <button key={t.id} onClick={() => setSelectedT(t)} className="w-full bg-slate-900 p-8 rounded-[3.5rem] text-left border border-slate-800 hover:border-indigo-500 transition-all flex justify-between items-center group shadow-2xl relative overflow-hidden">
                        <div className="z-10 text-left"><span className="block text-indigo-500 text-[9px] font-black uppercase mb-2 tracking-widest">Giriş Yap</span><span className="text-2xl font-black text-white group-hover:text-indigo-400 transition-colors uppercase tracking-tighter">{t.name}</span></div>
                        <ChevronLeft size={24} className="rotate-180 text-slate-700 group-hover:text-indigo-500 transition-all z-10"/>
                    </button>
                ))}
                {tournaments.length === 0 && <p className="text-center text-slate-700 py-10 font-bold italic">Atanmış turnuva bulunamadı.</p>}
              </div>
            </>
          )}
        </div>
      ) : (
        <div className="max-w-2xl mx-auto animate-in slide-in-from-right duration-500">
          <div className="flex items-center gap-5 mb-10 text-left">
            <button onClick={() => {setSelectedT(null); setMatches([]);}} className="p-5 bg-slate-900 rounded-[2rem] text-slate-400 hover:text-white transition border border-slate-800"><ChevronLeft size={24}/></button>
            <div className="text-left">
                <h2 className="text-2xl font-black text-white uppercase truncate max-w-[200px]">{selectedT.name}</h2>
                <p className="text-[10px] text-indigo-500 font-black tracking-[0.3em] uppercase mt-1">Aktif Maçlar</p>
            </div>
          </div>
          <div className="space-y-6">
            {matches.map((m, idx) => (
              <div key={m.id} className="bg-[linear-gradient(180deg,#0e1c2f,#08131f)] rounded-[28px] p-6 border border-[#1d3550] shadow-[0_14px_36px_rgba(0,0,0,0.45)] relative overflow-hidden group">
                <div className="absolute top-0 left-0 bg-[linear-gradient(135deg,#0e7490,#155e75)] px-[18px] py-[9px] rounded-br-2xl text-[11px] font-black text-white uppercase tracking-[0.14em]">TUR {m.round} - MASA {m.tableNumber || idx+1}</div>
                <div className="flex justify-between items-center mt-10">
                  <div className="text-center flex-1">
                    <p className="text-lg tracking-[0.02em] font-black text-white mb-2.5 h-[52px] flex items-center justify-center leading-tight uppercase">{m.p1}</p>
                    <button onClick={() => giveWarning(m.id, "p1_warnings", m.p1)} className="bg-amber-400/10 text-amber-400 px-4 py-[7px] rounded-full text-[11px] font-black tracking-[0.1em] border border-amber-400/30 active:bg-amber-500 active:text-slate-900 transition-all uppercase">İHTAR ({m.p1_warnings || 0})</button>
                  </div>
                  <div className="mx-2 w-8 h-8 shrink-0 flex items-center justify-center rounded-full border border-[#234363] bg-[#07111c] text-[10px] font-black text-slate-400 uppercase">VS</div>
                  <div className="text-center flex-1">
                    <p className="text-lg tracking-[0.02em] font-black text-white mb-2.5 h-[52px] flex items-center justify-center leading-tight uppercase">{m.p2}</p>
                    <button onClick={() => giveWarning(m.id, "p2_warnings", m.p2)} className="bg-amber-400/10 text-amber-400 px-4 py-[7px] rounded-full text-[11px] font-black tracking-[0.1em] border border-amber-400/30 active:bg-amber-500 active:text-slate-900 transition-all uppercase">İHTAR ({m.p2_warnings || 0})</button>
                  </div>
                </div>
                {/* HAKEM KARTI ÜZERİNDEN DİNAMİK VERİ GİRİŞİ (KOORDİNATÖRÜN TANIMLADIĞI ALANLAR) */}
                {selectedT?.customFields?.length > 0 && (
                  <div className="mt-[22px] pt-[18px] border-t border-[#1d3550] space-y-3">
                    {selectedT.customFields.map((f, fIdx) => (
                      <div key={fIdx} className="flex items-center justify-between gap-3">
                        <input
                          type="number"
                          placeholder="0"
                          defaultValue={m.details?.[`p1_${f.label}`] ?? ""}
                          onBlur={(e) => updateDoc(doc(db, "matches", m.id), { [`details.p1_${f.label}`]: e.target.value })}
                          className="w-[72px] h-11 bg-[#07111c] border border-[#234363] rounded-[14px] text-center font-black text-white outline-none focus:border-cyan-500"
                        />
                        <span className="text-[11px] font-black text-slate-400 uppercase tracking-[0.12em] truncate flex-1 text-center">{f.label}</span>
                        <input
                          type="number"
                          placeholder="0"
                          defaultValue={m.details?.[`p2_${f.label}`] ?? ""}
                          onBlur={(e) => updateDoc(doc(db, "matches", m.id), { [`details.p2_${f.label}`]: e.target.value })}
                          className="w-[72px] h-11 bg-[#07111c] border border-[#234363] rounded-[14px] text-center font-black text-white outline-none focus:border-cyan-500"
                        />
                      </div>
                    ))}
                  </div>
                )}

                <button onClick={() => { setDetails(m.details || {}); setSelectedMatch(m); }} className="w-full mt-6 h-14 bg-[linear-gradient(135deg,#0e7490,#155e75)] hover:brightness-110 text-white rounded-[18px] font-black text-[13px] tracking-[0.18em] shadow-[0_10px_24px_rgba(14,116,144,0.45)] flex items-center justify-center gap-3 transition-all"><Edit3 size={18}/> SONUÇ GİRİŞİ</button>
              </div>
            ))}
          </div>
        </div>
      )}

      {selectedMatch && 
      <ResultModal 
  match={selectedMatch}
  customFields={selectedT?.customFields}
  onClose={() => { setSelectedMatch(null); setDetails({}); }}
  onSubmit={handleResult}
  details={details}
  setDetails={setDetails}
/>}
    </div>
  );
}