import { NextResponse } from "next/server";
import admin from "firebase-admin";
import { normalizeEmail, loginEmailOf } from "@/lib/refereeLogin";

export const runtime = "nodejs";

// Giriş yapmamış hakemin e-postasına bağlı giriş adreslerini döndürür.
// Şifre doğrulaması yapılmaz ve koordinatör bilgisi verilmez; giriş istemcide denenir.
export async function POST(req) {
  try {
    const { email } = await req.json();
    const typed = String(email ?? "").trim();
    if (!typed) return NextResponse.json({ error: "E-posta gerekli." }, { status: 400 });

    const db = admin.firestore();
    const variants = [...new Set([typed, normalizeEmail(typed)])];
    const snaps = await Promise.all(
      variants.map((e) => db.collection("users").where("email", "==", e).get())
    );

    const loginEmails = new Set();
    snaps.forEach((snap) =>
      snap.docs.forEach((d) => {
        if (d.data().role === "referee") loginEmails.add(loginEmailOf(d.data()));
      })
    );

    return NextResponse.json({ loginEmails: [...loginEmails].slice(0, 10) });
  } catch {
    // Hata durumunda istemci yazılan e-postayı doğrudan dener
    return NextResponse.json({ loginEmails: [] });
  }
}
