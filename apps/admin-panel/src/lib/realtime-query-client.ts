type InvalidateQueriesArgs = {
  queryKey?: readonly unknown[] | unknown[];
};

type RealtimeQueryClient = {
  invalidateQueries: (_args?: InvalidateQueriesArgs) => Promise<void>;
};

const NO_OP_QUERY_CLIENT: RealtimeQueryClient = {
  invalidateQueries: async () => {
    // Realtime Firestore listeners keep UI data fresh without manual invalidation.
  },
};

export function useQueryClient(): RealtimeQueryClient {
  return NO_OP_QUERY_CLIENT;
}
