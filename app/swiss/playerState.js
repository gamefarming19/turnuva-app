// app/swiss/playerState.js
// Saf (Firebase'siz) yardımcılar. Puan, renk geçmişi, bye, hükmen ve float bilgisi,
// sayaçlara güvenmek yerine tamamlanmış maçlardan yeniden hesaplanır. Böylece tur iptali,
// sonuç düzeltmesi veya eşzamanlı giriş sayaçları bozamaz.

export const isByeMatch = (m) => m?.isBye === true || m?.p2_id === "BYE";
export const isForfeitMatch = (m) => m?.forfeit === true;

export const emptyState = () => ({
  points: 0,
  win_count: 0,
    winsWithBye: 0, // FIDE C.07 WIN: bay galibiyet sayılır. TAZOF'ta kullanılmaz (win_count hükmen/bay hariç).
  whiteCount: 0,
  blackCount: 0,
  colorHistory: "",
  receivedBye: false,
  unplayedFullPoint: false,
  floats: {},
});

// Dönen Map: oyuncu id -> { points, win_count, whiteCount, blackCount, colorHistory, receivedBye, unplayedFullPoint, floats }
// colorHistory en yeni tur başta ve yalnızca OYNANMIŞ renkleri (W/B) içerir (C.04.2 madde 3.4).
// Hükmen maçlarda (forfeit: true) renk yazılmaz; hükmen galip unplayedFullPoint ve downfloat ("D") alır (C.04.1 md. 4, C.04.3 md. 1.4.3).
// floats: { tur: "D" | "U" }  (C.04.3 madde 1.4): farklı puanlı iki oyuncu oynadığında puanı yüksek olan
// aşağı (D), düşük olan yukarı (U) float alır; bye alan oyuncu da aşağı float alır (madde 1.4.3).
export const recomputePlayerState = (players, matches) => {
  const st = new Map(players.map((p) => [p.id, emptyState()]));
  const done = (matches || []).filter((m) => m.status === "completed");
  const rounds = [...new Set(done.map((m) => m.round || 0))].sort((a, b) => a - b);

  for (const r of rounds) {
    const before = new Map([...st].map(([id, s]) => [id, s.points]));
    for (const m of done.filter((x) => (x.round || 0) === r)) {
      const a = st.get(m.p1_id);
      if (isByeMatch(m)) {
        if (a) {
          a.points += 1;
          a.winsWithBye += 1;
          a.receivedBye = true;
          a.floats[r] = "D";
        }
        continue;
      }
      const b = st.get(m.p2_id);
      if (isForfeitMatch(m)) {
        if (m.result === "1-0" && a) {
          a.points += 1;
          a.unplayedFullPoint = true;
          a.floats[r] = "D";
        } else if (m.result === "0-1" && b) {
          b.points += 1;
          b.unplayedFullPoint = true;
          b.floats[r] = "D";
        }
        // "0-0" çift hükmen yenilgide iki tarafa da puan, renk ve galibiyet yazılmaz
        continue;
      }

      if (a) { a.whiteCount += 1; a.colorHistory = "W" + a.colorHistory; }
      if (b) { b.blackCount += 1; b.colorHistory = "B" + b.colorHistory; }
      if (m.result === "1-0" && a) { a.points += 1; a.win_count += 1; a.winsWithBye += 1; }
      else if (m.result === "0-1" && b) { b.points += 1; b.win_count += 1; b.winsWithBye += 1; }
      else if (m.result === "0.5-0.5") { if (a) a.points += 0.5; if (b) b.points += 0.5; }

      const sa = before.get(m.p1_id) ?? 0;
      const sb = before.get(m.p2_id) ?? 0;
      if (sa > sb) { if (a) a.floats[r] = "D"; if (b) b.floats[r] = "U"; }
      else if (sb > sa) { if (b) b.floats[r] = "D"; if (a) a.floats[r] = "U"; }
    }
  }
  return st;
};

// Turnuva Eşleştirme Numarası (TPN): güç (rating) sıralaması, eşitlikte kayıt numarası (bNo).
// C.04.2 madde 2.2-2.3.
export const buildTpnMap = (players) => {
  const sorted = [...players].sort(
    (a, b) => Number(b.rating || b.elo || 0) - Number(a.rating || a.elo || 0) || (a.bNo || 0) - (b.bNo || 0)
  );
  return new Map(sorted.map((p, i) => [p.id, i + 1]));
};
