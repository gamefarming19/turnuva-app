// app/swiss/byeManager.js
import { doc, collection, increment, serverTimestamp } from "firebase/firestore";
import { db } from "@/lib/firebase";

export class FideByeManager {
  // Eski API (artık bye adayını motor seçer: C2/C4/C5). Boş havuzda null döner.
  static selectByePlayer(playerPool) {
    const candidates = [...playerPool].reverse();
    return candidates.find(p => !p.receivedBye) || null;
  }

  // PAB: rakip yok, renk yok, galibiyet puanı (C.04.1 madde 3). Maç doğrudan TAMAMLANMIŞ
  // olarak yazılır ve puan aynı batch içinde işlenir; elle sonuç girişi gerekmez.
  // win_count: C.07 madde 7.1 (WIN) bye'ı galibiyet sayar.
  static createByeMatch(batch, tournamentId, round, byePlayer) {
    const matchRef = doc(collection(db, "matches"));
    batch.set(matchRef, {
      tournamentId,
      round,
      tableNumber: 999,
      p1: byePlayer.name,
      p1_id: byePlayer.id,
      p1_bNo: byePlayer.bNo,
      p1_colorHistory: byePlayer.colorHistory || "",
      p2: "BYE",
      p2_id: "BYE",
      result: "1-0",
      status: "completed",
      isBye: true,
      details: { refereeName: "SİSTEM (PAB)" },
      createdAt: serverTimestamp()
    });
    batch.update(doc(db, "players", byePlayer.id), {
      receivedBye: true,
      points: increment(1),
      win_count: increment(1)
    });
  }
}
