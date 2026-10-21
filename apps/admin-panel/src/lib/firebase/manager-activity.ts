import {
  addDoc,
  collection,
  doc,
  getDoc,
  serverTimestamp,
} from "firebase/firestore";
import { firebaseAuth, firestoreDb } from "@/lib/firebase/client";

type ManagerActivityInput = {
  action: "create" | "update" | "delete" | "publish" | "import" | "upload";
  resource: string;
  resourceId?: string;
  details?: Record<string, unknown>;
};

export async function recordManagerActivity(
  input: ManagerActivityInput,
): Promise<void> {
  const user = firebaseAuth.currentUser;
  if (!user) return;

  const token = await user.getIdTokenResult();
  if (token.claims.admin === true || token.claims.role === "admin") return;

  const profile = await getDoc(doc(firestoreDb, "users", user.uid));
  if (!profile.exists() || profile.data().managerStatus !== "approved") return;

  await addDoc(collection(firestoreDb, "managerActivity"), {
    actorUid: user.uid,
    actorEmail: user.email ?? "",
    actorName: user.displayName ?? user.email ?? "Manager",
    action: input.action,
    resource: input.resource,
    ...(input.resourceId ? { resourceId: input.resourceId } : {}),
    ...(input.details ? { details: input.details } : {}),
    createdAt: serverTimestamp(),
  });
}
