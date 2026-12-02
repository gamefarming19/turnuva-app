// app/swiss/standings.js
// Yönetici, izleyici ve dışa aktarma için TEK sıralama/averaj hesabı (saf fonksiyon).
// Puanlar sayaçlardan değil tamamlanmış maçlardan hesaplanır.
//
// FIDE C.07 (1 Mart 2026) madde 16:
//  - Rakibin oynanmamış turları (PAB) ödenen puanla değerlendirilir: rakibin puanı olduğu gibi kalır (16.3.1).
//  - Kişinin kendi bye turu, kendi puanına eşit puanlı bir kukla (dummy) rakibe karşı oynanmış gibi sayılır;
//    kukla puanı, tur sayısı x 0,5'i aşamaz (16.4, 16.4.2). Sonuç: galibiyet.
//  - WIN (madde 7.1): bye dahil, galibiyet puanı alınan tur sayısı.
import { recomputePlayerState, isByeMatch } from './playerState.js';

const sum = (arr) => arr.reduce((a, b) => a + b, 0);

export const computeStandings = (players, matches, options = {}) => {
  const done = (matches || []).filter((m) => m.status === 'completed');
  const maxRounds = Number(options.maxRounds) || Math.max(0, ...done.map((m) => m.round || 0));
  const dummyCap = 0.5 * maxRounds;
  const state = recomputePlayerState(players, done);
  const scoreOf = (id) => state.get(id)?.points ?? 0;

  const rows = players.map((player) => {
    const st = state.get(player.id);
    const own = st.points;
    const contribs = [];
    for (const m of done) {
      if (m.p1_id !== player.id && m.p2_id !== player.id) continue;
      if (isByeMatch(m)) {
        const dummy = Math.min(own, dummyCap);
        contribs.push({ opp: null, bh: dummy, sb: dummy });
        continue;
      }
      const oppId = m.p1_id === player.id ? m.p2_id : m.p1_id;
      let mine = 0;
      if (m.result === '0.5-0.5') mine = 0.5;
      else if (m.result === '1-0') mine = m.p1_id === player.id ? 1 : 0;
      else if (m.result === '0-1') mine = m.p2_id === player.id ? 1 : 0;
      const o = scoreOf(oppId);
      contribs.push({ opp: oppId, bh: o, sb: o * mine });
    }
    const bh = sum(contribs.map((c) => c.bh));
    const bh_c1 = contribs.length > 1 ? bh - Math.min(...contribs.map((c) => c.bh)) : bh;
    const sb = sum(contribs.map((c) => c.sb));
    return {
      ...player,
      points: own,
      winCount: st.win_count,
      win_count: st.win_count,
      whiteCount: st.whiteCount,
      blackCount: st.blackCount,
      colorHistory: st.colorHistory,
      receivedBye: st.receivedBye,
      bh, bh_c1, sb, contribs,
    };
  });

  const byId = new Map(rows.map((r) => [r.id, r]));
  rows.forEach((r) => {
    r.bh_sum = sum(r.contribs.map((c) => (c.opp ? (byId.get(c.opp)?.bh || 0) : 0)));
  });

  rows.sort((a, b) =>
    b.points - a.points || b.bh_c1 - a.bh_c1 || b.sb - a.sb || b.bh_sum - a.bh_sum ||
    b.winCount - a.winCount || (a.bNo || 0) - (b.bNo || 0));

  return rows.map(({ contribs, ...r }) => ({ ...r, currentPoints: r.points, wins: r.winCount }));
};
