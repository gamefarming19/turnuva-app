// app/components/ResultModal.js
"use client";
import { useState } from "react";
import { X } from "lucide-react";

// onSubmit(match, score, winnerName, forfeit)
//  - Normal sonuç: forfeit verilmez.
//  - Gelmedi (hükmen): forfeit = true. "0-1" => 1. oyuncu gelmedi, "1-0" => 2. oyuncu gelmedi, "0-0" => ikisi de gelmedi.
// Pencere kapanınca ya da maç değişince içerik yeniden kurulur; gelmeyen sporcu bölümü kapalı başlar.
export default function ResultModal(props) {
  if (!props.match) return null;
  return <ResultModalContent key={props.match.id} {...props} />;
}

function ResultModalContent({ 
  match, 
  customFields, 
  onClose, 
  onSubmit, 
  details, 
  setDetails 
}) {
  const [showForfeit, setShowForfeit] = useState(false);
  const [showDynamicData, setShowDynamicData] = useState(false);

  const isBye = match.p2_id === "BYE";

  return (
    <div className="fixed inset-0 bg-slate-950/98 backdrop-blur-xl z-[1000] flex items-center justify-center p-4">
      <div className="bg-[#0f172a] w-full max-w-lg max-h-[94vh] overflow-y-auto rounded-[4rem] p-10 shadow-2xl border border-white/5 flex flex-col text-center relative">
        
        <button onClick={onClose} className="absolute top-8 right-10 text-slate-500 hover:text-white transition-colors">
          <X size={24} />
        </button>

        <h3 className="text-indigo-500 text-[10px] font-black uppercase mb-12 tracking-[0.2em] italic border-b border-white/5 pb-4 w-fit mx-auto">
          Maç Sonucu Girişi
        </h3>

        {match.status === 'completed' && (
          <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-8 -mt-6">
            Mevcut sonuç: <span className="text-white">{match.result}{match.forfeit ? " (HÜKMEN)" : ""}</span>
          </p>
        )}

          <div className="space-y-4">
          <button 
            onClick={() => onSubmit(match, "1-0", match.p1)} 
            title={match.p1}
            className="w-full bg-indigo-600 hover:bg-indigo-500 text-white h-[68px] shrink-0 px-6 flex flex-col items-center justify-center rounded-[2.5rem] font-black uppercase shadow-xl transition-all active:scale-95"
          >
            <span className="block w-full truncate text-sm leading-5">{match.p1}</span>
            <span className="block text-[10px] leading-[14px] opacity-80">KAZANDI</span>
          </button>

          <button 
            disabled={isBye}
            onClick={() => onSubmit(match, "0.5-0.5", "")} 
            className={`w-full py-6 rounded-[2.5rem] font-black text-[11px] uppercase transition-all
              ${isBye ? "opacity-20 cursor-not-allowed bg-slate-800 text-slate-600" : "bg-slate-800 text-slate-300 hover:bg-slate-700"}`}
          >
            BERABERE
          </button>

          <button 
            disabled={isBye}
            onClick={() => onSubmit(match, "0-1", match.p2)} 
            title={isBye ? undefined : match.p2}
            className={`w-full h-[68px] shrink-0 px-6 flex flex-col items-center justify-center rounded-[2.5rem] font-black text-sm uppercase shadow-xl transition-all
              ${isBye ? "opacity-20 cursor-not-allowed bg-rose-900/20 text-slate-600" : "bg-rose-600 hover:bg-rose-500 text-white"}`}
          >
            {isBye ? "BYE" : (
            <>
            <span className="block w-full truncate text-sm leading-5">{match.p2}</span>
            <span className="block text-[10px] leading-[14px] opacity-80">KAZANDI</span>
            </>
            )}
          </button>

          {!isBye && (
            <div className="pt-6 mt-2 border-t border-white/5 space-y-3">
              <button
                type="button"
                aria-expanded={showForfeit}
                onClick={() => setShowForfeit(v => !v)}
                className="w-full border border-amber-500/40 text-amber-500 hover:bg-amber-500/10 py-3 rounded-2xl font-black text-[10px] uppercase tracking-widest transition-all"
              >
                Gelmeyen sporcu girişi {showForfeit ? "▲" : "▼"}
              </button>
              {showForfeit && (
                <>
              <div className="grid grid-cols-2 gap-3">
                <button
                  onClick={() => onSubmit(match, "0-1", match.p2, true)}
                  className="bg-amber-500/10 hover:bg-amber-500 text-amber-500 hover:text-white border border-amber-500/20 h-[49px] min-w-0 px-2 flex flex-col items-center justify-center rounded-2xl font-black text-[10px] uppercase transition-all active:scale-95"
                  title={`${match.p1} gelmedi, ${match.p2} hükmen galip`}
                >
                  <span className="block w-full truncate text-[10px] leading-[14px]">{match.p1}</span>
            <span className="block text-[9px] leading-[14px] opacity-80">GELMEDİ</span>
                </button>
                <button
                  onClick={() => onSubmit(match, "1-0", match.p1, true)}
                  className="bg-amber-500/10 hover:bg-amber-500 text-amber-500 hover:text-white border border-amber-500/20 h-[49px] min-w-0 px-2 flex flex-col items-center justify-center rounded-2xl font-black text-[10px] uppercase transition-all active:scale-95"
                  title={`${match.p2} gelmedi, ${match.p1} hükmen galip`}
                >
                  <span className="block w-full truncate text-[10px] leading-[14px]">{match.p2}</span>
            <span className="block text-[9px] leading-[14px] opacity-80">GELMEDİ</span>
                </button>
              </div>
              <button
                onClick={() => onSubmit(match, "0-0", "", true)}
                className="w-full bg-slate-800/60 hover:bg-slate-700 text-slate-300 border border-white/5 py-4 rounded-2xl font-black text-[10px] uppercase transition-all active:scale-95"
              >
                İKİSİ DE GELMEDİ
              </button>
                </>
              )}
            </div>
          )}

          {!isBye && customFields?.length > 0 && (
            <div className="pt-4 border-t border-white/5 space-y-2">
              <button
                onClick={() => setShowDynamicData((v) => !v)}
                className="w-full py-2.5 text-[10px] font-black uppercase tracking-[0.2em] text-indigo-400/80 hover:text-indigo-300 transition-colors"
              >
                {showDynamicData ? "▲ Maç Kartı Verilerini Gizle" : "▼ Maç Kartı Verilerini Göster"}
              </button>
              {showDynamicData && (
                <div className="bg-slate-900/60 border border-white/10 rounded-3xl p-4 space-y-2">
                  <div className="grid grid-cols-3 items-center text-[9px] font-black text-slate-400 uppercase tracking-wider px-3 pb-1 border-b border-white/10">
                    <span className="truncate text-left text-indigo-300" title={match.p1}>{match.p1}</span>
                    <span className="text-center">Alan</span>
                    <span className="truncate text-right text-indigo-300" title={match.p2}>{match.p2}</span>
                  </div>
                  {customFields.map((field, idx) => (
                    <div key={idx} className="grid grid-cols-3 items-center gap-2 text-xs font-black text-white bg-white/5 px-3 py-2 rounded-xl">
                      <input
                        type="number"
                        placeholder="0"
                        value={details?.[`p1_${field.label}`] ?? match?.details?.[`p1_${field.label}`] ?? ""}
                        onChange={(e) => setDetails((prev) => ({ ...prev, [`p1_${field.label}`]: e.target.value }))}
                        className="w-16 bg-slate-950/70 border border-white/10 rounded-lg py-1.5 text-center font-black text-indigo-300 outline-none focus:border-indigo-500"
                      />
                      <span className="text-center text-[10px] text-slate-400 uppercase tracking-wider truncate">{field.label}</span>
                      <input
                        type="number"
                        placeholder="0"
                        value={details?.[`p2_${field.label}`] ?? match?.details?.[`p2_${field.label}`] ?? ""}
                        onChange={(e) => setDetails((prev) => ({ ...prev, [`p2_${field.label}`]: e.target.value }))}
                        className="w-16 ml-auto bg-slate-950/70 border border-white/10 rounded-lg py-1.5 text-center font-black text-indigo-300 outline-none focus:border-indigo-500"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <button onClick={onClose} className="w-full pt-8 text-slate-500 font-black text-[10px] uppercase tracking-[0.3em] hover:text-slate-300 transition-colors underline underline-offset-8 decoration-white/10">
            VAZGEÇ
          </button>
        </div>
      </div>
    </div>
  );
}
