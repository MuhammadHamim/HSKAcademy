import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { gsap } from "gsap";
import {
  BookText,
  ChevronRight,
  Compass,
  GraduationCap,
  Home,
  LibraryBig,
  LogOut,
  MessageSquare,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import {
  logoutAuth,
  preloadDictionaryDataset,
  preloadDictionarySearch,
} from "@repo/queries";
import {
  Link,
  NavLink,
  Outlet,
  useLocation,
  useNavigate,
  useNavigationType,
  useNavigation,
} from "react-router";
import { toast } from "sonner";
import {
  PageSkeleton,
  type SkeletonVariant,
} from "../components/loading/PageSkeleton";
import { prefersReducedMotion } from "@/lib/motion";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { queryClient } from "@/lib/query-client";
import { useLearnerAuthStore } from "@/stores/learnerAuth.store";
import { requestDictionaryModalOpen } from "@/features/dictionary/components/dictionary-modal-events";
import { SelectionDictionaryAction } from "@/features/dictionary/components/SelectionDictionaryAction";
import { preloadLearningRoute } from "@/Route/route-preload";
import { LearnerFeedbackModal } from "@/features/feedback/components/LearnerFeedbackModal";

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

type DictionaryWarmupOptions = {
  datasetMode?: "none" | "hsk-only" | "full";
};

const STARTUP_DICTIONARY_PRELOAD_DELAY_MS = 2_500;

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
            ? "border-red-300/70 bg-red-50 text-red-700 shadow-sm dark:border-[#00B7C2]/70 dark:bg-[#64748B]/18 dark:text-[#BFDBFE] dark:shadow-[0_10px_24px_rgba(0,183,194,0.26)]"
            : "border-transparent bg-transparent text-stone-600 hover:border-red-200/70 hover:bg-red-50/70 hover:text-red-700 dark:text-slate-300 dark:hover:border-[#BFDBFE]/60 dark:hover:bg-[#1DA1F2]/20 dark:hover:text-[#BFDBFE]",
        ].join(" ")
      }
    >
      <span
        className="grid h-8 w-8 place-items-center rounded-md border border-stone-200 bg-white text-stone-700 group-hover:text-red-700 dark:border-[#1DA1F2]/45 dark:bg-[#0F1F38] dark:text-[#8CCBFF] dark:group-hover:border-[#BFDBFE]/70 dark:group-hover:bg-[#16304F] dark:group-hover:text-[#BFDBFE]"
        aria-hidden
      >
        <Icon size={15} />
      </span>
      <span className="mr-auto grid gap-0.5">
        <span className="text-sm font-semibold leading-none">{item.label}</span>
        <span className="text-xs text-stone-500 dark:text-slate-400">
          {item.hint}
        </span>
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

function getDisplayInitials(name: string): string {
  const normalizedName = name.trim();
  if (!normalizedName) {
    return "G";
  }

  const parts = normalizedName.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return parts[0]?.slice(0, 2).toUpperCase() ?? "G";
  }

  const firstInitial = parts[0]?.[0] ?? "";
  const secondInitial = parts[1]?.[0] ?? "";
  const initials = `${firstInitial}${secondInitial}`.toUpperCase();
  return initials || "G";
}

