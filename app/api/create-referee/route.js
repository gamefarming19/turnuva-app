import { NextResponse } from "next/server";
import admin from "firebase-admin";
import { requireUser, errorResponse } from "@/lib/serverAuth";

export const runtime = "nodejs";

const auth = admin.auth();
const db = admin.firestore();

export async function POST(req) {
  try {
    const caller = await requireUser(req, ["admin", "superadmin"]);
    const { email, password, name, phone, importBatchId } = await req.json();
    const ownerUid = caller.uid; // istemciden gelen değere güvenilmez
    const userRecord = await auth.createUser({
      email,
      password,
      displayName: name,
    });

await db.collection("users").doc(userRecord.uid).set({
  name: name,
  email: email,
  role: "referee",
  ownerUid: ownerUid,
  assignedTournaments: [],
  tournamentTables: {},
  phone: phone || "",
  // toplu aktarımı geri alabilmek için
  ...(typeof importBatchId === "string" && /^imp_\d+$/.test(importBatchId) ? { importBatchId } : {}),
  status: "active",
  isTemporaryPassword: true, // 👈 BU SATIR MUTLAKA OLMALI
  createdAt: admin.firestore.FieldValue.serverTimestamp(),
});

    return NextResponse.json({ success: true, uid: userRecord.uid });
  } catch (error) {
    return errorResponse(error);
  }
}