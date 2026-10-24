import { useEffect, useState } from "react";
import type { ISupportThread } from "@repo/types";
import { subscribeToAdminSupportThreads } from "../services/firestore-admin-support.service";

export function useAdminSupportThreads() {
  const [threads, setThreads] = useState<ISupportThread[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    setLoading(true);

    return subscribeToAdminSupportThreads({
      onThreads: (nextThreads) => {
        setThreads(nextThreads);
        setLoading(false);
        setError(null);
      },
      onError: (caughtError) => {
        setError(caughtError);
        setLoading(false);
      },
    });
  }, []);

  return { threads, loading, error };
}
