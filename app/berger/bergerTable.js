// app/berger/bergerTable.js
// FIDE / TAZOF standart Döner (Berger) eşleştirme tablosu (saf fonksiyon).
// İsviçre motorundan tamamen bağımsızdır.

/**
 * Verilen oyuncu listesi için tüm Berger turlarını veya belirli bir turu üretir.
 * @param {Array} players - bNo (veya kayıt) sırasına göre oyuncular
 * @returns {{ totalRounds: number, rounds: Array<Array<{ white: object|null, black: object|null }>> }}
 */
export const generateBergerSchedule = (players) => {
  const sorted = [...(players || [])].sort((a, b) => (a.bNo || 0) - (b.bNo || 0));
  const list = sorted.length % 2 === 1 ? [...sorted, null] : [...sorted]; // null = BYE
  const n = list.length;
  if (n < 2) return { totalRounds: 0, rounds: [] };

  const totalRounds = n - 1;
  const half = n / 2;
  const fixed = list[n - 1];
  const rotating = list.slice(0, n - 1); // n - 1 oyuncu
  const rounds = [];

  for (let r = 0; r < totalRounds; r++) {
    // FIDE Berger dönüşümü: her turda (half - 1) yerine standart 1 adım veya half kaydırma;
    // Berger'de 1. tur: [0..n-2], sonraki turda saat yönünde `half` adım kaydırma
    const offset = (r * half) % (n - 1);
    const seq = [];
    for (let i = 0; i < n - 1; i++) {
      seq.push(rotating[(offset + i) % (n - 1)]);
    }

    const pairs = [];
    // 1. masa: seq[0] ile sabit oyuncu (fixed)
    if (r % 2 === 0) {
      pairs.push({ white: seq[0], black: fixed });
    } else {
      pairs.push({ white: fixed, black: seq[0] });
    }

    // Diğer masalar: seq[k] ile seq[n - 1 - k]
    for (let k = 1; k < half; k++) {
      const pA = seq[k];
      const pB = seq[n - 1 - k];
      if (k % 2 === 1) {
        pairs.push({ white: pB, black: pA });
      } else {
        pairs.push({ white: pA, black: pB });
      }
    }

    rounds.push(pairs);
  }

  return { totalRounds, rounds };
};

/**
 * Belirli bir tur (1-tabanlı) için Berger eşleşmelerini ve varsa BYE oyuncusunu döndürür.
 */
export const getBergerRound = (players, round) => {
  const { totalRounds, rounds } = generateBergerSchedule(players);
  if (round < 1 || round > totalRounds) {
    return { ok: false, totalRounds, matches: [], bye: null };
  }
  const raw = rounds[round - 1];
  const matches = [];
  let bye = null;
  for (const pair of raw) {
    if (!pair.white || !pair.black) {
      bye = pair.white || pair.black;
    } else {
      matches.push(pair);
    }
  }
  return { ok: true, totalRounds, matches, bye };
};
