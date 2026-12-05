// Bir hakem hesabı (e-posta başına tek giriş hesabı) birden fazla koordinatörün listesinde olabilir.
// Sahipler: ownerUids dizisi. Eski kayıtlarda yalnız ownerUid vardır; ikisi birlikte okunur.
export const ownersOf = (d) => {
  const set = new Set(Array.isArray(d?.ownerUids) ? d.ownerUids.filter(Boolean) : []);
  if (d?.ownerUid) set.add(d.ownerUid);
  return [...set];
};

export const isOwner = (d, uid) => !!uid && ownersOf(d).includes(uid);

export const isShared = (d) => ownersOf(d).length > 1;

export const withoutOwner = (d, uid) => ownersOf(d).filter((x) => x !== uid);
