import { auth } from "@/lib/firebase";

// Sunucu uçlarına, giriş yapan kullanıcının kimlik belirteciyle istek gönderir.
export async function authFetch(url, body) {
  const current = auth.currentUser;
  if (!current) throw new Error("Oturum bulunamadı. Lütfen tekrar giriş yapın.");

  const token = await current.getIdToken();

  return fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify(body)
  });
}
