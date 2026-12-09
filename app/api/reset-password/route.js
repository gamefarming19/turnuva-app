import { NextResponse } from "next/server";
import admin from "firebase-admin";
import { requireUser, requireOwnReferee, ApiError, errorResponse } from "@/lib/serverAuth";

export async function POST(req) {
  try {
    const caller = await requireUser(req, ["admin", "superadmin"]);
    const { uid, newPassword } = await req.json();
    await requireOwnReferee(caller, uid);

    // 1. Firebase Authentication üzerindeki gerçek şifreyi güncelle 🔑
    await admin.auth().updateUser(uid, {
      password: newPassword,
    });

    // 2. Firestore dökümanını "Geçici Şifre" moduna al
    await admin.firestore().collection("users").doc(uid).update({
      isTemporaryPassword: true
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    return errorResponse(error);
  }
}