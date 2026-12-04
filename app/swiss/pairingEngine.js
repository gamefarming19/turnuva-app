// app/swiss/pairingEngine.js
import { loadFideData } from './firestoreAdapter.js';
import { FideDutchEngine } from './backtracking.js';
import { FideByeManager } from './byeManager.js';
import { assignColor } from './colorRules.js';
import { generateRoundOne } from './roundOnePairing.js';
import { roundCountAdvice } from './roundAdvice.js';
import { buildTpnMap, isByeMatch } from './playerState.js';
import { db } from "@/lib/firebase";
import { collection, doc, writeBatch, serverTimestamp } from "firebase/firestore";
import Swal from "sweetalert2";

export const runProfessionalSwiss = async (selectedT) => {
  const report = [];
  const log = (msg) => report.push(msg);

  try {
    const { players: allPlayers, matches } = await loadFideData(selectedT.id);

    // Sonuçlanmamış maç varsa yeni tur kurulmaz
    const pendingMatches = matches.filter(m => m.status === 'pending');
    if (pendingMatches.length > 0) {
      return Swal.fire({
        title: "Eşleştirme Yapılamaz!",
        text: `Henüz sonuç girişi yapılmamış ${pendingMatches.length} maç var. Lütfen tüm maçları tamamlayın.`,
        icon: "warning",
        confirmButtonColor: "#4f46e5"
      });
    }

    const round = matches.length > 0 ? Math.max(...matches.map(m => m.round)) + 1 : 1;
    const maxRounds = Number(selectedT.maxRounds || 7);

    // C.04.1 madde 1: tur sayısı önceden bellidir
    if (round > maxRounds) {
      return Swal.fire({
        title: "Turnuva Tamamlandı",
        text: `Bu turnuva ${maxRounds} tur olarak ayarlı ve tüm turlar eşleştirildi.`,
        icon: "info",
        confirmButtonColor: "#4f46e5"
      });
    }

    // C.04.2 madde 3.2-3.3: çekilen veya bu turda oynamayacağı bilinen oyuncular eşleştirilmez
    const players = allPlayers.filter(p => !p.withdrawn && !p.absentRounds.includes(round));
    if (players.length < 2) {
      return Swal.fire("Eşleştirme Yapılamaz", "Eşleştirme için en az 2 aktif oyuncu gerekir.", "warning");
    }
    const tpn = buildTpnMap(allPlayers);

    log(`🚀 <b>${round}. TUR EŞLEŞTİRME PROTOKOLÜ</b> (${players.length} aktif oyuncu)`);

    // ---------- 1. TUR ----------
    if (round === 1) {
      // Tur sayısı oyuncu sayısına uygun mu? (Swiss'in amacı az turda sıralamayı netleştirmektir)
      const advice = roundCountAdvice(players.length, maxRounds);
      if (advice.level === "block") {
        return Swal.fire({
          title: "Tur Sayısı Uygulanamaz",
          html: `${players.length} oyuncuyla kimse aynı rakiple iki kez oynayamayacağı için en fazla <b>${advice.hardMax}</b> tur oynanabilir. Bu turnuva <b>${maxRounds}</b> tur olarak ayarlı.<br/><br/>Oyuncu ekleyin veya turnuvayı daha az turla yeniden oluşturun.`,
          icon: "error",
          confirmButtonColor: "#4f46e5"
        });
      }
      if (advice.level === "warn") {
        const ok = await Swal.fire({
          title: "Tur Sayısı Çok Yüksek",
          html: `${players.length} oyuncu için <b>${maxRounds}</b> tur fazla. Swiss sisteminin amacı az turda sıralamayı netleştirmek ve eşitliği bozmaktır; bu oyuncu sayısı için en fazla <b>${advice.suggestedMax}</b> tur önerilir. Son turlarda eşleştirme imkânsızlaşabilir.`,
          icon: "warning",
          showCancelButton: true,
          confirmButtonText: "Yine de devam et (Baş Hakem onayı)",
          cancelButtonText: "Vazgeç",
          confirmButtonColor: "#4f46e5"
        });
        if (!ok.isConfirmed) return;
      }
      const { value: method } = await Swal.fire({
        title: '1. Tur Kura Yöntemi',
        input: 'select',
        inputOptions: { 'dutch': 'Dutch (rating sırası, FIDE)', 'alpha': 'Alfabetik', 'random': 'Random' },
        showCancelButton: true
      });
      if (!method) return;

      // Renk no. 1: 1. sıradaki oyuncunun (B.NO 1) ilk tur rengi; Rastgele ise kura şimdi çekilir
      const { value: colourChoice } = await Swal.fire({
        title: 'Renk no. 1',
        html: '1. sıradaki oyuncu (B.NO 1) birinci turda hangi renkle oynasın? Diğer masalar buna göre dönüşümlü dağıtılır.',
        input: 'radio',
        inputOptions: { random: 'Rastgele', W: 'Beyaz', B: 'Siyah' },
        inputValue: 'random',
        showCancelButton: true,
        confirmButtonText: 'Devam',
        cancelButtonText: 'Vazgeç',
        confirmButtonColor: '#4f46e5'
      });
      if (!colourChoice) return;
      const initialColor = colourChoice === 'random' ? (Math.random() < 0.5 ? 'W' : 'B') : colourChoice;

      const batch = writeBatch(db);
      const r1 = generateRoundOne(players, method, selectedT.id, initialColor);
      if (r1.bye) {
        log(`💤 BYE: ${r1.bye.name} (B.No: ${r1.bye.bNo})`);
        FideByeManager.createByeMatch(batch, selectedT.id, 1, r1.bye);
      }
      r1.matches.forEach(m => batch.set(doc(collection(db, "matches")), { ...m, createdAt: serverTimestamp() }));
      await batch.commit();
      return Swal.fire("Başarılı", `1. Tur Hazır. Renk no. 1: ${initialColor === 'W' ? 'Beyaz' : 'Siyah'}${colourChoice === 'random' ? ' (rastgele kura sonucu)' : ''}.`, "success");
    }

    // ---------- 2. TURDAN İTİBAREN: FIDE Dutch ----------
    const matchHistory = new Set(
      matches.filter(m => !isByeMatch(m)).map(m => [m.p1_id, m.p2_id].sort().join("-"))
    );

    // Renk no. 1 (1. turda seçilen başlangıç rengi); eski turnuvalarda kayıt yoksa Beyaz
    const initialColor = matches.find(m => m.round === 1 && m.initialColor)?.initialColor === 'B' ? 'B' : 'W';

    let engine = new FideDutchEngine(matchHistory, round, maxRounds, { tpn, initialColor });
    let res = engine.pairRound(players);

    if (!res.ok) {
      // C.04.3 madde 1.9.3: tamamlanamazsa karar Baş Hakem'indir. Tekrar eşleşme asla gevşetilmez;
      // yalnızca (açık onayla) mutlak renk ölçütü [C3] gevşetilebilir.
      const ask = await Swal.fire({
        title: "Kurallara Uygun Eşleştirme Bulunamadı",
        html: `<div style="text-align:left;font-size:13px">${res.reason}<br><br>
               Karar Baş Hakem'indir (C.04.3 madde 1.9.3). Bu tur için <b>mutlak renk kuralını [C3]</b>
               gevşeterek yeniden denemek ister misiniz? (Tekrar eşleşme hiçbir durumda yapılmaz.)</div>`,
        icon: "warning",
        showCancelButton: true,
        confirmButtonText: "Renk kuralını gevşet ve dene",
        cancelButtonText: "Vazgeç",
        confirmButtonColor: "#4f46e5"
      });
      if (!ask.isConfirmed) return;

      engine = new FideDutchEngine(matchHistory, round, maxRounds, { tpn, initialColor, relaxColour: true });
      res = engine.pairRound(players);
      if (!res.ok) {
        return Swal.fire({
          title: "Eşleştirme Yapılamadı",
          html: `<div style="text-align:left;font-size:13px">${res.reason}<br><br>
                 Tekrar eşleşme olmadan bu tur kurulamıyor. Oyuncu durumlarını (çekilen/gelmeyen) kontrol edin
                 veya Baş Hakem olarak eşleştirmeyi elle belirleyin.</div>`,
          icon: "error"
        });
      }
      log(`⚖️ <b>Baş Hakem kararı:</b> mutlak renk kuralı [C3] bu tur için gevşetildi.`);
    }

    engine.logs.forEach(l => log(l));

    const batch = writeBatch(db);
    if (res.bye) {
      log(`💤 <b>BYE (PAB):</b> ${res.bye.name} (B.No: ${res.bye.bNo}, ${res.bye.points} puan)`);
      FideByeManager.createByeMatch(batch, selectedT.id, round, res.bye);
    }

    const boards = engine.sortBoards(res.pairs);
    boards.forEach((pair, i) => {
      const colors = assignColor(pair.p1, pair.p2, round, { tpn, initialColor });
      const white = colors === "WB" ? pair.p1 : pair.p2;
      const black = colors === "WB" ? pair.p2 : pair.p1;
      batch.set(doc(collection(db, "matches")), {
        tournamentId: selectedT.id, round, tableNumber: i + 1, status: "pending",
        p1: white.name, p1_id: white.id, p1_bNo: white.bNo, p1_colorHistory: white.colorHistory,
        p2: black.name, p2_id: black.id, p2_bNo: black.bNo, p2_colorHistory: black.colorHistory,
        createdAt: serverTimestamp()
      });
    });

    await batch.commit();

    await Swal.fire({
      title: 'Eşleştirme Analiz Raporu',
      html: `<div style="text-align:left; font-family: 'Segoe UI', sans-serif; font-size:10px; background:#111827; color:#f3f4f6; padding:20px; border-radius:15px; max-height:400px; overflow-y:auto; line-height:1.6; border: 1px solid #374151;">
              ${report.join('<br>')}
             </div>`,
      confirmButtonText: 'Protokolü Onayla',
      confirmButtonColor: '#4f46e5',
      width: '600px'
    });

  } catch (e) {
    Swal.fire("Hata", e.message, "error");
  }
};
