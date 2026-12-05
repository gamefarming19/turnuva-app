// Çalıştır: node tests/refereeOwners.test.mjs
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const L = await import(pathToFileURL(path.join(root, "lib", "refereeOwners.js")).href);

// eski kayıt: yalnız ownerUid
assert.deepEqual(L.ownersOf({ ownerUid: "A" }), ["A"]);
assert.equal(L.isOwner({ ownerUid: "A" }, "A"), true);
assert.equal(L.isOwner({ ownerUid: "A" }, "B"), false);
assert.equal(L.isShared({ ownerUid: "A" }), false);

// ortak hakem: iki koordinatör, tekrarlar tek sayılır
const shared = { ownerUid: "A", ownerUids: ["A", "B", "B"] };
assert.deepEqual(L.ownersOf(shared).sort(), ["A", "B"]);
assert.equal(L.isShared(shared), true);
assert.equal(L.isOwner(shared, "B"), true);
assert.deepEqual(L.withoutOwner(shared, "A"), ["B"]);
assert.deepEqual(L.withoutOwner({ ownerUid: "A" }, "A"), []);

// boş / bozuk veri
assert.deepEqual(L.ownersOf(undefined), []);
assert.equal(L.isOwner({}, undefined), false);

console.log("refereeOwners testleri geçti");
