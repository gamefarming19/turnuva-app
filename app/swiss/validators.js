// app/swiss/validators.js
import { calculateColorPreference } from './colorRules.js';

// Mutlak ölçütler [C1] ve [C3] (C.04.3 madde 2.1).
// topscorers: son turda puanı azami puanın %50'sinden fazla olanlar (madde 1.8).
export const isTopscorer = (player, round, maxRounds) =>
  round >= maxRounds && (player.points || 0) * 2 > (round - 1);

export const isValidPairing = (p1, p2, matchHistory, round, maxRounds) => {
  if (!p1 || !p2 || p1.id === p2.id) return false;

  const matchKey = [p1.id, p2.id].sort().join("-");
  if (matchHistory.has(matchKey)) return false; // [C1]

  if (!isTopscorer(p1, round, maxRounds) && !isTopscorer(p2, round, maxRounds)) {
    const pref1 = calculateColorPreference(p1, round);
    const pref2 = calculateColorPreference(p2, round);
    if (pref1.isAbsolute && pref2.isAbsolute && pref1.pref === pref2.pref) return false; // [C3]
  }
  return true;
};
