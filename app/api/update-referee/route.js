import { NextResponse } from "next/server";
import admin from "firebase-admin";
import { requireUser, requireOwnReferee, ApiError, errorResponse } from "@/lib/serverAuth";
import { isShared } from "@/lib/refereeOwners";

export const runtime = "nodejs";

const text = (v) => String(v ?? "").trim();

export async function POST(req) {
  try {
    const caller = await requireUser(req, ["admin", "superadmin"]);
    const body = await req.json();
    const target = await requireOwnReferee(caller, body.uid);

    // Giriş hesabı birden fazla koordinatörle ortak; biri değiştirirse diğerlerinin hakemi etkilenir.
    if (isShared(target) && caller.role !== "superadmin") {
      throw new ApiError(409, "Bu hakem birden fazla koordinatörün listesinde. Bilgilerini yalnızca süper admin değiştirebilir.");
    }

    const name = text(body.name);
    const email = text(body.email).toLowerCase();
    const phone = text(body.phone);

    if (!name) throw new ApiError(400, "Ad Soyad boş olamaz.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ApiError(400, "E-posta geçersiz.");

    // Giriş hesabı (e-posta ile giriş yapılır) ve hakem kaydı birlikte güncellenir
    try {
      await admin.auth().updateUser(body.uid, { email, displayName: name });
    } catch (e) {
      if (e.code === "auth/email-already-exists") {
        throw new ApiError(409, "Bu e-posta başka bir hesapta kayıtlı.");
      }
      throw e;
    }

    await admin.firestore().collection("users").doc(body.uid).update({ name, email, phone });

    return NextResponse.json({ success: true });
  } catch (error) {
    return errorResponse(error);
  }
}
