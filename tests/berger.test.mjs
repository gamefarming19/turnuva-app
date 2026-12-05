import test from "node:test";
import assert from "node:assert/strict";
import { generateBergerSchedule, getBergerRound } from "../app/berger/bergerTable.js";

const mk = (n) => Array.from({ length: n }, (_, i) => ({ id: String(i + 1), bNo: i + 1, name: `P${i + 1}` }));

for (const n of [4, 5, 6, 8, 9]) {
  test(`Berger ${n} oyuncu: herkes birbiriyle tam 1 kez oynar ve renk dengesi ±1`, () => {
    const players = mk(n);
    const { totalRounds, rounds } = generateBergerSchedule(players);
    const expectedRounds = n % 2 === 0 ? n - 1 : n;
    assert.equal(totalRounds, expectedRounds);
    assert.equal(rounds.length, expectedRounds);

    const seenPairs = new Set();
    const whiteCount = new Map(players.map((p) => [p.id, 0]));
    const blackCount = new Map(players.map((p) => [p.id, 0]));
    const byeCount = new Map(players.map((p) => [p.id, 0]));

    for (let r = 1; r <= totalRounds; r++) {
      const res = getBergerRound(players, r);
      assert.equal(res.ok, true);
      if (n % 2 === 1) {
        assert.ok(res.bye, `Tur ${r} için BYE olmalı`);
        byeCount.set(res.bye.id, byeCount.get(res.bye.id) + 1);
      } else {
        assert.equal(res.bye, null);
      }

      for (const { white, black } of res.matches) {
        const key = [white.id, black.id].sort().join("-");
        assert.equal(seenPairs.has(key), false, `Tekrar maç: ${key}`);
        seenPairs.add(key);
        whiteCount.set(white.id, whiteCount.get(white.id) + 1);
        blackCount.set(black.id, blackCount.get(black.id) + 1);
      }
    }

    assert.equal(seenPairs.size, (n * (n - 1)) / 2);
    for (const p of players) {
      if (n % 2 === 1) assert.equal(byeCount.get(p.id), 1);
      const diff = Math.abs(whiteCount.get(p.id) - blackCount.get(p.id));
      assert.ok(diff <= 1, `Oyuncu ${p.id} renk farkı: ${diff}`);
    }
  });
}
