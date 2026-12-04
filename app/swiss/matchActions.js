// app/swiss/matchActions.js
import { db } from "@/lib/firebase";
import { doc, runTransaction, increment } from "firebase/firestore";

// Sonuç girişi tek bir işlem (transaction) içinde yapılır: "ilk giriş mi / düzeltme mi" kararı
// istemcideki eski nesneye değil, veritabanındaki güncel maça göre verilir; böylece iki kişi aynı
// anda girse de puan iki kez işlenmez. Eşleştirme motoru puanı zaten maçlardan yeniden hesapladığı
// için buradaki sayaçlar yalnızca ekranda gösterim içindir.
//
// Hükmen (forfeit: true): sonuç "1-0" (1. oyuncu hükmen galip), "0-1" (2. oyuncu hükmen galip) ya da
// "0-0" (ikisi de gelmedi, çift hükmen yenilgi) olur. Oynanmamış oyundur (C.04.2 md. 3.4): renk sayacı
// ve renk geçmişi yazılmaz; galip 1 puan alır ama galibiyet sayısına (win_count) yazılmaz (TAZOF).
// Normal ile hükmen arasında düzeltme yapılabilir; eski sonucun etkisi tam geri alınır.
const NORMAL_SCORES = ["1-0", "0-1", "0.5-0.5"];
const FORFEIT_SCORES = ["1-0", "0-1", "0-0"];

export const submitMatchResult = async ({ match, score, forfeit = false, refereeName, refereeId, details = {} }) => {
  if (!(forfeit ? FORFEIT_SCORES : NORMAL_SCORES).includes(score)) throw new Error("Geçersiz sonuç.");
  const matchRef = doc(db, "matches", match.id);

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(matchRef);
    if (!snap.exists()) throw new Error("Maç bulunamadı (silinmiş olabilir).");
    const cur = snap.data();

    const isByeMatch = cur.isBye === true || cur.p2_id === "BYE";
    if (isByeMatch && forfeit) throw new Error("Bay maçına hükmen girilemez.");
    const isUpdating = cur.status === 'completed';
    const oldResult = isUpdating ? cur.result : null;
    const oldForfeit = isUpdating && cur.forfeit === true;

    const p1Ref = doc(db, "players", cur.p1_id);
    const p2Ref = !isByeMatch ? doc(db, "players", cur.p2_id) : null;

    // 1. Maç belgesi
    tx.update(matchRef, {
      result: score,
      forfeit: forfeit === true,
      status: "completed",
      refereeId: refereeId,
      details: {
        ...details,
        refereeName: refereeName,
        finishTime: new Date().toLocaleTimeString('tr-TR')
      }
    });

    // 2. Renk sayaçları. Bye'ın ve hükmenin rengi yoktur (C.04.2 madde 3.4).
    if (isByeMatch) {
      if (!isUpdating) tx.update(p1Ref, { receivedBye: true });
    } else {
      const hadColour = isUpdating && !oldForfeit;     // önceki durumda renk yazılmış mıydı
      const wantColour = !forfeit;                     // yeni durumda yazılmalı mı
      if (!hadColour && wantColour) {
        tx.update(p1Ref, { whiteCount: increment(1), colorHistory: "W" + (cur.p1_colorHistory || "") });
        tx.update(p2Ref, { blackCount: increment(1), colorHistory: "B" + (cur.p2_colorHistory || "") });
      } else if (hadColour && !wantColour) {
        tx.update(p1Ref, { whiteCount: increment(-1), colorHistory: cur.p1_colorHistory || "" });
        tx.update(p2Ref, { blackCount: increment(-1), colorHistory: cur.p2_colorHistory || "" });
      }
    }

    // 3. Düzeltmede eski puanı geri al (hükmen galibiyet win_count'a yazılmamıştı)
    if (isUpdating) {
      const oldWin = oldForfeit ? {} : { win_count: increment(-1) };
      if (oldResult === "1-0") {
        tx.update(p1Ref, { points: increment(-1), ...oldWin });
      } else if (oldResult === "0-1" && p2Ref) {
        tx.update(p2Ref, { points: increment(-1), ...oldWin });
      } else if (oldResult === "0.5-0.5") {
        tx.update(p1Ref, { points: increment(-0.5) });
        if (p2Ref) tx.update(p2Ref, { points: increment(-0.5) });
      }
    }

    // 4. Yeni sonucu işle
    const newWin = forfeit ? {} : { win_count: increment(1) };
    if (score === "1-0") {
      tx.update(p1Ref, { points: increment(1), ...newWin });
    } else if (score === "0-1" && p2Ref) {
      tx.update(p2Ref, { points: increment(1), ...newWin });
    } else if (score === "0.5-0.5" && p2Ref) {
      tx.update(p1Ref, { points: increment(0.5) });
      tx.update(p2Ref, { points: increment(0.5) });
    }
  });

  return true;
};
