import { NextResponse } from "next/server";
import admin from "firebase-admin";
import { requireUser, ApiError, errorResponse } from "@/lib/serverAuth";
import { ownersOf } from "@/lib/refereeOwners";

export const runtime = "nodejs";

const auth = admin.auth();
const db = admin.firestore();

// E-posta başka bir koordinatörün hakemi olarak zaten kayıtlıysa yeni hesap açılmaz;
// mevcut hakem bu koordinatörün listesine bağlanır (şifre, ad ve giriş bilgileri değişmez).
async function linkExistingReferee(email, ownerUid, phone) {
  const existing = await auth.getUserByEmail(email);
  const ref = db.collection("users").doc(existing.uid);

  const data = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const d = snap.data();
    if (!d || d.role !== "referee") {
      throw new ApiError(409, "Bu e-posta hakem dışında bir hesapta kayıtlı.");
    }
    const owners = ownersOf(d);
    if (owners.includes(ownerUid)) {
      throw new ApiError(409, "Bu hakem zaten listenizde.");
    }
    tx.update(ref, {
      ownerUids: [...owners, ownerUid],
      ...(phone && !d.phone ? { phone } : {}),
    });
    return d;
  });

  return NextResponse.json({ success: true, uid: existing.uid, linked: true, name: data.name || "" });
}

export async function POST(req) {
  try {
    const caller = await requireUser(req, ["admin", "superadmin"]);
    const body = await req.json();
    const { password, name, importBatchId } = body;
    const email = String(body.email ?? "").trim().toLowerCase();
    const phone = body.phone || "";
    const ownerUid = caller.uid; // istemciden gelen değere güvenilmez

    let userRecord;
    try {
      userRecord = await auth.createUser({ email, password, displayName: name });
    } catch (e) {
      if (e.code === "auth/email-already-exists") {
        return await linkExistingReferee(email, ownerUid, phone);
      }
      throw e;
    }

    await db.collection("users").doc(userRecord.uid).set({
      name,
      email,
      role: "referee",
      ownerUid,
      ownerUids: [ownerUid],
      assignedTournaments: [],
      tournamentTables: {},
      phone,
      // toplu aktarımı geri alabilmek için
      ...(typeof importBatchId === "string" && /^imp_\d+$/.test(importBatchId) ? { importBatchId } : {}),
      status: "active",
      isTemporaryPassword: true,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
    });

    return NextResponse.json({ success: true, uid: userRecord.uid, linked: false });
  } catch (error) {
    return errorResponse(error);
  }
}