export function RootLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const navigationType = useNavigationType();
  const navigation = useNavigation();
  const [isDictionaryMounted, setIsDictionaryMounted] = useState(false);
  const [isFeedbackModalOpen, setIsFeedbackModalOpen] = useState(false);
  const [isDesktopAccountMenuOpen, setIsDesktopAccountMenuOpen] =
    useState(false);
  const [isMobileAccountMenuOpen, setIsMobileAccountMenuOpen] = useState(false);
  const hasScheduledDictionaryPreload = useRef(false);
  const hasInteractionPreloadedDictionary = useRef(false);
  const hasAnimatedShellRef = useRef(false);
  const desktopRailRef = useRef<HTMLElement | null>(null);
  const topBarRef = useRef<HTMLDivElement | null>(null);
  const desktopAccountMenuRef = useRef<HTMLDivElement | null>(null);
  const mobileAccountMenuRef = useRef<HTMLDivElement | null>(null);
  const outletTransitionRef = useRef<HTMLDivElement | null>(null);
  const accessToken = useLearnerAuthStore((state) => state.accessToken);
  const learner = useLearnerAuthStore((state) => state.user);
  const setAccessToken = useLearnerAuthStore((state) => state.setAccessToken);
  const clearSession = useLearnerAuthStore((state) => state.clearSession);
  const isLoading = navigation.state === "loading";
  const loadingTargetPath = navigation.location?.pathname ?? location.pathname;
  const isAuthenticated = accessToken.trim().length > 0;
  const learnerName = isAuthenticated ? learner?.name.trim() || "Learner" : "";
  const learnerEmail = isAuthenticated
    ? learner?.email.trim() || "Signed in"
    : "";
  const accountInitials = getDisplayInitials(learnerName || "Learner");

  useEffect(() => {
    const rail = desktopRailRef.current;
    const topBar = topBarRef.current;
    const shellTargets = [rail, topBar].filter(
      (element): element is HTMLElement => Boolean(element),
    );

    if (shellTargets.length === 0) {
      return;
    }

    if (prefersReducedMotion()) {
      gsap.set(shellTargets, {
        clearProps: "opacity,visibility,transform",
      });
      hasAnimatedShellRef.current = true;
      return;
    }

    if (hasAnimatedShellRef.current) {
      gsap.set(shellTargets, {
        clearProps: "opacity,visibility,transform",
      });
      return;
    }

    gsap.set(shellTargets, {
      clearProps: "opacity,visibility,transform",
    });

    const timeline = gsap.timeline({
      defaults: {
        ease: "power3.out",
      },
    });

    if (rail) {
      timeline.fromTo(
        rail,
        {
          autoAlpha: 0,
          x: -20,
        },
        {
          autoAlpha: 1,
          x: 0,
          duration: 0.48,
          clearProps: "transform,opacity,visibility",
        },
      );
    }

    if (topBar) {
      timeline.fromTo(
        topBar,
        {
          autoAlpha: 0,
          y: -12,
        },
        {
          autoAlpha: 1,
          y: 0,
          duration: 0.4,
          clearProps: "transform,opacity,visibility",
        },
        rail ? "-=0.26" : 0,
      );
    }

    timeline.eventCallback("onComplete", () => {
      hasAnimatedShellRef.current = true;
    });

    return () => {
      timeline.kill();
      gsap.set(shellTargets, {
        clearProps: "opacity,visibility,transform",
      });
    };
  }, []);

  useEffect(() => {
    if (!isDesktopAccountMenuOpen && !isMobileAccountMenuOpen) {
      return;
    }

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) {
        return;
      }

      const clickedDesktopMenu =
        desktopAccountMenuRef.current?.contains(target) ?? false;
      const clickedMobileMenu =
        mobileAccountMenuRef.current?.contains(target) ?? false;

      if (clickedDesktopMenu || clickedMobileMenu) {
        return;
      }

      setIsDesktopAccountMenuOpen(false);
      setIsMobileAccountMenuOpen(false);
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") {
        return;
      }

      setIsDesktopAccountMenuOpen(false);
      setIsMobileAccountMenuOpen(false);
    };

    window.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleEscape);

    return () => {
      window.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleEscape);
    };
  }, [isDesktopAccountMenuOpen, isMobileAccountMenuOpen]);

  useEffect(() => {
    setIsDesktopAccountMenuOpen(false);
    setIsMobileAccountMenuOpen(false);
  }, [location.pathname]);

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

  const warmDictionary = useCallback(
    (options?: DictionaryWarmupOptions) => {
      const datasetMode = options?.datasetMode ?? "none";

      void loadFloatingDictionarySearch().catch(() => {
        // Keep UI responsive if code preload fails.
      });

      void preloadDictionarySearch(queryClient).catch(() => {
        // Interactive search still falls back to on-demand loading.
      });

      if (datasetMode === "none") {
        return;
      }

      void preloadDictionaryDataset({
        hskOnly: datasetMode === "hsk-only",
      }).catch(() => {
        // Keep dictionary usable via on-demand server search when dataset preload fails.
      });
    },
    [queryClient],
  );

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      hasScheduledDictionaryPreload.current
    ) {
      return;
    }

    let cancelled = false;

    const startPreload = () => {
      if (cancelled || hasScheduledDictionaryPreload.current) {
        return;
      }

      hasScheduledDictionaryPreload.current = true;
      warmDictionary({ datasetMode: "hsk-only" });
    };

    let timeoutHandle: number | null = null;

    const scheduleAfterLoad = () => {
      if (cancelled) {
        return;
      }

      timeoutHandle = window.setTimeout(
        startPreload,
        STARTUP_DICTIONARY_PRELOAD_DELAY_MS,
      );
    };

    if (document.readyState === "complete") {
      scheduleAfterLoad();
    } else {
      window.addEventListener("load", scheduleAfterLoad, { once: true });
    }

    return () => {
      cancelled = true;
      if (timeoutHandle !== null) {
        window.clearTimeout(timeoutHandle);
      }
      window.removeEventListener("load", scheduleAfterLoad);
    };
  }, [warmDictionary]);

  useEffect(() => {
    const routeViewport = outletTransitionRef.current;
    if (!routeViewport || isLoading || prefersReducedMotion()) {
      return;
    }

    const direction = navigationType === "POP" ? -1 : 1;
    const entryOffsetX = direction * 16;

    const motionItems = Array.from(
      routeViewport.querySelectorAll<HTMLElement>("[data-motion-item]"),
    );
    const transitionTargets =
      motionItems.length > 0
        ? motionItems
        : Array.from(routeViewport.children).filter(
            (node): node is HTMLElement => node instanceof HTMLElement,
          );

    const heroTargets = transitionTargets.filter((item, index) => {
      if (index === 0) {
        return true;
      }

      return Boolean(item.querySelector("h1, h2"));
    });

    const heroTargetSet = new Set(heroTargets);
    const bodyTargets = transitionTargets.filter(
      (item) => !heroTargetSet.has(item),
    );

    const timeline = gsap.timeline({
      defaults: {
        ease: "power3.out",
      },
    });

    gsap.killTweensOf(routeViewport);
    if (transitionTargets.length > 0) {
      gsap.killTweensOf(transitionTargets);
    }

    timeline.fromTo(
      routeViewport,
      {
        autoAlpha: 0,
        y: 8,
        x: entryOffsetX,
        scale: 0.994,
        filter: "blur(6px)",
      },
      {
        autoAlpha: 1,
        y: 0,
        x: 0,
        scale: 1,
        filter: "blur(0px)",
        duration: 0.34,
        ease: "power2.out",
        clearProps: "transform,opacity,filter,visibility",
      },
      0,
    );

    if (heroTargets.length > 0) {
      timeline.fromTo(
        heroTargets,
        {
          autoAlpha: 0,
          y: 18,
          x: direction * 6,
          scale: 0.992,
        },
        {
          autoAlpha: 1,
          y: 0,
          x: 0,
          scale: 1,
          duration: 0.48,
          stagger: {
            each: 0.08,
            from: "start",
          },
          clearProps: "transform,opacity,visibility",
        },
        0.06,
      );
    }

    if (bodyTargets.length > 0) {
      timeline.fromTo(
        bodyTargets,
        {
          autoAlpha: 0,
          y: 22,
          x: direction * 8,
          scale: 0.988,
        },
        {
          autoAlpha: 1,
          y: 0,
          x: 0,
          scale: 1,
          duration: 0.54,
          stagger: {
            each: 0.065,
            from: direction > 0 ? "start" : "end",
          },
          clearProps: "transform,opacity,visibility",
        },
        heroTargets.length > 0 ? 0.14 : 0.08,
      );
    }

    return () => {
      timeline.kill();
    };
  }, [isLoading, location.pathname, navigationType]);

  useEffect(() => {
    const routeViewport = outletTransitionRef.current;
    if (
      !routeViewport ||
      isLoading ||
      prefersReducedMotion() ||
      typeof IntersectionObserver === "undefined"
    ) {
      return;
    }

    const scrollMotionTargets = Array.from(
      routeViewport.querySelectorAll<HTMLElement>("[data-scroll-motion]"),
    );

    if (scrollMotionTargets.length === 0) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) {
            continue;
          }

          const target = entry.target as HTMLElement;
          observer.unobserve(target);

          const delay = Number.parseFloat(target.dataset.scrollDelay ?? "0");

          gsap.fromTo(
            target,
            {
              autoAlpha: 0,
              y: 20,
              filter: "blur(5px)",
            },
            {
              autoAlpha: 1,
              y: 0,
              filter: "blur(0px)",
              duration: 0.58,
              delay: Number.isFinite(delay) ? delay : 0,
              ease: "power3.out",
              clearProps: "opacity,transform,filter,visibility",
            },
          );
        }
      },
      {
        threshold: 0.22,
        rootMargin: "0px 0px -8% 0px",
      },
    );

    for (const target of scrollMotionTargets) {
      observer.observe(target);
    }

    return () => {
      observer.disconnect();
    };
  }, [isLoading, location.pathname, navigationType]);

  const handleDictionaryIntent = useCallback(() => {
    if (hasInteractionPreloadedDictionary.current) {
      return;
    }

    hasInteractionPreloadedDictionary.current = true;
    warmDictionary({ datasetMode: "hsk-only" });
  }, [warmDictionary]);

  const handleOpenDictionary = useCallback(() => {
    handleDictionaryIntent();
    setIsDictionaryMounted(true);
    requestDictionaryModalOpen();
  }, [handleDictionaryIntent]);

  const handleSelectionDictionaryIntent = useCallback(() => {
    handleDictionaryIntent();
    setIsDictionaryMounted(true);
  }, [handleDictionaryIntent]);

  const handleOpenFeedback = useCallback(() => {
    setIsDesktopAccountMenuOpen(false);
    setIsMobileAccountMenuOpen(false);

    if (!accessToken) {
      toast.info("Login required", {
        description: "Please login to share feedback with us.",
        action: {
          label: "Login",
          onClick: () => {
            navigate("/login", {
              state: { from: { pathname: location.pathname } },
            });
          },
        },
      });
      return;
    }

    setIsFeedbackModalOpen(true);
  }, [accessToken, location.pathname, navigate]);

  async function onLogout() {
    try {
      await logoutAuth(accessToken);
    } catch {
      // Local session should always be cleared even if API logout fails.
    } finally {
      setIsDesktopAccountMenuOpen(false);
      setIsMobileAccountMenuOpen(false);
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
    <div className="min-h-screen bg-background text-foreground lg:grid lg:grid-cols-[17rem_1fr]">
      <aside
        ref={desktopRailRef}
        className="sticky top-0 hidden h-screen flex-col gap-4 overflow-y-auto border-r border-border bg-card/80 p-4 backdrop-blur lg:flex"
        aria-label="Primary"
      >
        <div className="flex items-center gap-3 rounded-md border border-border bg-card p-3 shadow-sm">
          <div
            className="grid h-9 w-9 place-items-center rounded-md bg-red-600 text-white"
            aria-hidden
          >
            <GraduationCap size={18} />
          </div>
          <div>
            <p className="text-sm font-extrabold leading-none">HSK Academy</p>
            <span className="mt-1 block text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
              Learner Portal
            </span>
          </div>
        </div>

        <nav className="grid gap-3 pb-3" aria-label="Learning Navigation">
          <section className="rounded-md border border-border bg-muted/50 p-2">
            <button
              type="button"
              className="flex w-full cursor-pointer items-center justify-between rounded-md bg-card/80 px-2.5 py-2 text-sm font-bold text-foreground transition-colors hover:bg-accent"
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

        <div className="sticky bottom-0 mt-auto grid gap-3 rounded-md border border-border bg-card/95 p-2 shadow-[0_-8px_16px_rgba(0,0,0,0.07)] backdrop-blur">
          <button
            type="button"
            className="inline-flex h-9 items-center justify-center gap-2 rounded-md border border-border bg-card px-3 text-xs font-semibold text-foreground transition hover:border-primary/50 hover:text-primary"
            onClick={handleOpenFeedback}
            aria-label="Open feedback form"
            title="Share feedback"
          >
            <MessageSquare size={14} aria-hidden />
            Feedback
          </button>

          <div ref={desktopAccountMenuRef} className="relative">
            <button
              type="button"
              className="group flex w-full items-center gap-3 rounded-md border border-border bg-card px-2.5 py-2 text-left transition hover:border-primary/50 hover:bg-accent/60"
              onClick={() => {
                setIsDesktopAccountMenuOpen((current) => !current);
              }}
              aria-haspopup="menu"
              aria-expanded={isDesktopAccountMenuOpen}
            >
              {isAuthenticated ? (
                <>
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-md bg-muted text-sm font-bold text-foreground">
                    {accountInitials}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-foreground">
                      {learnerName}
                    </span>
                    <span className="block truncate text-[11px] text-muted-foreground">
                      {learnerEmail}
                    </span>
                  </span>
                </>
              ) : (
                <>
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-md border border-border bg-muted text-foreground">
                    <UserRound size={16} aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-foreground">
                      Account
                    </span>
                    <span className="block truncate text-[11px] text-muted-foreground">
                      Login or register
                    </span>
                  </span>
                </>
              )}
              <ChevronRight
                size={14}
                className={[
                  "shrink-0 text-muted-foreground transition-transform",
                  isDesktopAccountMenuOpen ? "-rotate-90" : "rotate-90",
                ].join(" ")}
                aria-hidden
              />
            </button>

            {isDesktopAccountMenuOpen ? (
              <div
                className="absolute bottom-[calc(100%+0.5rem)] left-0 right-0 z-30 grid gap-1 rounded-md border border-border bg-card p-1 shadow-lg"
                role="menu"
              >
                {isAuthenticated ? (
                  <>
                    <Link
                      to="/profile"
                      onClick={() => {
                        setIsDesktopAccountMenuOpen(false);
                      }}
                      className="inline-flex h-9 items-center gap-2 rounded-md px-2.5 text-xs font-semibold text-foreground transition hover:bg-accent"
                    >
                      <UserRound size={14} aria-hidden />
                      Profile
                    </Link>
                    <button
                      type="button"
                      className="inline-flex h-9 items-center gap-2 rounded-md px-2.5 text-left text-xs font-semibold text-red-600 transition hover:bg-red-50 dark:text-red-300 dark:hover:bg-red-950/40"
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
                      onClick={() => {
                        setIsDesktopAccountMenuOpen(false);
                      }}
                      className="inline-flex h-9 items-center gap-2 rounded-md px-2.5 text-xs font-semibold text-foreground transition hover:bg-accent"
                    >
                      <UserRound size={14} aria-hidden />
                      Login
                    </Link>
                    <Link
                      to="/register"
                      onClick={() => {
                        setIsDesktopAccountMenuOpen(false);
                      }}
                      className="inline-flex h-9 items-center gap-2 rounded-md bg-red-600 px-2.5 text-xs font-semibold text-white transition hover:bg-red-700"
                    >
                      <UserRound size={14} aria-hidden />
                      Register
                    </Link>
                  </>
                )}
              </div>
            ) : null}
          </div>
        </div>
      </aside>

      <div className="min-w-0">
        <div
          ref={topBarRef}
          className="sticky top-0 z-90 border-b border-border bg-card/95 backdrop-blur"
        >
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
              <p className="hidden text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground sm:block">
                Learning Workspace
              </p>
            </div>

            <div className="flex items-center justify-end gap-2">
              <ThemeToggle />

              <button
                type="button"
                className="group relative inline-flex h-9 w-9 items-center justify-center rounded-md border border-orange-300/80 bg-linear-to-br from-amber-300 via-orange-400 to-red-500 text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:scale-105"
                onMouseEnter={handleDictionaryIntent}
                onFocus={handleDictionaryIntent}
                onPointerDown={handleDictionaryIntent}
                onClick={handleOpenDictionary}
                aria-label="Open Chinese dictionary"
                title="Open Chinese dictionary"
              >
                <span
                  className="pointer-events-none absolute inset-0 rounded-md bg-linear-to-br from-amber-300/40 to-red-500/35 opacity-80 blur-[1px]"
                  aria-hidden
                />
                <BookText size={15} className="relative" aria-hidden />
              </button>

              <div ref={mobileAccountMenuRef} className="relative lg:hidden">
                <button
                  type="button"
                  className="group inline-flex h-9 items-center gap-2 rounded-md border border-border bg-card px-2.5 text-xs font-semibold text-foreground transition hover:border-primary/50 hover:bg-accent/60"
                  onClick={() => {
                    setIsMobileAccountMenuOpen((current) => !current);
                  }}
                  aria-haspopup="menu"
                  aria-expanded={isMobileAccountMenuOpen}
                >
                  {isAuthenticated ? (
                    <span className="grid h-6 w-6 place-items-center rounded-md bg-muted text-[11px] font-bold text-foreground">
                      {accountInitials}
                    </span>
                  ) : (
                    <UserRound
                      size={14}
                      className="text-muted-foreground"
                      aria-hidden
                    />
                  )}
                  <ChevronRight
                    size={13}
                    className={[
                      "text-muted-foreground transition-transform",
                      isMobileAccountMenuOpen ? "-rotate-90" : "rotate-90",
                    ].join(" ")}
                    aria-hidden
                  />
                </button>

                {isMobileAccountMenuOpen ? (
                  <div
                    className="absolute right-0 top-[calc(100%+0.5rem)] z-40 w-56 rounded-md border border-border bg-card p-1 shadow-lg"
                    role="menu"
                  >
                    {isAuthenticated ? (
                      <div className="rounded-md border border-border bg-muted/40 px-2.5 py-2">
                        <p className="truncate text-xs font-semibold text-foreground">
                          {learnerName}
                        </p>
                        <p className="truncate text-[11px] text-muted-foreground">
                          {learnerEmail}
                        </p>
                      </div>
                    ) : (
                      <div className="rounded-md border border-border bg-muted/40 px-2.5 py-2">
                        <p className="truncate text-xs font-semibold text-foreground">
                          Guest session
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          Login or register to sync progress.
                        </p>
                      </div>
                    )}

                    <div className="mt-1 grid gap-1">
                      {isAuthenticated ? (
                        <>
                          <Link
                            to="/profile"
                            onClick={() => {
                              setIsMobileAccountMenuOpen(false);
                            }}
                            className="inline-flex h-9 items-center gap-2 rounded-md px-2.5 text-xs font-semibold text-foreground transition hover:bg-accent"
                          >
                            <UserRound size={14} aria-hidden />
                            Profile
                          </Link>
                          <button
                            type="button"
                            className="inline-flex h-9 items-center gap-2 rounded-md px-2.5 text-left text-xs font-semibold text-foreground transition hover:bg-accent"
                            onClick={handleOpenFeedback}
                          >
                            <MessageSquare size={14} aria-hidden />
                            Feedback
                          </button>
                          <button
                            type="button"
                            className="inline-flex h-9 items-center gap-2 rounded-md px-2.5 text-left text-xs font-semibold text-red-600 transition hover:bg-red-50 dark:text-red-300 dark:hover:bg-red-950/40"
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
                            onClick={() => {
                              setIsMobileAccountMenuOpen(false);
                            }}
                            className="inline-flex h-9 items-center gap-2 rounded-md px-2.5 text-xs font-semibold text-foreground transition hover:bg-accent"
                          >
                            <UserRound size={14} aria-hidden />
                            Login
                          </Link>
                          <Link
                            to="/register"
                            onClick={() => {
                              setIsMobileAccountMenuOpen(false);
                            }}
                            className="inline-flex h-9 items-center gap-2 rounded-md bg-red-600 px-2.5 text-xs font-semibold text-white transition hover:bg-red-700"
                          >
                            <UserRound size={14} aria-hidden />
                            Register
                          </Link>
                        </>
                      )}
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          </header>
        </div>

        <main className="relative mx-auto w-full px-4 py-4 pb-24 sm:px-6 sm:py-6 sm:pb-24 lg:px-8 lg:pb-8">
          <div
            ref={outletTransitionRef}
            key={isLoading ? `loading:${loadingTargetPath}` : location.pathname}
            className="relative z-0"
          >
            {isLoading ? (
              <PageSkeleton variant={getSkeletonVariant(loadingTargetPath)} />
            ) : (
              <Outlet />
            )}
          </div>
        </main>

        <nav
          className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 px-2 py-2 pb-[calc(env(safe-area-inset-bottom)+0.45rem)] shadow-[0_-8px_20px_rgba(0,0,0,0.06)] backdrop-blur lg:hidden"
          aria-label="Primary Navigation"
        >
          <div className="mx-auto grid w-full max-w-xl grid-cols-3 gap-1">
            {RAIL_LINKS.map((item) => (
              <MobileRailLink key={item.to} item={item} />
            ))}
          </div>
        </nav>

        {isDictionaryMounted ? (
          <Suspense fallback={null}>
            <LazyFloatingDictionarySearch hideTriggerButton />
          </Suspense>
        ) : null}

        <LearnerFeedbackModal
          open={isFeedbackModalOpen}
          accessToken={accessToken}
          sourcePath={`${location.pathname}${location.search}`}
          onOpenChange={setIsFeedbackModalOpen}
        />

        <SelectionDictionaryAction
          onDictionaryIntent={handleSelectionDictionaryIntent}
        />
      </div>
    </div>
  );
}
