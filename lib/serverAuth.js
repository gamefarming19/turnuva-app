import { NextResponse } from "next/server";
import admin from "firebase-admin";
import { isOwner } from "./refereeOwners.js";

// Sunucu uçları için ortak kimlik ve yetki kontrolü.
if (!admin.apps.length) {
  try {
    admin.initializeApp({
      credential: admin.credential.cert({
        projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
        clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
        privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n"),
      }),
    });
  } catch (error) {
    console.error("Firebase Admin başlatma hatası:", error);
  }
}

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// İsteği gönderen kişiyi giriş belirtecinden (ID token) tanır ve rolünü kontrol eder.
export async function requireUser(req, roles) {
  const header = req.headers.get("authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  const noSession = "Oturum doğrulanamadı. Lütfen tekrar giriş yapın.";
  if (!token) throw new ApiError(401, noSession);

  let decoded;
  try {
    decoded = await admin.auth().verifyIdToken(token, true);
  } catch {
    throw new ApiError(401, noSession);
  }

  const snap = await admin.firestore().collection("users").doc(decoded.uid).get();
  const profile = snap.data();
  if (!profile || !roles.includes(profile.role) || profile.status === "suspended") {
    throw new ApiError(403, "Bu işlem için yetkiniz yok.");
  }
  return { uid: decoded.uid, role: profile.role };
}

export function requireUid(uid) {
  if (typeof uid !== "string" || !uid || uid.includes("/")) {
    throw new ApiError(400, "UID eksik veya geçersiz.");
  }
}

// Koordinatör yalnızca kendi hakemleri üzerinde işlem yapabilir.
export async function requireOwnReferee(caller, uid) {
  requireUid(uid);
  const target = (await admin.firestore().collection("users").doc(uid).get()).data();
  const allowed =
    target?.role === "referee" &&
    (caller.role === "superadmin" || isOwner(target, caller.uid));
  if (!allowed) throw new ApiError(403, "Bu hakem üzerinde yetkiniz yok.");
  return target;
}

export function errorResponse(error) {
  return NextResponse.json({ error: error.message }, { status: error.status || 500 });
}
