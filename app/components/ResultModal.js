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
    <div className="fixed inset-0 bg-slate-950/90 backdrop-blur-sm z-[1000] flex items-center justify-center p-4">
      <div className="bg-[#172033] w-full max-w-lg max-h-[94vh] overflow-y-auto rounded-2xl p-8 shadow-2xl border border-[#2b3a55] flex flex-col text-center relative">
        
        <button onClick={onClose} className="absolute top-6 right-7 text-slate-400 hover:text-white transition-colors">
          <X size={24} />
        </button>

        <h3 className="text-slate-200 text-[13px] font-black uppercase mb-8 tracking-[0.14em] border-b border-[#2b3a55] pb-4 w-full">
          Maç Sonucu Girişi
        </h3>

        {match.status === 'completed' && (
          <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-6 -mt-3 bg-[#0f1726] rounded-lg py-2">
            Mevcut sonuç: <span className="text-white">{match.result}{match.forfeit ? " (HÜKMEN)" : ""}</span>
          </p>
        )}

          <div className="space-y-4">
          <button 
            onClick={() => onSubmit(match, "1-0", match.p1)} 
            title={match.p1}
            className="w-full bg-[#3a6fd1] hover:bg-[#4a7fe0] border-l-[6px] border-[#86aef0] text-white h-[68px] shrink-0 px-6 flex flex-col items-center justify-center rounded-[10px] font-black uppercase shadow-lg transition-all active:scale-95"
          >
            <span className="block w-full truncate text-base leading-5">{match.p1}</span>
            <span className="block text-xs leading-[16px] tracking-[0.14em] text-white/85">KAZANDI</span>
          </button>

          <button 
            disabled={isBye}
            onClick={() => onSubmit(match, "0-1", match.p2)} 
            title={isBye ? undefined : match.p2}
            className={`w-full h-[68px] shrink-0 px-6 flex flex-col items-center justify-center rounded-[10px] border-l-[6px] font-black text-sm uppercase shadow-lg transition-all
              ${isBye ? "opacity-20 cursor-not-allowed bg-slate-800 border-slate-700 text-slate-600" : "bg-[#1f9486] hover:bg-[#28a596] border-[#74d3c3] text-white active:scale-95"}`}
          >
            {isBye ? "BYE" : (
            <>
            <span className="block w-full truncate text-base leading-5">{match.p2}</span>
            <span className="block text-xs leading-[16px] tracking-[0.14em] text-white/85">KAZANDI</span>
            </>
            )}
          </button>

          <button 
            disabled={isBye}
            onClick={() => onSubmit(match, "0.5-0.5", "")} 
            className={`w-full h-[52px] rounded-[10px] border-l-[6px] font-black text-xs tracking-[0.14em] uppercase transition-all
              ${isBye ? "opacity-20 cursor-not-allowed bg-slate-800 border-slate-700 text-slate-600" : "bg-[#6b5fb8] hover:bg-[#7a6ec8] border-[#aaa0e6] text-white shadow-lg active:scale-95"}`}
          >
            BERABERE
          </button>

          {!isBye && (
            <div className="pt-5 mt-3 border-t border-[#2b3a55] space-y-3">
              <button
                type="button"
                aria-expanded={showForfeit}
                onClick={() => setShowForfeit(v => !v)}
                className="w-full border border-[#e0a63a88] text-[#f0b94d] hover:bg-[#e0a63a1f] py-3 rounded-lg font-black text-[10px] uppercase tracking-widest transition-all"
              >
                Gelmeyen sporcu girişi {showForfeit ? "▲" : "▼"}
              </button>
              {showForfeit && (
                <>
              <div className="grid grid-cols-2 gap-3">
                <button
                  onClick={() => onSubmit(match, "0-1", match.p2, true)}
                  className="bg-[#e0a63a1f] hover:bg-[#e0a63a] text-[#f0b94d] hover:text-slate-900 border border-[#e0a63a55] h-[49px] min-w-0 px-2 flex flex-col items-center justify-center rounded-lg font-black text-[10px] uppercase transition-all active:scale-95"
                  title={`${match.p1} gelmedi, ${match.p2} hükmen galip`}
                >
                  <span className="block w-full truncate text-[10px] leading-[14px]">{match.p1}</span>
            <span className="block text-[9px] leading-[14px] opacity-80">GELMEDİ</span>
                </button>
                <button
                  onClick={() => onSubmit(match, "1-0", match.p1, true)}
                  className="bg-[#e0a63a1f] hover:bg-[#e0a63a] text-[#f0b94d] hover:text-slate-900 border border-[#e0a63a55] h-[49px] min-w-0 px-2 flex flex-col items-center justify-center rounded-lg font-black text-[10px] uppercase transition-all active:scale-95"
                  title={`${match.p2} gelmedi, ${match.p1} hükmen galip`}
                >
                  <span className="block w-full truncate text-[10px] leading-[14px]">{match.p2}</span>
            <span className="block text-[9px] leading-[14px] opacity-80">GELMEDİ</span>
                </button>
              </div>
              <button
                onClick={() => onSubmit(match, "0-0", "", true)}
                className="w-full bg-[#2a364d] hover:bg-[#34425c] text-slate-200 border border-[#33455f] py-4 rounded-lg font-black text-[10px] uppercase transition-all active:scale-95"
              >
                İKİSİ DE GELMEDİ
              </button>
                </>
              )}
            </div>
          )}

          {!isBye && customFields?.length > 0 && (
            <div className="pt-4 border-t border-[#2b3a55] space-y-2">
              <button
                onClick={() => setShowDynamicData((v) => !v)}
                className="w-full py-2.5 text-[10px] font-black uppercase tracking-[0.2em] text-[#8ab4ff] hover:text-[#b3cdff] transition-colors"
              >
                {showDynamicData ? "▲ Maç Kartı Verilerini Gizle" : "▼ Maç Kartı Verilerini Göster"}
              </button>
              {showDynamicData && (
                <div className="bg-[#0f1726] border border-[#2b3a55] rounded-xl p-4 space-y-2">
                  <div className="grid grid-cols-3 items-center text-[9px] font-black text-slate-400 uppercase tracking-wider px-3 pb-1 border-b border-[#2b3a55]">
                    <span className="truncate text-left text-[#8ab4ff]" title={match.p1}>{match.p1}</span>
                    <span className="text-center">Alan</span>
                    <span className="truncate text-right text-[#74d3c3]" title={match.p2}>{match.p2}</span>
                  </div>
                  {customFields.map((field, idx) => (
                    <div key={idx} className="grid grid-cols-3 items-center gap-2 text-xs font-black text-white bg-[#1e2a40] px-3 py-2 rounded-lg">
                      <input
                        type="number"
                        placeholder="0"
                        value={details?.[`p1_${field.label}`] ?? match?.details?.[`p1_${field.label}`] ?? ""}
                        onChange={(e) => setDetails((prev) => ({ ...prev, [`p1_${field.label}`]: e.target.value }))}
                        className="w-16 bg-[#0f1726] border border-[#33455f] rounded-md py-1.5 text-center font-black text-[#bcd3ff] outline-none focus:border-[#8ab4ff]"
                      />
                      <span className="text-center text-[10px] text-slate-400 uppercase tracking-wider truncate">{field.label}</span>
                      <input
                        type="number"
                        placeholder="0"
                        value={details?.[`p2_${field.label}`] ?? match?.details?.[`p2_${field.label}`] ?? ""}
                        onChange={(e) => setDetails((prev) => ({ ...prev, [`p2_${field.label}`]: e.target.value }))}
                        className="w-16 ml-auto bg-[#0f1726] border border-[#33455f] rounded-md py-1.5 text-center font-black text-[#bcd3ff] outline-none focus:border-[#8ab4ff]"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <button onClick={onClose} className="w-full pt-8 text-slate-400 font-black text-[10px] uppercase tracking-[0.3em] hover:text-slate-200 transition-colors underline underline-offset-8 decoration-white/20">
            VAZGEÇ
          </button>
        </div>
      </div>
    </div>
  );
}
