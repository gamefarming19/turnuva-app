// app/swiss/matchActions.js
import { db } from "@/lib/firebase";
import { doc, runTransaction, increment } from "firebase/firestore";

// Sonuç girişi tek bir işlem (transaction) içinde yapılır: "ilk giriş mi / düzeltme mi" kararı
// istemcideki eski nesneye değil, veritabanındaki güncel maça göre verilir; böylece iki kişi aynı
// anda girse de puan iki kez işlenmez. Eşleştirme motoru puanı zaten maçlardan yeniden hesapladığı
// için buradaki sayaçlar yalnızca ekranda gösterim içindir.
export const submitMatchResult = async ({ match, score, refereeName, refereeId, details = {} }) => {
  const matchRef = doc(db, "matches", match.id);

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(matchRef);
    if (!snap.exists()) throw new Error("Maç bulunamadı (silinmiş olabilir).");
    const cur = snap.data();

    const isByeMatch = cur.isBye === true || cur.p2_id === "BYE";
    const isUpdating = cur.status === 'completed';
    const oldResult = isUpdating ? cur.result : null;

    const p1Ref = doc(db, "players", cur.p1_id);
    const p2Ref = !isByeMatch ? doc(db, "players", cur.p2_id) : null;

    // 1. Maç belgesi
    tx.update(matchRef, {
      result: score,
      status: "completed",
      refereeId: refereeId,
      details: {
        ...details,
        refereeName: refereeName,
        finishTime: new Date().toLocaleTimeString('tr-TR')
      }
    });

    // 2. Renk sayaçları: yalnızca ilk girişte. Bye'ın rengi yoktur (C.04.2 madde 3.4).
    if (!isUpdating) {
      if (isByeMatch) {
        tx.update(p1Ref, { receivedBye: true });
      } else {
        tx.update(p1Ref, { whiteCount: increment(1), colorHistory: "W" + (cur.p1_colorHistory || "") });
        tx.update(p2Ref, { blackCount: increment(1), colorHistory: "B" + (cur.p2_colorHistory || "") });
      }
    }

    // 3. Düzeltmede eski puanı geri al
    if (isUpdating) {
      if (oldResult === "1-0") {
        tx.update(p1Ref, { points: increment(-1), win_count: increment(-1) });
      } else if (oldResult === "0-1" && p2Ref) {
        tx.update(p2Ref, { points: increment(-1), win_count: increment(-1) });
      } else if (oldResult === "0.5-0.5") {
        tx.update(p1Ref, { points: increment(-0.5) });
        if (p2Ref) tx.update(p2Ref, { points: increment(-0.5) });
      }
    }

    // 4. Yeni sonucu işle
    if (score === "1-0") {
      tx.update(p1Ref, { points: increment(1), win_count: increment(1) });
    } else if (score === "0-1" && p2Ref) {
      tx.update(p2Ref, { points: increment(1), win_count: increment(1) });
    } else if (score === "0.5-0.5" && p2Ref) {
      tx.update(p1Ref, { points: increment(0.5) });
      tx.update(p2Ref, { points: increment(0.5) });
    }
  });

  return true;
};
