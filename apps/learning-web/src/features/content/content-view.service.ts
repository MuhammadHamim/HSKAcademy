import { collection, doc, getDocs, setDoc } from "firebase/firestore";
import { firebaseAuth, firestoreDb } from "@/lib/firebase/client";

export type LearnerContentType = "story" | "test-paper";

type ContentViewRecord = {
  contentId?: unknown;
  contentType?: unknown;
};

const CONTENT_VIEWS_COLLECTION = "contentViews";

function viewDocumentId(contentType: LearnerContentType, contentId: string) {
  return `${contentType}_${encodeURIComponent(contentId)}`;
}

export async function listViewedContent(
  contentType: LearnerContentType,
): Promise<Set<string>> {
  const user = firebaseAuth.currentUser;
  if (!user) return new Set();

  const snapshot = await getDocs(
    collection(firestoreDb, "users", user.uid, CONTENT_VIEWS_COLLECTION),
  );
  return new Set(
    snapshot.docs.flatMap((item) => {
      const data = item.data() as ContentViewRecord;
      return data.contentType === contentType &&
        typeof data.contentId === "string"
        ? [data.contentId]
        : [];
    }),
  );
}

export async function markContentViewed(
  contentType: LearnerContentType,
  contentId: string,
) {
  const user = firebaseAuth.currentUser;
  if (!user || !contentId.trim()) return;

  await setDoc(
    doc(
      firestoreDb,
      "users",
      user.uid,
      CONTENT_VIEWS_COLLECTION,
      viewDocumentId(contentType, contentId),
    ),
    {
      contentId,
      contentType,
      viewedAt: new Date().toISOString(),
    },
    { merge: true },
  );
}
