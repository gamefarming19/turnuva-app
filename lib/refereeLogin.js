// Her koordinatörün hakemi kendi giriş hesabına sahiptir. Firebase aynı e-postayla iki hesaba izin vermediği için,
// e-posta başka bir hesapta kullanılıyorsa giriş adresine görünmez bir ek konur (ali+k2f9x1@ornek.com).
// Hakem her zaman gerçek e-postasını yazar; ek yalnızca sunucuda kullanılır.

export const normalizeEmail = (v) => String(v ?? "").trim().toLowerCase();

export const ownerTag = (uid) => {
  let h = 5381;
  for (const c of String(uid)) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0;
  return h.toString(36).padStart(7, "0").slice(-6);
};

export const aliasEmail = (email, ownerUid) => {
  const e = normalizeEmail(email);
  const at = e.lastIndexOf("@");
  if (at < 1) return e;
  return `${e.slice(0, at)}+k${ownerTag(ownerUid)}${e.slice(at)}`;
};

// Kayıtta giriş adresi ayrı saklanır; eski kayıtlarda yoktur, o zaman e-postanın kendisidir.
export const loginEmailOf = (d) => normalizeEmail(d?.loginEmail || d?.email);

export const isValidEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v ?? ""));
