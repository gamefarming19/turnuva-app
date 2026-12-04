// app/lib/swiss/roundOnePairing.js

// initialColor: 1. sıradaki oyuncunun (Renk no. 1) rengi, "W" (varsayılan) veya "B"; diğer masalar buna göre dönüşümlü dağıtılır.
export const generateRoundOne = (players, method, tournamentId, initialColor = "W") => {
  const initial = initialColor === "B" ? "B" : "W";
  let pool = [...players];

  // 1. SEÇENEĞE GÖRE SIRALAMA
  if (method === 'dutch') {
    // Dutch: Rating -> bNo
    pool.sort((a, b) => (b.rating || 0) - (a.rating || 0) || a.bNo - b.bNo);
  } else if (method === 'alpha') {
    // Alfabetik: İsim A-Z
    pool.sort((a, b) => a.name.localeCompare(b.name, 'tr'));
  } else if (method === 'random') {
    // Random: Fisher-Yates ile yansız karışık kura
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
  }

  const batchData = { matches: [], bye: null };

  // 2. BYE KONTROLÜ (PDF Sayfa 20, 1.1)
  if (pool.length % 2 !== 0) {
    const byePlayer = pool.pop(); // En alttaki oyuncu tur atlar
    batchData.bye = byePlayer;
  }

  // 3. LİSTEYİ İKİYE BÖLME (S1 ve S2)
  const half = pool.length / 2;
  const s1 = pool.slice(0, half);
  const s2 = pool.slice(half);

  // 4. EŞLEŞTİRME VE RENK KURASI (PDF Sayfa 20, 1.2)
  // Örnek: 1-21 (WB), 22-2 (BW), 3-23 (WB)...
  for (let i = 0; i < s1.length; i++) {
    const tableNumber = i + 1;
    const isOddTable = tableNumber % 2 !== 0;

    // Başlangıç rengi Beyaz ise: tek numaralı masalarda S1 beyaz, çiftlerde S2 beyaz (masaları çaprazlar).
    // Başlangıç rengi Siyah ise tüm masalar tersine döner.
    const s1White = isOddTable === (initial === "W");
    const white = s1White ? s1[i] : s2[i];
    const black = s1White ? s2[i] : s1[i];

    batchData.matches.push({
      tournamentId,
      round: 1,
      tableNumber: tableNumber,
      status: "pending",
      initialColor: initial, // sonraki turlarda renk dağıtımı (C.04.3 madde 5.2.5) bu değeri okur
      p1: white.name, p1_id: white.id, p1_bNo: white.bNo, p1_colorHistory: "",
      p2: black.name, p2_id: black.id, p2_bNo: black.bNo, p2_colorHistory: ""
    });
  }

  return batchData;
};