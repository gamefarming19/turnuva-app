// app/swiss/standings.js
// Yönetici, izleyici ve dışa aktarma için TEK sıralama/averaj hesabı (saf fonksiyon).
// Puanlar sayaçlardan değil tamamlanmış maçlardan hesaplanır.
//
// Kural seti:
//   - options.rules = 'tazof' (varsayılan) | 'fide'
//   - options.system = 'swiss' (varsayılan) | 'berger' (Döner sistem, <10 sporcu)
//
// TAZOF İsviçre (md. 3.4.1; Swiss-Manager "counted as a game against a virtual opponent", kendi puanlarını ekle: Hayır):
//   1 Buchholz-1 (alttan) · 2 Sonneborn-Berger · 3 Buchholz Buchholzu · 4 aralarındaki maç (DE) ·
//   5 galibiyet sayısı (hükmen hariç; bay galibiyet sayılır) · 6 kura (needsDraw işaretlenir; ekranda isim sırası fallback)
//
// TAZOF Döner / Berger (md. 3.4.2; <10 sporcu, Buchholz kullanılmaz):
//   1 aralarındaki maç (DE) · 2 Sonneborn-Berger · 3 galibiyet sayısı (hükmen ve bay hariç) · 4 kura

import { recomputePlayerState, isByeMatch, isForfeitMatch } from './playerState.js';

export { isForfeitMatch };
const sum = (arr) => arr.reduce((a, b) => a + b, 0);
const nameCmp = (a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'tr') || (a.bNo || 0) - (b.bNo || 0);

