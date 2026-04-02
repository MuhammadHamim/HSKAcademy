import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  BookText,
  BookOpen,
  ChevronRight,
  Compass,
  GraduationCap,
  Home,
  LibraryBig,
  LogOut,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { logoutAuth, preloadDictionarySearch } from "@repo/queries";
import {
  Link,
  NavLink,
  Outlet,
  useLocation,
  useNavigate,
  useNavigation,
} from "react-router";
import { toast } from "sonner";
import {
  PageSkeleton,
  type SkeletonVariant,
} from "../components/loading/PageSkeleton";
import { queryClient } from "@/lib/query-client";
import { useLearnerAuthStore } from "@/stores/learnerAuth.store";
import { requestDictionaryModalOpen } from "@/features/dictionary/components/dictionary-modal-events";
import { preloadLearningRoute } from "@/Route/route-preload";

const loadFloatingDictionarySearch = () =>
  import("@/features/dictionary/components/FloatingDictionarySearch");

const LazyFloatingDictionarySearch = lazy(async () => {
  const module = await loadFloatingDictionarySearch();
  return { default: module.FloatingDictionarySearch };
});

const RAIL_LINKS = [
  {
    to: "/",
    label: "Dashboard",
    hint: "Workspace",
    icon: Home,
  },
  {
    to: "/courses",
    label: "Courses",
    hint: "Lesson Tracks",
    icon: LibraryBig,
  },
  {
    to: "/profile",
    label: "Profile",
    hint: "Progress",
    icon: UserRound,
  },
] as const;

type RailItem = {
  to: string;
  label: string;
  hint: string;
  icon: LucideIcon;
};

function getSkeletonVariant(pathname: string): SkeletonVariant {
  if (pathname.startsWith("/course/") && pathname.includes("/lesson/")) {
    return "lesson";
  }
  if (pathname.startsWith("/course/")) {
    return "course";
  }
  if (pathname.startsWith("/courses")) {
    return "courses";
  }
  return "home";
}

function RailLink({ item }: { item: RailItem }) {
  const Icon = item.icon;

  return (
    <NavLink
      to={item.to}
      end={item.to === "/"}
      onMouseEnter={() => {
        preloadLearningRoute(item.to);
      }}
      onFocus={() => {
        preloadLearningRoute(item.to);
      }}
      className={({ isActive }) =>
        [
          "group flex cursor-pointer items-center gap-3 rounded-md border px-3 py-2.5 text-sm transition-all duration-200",
          isActive
            ? "border-red-300/70 bg-red-50 text-red-700 shadow-sm"
            : "border-transparent bg-transparent text-stone-600 hover:border-red-200/70 hover:bg-red-50/70 hover:text-red-700",
        ].join(" ")
      }
    >
      <span
        className="grid h-8 w-8 place-items-center rounded-md border border-stone-200 bg-white text-stone-700 group-hover:text-red-700"
        aria-hidden
      >
        <Icon size={15} />
      </span>
      <span className="mr-auto grid gap-0.5">
        <span className="text-sm font-semibold leading-none">{item.label}</span>
        <span className="text-xs text-stone-500">{item.hint}</span>
      </span>
      <Compass size={14} className="opacity-60" aria-hidden />
    </NavLink>
  );
}

function MobileRailLink({ item }: { item: RailItem }) {
  const Icon = item.icon;

  return (
    <NavLink
      to={item.to}
      end={item.to === "/"}
      onMouseEnter={() => {
        preloadLearningRoute(item.to);
      }}
      onFocus={() => {
        preloadLearningRoute(item.to);
      }}
      className={({ isActive }) =>
        [
          "flex min-h-14 flex-col items-center justify-center gap-1 rounded-md border px-2 py-1 text-center transition-all duration-200",
          isActive
            ? "border-red-300/70 bg-red-50 text-red-700 shadow-sm"
            : "border-stone-200 bg-white text-stone-600 hover:border-red-200 hover:bg-red-50/70 hover:text-red-700",
        ].join(" ")
      }
    >
      <Icon size={15} aria-hidden />
      <span className="text-[11px] font-semibold leading-none">
        {item.label}
      </span>
    </NavLink>
  );
}

