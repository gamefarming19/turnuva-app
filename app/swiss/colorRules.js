// app/swiss/colorRules.js
// FIDE C.04.3 madde 1.6-1.7 (renk tercihi) ve madde 5 (renk dağıtımı).

// Yalnızca oynanmış renkler sayılır (bye "N" yazılmaz; yine de eski verideki N'ler yok sayılır).
export const playedColours = (history) => String(history || "").replace(/[^WB]/g, "");

const countOf = (hist, ch) => hist.split("").filter((c) => c === ch).length;

// strength: 3 mutlak, 2 kuvvetli, 1 hafif, 0 tercih yok (madde 1.7.4)
export const calculateColorPreference = (player) => {
  const hist = playedColours(player.colorHistory);
  if (hist.length === 0) return { pref: null, weight: 0, strength: 0, isAbsolute: false, diff: 0 };

  const w = Number.isFinite(Number(player.whiteCount)) ? Number(player.whiteCount) : countOf(hist, "W");
  const b = Number.isFinite(Number(player.blackCount)) ? Number(player.blackCount) : countOf(hist, "B");
  const diff = w - b;
  const last2 = hist.substring(0, 2);

  if (last2 === "WW" || diff >= 2) return { pref: "B", weight: 1000, strength: 3, isAbsolute: true, diff };
  if (last2 === "BB" || diff <= -2) return { pref: "W", weight: 1000, strength: 3, isAbsolute: true, diff };
  if (diff !== 0) return { pref: diff > 0 ? "B" : "W", weight: 100, strength: 2, isAbsolute: false, diff };
  return { pref: hist[0] === "W" ? "B" : "W", weight: 10, strength: 1, isAbsolute: false, diff };
};

const rankOf = (p, ctx) => (ctx.tpn && ctx.tpn.has(p.id) ? ctx.tpn.get(p.id) : Number(p.bNo || 0));

// Daha üst sıradaki oyuncu: önce puan, sonra TPN (madde 1.2)
const higherRanked = (a, b, ctx) => {
  if ((a.points || 0) !== (b.points || 0)) return (a.points || 0) > (b.points || 0) ? a : b;
  return rankOf(a, ctx) <= rankOf(b, ctx) ? a : b;
};

// Dönüş: "WB" => p1 Beyaz, p2 Siyah; "BW" => p1 Siyah, p2 Beyaz
// ctx: { tpn: Map(id -> TPN), initialColor: "W" | "B" }
export const assignColor = (p1, p2, round, ctx = {}) => {
  const a = calculateColorPreference(p1, round);
  const b = calculateColorPreference(p2, round);
  const initial = ctx.initialColor === "B" ? "B" : "W";
  const give = (p, c) => (p === p1 ? (c === "W" ? "WB" : "BW") : (c === "W" ? "BW" : "WB"));

  // 5.2.1 Her iki tercihi de ver
  if (a.pref && b.pref && a.pref !== b.pref) return give(p1, a.pref);
  if (a.pref && !b.pref) return give(p1, a.pref);
  if (!a.pref && b.pref) return give(p2, b.pref);

  // 5.2.2 Daha güçlü tercihi ver; ikisi de mutlaksa renk farkı daha geniş olana
  if (a.pref && b.pref) {
    if (a.strength !== b.strength) return a.strength > b.strength ? give(p1, a.pref) : give(p2, b.pref);
    if (a.isAbsolute && Math.abs(a.diff) !== Math.abs(b.diff)) {
      return Math.abs(a.diff) > Math.abs(b.diff) ? give(p1, a.pref) : give(p2, b.pref);
    }
  }

  // 5.2.3 Biri Beyaz diğeri Siyah oynadığı en son tura göre renkleri değiştir
  const ha = playedColours(p1.colorHistory);
  const hb = playedColours(p2.colorHistory);
  for (let i = 0; i < Math.min(ha.length, hb.length); i++) {
    if (ha[i] !== hb[i]) return give(p1, ha[i] === "W" ? "B" : "W");
  }

  // 5.2.4 Daha üst sıradaki oyuncunun tercihi
  const hi = higherRanked(p1, p2, ctx);
  const hiPref = hi === p1 ? a : b;
  if (hiPref.pref) return give(hi, hiPref.pref);

  // 5.2.5 Üst sıradaki TPN tekse başlangıç rengi, çiftse tersi
  const odd = rankOf(hi, ctx) % 2 === 1;
  return give(hi, odd ? initial : initial === "W" ? "B" : "W");
};
