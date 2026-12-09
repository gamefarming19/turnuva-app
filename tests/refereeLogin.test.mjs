// Çalıştır: node tests/refereeLogin.test.mjs
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const L = await import(pathToFileURL(path.join(root, "lib", "refereeLogin.js")).href);

assert.equal(L.normalizeEmail("  Ali@Ornek.COM "), "ali@ornek.com");

// aynı e-posta, farklı koordinatör: farklı giriş adresi; aynı koordinatör: hep aynı
const a1 = L.aliasEmail("Ali@ornek.com", "koordinatorA");
const a2 = L.aliasEmail("ali@ornek.com", "koordinatorB");
assert.notEqual(a1, a2);
assert.equal(a1, L.aliasEmail("ALI@ornek.com", "koordinatorA"));
assert.match(a1, /^ali\+k[0-9a-z]{6}@ornek\.com$/);
assert.ok(L.isValidEmail(a1));

// bozuk e-posta olduğu gibi döner
assert.equal(L.aliasEmail("bozuk", "x"), "bozuk");

// giriş adresi: kayıtlıysa o, eski kayıtta e-posta
assert.equal(L.loginEmailOf({ email: "A@b.com", loginEmail: "a+k1@b.com" }), "a+k1@b.com");
assert.equal(L.loginEmailOf({ email: "A@b.com" }), "a@b.com");
assert.equal(L.loginEmailOf(undefined), "");

console.log("refereeLogin testleri geçti");
