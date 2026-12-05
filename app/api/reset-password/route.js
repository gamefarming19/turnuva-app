import { NextResponse } from "next/server";
import admin from "firebase-admin";
import { requireUser, requireOwnReferee, ApiError, errorResponse } from "@/lib/serverAuth";
import { isShared } from "@/lib/refereeOwners";

export async function POST(req) {
  try {
    const caller = await requireUser(req, ["admin", "superadmin"]);
    const { uid, newPassword } = await req.json();
    const target = await requireOwnReferee(caller, uid);

    // Ortak hesabın şifresini bir koordinatör değiştirirse diğer koordinatörlerin hakemine erişmiş olur.
    if (isShared(target) && caller.role !== "superadmin") {
      throw new ApiError(409, "Bu hakem birden fazla koordinatörün listesinde. Şifresini hakem kendisi değiştirmeli veya süper admin atamalı.");
    }

    // 1. Firebase Authentication üzerindeki gerçek şifreyi güncelle 🔑
    await admin.auth().updateUser(uid, {
      password: newPassword,
    });

    // 2. Firestore dökümanını "Geçici Şifre" moduna al
    await admin.firestore().collection("users").doc(uid).update({
      isTemporaryPassword: true,
      status: "active"
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    return errorResponse(error);
  }
}