// app/swiss/backtracking.js
// FIDE (Dutch) Sistemi C.04.3 - eşleştirme motoru.
//
// Uygulananlar:
//  - Mutlak ölçütler [C1] tekrar maç yok, [C2] bye kuralı, [C3] mutlak renk (üst puanlılar hariç)
//  - [C4] tamamlama: her aday, kalan oyuncuların kuralsız eşleşebildiğini blossom
//    eşleştirmesiyle doğrular. Tamamlanamazsa kural ihlali YAPILMAZ.
//  - [C5] PAB alan en düşük puanlı olur; [C6] çift sayısı azami; [C7] aşağı kaydırılanların puanı asgari
//  - [C10]-[C13] renk ölçütleri (mutlak/ tercih/ kuvvetli tercih ihlali asgari)
//  - [C14]-[C21] float geçmişi (oyuncu.floats: tur -> "D"/"U", playerState.js)
//  - Madde 3: S1/S2, MDP-eşleştirmesi + artık grup (remainder), Limbo
//  - Madde 4.2 transposition (sözlük sırası), 4.3 exchange (sıralama ölçütleriyle), 4.4 MDP kümeleri
//
// Yaklaşık olanlar (belgelenmiştir): [C8], [C14]-[C21] (float geçmişi) uygulanmaz;
// exchange en fazla 2-3 oyuncu; aday sayısı üst sınırlıdır.
import { calculateColorPreference, assignColor } from './colorRules.js';
import { maxMatching } from './matching.js';

const pairKey = (a, b) => (a.id < b.id ? `${a.id}-${b.id}` : `${b.id}-${a.id}`);

const combinations = (n, k, visit) => {
  const idx = [];
  const rec = (start) => {
    if (idx.length === k) return visit(idx.slice());
    for (let i = start; i <= n - (k - idx.length); i++) {
      idx.push(i);
      if (rec(i + 1)) return true;
      idx.pop();
    }
    return false;
  };
  return rec(0);
};

const binom = (n, k) => {
  if (k < 0 || k > n) return 0;
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return Math.round(r);
};

export class FideDutchEngine {
  constructor(matchHistory, round, maxRounds, options = {}) {
    this.history = matchHistory;
    this.round = round;
    this.maxRounds = maxRounds;
    this.tpn = options.tpn || new Map();
    this.relaxColour = !!options.relaxColour; // Baş Hakem kararıyla [C3] gevşetilir (madde 1.9.3)
    this.maxLeaves = options.maxLeaves || 4000;
    this.maxNodes = options.maxNodes || 300000;
    this.logs = [];
    this.prefCache = new Map();
    this.completeCache = new Map();
    this.pabSet = new Set();
    this.stop = false;
    this.ctx = { tpn: this.tpn, initialColor: options.initialColor || 'W' };
  }

  addLog(msg) { this.logs.push(msg); }

  rankOf(p) { return this.tpn.has(p.id) ? this.tpn.get(p.id) : Number(p.bNo || 0); }
  order(a, b) { return (b.points - a.points) || (this.rankOf(a) - this.rankOf(b)); }

  pref(p) {
    let v = this.prefCache.get(p.id);
    if (!v) { v = calculateColorPreference(p, this.round); this.prefCache.set(p.id, v); }
    return v;
  }

  // Madde 1.8: son turda puanı azami puanın %50'sinden fazla olanlar
  isTopscorer(p) { return this.round >= this.maxRounds && p.points * 2 > (this.round - 1); }

  // [C1] ve [C3]
  compatible(a, b) {
    if (a.id === b.id) return false;
    if (this.history.has(pairKey(a, b))) return false;
    if (!this.relaxColour && !this.isTopscorer(a) && !this.isTopscorer(b)) {
      const pa = this.pref(a);
      const pb = this.pref(b);
      if (pa.isAbsolute && pb.isAbsolute && pa.pref === pb.pref) return false;
    }
    return true;
  }

