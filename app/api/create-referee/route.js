import { NextResponse } from "next/server";
import admin from "firebase-admin";
import { requireUser, ApiError, errorResponse } from "@/lib/serverAuth";
import { aliasEmail, normalizeEmail, isValidEmail } from "@/lib/refereeLogin";

export const runtime = "nodejs";

const auth = admin.auth();
const db = admin.firestore();

export async function POST(req) {
  try {
    const caller = await requireUser(req, ["admin", "superadmin"]);
    const body = await req.json();
    const { password, name, importBatchId } = body;
    const email = normalizeEmail(body.email);
    const phone = body.phone || "";
    const ownerUid = caller.uid; // istemciden gelen değere güvenilmez

    if (!isValidEmail(email)) throw new ApiError(400, "E-posta geçersiz.");

    // Aynı e-posta, aynı koordinatörün listesinde iki kez olamaz
    const own = await db.collection("users")
      .where("role", "==", "referee")
      .where("ownerUid", "==", ownerUid)
      .where("email", "==", email)
      .limit(1)
      .get();
    if (!own.empty) throw new ApiError(409, "Bu hakem zaten listenizde.");

    // E-posta başka bir hesapta kullanılıyorsa bu koordinatöre özel ayrı bir giriş adresi kullanılır
    let loginEmail = email;
    let userRecord;
    try {
      userRecord = await auth.createUser({ email: loginEmail, password, displayName: name });
    } catch (e) {
      if (e.code !== "auth/email-already-exists") throw e;
      loginEmail = aliasEmail(email, ownerUid);
      try {
        userRecord = await auth.createUser({ email: loginEmail, password, displayName: name });
      } catch (e2) {
        if (e2.code === "auth/email-already-exists") {
          throw new ApiError(409, "Bu e-posta için hesap oluşturulamadı. Hakem zaten listenizde olabilir.");
        }
        throw e2;
      }
    }

    await db.collection("users").doc(userRecord.uid).set({
      name,
      email,
      loginEmail,
      role: "referee",
      ownerUid,
      assignedTournaments: [],
      tournamentTables: {},
      phone,
      // toplu aktarımı geri alabilmek için
      ...(typeof importBatchId === "string" && /^imp_\d+$/.test(importBatchId) ? { importBatchId } : {}),
      status: "active",
      isTemporaryPassword: true,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
    });

    return NextResponse.json({ success: true, uid: userRecord.uid, separate: loginEmail !== email });
  } catch (error) {
    return errorResponse(error);
  }
}
