import { NextResponse } from "next/server";
import admin from "firebase-admin";
import { requireUser, requireOwnReferee, errorResponse } from "@/lib/serverAuth";
import { isOwner, withoutOwner } from "@/lib/refereeOwners";

export const runtime = "nodejs";

export async function POST(req) {
  try {
    const caller = await requireUser(req, ["admin", "superadmin"]);
    const { uid } = await req.json();
    const target = await requireOwnReferee(caller, uid);
    const db = admin.firestore();

    // Hakem başka koordinatörlerin listesinde de varsa hesabı silinmez;
    // yalnızca bu koordinatörün listesinden ve turnuvalarından çıkarılır.
    const remaining = withoutOwner(target, caller.uid);
    if (isOwner(target, caller.uid) && remaining.length > 0) {
      const mine = await db.collection("tournaments").where("ownerUid", "==", caller.uid).get();
      const myIds = new Set(mine.docs.map((d) => d.id));
      await db.collection("users").doc(uid).update({
        ownerUids: remaining,
        ownerUid: remaining.includes(target.ownerUid) ? target.ownerUid : remaining[0],
        assignedTournaments: (target.assignedTournaments || []).filter((id) => !myIds.has(id)),
        tournamentTables: Object.fromEntries(
          Object.entries(target.tournamentTables || {}).filter(([id]) => !myIds.has(id))
        ),
      });
      return NextResponse.json({ success: true, unlinked: true });
    }

    await admin.auth().deleteUser(uid);
    await db.collection("users").doc(uid).delete();

    return NextResponse.json({ success: true });
  } catch (error) {
    return errorResponse(error);
  }
}
