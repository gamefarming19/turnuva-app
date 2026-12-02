// app/swiss/matching.js
// Genel çizgelerde maksimum eşleştirme (Edmonds blossom, O(V^3)).
// C.04.3 [C4] "tamamlama" ölçütünü denetlemek için kullanılır: kalan oyuncular
// kural ihlali olmadan eksiksiz eşleştirilebilir mi?
export function maxMatching(n, adj) {
  const match = new Array(n).fill(-1);
  const p = new Array(n).fill(-1);
  const base = new Array(n).fill(0);
  const used = new Array(n).fill(false);
  const blossom = new Array(n).fill(false);

  const lca = (a, b) => {
    const seen = new Array(n).fill(false);
    for (;;) {
      a = base[a];
      seen[a] = true;
      if (match[a] === -1) break;
      a = p[match[a]];
    }
    for (;;) {
      b = base[b];
      if (seen[b]) return b;
      b = p[match[b]];
    }
  };

  const markPath = (v, b, children) => {
    while (base[v] !== b) {
      blossom[base[v]] = blossom[base[match[v]]] = true;
      p[v] = children;
      children = match[v];
      v = p[match[v]];
    }
  };

  const findPath = (root) => {
    used.fill(false);
    p.fill(-1);
    for (let i = 0; i < n; i++) base[i] = i;
    used[root] = true;
    const q = [root];
    let qh = 0;
    while (qh < q.length) {
      const v = q[qh++];
      for (const to of adj[v]) {
        if (base[v] === base[to] || match[v] === to) continue;
        if (to === root || (match[to] !== -1 && p[match[to]] !== -1)) {
          const curBase = lca(v, to);
          blossom.fill(false);
          markPath(v, curBase, to);
          markPath(to, curBase, v);
          for (let i = 0; i < n; i++) {
            if (blossom[base[i]]) {
              base[i] = curBase;
              if (!used[i]) { used[i] = true; q.push(i); }
            }
          }
        } else if (p[to] === -1) {
          p[to] = v;
          if (match[to] === -1) return to;
          used[match[to]] = true;
          q.push(match[to]);
        }
      }
    }
    return -1;
  };

  for (let i = 0; i < n; i++) {
    if (match[i] === -1) {
      let v = findPath(i);
      while (v !== -1) {
        const pv = p[v];
        const ppv = match[pv];
        match[v] = pv;
        match[pv] = v;
        v = ppv;
      }
    }
  }
  return match;
}
