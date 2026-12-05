import { NextResponse } from "next/server";
import admin from "firebase-admin";
import { requireUser, requireOwnReferee, errorResponse } from "@/lib/serverAuth";

export const runtime = "nodejs";

export async function POST(req) {
  try {
    const caller = await requireUser(req, ["admin", "superadmin"]);
    const { uid } = await req.json();
    await requireOwnReferee(caller, uid);

    await admin.auth().deleteUser(uid);
    await admin.firestore().collection("users").doc(uid).delete();

    return NextResponse.json({ success: true });
  } catch (error) {
    return errorResponse(error);
  }
}