// app/swiss/withdrawActions.js
// Oyuncuyu turnuvadan çıkarma / geri alma (gelmeyen veya çekilen sporcu).
// Çıkarılan oyuncu eşleştirilmez (pairingEngine `withdrawn` alanına bakar); oynadığı turlar ve puanı korunur,
// sonraki turlar sıralamada "turda yok" sayılır (swiss/standings.js).
import { db } from "@/lib/firebase";
import { doc, updateDoc, deleteField } from "firebase/firestore";

// fromRound: oyuncunun oynamadığı İLK tur numarası (yalnızca ekranda gösterim içindir)
export const withdrawPlayer = (playerId, fromRound) =>
  updateDoc(doc(db, "players", playerId), { withdrawn: true, withdrawnRound: Number(fromRound) || null });

export const reinstatePlayer = (playerId) =>
  updateDoc(doc(db, "players", playerId), { withdrawn: false, withdrawnRound: deleteField() });