  // [C4] list içindeki herkes eşleşebilir mi? Tek sayıysa PAB adayı (pabSet) bir kişiyi dışarıda bırakabilir.
  canComplete(list) {
    if (list.length === 0) return true;
    const key = list.map((p) => p.id).sort().join('|');
    const cached = this.completeCache.get(key);
    if (cached !== undefined) return cached;

    const odd = list.length % 2 === 1;
    const n = list.length + (odd ? 1 : 0);
    const adj = Array.from({ length: n }, () => []);
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        if (this.compatible(list[i], list[j])) { adj[i].push(j); adj[j].push(i); }
      }
      if (odd && this.pabSet.has(list[i].id)) { adj[i].push(list.length); adj[list.length].push(i); }
    }
    const match = maxMatching(n, adj);
    const ok = match.every((m) => m !== -1);
    this.completeCache.set(key, ok);
    return ok;
  }

  // [C2] ve [C5]: kurala uyan ve en düşük puanlı PAB adayları
  determinePabSet(pool) {
    const eligible = pool.filter((p) => !p.receivedBye && !p.unplayedFullPoint);
    const scores = [...new Set(eligible.map((p) => p.points))].sort((a, b) => a - b);
    for (const s of scores) {
      this.pabSet = new Set(eligible.filter((p) => p.points === s).map((p) => p.id));
      this.completeCache.clear();
      if (this.canComplete(pool)) return true;
    }
    this.pabSet = new Set();
    this.completeCache.clear();
    return false;
  }

  fail(reason) { this.addLog(`❌ ${reason}`); return { ok: false, reason, pairs: [], bye: null, logs: this.logs }; }

  pairRound(pool) {
    const players = [...pool].sort((a, b) => this.order(a, b));
    if (players.length === 0) return { ok: true, pairs: [], bye: null, logs: this.logs };

    if (players.length % 2 === 1) {
      if (!this.determinePabSet(players)) {
        return this.fail('[C2]/[C4] Hiçbir bye adayı ile kalan oyuncular tekrar maç veya mutlak renk kuralı ihlali olmadan eşleştirilemiyor.');
      }
      this.addLog(`💤 PAB adayları (en düşük puanlı, bye almamış): ${players.filter((p) => this.pabSet.has(p.id)).map((p) => p.name).join(', ')}`);
    } else {
      this.pabSet = new Set();
      this.completeCache.clear();
      if (!this.canComplete(players)) {
        return this.fail('[C4] Tüm oyuncular tekrar maç veya mutlak renk kuralı ihlali olmadan eşleştirilemiyor.');
      }
    }

    const scores = [...new Set(players.map((p) => p.points))].sort((a, b) => b - a);
    const groups = scores.map((s) => players.filter((p) => p.points === s));
    const pairs = [];
    let carried = [];

    for (let gi = 0; gi < groups.length; gi++) {
      const residents = groups[gi];
      const lower = groups.slice(gi + 1).flat();
      const nextGroup = groups[gi + 1] || [];
      this.addLog(`📂 Puan grubu ${scores[gi]}: ${residents.length} oyuncu, gelen (MDP): ${carried.length}`);
      const res = this.solveBracket(carried, residents, lower, nextGroup);
      if (!res) return this.fail(`Puan grubu ${scores[gi]} kurala uygun eşleştirilemedi.`);
      pairs.push(...res.pairs);
      carried = [...res.downfloaters].sort((a, b) => this.order(a, b));
      if (carried.length) this.addLog(`   📤 Aşağı kaydırılan: ${carried.map((p) => p.name).join(', ')}`);
    }

    let bye = null;
    if (carried.length === 1) bye = carried[0];
    else if (carried.length > 1) return this.fail('Eşleşmeyen birden fazla oyuncu kaldı.');
    return { ok: true, pairs, bye, logs: this.logs };
  }

  solveBracket(mdps, residents, lower, nextGroup = []) {
    const n = mdps.length + residents.length;
    const maxPairs = Math.min(Math.floor(n / 2), residents.length); // [C6]
    for (let P = maxPairs; P >= 0; P--) {
      const best = this.searchBracket(mdps, residents, lower, P, nextGroup);
      if (best) {
        if (P < maxPairs) this.addLog(`   ⚠️ En çok ${maxPairs} çift mümkün değil, ${P} çift kuruldu (kural/tamamlama kısıtı).`);
        return best;
      }
    }
    return null;
  }

  searchBracket(mdps, residents, lower, P, nextGroup = []) {
    let best = null;
    let perfect = false;
    const mdpSet = new Set(mdps.map((p) => p.id));
    this.nodes = 0;
    this.leaves = 0;
    this.stop = false;

    const consider = (pairs, down) => {
      this.leaves++;
      if (this.leaves > this.maxLeaves) { this.stop = true; return true; }
      if (!this.canComplete([...down, ...lower])) return false; // [C4]
      const nextBlocked = nextGroup.length > 0 && down.length === 1 && nextGroup.every((r) => !this.compatible(down[0], r));
      const q = this.quality(pairs, down, mdpSet);
      const isBetter = !best || (best.nextBlocked !== nextBlocked ? !nextBlocked : this.better(q, best.q));
      if (isBetter) best = { pairs, downfloaters: down, q, nextBlocked };
      if (!nextBlocked && this.isPerfect(q)) { perfect = true; return true; }
      return false;
    };

    if (mdps.length === 0) {
      this.homogeneous(residents, P, consider);
    } else {
      const M0 = mdps.length;
      const r = residents.length;
      const lo = Math.max(0, 2 * P - r);
      const hi = Math.min(M0, P);
      for (let M1 = hi; M1 >= lo && !perfect && !this.stop; M1--) {
        this.heterogeneous(mdps, residents, P, M1, consider);
      }
    }
    if (this.stop && !best) this.addLog('   ⏱️ Aday sınırına ulaşıldı.');
    return best;
  }

  // Alt grup eşleştirmesi (madde 3.2-3.3, 3.6): S1 ilk P oyuncu, S2 geri kalan
  homogeneous(list, P, visit) {
    if (P === 0) return visit([], list.slice());
    const S1 = list.slice(0, P);
    const S2 = list.slice(P);
    if (this.transpose(S1, S2, visit)) return true;

    const maxK = Math.min(S1.length, S2.length, S1.length <= 6 && S2.length <= 6 ? 3 : 2);
    for (let k = 1; k <= maxK; k++) {
      const exchanges = this.buildExchanges(P, list.length, k);
      for (const ex of exchanges) {
        if (this.stop) return true;
        const m1 = new Set(ex.m1);
        const m2 = new Set(ex.m2);
        const nS1 = [];
        const nS2 = [];
        list.forEach((p, i) => {
          if (i < P) (m1.has(i) ? nS2 : nS1).push(p);
          else (m2.has(i) ? nS1 : nS2).push(p);
        });
        if (this.transpose(nS1, nS2, visit)) return true;
      }
    }
    return false;
  }

  // Madde 4.3.2 sıralama ölçütleri
  buildExchanges(P, len, k) {
    const a = P;
    const b = len - P;
    if (binom(a, k) * binom(b, k) > 20000) return [];
    const out = [];
    combinations(a, k, (c1) => {
      combinations(b, k, (c2) => { out.push({ m1: c1, m2: c2.map((i) => i + P) }); return false; });
      return false;
    });
    const sum = (arr) => arr.reduce((s, x) => s + x, 0);
    out.sort((x, y) => {
      const dx = sum(x.m2) - sum(x.m1);
      const dy = sum(y.m2) - sum(y.m1);
      if (dx !== dy) return dx - dy;
      const ax = [...x.m1].sort((p, q) => q - p);
      const ay = [...y.m1].sort((p, q) => q - p);
      for (let i = 0; i < ax.length; i++) if (ax[i] !== ay[i]) return ay[i] - ax[i];
      const bx = [...x.m2].sort((p, q) => p - q);
      const by = [...y.m2].sort((p, q) => p - q);
      for (let i = 0; i < bx.length; i++) if (bx[i] !== by[i]) return bx[i] - by[i];
      return 0;
    });
    return out;
  }

  // MDP-eşleştirmesi + artık grup (madde 3.3.3, 3.7)
  heterogeneous(mdps, residents, P, M1, visit) {
    const M0 = mdps.length;
    const PR = P - M1;
    const run = (combo) => {
      const S1 = combo.map((i) => mdps[i]);
      const inCombo = new Set(combo);
      const limbo = mdps.filter((_, i) => !inCombo.has(i));
      return this.transpose(S1, residents, (mdpPairs, remainder) => {
        if (PR === 0) return visit(mdpPairs, [...limbo, ...remainder]);
        return this.homogeneous(remainder, PR, (remPairs, leftover) =>
          visit([...mdpPairs, ...remPairs], [...limbo, ...leftover]));
      });
    };
    return combinations(M0, M1, run);
  }

  // Madde 4.2: S2'nin ilk |S1| elemanı sözlük sırasıyla; kalanlar eşleşmeden (aşağı/artık) kalır
  transpose(S1, S2, visit) {
    const used = new Array(S2.length).fill(false);
    const pairs = [];
    const rec = (i) => {
      if (this.stop) return true;
      if (i === S1.length) {
        const leftover = S2.filter((_, j) => !used[j]);
        return visit(pairs.slice(), leftover);
      }
      const pr1 = this.pref(S1[i]);
      const cands = [];
      for (let j = 0; j < S2.length; j++) {
        if (used[j]) continue;
        if (++this.nodes > this.maxNodes) { this.stop = true; return true; }
        if (!this.compatible(S1[i], S2[j])) continue;
        const pr2 = this.pref(S2[j]);
        const conflict = pr1.pref && pr2.pref && pr1.pref === pr2.pref ? 1 : 0;
        cands.push({ j, conflict });
      }
      cands.sort((a, b) => a.conflict - b.conflict || a.j - b.j);
      for (const { j } of cands) {
        used[j] = true;
        pairs.push({ p1: S1[i], p2: S2[j] });
        if (rec(i + 1)) return true;
        pairs.pop();
        used[j] = false;
      }
      return false;
    };
    return rec(0);
  }

  floatOf(p, round) { return p.floats ? p.floats[round] : undefined; }

  quality(pairs, down, mdpSet = new Set()) {
    const downScores = down.map((p) => p.points).sort((a, b) => b - a); // [C7]
    let critical = 0, c12 = 0, c13 = 0;
    for (const { p1, p2 } of pairs) {
      const code = assignColor(p1, p2, this.round, this.ctx);
      const got1 = code === 'WB' ? 'W' : 'B';
      const got2 = got1 === 'W' ? 'B' : 'W';
      for (const [p, got] of [[p1, got1], [p2, got2]]) {
        const pr = this.pref(p);
        if (pr.pref && pr.pref !== got) {
          c12++;
          if (pr.strength >= 2) c13++;
          if (pr.isAbsolute) critical++; // [C10]/[C11]
        }
      }
    }

    // [C14]-[C21] float geçmişi (madde 2.4.9-2.4.16)
    const r1 = this.round - 1;
    const r2 = this.round - 2;
    let c14 = 0, c15 = 0, c16 = 0, c17 = 0;
    const d18 = [], d19 = [], d20 = [], d21 = [];
    for (const p of down) {
      if (mdpSet.has(p.id)) continue; // yalnızca yerleşik (resident) downfloater'lar
      if (this.floatOf(p, r1) === 'D') c14++;
      if (this.floatOf(p, r2) === 'D') c16++;
    }
    for (const { p1, p2 } of pairs) {
      let mdp = null, opp = null;
      if (mdpSet.has(p1.id) && !mdpSet.has(p2.id)) { mdp = p1; opp = p2; }
      else if (mdpSet.has(p2.id) && !mdpSet.has(p1.id)) { mdp = p2; opp = p1; }
      if (!mdp) continue;
      const diff = mdp.points - opp.points;
      if (this.floatOf(opp, r1) === 'U') { c15++; d19.push(diff); }
      if (this.floatOf(opp, r2) === 'U') { c17++; d21.push(diff); }
      if (this.floatOf(mdp, r1) === 'D') d18.push(diff);
      if (this.floatOf(mdp, r2) === 'D') d20.push(diff);
    }
    const desc = (arr) => arr.sort((x, y) => y - x);
    return {
      downScores, critical, c12, c13, c14, c15, c16, c17,
      d18: desc(d18), d19: desc(d19), d20: desc(d20), d21: desc(d21),
    };
  }

  isPerfect(q) {
    return q.critical === 0 && q.c12 === 0 && q.c13 === 0 &&
      q.c14 === 0 && q.c15 === 0 && q.c16 === 0 && q.c17 === 0 &&
      q.d18.length === 0 && q.d19.length === 0 && q.d20.length === 0 && q.d21.length === 0;
  }

  // Azalan sıralı dizileri sözlük sırasıyla karşılaştırır; küçük olan iyidir (eksik eleman en iyisi).
  lexLess(x, y) {
    const len = Math.max(x.length, y.length);
    for (let i = 0; i < len; i++) {
      const a = x[i] ?? -Infinity;
      const b = y[i] ?? -Infinity;
      if (a !== b) return a < b;
    }
    return false;
  }

  better(a, b) {
    const len = Math.max(a.downScores.length, b.downScores.length);
    for (let i = 0; i < len; i++) {
      const x = a.downScores[i] ?? -1;
      const y = b.downScores[i] ?? -1;
      if (x !== y) return x < y;
    }
    for (const k of ['critical', 'c12', 'c13', 'c14', 'c15', 'c16', 'c17']) {
      if (a[k] !== b[k]) return a[k] < b[k];
    }
    for (const k of ['d18', 'd19', 'd20', 'd21']) {
      if (this.lexLess(a[k], b[k])) return true;
      if (this.lexLess(b[k], a[k])) return false;
    }
    return false; // eşitse önce üretilen (sıralamada önde olan) kalır
  }

  // Yayımlama sırası (C.04.2 madde 3.6)
  sortBoards(pairs) {
    const hi = (pr) => (this.order(pr.p1, pr.p2) <= 0 ? pr.p1 : pr.p2);
    return [...pairs].sort((x, y) => {
      const hx = hi(x), hy = hi(y);
      return (hy.points - hx.points)
        || ((y.p1.points + y.p2.points) - (x.p1.points + x.p2.points))
        || (this.rankOf(hx) - this.rankOf(hy));
    });
  }
}
