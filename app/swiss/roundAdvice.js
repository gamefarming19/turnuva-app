// app/swiss/roundAdvice.js
// Tur sayısı ile oyuncu sayısının uyumu. Saf (Firebase'siz) olduğu için doğrudan test edilebilir.
//  - minRounds: ceil(log2 n), yenilmemiş tek oyuncu kalabilmesi için gereken en az tur
//  - uyarı: tur sayısı minRounds + 2'yi aşarsa (Swiss'in amacı az turda sıralamayı netleştirmektir)
//  - engel: tur sayısı n - 1'i aşarsa (kimse aynı rakiple iki kez oynayamaz, bu kadar tur oynanamaz)
export const roundCountAdvice = (playerCount, maxRounds) => {
  const n = Math.floor(Number(playerCount));
  const rounds = Number(maxRounds);
  if (!Number.isFinite(n) || n < 2 || !Number.isFinite(rounds)) return { level: "ok" };
  const minRounds = Math.ceil(Math.log2(n));
  const hardMax = n - 1;
  const suggestedMax = Math.min(minRounds + 2, hardMax);
  if (rounds > hardMax) return { level: "block", minRounds, hardMax, suggestedMax };
  if (rounds > minRounds + 2) return { level: "warn", minRounds, hardMax, suggestedMax };
  return { level: "ok", minRounds, hardMax, suggestedMax };
};
