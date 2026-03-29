import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

type ExpandedMap = Record<string, boolean>;

type AdminNavigationStore = {
  expandedSections: ExpandedMap;
  expandedItems: ExpandedMap;
  ensureDefaults: (
    sectionDefaults: ExpandedMap,
    itemDefaults: ExpandedMap,
  ) => void;
  toggleSection: (sectionId: string) => void;
  toggleItem: (itemKey: string) => void;
  expandSections: (sectionIds: string[]) => void;
  expandItems: (itemKeys: string[]) => void;
};

const NOOP_STORAGE = {
  getItem: () => null,
  setItem: () => undefined,
  removeItem: () => undefined,
};

function resolveStorage() {
  if (typeof window === "undefined") {
    return NOOP_STORAGE;
  }

  return window.localStorage;
}

function addMissingDefaults(
  current: ExpandedMap,
  defaults: ExpandedMap,
): ExpandedMap | null {
  const next: ExpandedMap = { ...current };
  let changed = false;

  for (const [key, value] of Object.entries(defaults)) {
    if (Object.prototype.hasOwnProperty.call(next, key)) {
      continue;
    }

    next[key] = value;
    changed = true;
  }

  return changed ? next : null;
}

export const useAdminNavigationStore = create<AdminNavigationStore>()(
  persist(
    (set) => ({
      expandedSections: {},
      expandedItems: {},
      ensureDefaults: (sectionDefaults, itemDefaults) => {
        set((state) => {
          const nextSections = addMissingDefaults(
            state.expandedSections,
            sectionDefaults,
          );
          const nextItems = addMissingDefaults(
            state.expandedItems,
            itemDefaults,
          );

          if (!nextSections && !nextItems) {
            return state;
          }

          return {
            expandedSections: nextSections ?? state.expandedSections,
            expandedItems: nextItems ?? state.expandedItems,
          };
        });
      },
      toggleSection: (sectionId) => {
        set((state) => ({
          expandedSections: {
            ...state.expandedSections,
            [sectionId]: !state.expandedSections[sectionId],
          },
        }));
      },
      toggleItem: (itemKey) => {
        set((state) => ({
          expandedItems: {
            ...state.expandedItems,
            [itemKey]: !state.expandedItems[itemKey],
          },
        }));
      },
      expandSections: (sectionIds) => {
        set((state) => {
          if (sectionIds.length === 0) {
            return state;
          }

          const next = { ...state.expandedSections };
          let changed = false;

          for (const sectionId of sectionIds) {
            if (!next[sectionId]) {
              next[sectionId] = true;
              changed = true;
            }
          }

          return changed
            ? {
                expandedSections: next,
              }
            : state;
        });
      },
      expandItems: (itemKeys) => {
        set((state) => {
          if (itemKeys.length === 0) {
            return state;
          }

          const next = { ...state.expandedItems };
          let changed = false;

          for (const itemKey of itemKeys) {
            if (!next[itemKey]) {
              next[itemKey] = true;
              changed = true;
            }
          }

          return changed
            ? {
                expandedItems: next,
              }
            : state;
        });
      },
    }),
    {
      name: "hsk-admin-navigation",
      storage: createJSONStorage(resolveStorage),
      partialize: (state) => ({
        expandedSections: state.expandedSections,
        expandedItems: state.expandedItems,
      }),
    },
  ),
);
