// app/berger/bergerEngine.js
import { db } from "@/lib/firebase";
import { collection, doc, getDocs, query, where, writeBatch, serverTimestamp } from "firebase/firestore";
import Swal from "sweetalert2";
import { getBergerRound } from "./bergerTable.js";

/**
 * Döner (Berger) sistemi için sıradaki tur eşleştirmesini kurar ve Firestore'a yazar.
 * İsviçre motorundan tamamen bağımsızdır.
 */
export const runBergerPairing = async (selectedT) => {
  try {
    const pSnap = await getDocs(query(collection(db, "players"), where("tournamentId", "==", selectedT.id)));
    const players = pSnap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => (a.bNo || 0) - (b.bNo || 0));

    if (players.length < 2) {
      return Swal.fire({
        title: "Yetersiz Sporcu",
        text: "Döner sistem eşleştirmesi için en az 2 sporcu gereklidir.",
        icon: "warning",
        confirmButtonColor: "#4f46e5",
      });
    }

    const mSnap = await getDocs(query(collection(db, "matches"), where("tournamentId", "==", selectedT.id)));
    const matches = mSnap.docs.map((d) => ({ id: d.id, ...d.data() }));

    const pendingMatches = matches.filter((m) => m.status === "pending");
    if (pendingMatches.length > 0) {
      return Swal.fire({
        title: "Eşleştirme Yapılamaz!",
        text: `Henüz sonuç girişi yapılmamış ${pendingMatches.length} maç var. Lütfen tüm maçları tamamlayın.`,
        icon: "warning",
        confirmButtonColor: "#4f46e5",
      });
    }

    const round = matches.length > 0 ? Math.max(...matches.map((m) => m.round || 0)) + 1 : 1;
    const { ok, totalRounds, matches: pairs, bye } = getBergerRound(players, round);

    if (!ok) {
      return Swal.fire({
        title: "Turnuva Tamamlandı",
        text: `Döner (Berger) sistemde toplam ${totalRounds} tur vardır ve tüm turlar eşleştirildi.`,
        icon: "info",
        confirmButtonColor: "#4f46e5",
      });
    }

    const batch = writeBatch(db);
    pairs.forEach((pair, idx) => {
      const { white, black } = pair;
      const ref = doc(collection(db, "matches"));
      batch.set(ref, {
        tournamentId: selectedT.id,
        round,
        tableNumber: idx + 1,
        status: "pending",
        p1: white.name,
        p1_id: white.id,
        p1_bNo: white.bNo || 0,
        p2: black.name,
        p2_id: black.id,
        p2_bNo: black.bNo || 0,
        createdAt: serverTimestamp(),
      });
    });

    if (bye) {
      const byeRef = doc(collection(db, "matches"));
      batch.set(byeRef, {
        tournamentId: selectedT.id,
        round,
        tableNumber: pairs.length + 1,
        status: "completed",
        result: "1-0",
        isBye: true,
        p1: bye.name,
        p1_id: bye.id,
        p1_bNo: bye.bNo || 0,
        p2: "BAY",
        p2_id: "BYE",
        p2_bNo: 0,
        createdAt: serverTimestamp(),
      });
    }

    await batch.commit();

    return Swal.fire({
      title: `${round}. Tur Eşleştirildi (Berger)`,
      text: `${pairs.length} masa${bye ? ` + 1 BAY (${bye.name})` : ""} oluşturuldu. (${round}/${totalRounds} tur)`,
      icon: "success",
      timer: 1800,
      showConfirmButton: false,
    });
  } catch (err) {
    console.error("Berger eşleştirme hatası:", err);
    return Swal.fire({
      title: "Hata",
      text: err?.message || "Berger eşleştirmesi sırasında bir hata oluştu.",
      icon: "error",
      confirmButtonColor: "#4f46e5",
    });
  }
};
