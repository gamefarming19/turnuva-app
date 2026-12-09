import { NextResponse } from "next/server";
import admin from "firebase-admin";
import { requireUser, requireOwnReferee, ApiError, errorResponse } from "@/lib/serverAuth";
import { aliasEmail, normalizeEmail, isValidEmail, loginEmailOf } from "@/lib/refereeLogin";

export const runtime = "nodejs";

const text = (v) => String(v ?? "").trim();

export async function POST(req) {
  try {
    const caller = await requireUser(req, ["admin", "superadmin"]);
    const body = await req.json();
    const target = await requireOwnReferee(caller, body.uid);

    const name = text(body.name);
    const email = normalizeEmail(body.email);
    const phone = text(body.phone);

    if (!name) throw new ApiError(400, "Ad Soyad boş olamaz.");
    if (!isValidEmail(email)) throw new ApiError(400, "E-posta geçersiz.");

    const db = admin.firestore();
    let loginEmail = loginEmailOf(target);

    if (email !== normalizeEmail(target.email)) {
      // Aynı e-posta, aynı koordinatörün listesinde iki kez olamaz
      const ownerUid = target.ownerUid;
      const dup = await db.collection("users")
        .where("role", "==", "referee")
        .where("ownerUid", "==", ownerUid)
        .where("email", "==", email)
        .limit(2)
        .get();
      if (dup.docs.some((d) => d.id !== body.uid)) {
        throw new ApiError(409, "Bu e-posta listenizdeki başka bir hakemde kayıtlı.");
      }

      // Önce gerçek e-posta denenir; başka hesapta kullanılıyorsa bu koordinatöre özel adres kullanılır
      loginEmail = email;
      try {
        await admin.auth().updateUser(body.uid, { email: loginEmail, displayName: name });
      } catch (e) {
        if (e.code !== "auth/email-already-exists") throw e;
        loginEmail = aliasEmail(email, ownerUid);
        try {
          await admin.auth().updateUser(body.uid, { email: loginEmail, displayName: name });
        } catch (e2) {
          if (e2.code === "auth/email-already-exists") {
            throw new ApiError(409, "Bu e-posta için giriş adresi oluşturulamadı.");
          }
          throw e2;
        }
      }
    } else {
      await admin.auth().updateUser(body.uid, { displayName: name });
    }

    await db.collection("users").doc(body.uid).update({ name, email, loginEmail, phone });

    return NextResponse.json({ success: true });
  } catch (error) {
    return errorResponse(error);
  }
}
