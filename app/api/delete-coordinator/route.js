import { NextResponse } from "next/server";
import admin from "firebase-admin";
import { requireUser, requireUid, ApiError, errorResponse } from "@/lib/serverAuth";
import { withoutOwner } from "@/lib/refereeOwners";

export const runtime = "nodejs";

const db = admin.firestore();
const auth = admin.auth();

export async function POST(req) {
    try {
        const caller = await requireUser(req, ["superadmin"]);
        const { uid } = await req.json(); // Silinecek koordinatörün ID'si
        requireUid(uid);
        const target = (await db.collection("users").doc(uid).get()).data();
        if (uid === caller.uid || target?.role === "superadmin") {
            throw new ApiError(403, "Bu hesap silinemez.");
        }

        // 1. Koordinatöre ait tüm TURNUVALARI bul
        const tournamentsSnap = await db.collection("tournaments")
            .where("ownerUid", "==", uid).get();
        
        const tournamentIds = tournamentsSnap.docs.map(d => d.id);

        // 2. Bu turnuvalara bağlı OYUNCULARI ve MAÇLARI sil
        for (const tId of tournamentIds) {
            // Oyuncuları sil
            const playersSnap = await db.collection("players").where("tournamentId", "==", tId).get();
            const pBatch = db.batch();
            playersSnap.forEach(d => pBatch.delete(d.ref));
            await pBatch.commit();

            // Maçları sil
            const matchesSnap = await db.collection("matches").where("tournamentId", "==", tId).get();
            const mBatch = db.batch();
            matchesSnap.forEach(d => mBatch.delete(d.ref) );
            await mBatch.commit();

            // Turnuvanın kendisini sil
            await db.collection("tournaments").doc(tId).delete();
        }

        // 3. Koordinatöre bağlı HAKEMLERİ bul. Başka koordinatörlerde de kayıtlı olanlar silinmez,
        //    yalnızca bu koordinatörden ayrılır; kimseye bağlı kalmayanlar Auth ve Firestore'dan silinir.
        const [legacySnap, listSnap] = await Promise.all([
            db.collection("users").where("role", "==", "referee").where("ownerUid", "==", uid).get(),
            db.collection("users").where("ownerUids", "array-contains", uid).get(),
        ]);
        const refDocs = new Map();
        [...legacySnap.docs, ...listSnap.docs].forEach(d => {
            if (d.data().role === "referee") refDocs.set(d.id, d);
        });
        const goneTournaments = new Set(tournamentIds);

        for (const refDoc of refDocs.values()) {
            const data = refDoc.data();
            const remaining = withoutOwner(data, uid);
            if (remaining.length > 0) {
                await refDoc.ref.update({
                    ownerUids: remaining,
                    ownerUid: remaining.includes(data.ownerUid) ? data.ownerUid : remaining[0],
                    assignedTournaments: (data.assignedTournaments || []).filter(id => !goneTournaments.has(id)),
                    tournamentTables: Object.fromEntries(
                        Object.entries(data.tournamentTables || {}).filter(([id]) => !goneTournaments.has(id))
                    ),
                });
                continue;
            }
            try {
                await auth.deleteUser(refDoc.id); // Hakemi Auth'dan sil
            } catch (e) { console.log("Hakem zaten Auth'da yok"); }
            await refDoc.ref.delete(); // Hakemi Firestore'dan sil
        }

        // 4. Koordinatörü Authentication'dan (Google/Mail girişinden) sil
        try {
            await auth.deleteUser(uid);
        } catch (e) {
            console.log("Kullanıcı zaten Auth'da yok");
        }

        // 5. Koordinatörün kendi profil belgesini Firestore'dan sil
        await db.collection("users").doc(uid).delete();

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error("TAM SİLME HATASI:", error);
        return errorResponse(error);
    }
}