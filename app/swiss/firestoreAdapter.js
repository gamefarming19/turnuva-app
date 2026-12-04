import { collection, getDocs, query, where } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { recomputePlayerState, isByeMatch, isForfeitMatch } from "./playerState.js";

export const loadFideData = async (tournamentId) => {
  const [pSnap, mSnap] = await Promise.all([
    getDocs(query(collection(db, "players"), where("tournamentId", "==", tournamentId))),
    getDocs(query(collection(db, "matches"), where("tournamentId", "==", tournamentId)))
  ]);

  const matches = mSnap.docs.map(d => ({ id: d.id, ...d.data() }));
  const raw = pSnap.docs.map(d => ({ id: d.id, ...d.data() }));

  // Puan, renk geçmişi ve bye bilgisi sayaçlardan değil tamamlanmış maçlardan yeniden hesaplanır
  // (tur iptali, sonuç düzeltmesi ve eşzamanlı girişle bozulmaz).
  const state = recomputePlayerState(raw, matches);

  const players = raw.map(data => {
    const st = state.get(data.id);
    return {
      id: data.id,
      name: data.name,
      rating: Number(data.rating || data.elo || 0),
      points: st.points,
      bNo: Number(data.bNo || 999),
      whiteCount: st.whiteCount,
      blackCount: st.blackCount,
      colorHistory: st.colorHistory,
      receivedBye: st.receivedBye,
      unplayedFullPoint: st.unplayedFullPoint,
      floats: st.floats,
      // C.04.2 madde 3.2-3.3: çekilen veya o turda oynamayacağı bilinen oyuncu eşleştirilmez
      withdrawn: Boolean(data.withdrawn),
      withdrawnRound: data.withdrawnRound ? Number(data.withdrawnRound) : null,
      absentRounds: Array.isArray(data.absentRounds) ? data.absentRounds.map(Number) : [],
      // C.04.2 madde 3.5: oynanmamış (hükmen) maçtaki iki oyuncu ileride tekrar eşleşebilir
      opponents: matches
        .filter(m => (m.p1_id === data.id || m.p2_id === data.id) && !isByeMatch(m) && !isForfeitMatch(m) && m.status === 'completed')
        .map(m => m.p1_id === data.id ? m.p2_id : m.p1_id)
    };
  });

  return { players, matches };
};