const computeStandingsFide = (players, matches, options = {}) => {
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
      else if (m.result === '0-0') mine = 0;
      const o = scoreOf(oppId);
      contribs.push({ opp: oppId, bh: o, sb: o * mine });
    }
    const bh = sum(contribs.map((c) => c.bh));
    const bh_c1 = contribs.length > 1 ? bh - Math.min(...contribs.map((c) => c.bh)) : bh;
    const sb = sum(contribs.map((c) => c.sb));
    return {
      ...player,
      points: own,
      winCount: st.winsWithBye ?? st.win_count,
      win_count: st.winsWithBye ?? st.win_count,
      whiteCount: st.whiteCount,
      blackCount: st.blackCount,
      colorHistory: st.colorHistory,
      receivedBye: st.receivedBye,
      bh, bh_c1, sb, contribs, de: null, needsDraw: false,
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

// Eşit puan/averaj grubunda Aralarındaki Maç (DE [11]):
// Yalnızca gruptaki TÜM oyuncular birbirleriyle oynanmış maça sahipse uygulanır.
const applyDirectEncounterAndWin = (grp, rec) => {
  if (grp.length <= 1) {
    grp.forEach((r) => { r.de = null; r.needsDraw = false; });
    return grp;
  }
  const ids = new Set(grp.map((r) => r.id));
  const neededOpps = grp.length - 1;
  const stats = new Map();
  let allMet = true;

  for (const r of grp) {
    const metOpps = new Set();
    let score = 0;
    for (const c of Object.values(rec.get(r.id) || {})) {
      if (c.kind === 'played' && ids.has(c.opp) && c.opp !== r.id) {
        metOpps.add(c.opp);
        score += c.mine;
      }
    }
    if (metOpps.size < neededOpps) allMet = false;
    stats.set(r.id, score);
  }

  grp.forEach((r) => {
    r.de = allMet ? stats.get(r.id) : null;
  });

  grp.sort((a, b) => {
    if (allMet && b.de !== a.de) return b.de - a.de;
    if (b.winCount !== a.winCount) return b.winCount - a.winCount;
    return nameCmp(a, b);
  });

  // Tüm kriterlerde (DE + Galibiyet dahil) hâlâ eşit olanlara Kura (needsDraw) işareti koy
  for (let i = 0; i < grp.length;) {
    let j = i + 1;
    while (
      j < grp.length &&
      (allMet ? grp[j].de === grp[i].de : true) &&
      grp[j].winCount === grp[i].winCount
    ) j++;
    const tied = j - i > 1;
    for (let k = i; k < j; k++) grp[k].needsDraw = tied;
    i = j;
  }
  return grp;
};

const computeStandingsTazof = (players, matches, options = {}) => {
  const isBerger = options.system === 'berger';
  const all = matches || [];
  const done = all.filter((m) => m.status === 'completed');
  const R = Math.max(0, ...done.map((m) => m.round || 0));
  const state = recomputePlayerState(players, done);

  // rec[id][tur] = { kind, opp, mine }   kind: played | bye | forfeitWin | forfeitLoss | pending   (kaydı olmayan tur = turda yok)
  const rec = new Map(players.map((p) => [p.id, {}]));
  const put = (id, r, v) => { const o = rec.get(id); if (o) o[r] = v; };
  for (const m of all) {
    const r = m.round || 0;
    if (r < 1 || r > R) continue;
    if (isByeMatch(m)) { if (m.status === 'completed') put(m.p1_id, r, { kind: 'bye', opp: null, mine: 1 }); continue; }
    if (m.status !== 'completed') {
      put(m.p1_id, r, { kind: 'pending', opp: m.p2_id, mine: 0 });
      put(m.p2_id, r, { kind: 'pending', opp: m.p1_id, mine: 0 });
      continue;
    }
    if (m.result === '0-0') {
      put(m.p1_id, r, { kind: 'forfeitLoss', opp: m.p2_id, mine: 0 });
      put(m.p2_id, r, { kind: 'forfeitLoss', opp: m.p1_id, mine: 0 });
      continue;
    }
    const a = m.result === '1-0' ? 1 : m.result === '0-1' ? 0 : 0.5;
    const b = 1 - a;
    const f = isForfeitMatch(m) && a !== 0.5;
    put(m.p1_id, r, { kind: f ? (a === 1 ? 'forfeitWin' : 'forfeitLoss') : 'played', opp: m.p2_id, mine: a });
    put(m.p2_id, r, { kind: f ? (b === 1 ? 'forfeitWin' : 'forfeitLoss') : 'played', opp: m.p1_id, mine: b });
  }

  const earn = (c) => (c && c.kind !== 'pending' ? (c.kind === 'bye' ? 1 : c.mine) : 0);
  // rakiplerin gözündeki puan: oynanan oyunlar gerçek puanıyla, oynanmamış her tur ½
  const seen = new Map(players.map((p) => {
    let s = 0;
    for (let r = 1; r <= R; r++) {
      const c = rec.get(p.id)[r];
      if (c && c.kind === 'pending') continue;
      s += c && c.kind === 'played' ? c.mine : 0.5;
    }
    return [p.id, s];
  }));
  const seenOf = (id) => seen.get(id) ?? 0;

  const rows = players.map((player) => {
    const st = state.get(player.id);
    const contribs = [];
    let before = 0, wins = 0, forfeitLosses = 0;
    for (let r = 1; r <= R; r++) {
      const c = rec.get(player.id)[r];
      if (c && c.kind === 'pending') continue;
      if (c && c.kind === 'played') {
        const o = seenOf(c.opp);
        contribs.push({ round: r, kind: 'played', opp: c.opp, bh: o, sb: o * c.mine });
        if (c.mine === 1) wins += 1;
      } else if (c && (c.kind === 'bye' || c.kind === 'forfeitWin')) {
        if (c.kind === 'bye') wins += 1;                        // Swiss-Manager WIN: bay galibiyet sayılır, hükmen galibiyet sayılmaz
        const v = before + 0.5 * (R - r);                       // hayali rakip kaybeder
        contribs.push({ round: r, kind: c.kind, opp: c.opp, bh: v, sb: v });
      } else {                                                  // hükmen mağlubiyet ya da turda yok: hayali rakip kazanır
        if (c && c.kind === 'forfeitLoss') forfeitLosses += 1;
        const v = before + 1 + 0.5 * (R - r);
        contribs.push({ round: r, kind: c ? c.kind : 'absent', opp: c ? c.opp : null, bh: v, sb: 0 });
      }
      before += earn(c);
    }
    const bh = isBerger ? 0 : sum(contribs.map((c) => c.bh));
    const bh_c1 = isBerger ? 0 : (contribs.length > 1 ? bh - Math.min(...contribs.map((c) => c.bh)) : bh);
    const sb = sum(contribs.map((c) => c.sb));
    return {
      ...player,
      points: st.points,
      winCount: wins,
      win_count: wins,
      forfeitLosses,
      whiteCount: st.whiteCount,
      blackCount: st.blackCount,
      colorHistory: st.colorHistory,
      receivedBye: st.receivedBye,
      bh, bh_c1, sb, contribs, de: null, needsDraw: false,
    };
  });

  const byId = new Map(rows.map((r) => [r.id, r]));
  // BHBH'de RAKİBİN Buchholz'u toplanırken:
  //   - oynanan (played) ve hükmen (forfeitWin/forfeitLoss) turlar: karşıdaki gerçek rakibin seenOf puanı
  //   - bay (bye) ve çıkarıldığı/turda olmadığı (absent) turlar: ½ × oynanan tur (R)
  // Gerçek Swiss-Manager çıktısıyla 2, 3, 4 ve 5 tur sonrası (bay, hükmen ve çıkarılan oyuncu dahil) doğrulandı.
  const bhForBhbh = (o) => sum((o?.contribs || []).map((c) => {
    if (c.kind === 'played') return c.bh;
    if ((c.kind === 'forfeitWin' || c.kind === 'forfeitLoss') && c.opp) return seenOf(c.opp);
    return 0.5 * R;
  }));
  rows.forEach((r) => {
    r.bh_sum = isBerger ? 0 : sum(r.contribs.map((c) => {
      if (c.kind === 'played' || c.kind === 'forfeitWin' || c.kind === 'forfeitLoss') return bhForBhbh(byId.get(c.opp));
      if (c.kind === 'bye') return 0.5 * R;
      return 0;                                                  // turda yok
    }));
  });

  if (isBerger) {
    // TAZOF md. 3.4.2 (Döner sistem): 1 Puan -> 2 Aralarındaki maç -> 3 Sonneborn-Berger -> 4 Galibiyet -> 5 Kura
    rows.sort((a, b) => b.points - a.points || nameCmp(a, b));
    const out = [];
    for (let i = 0; i < rows.length;) {
      let j = i + 1;
      while (j < rows.length && rows[j].points === rows[i].points) j++;
      const grp = rows.slice(i, j);
      if (grp.length > 1) {
        const ids = new Set(grp.map((r) => r.id));
        const neededOpps = grp.length - 1;
        let allMet = true;
        for (const r of grp) {
          const metOpps = new Set();
          let score = 0;
          for (const c of Object.values(rec.get(r.id) || {})) {
            if (c.kind === 'played' && ids.has(c.opp) && c.opp !== r.id) {
              metOpps.add(c.opp);
              score += c.mine;
            }
          }
          if (metOpps.size < neededOpps) allMet = false;
          r.de = score;
        }
        if (!allMet) grp.forEach((r) => { r.de = null; });
        grp.sort((a, b) => {
          if (allMet && b.de !== a.de) return b.de - a.de;
          if (b.sb !== a.sb) return b.sb - a.sb;
          if (b.winCount !== a.winCount) return b.winCount - a.winCount;
          return nameCmp(a, b);
        });
        for (let k = 0; k < grp.length;) {
          let m = k + 1;
          while (
            m < grp.length &&
            (allMet ? grp[m].de === grp[k].de : true) &&
            grp[m].sb === grp[k].sb &&
            grp[m].winCount === grp[k].winCount
          ) m++;
          const tied = m - k > 1;
          for (let x = k; x < m; x++) grp[x].needsDraw = tied;
          k = m;
        }
      }
      out.push(...grp);
      i = j;
    }
    return out.map(({ contribs, ...r }) => ({ ...r, currentPoints: r.points, wins: r.winCount, ...(options.detail ? { contribs } : {}) }));
  }

  // TAZOF md. 3.4.1 (İsviçre): Puan, BH-1, SB, BHBH; sonra eşit gruplarda DE, WIN, Kura
  const k4 = (r) => `${r.points}|${r.bh_c1}|${r.sb}|${r.bh_sum}`;
  rows.sort((a, b) => b.points - a.points || b.bh_c1 - a.bh_c1 || b.sb - a.sb || b.bh_sum - a.bh_sum || nameCmp(a, b));
  const out = [];
  for (let i = 0; i < rows.length;) {
    let j = i + 1;
    while (j < rows.length && k4(rows[j]) === k4(rows[i])) j++;
    const grp = rows.slice(i, j);
    applyDirectEncounterAndWin(grp, rec);
    out.push(...grp);
    i = j;
  }
  return out.map(({ contribs, ...r }) => ({ ...r, currentPoints: r.points, wins: r.winCount, ...(options.detail ? { contribs } : {}) }));
};

// Sıralama kuralı: turnuvada açıkça `system` ('swiss' | 'berger') yazıyorsa o, yoksa İsviçre.
// Döner (md. 3.4.2) henüz tamamlanmadığı için otomatik seçilmez; yönetici elle seçer.
export const resolveSystem = (tournament) => (tournament?.system === 'berger' ? 'berger' : 'swiss');

// Tüm ölçütlerde eşit kalıp kuraya düşen ARDIŞIK sporcu grupları. [{ from, to, players }] (sıra 1'den başlar)
export const findDrawGroups = (rows) => {
  const key = (r) => [r.points, r.bh_c1, r.sb, r.bh_sum, r.de ?? '-', r.winCount].join('|');
  const groups = [];
  for (let i = 0; i < rows.length;) {
    let j = i + 1;
    if (rows[i].needsDraw) {
      while (j < rows.length && rows[j].needsDraw && key(rows[j]) === key(rows[i])) j++;
      if (j - i > 1) groups.push({ from: i + 1, to: j, players: rows.slice(i, j) });
    }
    i = j;
  }
  return groups;
};

export const computeStandings = (players, matches, options = {}) => {
  const rows = options.rules === 'fide'
    ? computeStandingsFide(players, matches, options)
    : computeStandingsTazof(players, matches, options);
  // Henüz tamamlanmış maç yoksa (turnuva başlamadan) liste başlangıç numarasına (B.NO) göre dizilir.
  if (!(matches || []).some((m) => m.status === 'completed')) {
    return [...rows].sort((a, b) => (Number(a.bNo) || 0) - (Number(b.bNo) || 0) || nameCmp(a, b));
  }
  return rows;
};
