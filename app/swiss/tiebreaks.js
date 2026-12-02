// app/swiss/tiebreaks.js
// Eski API korunur; hesap tek kaynaktan (standings.js) yapılır.
import { computeStandings } from './standings.js';

export { computeStandings };

const rowOf = (playerId, matches, players) =>
  computeStandings(players, matches).find((r) => r.id === playerId);

export const calculateBuchholz = (playerId, matches, players) => rowOf(playerId, matches, players)?.bh ?? 0;
export const calculateSonneborn = (playerId, matches, players) => rowOf(playerId, matches, players)?.sb ?? 0;

export const updateAllTiebreaks = async (players, matches) =>
  computeStandings(players, matches).map((r) => ({ ...r, buchholz: r.bh, sonneborn: r.sb }));