export function RootLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const navigation = useNavigation();
  const [isDictionaryMounted, setIsDictionaryMounted] = useState(false);
  const hasScheduledDictionaryPreload = useRef(false);
  const hasInteractionPreloadedDictionary = useRef(false);
  const accessToken = useLearnerAuthStore((state) => state.accessToken);
  const learner = useLearnerAuthStore((state) => state.user);
  const setAccessToken = useLearnerAuthStore((state) => state.setAccessToken);
  const clearSession = useLearnerAuthStore((state) => state.clearSession);
  const isLoading = navigation.state === "loading";
  const loadingTargetPath = navigation.location?.pathname ?? location.pathname;

  useEffect(() => {
    const handleExpired = () => {
      clearSession();
      toast.info("Continue as guest", {
        description: "Login to sync progress across devices.",
        action: {
          label: "Login",
          onClick: () => {
            navigate("/login", {
              state: { from: { pathname: location.pathname } },
            });
          },
        },
      });
    };

    const handleTokenRefreshed = (event: Event) => {
      const detail = (event as CustomEvent<{ accessToken?: string }>).detail;
      const refreshedAccessToken = detail?.accessToken;

      if (
        typeof refreshedAccessToken === "string" &&
        refreshedAccessToken.trim().length > 0
      ) {
        setAccessToken(refreshedAccessToken);
      }
    };

    window.addEventListener("auth:expired", handleExpired);
    window.addEventListener(
      "auth:token-refreshed",
      handleTokenRefreshed as EventListener,
    );
    return () => {
      window.removeEventListener("auth:expired", handleExpired);
      window.removeEventListener(
        "auth:token-refreshed",
        handleTokenRefreshed as EventListener,
      );
    };
  }, [clearSession, location.pathname, navigate, setAccessToken]);

  const warmDictionary = useCallback(() => {
    void loadFloatingDictionarySearch().catch(() => {
      // Keep UI responsive if code preload fails.
    });

    void preloadDictionarySearch(queryClient).catch(() => {
      // Interactive search still falls back to on-demand loading.
    });
  }, []);

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      hasScheduledDictionaryPreload.current
    ) {
      return;
    }

    hasScheduledDictionaryPreload.current = true;
    let cancelled = false;

    const startPreload = () => {
      if (cancelled) {
        return;
      }

      warmDictionary();
    };

    const idleWindow = window as Window & {
      requestIdleCallback?: (
        callback: () => void,
        options?: { timeout: number },
      ) => number;
      cancelIdleCallback?: (handle: number) => void;
    };

    if (typeof idleWindow.requestIdleCallback === "function") {
      const idleHandle = idleWindow.requestIdleCallback(
        () => {
          startPreload();
        },
        { timeout: 2500 },
      );

      return () => {
        cancelled = true;
        if (typeof idleWindow.cancelIdleCallback === "function") {
          idleWindow.cancelIdleCallback(idleHandle);
        }
      };
    }

    const timeoutHandle = window.setTimeout(startPreload, 1200);

    return () => {
      cancelled = true;
      window.clearTimeout(timeoutHandle);
    };
  }, [warmDictionary]);

  const handleDictionaryIntent = useCallback(() => {
    if (hasInteractionPreloadedDictionary.current) {
      return;
    }

    hasInteractionPreloadedDictionary.current = true;
    warmDictionary();
  }, [warmDictionary]);

  const handleOpenDictionary = useCallback(() => {
    handleDictionaryIntent();
    setIsDictionaryMounted(true);
    requestDictionaryModalOpen();
  }, [handleDictionaryIntent]);

  async function onLogout() {
    try {
      await logoutAuth(accessToken);
    } catch {
      // Local session should always be cleared even if API logout fails.
    } finally {
      clearSession();
      toast.info("Logged out", {
        description: "You can keep learning as a guest.",
        action: {
          label: "Login",
          onClick: () => {
            navigate("/login");
          },
        },
      });
      navigate("/", { replace: true });
    }
  }

  return (
    <div className="min-h-screen bg-linear-to-b from-orange-50 via-amber-50 to-rose-50 text-stone-900 lg:grid lg:grid-cols-[17rem_1fr]">
      <aside
        className="sticky top-0 hidden h-screen flex-col gap-4 overflow-y-auto border-r border-stone-200/80 bg-white/80 p-4 backdrop-blur lg:flex"
        aria-label="Primary"
      >
        <div className="flex items-center gap-3 rounded-md border border-stone-200 bg-white p-3 shadow-sm">
          <div
            className="grid h-9 w-9 place-items-center rounded-md bg-red-600 text-white"
            aria-hidden
          >
            <GraduationCap size={18} />
          </div>
          <div>
            <p className="text-sm font-extrabold leading-none">HSK Academy</p>
            <span className="mt-1 block text-[11px] font-semibold uppercase tracking-[0.16em] text-stone-500">
              Learner Portal
            </span>
          </div>
        </div>

        <nav className="grid gap-3" aria-label="Learning Navigation">
          <section className="rounded-md border border-stone-200/80 bg-amber-50/70 p-2">
            <button
              type="button"
              className="flex w-full cursor-pointer items-center justify-between rounded-md bg-white/80 px-2.5 py-2 text-sm font-bold text-red-700 transition-colors hover:bg-red-50/70"
              aria-expanded
            >
              <span>Learning</span>
              <ChevronRight size={14} className="rotate-90" />
            </button>

            <div className="mt-2 grid gap-1.5">
              {RAIL_LINKS.map((item) => (
                <RailLink key={item.to} item={item} />
              ))}
            </div>
          </section>
        </nav>

        <div
          className="mt-auto inline-flex items-center gap-2 self-start rounded-md border border-stone-200 bg-white px-3 py-1.5 text-xs text-stone-600"
          role="status"
          aria-live="polite"
        >
          <span className="h-2 w-2 rounded-md bg-emerald-500" aria-hidden />
          Learner mode
        </div>
      </aside>

      <div className="min-w-0">
        <div className="sticky top-0 z-20 border-b border-stone-200/80 bg-white/85 backdrop-blur">
          <div
            className={[
              "h-1 w-full bg-linear-to-r from-red-500 via-amber-400 to-rose-500 transition-opacity duration-150",
              isLoading ? "opacity-100 animate-loading-bar" : "opacity-0",
            ].join(" ")}
            aria-hidden
          />
          <header className="mx-auto flex min-h-16 w-full items-center justify-between gap-3 px-4 py-2 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <p className="truncate text-sm font-extrabold">HSK Academy</p>
              <p className="hidden text-xs font-semibold uppercase tracking-[0.14em] text-stone-500 sm:block">
                Learning Workspace
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2">
              <div
                className="hidden items-center gap-2 rounded-md border border-stone-200 bg-white px-3 py-1.5 text-xs text-stone-600 sm:inline-flex"
                role="status"
                aria-live="polite"
              >
                <BookOpen size={14} aria-hidden />
                Structured lesson flow
              </div>

              <button
                type="button"
                className="group relative inline-flex h-9 w-9 items-center justify-center rounded-md border border-orange-300/80 bg-linear-to-br from-amber-300 via-orange-400 to-red-500 text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:scale-105"
                onMouseEnter={handleDictionaryIntent}
                onFocus={handleDictionaryIntent}
                onPointerDown={handleDictionaryIntent}
                onClick={() => {
                  handleOpenDictionary();
                }}
                aria-label="Open Chinese dictionary"
                title="Open Chinese dictionary"
              >
                <span
                  className="pointer-events-none absolute inset-0 rounded-md bg-linear-to-br from-amber-300/40 to-red-500/35 opacity-80 blur-[1px]"
                  aria-hidden
                />
                <BookText size={15} className="relative" aria-hidden />
              </button>

              {accessToken ? (
                <>
                  <Link
                    to="/profile"
                    className="inline-flex h-9 max-w-42 items-center gap-2 rounded-md border border-stone-200 bg-white px-3 text-xs font-semibold text-stone-700 transition hover:border-red-200 hover:text-red-700"
                  >
                    <UserRound size={14} aria-hidden />
                    <span className="truncate">
                      {learner?.name ?? "Profile"}
                    </span>
                  </Link>
                  <button
                    type="button"
                    className="inline-flex h-9 items-center gap-2 rounded-md border border-red-700 bg-red-600 px-3 text-xs font-semibold text-white transition hover:bg-red-700"
                    onClick={() => {
                      void onLogout();
                    }}
                  >
                    <LogOut size={14} aria-hidden />
                    Logout
                  </button>
                </>
              ) : (
                <>
                  <Link
                    to="/login"
                    className="inline-flex h-9 items-center rounded-md border border-stone-300 bg-white px-3 text-xs font-semibold text-stone-700 transition hover:border-red-200 hover:text-red-700"
                  >
                    Login
                  </Link>
                  <Link
                    to="/register"
                    className="inline-flex h-9 items-center rounded-md border border-red-700 bg-red-600 px-3 text-xs font-semibold text-white transition hover:bg-red-700"
                  >
                    Register
                  </Link>
                </>
              )}
            </div>
          </header>
        </div>

        <main className="mx-auto w-full px-4 py-4 pb-24 sm:px-6 sm:py-6 sm:pb-24 lg:px-8 lg:pb-8">
          <div
            key={isLoading ? `loading:${loadingTargetPath}` : location.pathname}
            className="animate-page-enter"
          >
            {isLoading ? (
              <PageSkeleton variant={getSkeletonVariant(loadingTargetPath)} />
            ) : (
              <Outlet />
            )}
          </div>
        </main>

        <nav
          className="fixed inset-x-0 bottom-0 z-30 border-t border-stone-200 bg-white/95 px-2 py-2 pb-[calc(env(safe-area-inset-bottom)+0.45rem)] shadow-[0_-8px_20px_rgba(0,0,0,0.06)] backdrop-blur lg:hidden"
          aria-label="Primary Navigation"
        >
          <div className="mx-auto grid w-full max-w-xl grid-cols-3 gap-1">
            {RAIL_LINKS.map((item) => (
              <MobileRailLink key={item.to} item={item} />
            ))}
          </div>
        </nav>

        <div className="fixed bottom-22 right-3 z-40 lg:bottom-6 lg:right-6">
          <button
            type="button"
            className="group relative inline-flex h-12 w-12 items-center justify-center rounded-md border border-orange-300/80 bg-linear-to-br from-amber-300 via-orange-400 to-red-500 text-white shadow-lg transition-all duration-200 hover:-translate-y-0.5 hover:scale-105"
            onMouseEnter={handleDictionaryIntent}
            onFocus={handleDictionaryIntent}
            onPointerDown={handleDictionaryIntent}
            onClick={() => {
              handleOpenDictionary();
            }}
            aria-label="Open Chinese dictionary"
            title="Open Chinese dictionary"
          >
            <span
              className="pointer-events-none absolute -inset-1 rounded-md bg-linear-to-br from-amber-200 via-orange-300 to-red-400 opacity-65 blur-sm transition-opacity duration-200 group-hover:opacity-95"
              aria-hidden
            />
            <span
              className="pointer-events-none absolute -inset-1 rounded-md border border-amber-300/80 animate-pulse"
              aria-hidden
            />
            <BookText
              size={18}
              className="relative drop-shadow-xs"
              aria-hidden
            />
          </button>
        </div>

        {isDictionaryMounted ? (
          <Suspense fallback={null}>
            <LazyFloatingDictionarySearch hideTriggerButton />
          </Suspense>
        ) : null}
      </div>
    </div>
  );
}
