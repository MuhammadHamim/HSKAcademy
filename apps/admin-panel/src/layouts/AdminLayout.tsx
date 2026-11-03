import { useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  ChevronDown,
  FileJson,
  GraduationCap,
  Layers3,
  LogOut,
} from "lucide-react";
import { NavLink, Outlet, useLocation } from "react-router";
import { useAdminAuthStore } from "@/stores/auth-store";
import { useAdminNavigationStore } from "@/stores/admin-navigation-store";
import { clearAdminFirebaseSession } from "@/features/auth/services/firebase-admin-auth.service";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { AdminScrollControls } from "@/components/ui/AdminScrollControls";

type NavItem = {
  to: string;
  label: string;
  children?: NavSubItem[];
};

type NavSubItem = {
  to: string;
  label: string;
};

type NavSection = {
  id: string;
  label: string;
  icon: typeof Layers3;
  items: NavItem[];
};

const NAV_SECTIONS: NavSection[] = [
  {
    id: "curriculum",
    label: "Curriculum",
    icon: Layers3,
    items: [
      { to: "/curriculum", label: "Workspace" },
      { to: "/courses", label: "Courses" },
      { to: "/lessons", label: "Lessons" },
      { to: "/users", label: "Users & Admins" },
    ],
  },
  {
    id: "lesson-content",
    label: "Lesson Content",
    icon: BookOpen,
    items: [
      {
        to: "/readings",
        label: "Readings",
        children: [
          { to: "/readings?mode=form", label: "Create" },
          { to: "/readings?mode=manage", label: "Manage / Update" },
          { to: "/readings/audio", label: "Audio Assignment" },
        ],
      },
      { to: "/stories", label: "Stories" },
      { to: "/lessons/audio", label: "Lesson Audio" },
      {
        to: "/vocabulary",
        label: "Vocabulary",
        children: [
          { to: "/vocabulary?mode=form", label: "Create" },
          { to: "/vocabulary?mode=manage", label: "Manage / Update" },
          { to: "/vocabulary/export", label: "Export JSON" },
        ],
      },
      {
        to: "/grammar",
        label: "Grammar",
        children: [
          { to: "/grammar?mode=form", label: "Create" },
          { to: "/grammar?mode=manage", label: "Manage / Update" },
        ],
      },
      {
        to: "/exercises",
        label: "Exercises",
        children: [
          { to: "/exercises?mode=form", label: "Create" },
          { to: "/exercises?mode=manage", label: "Manage / Update" },
        ],
      },
      {
        to: "/test-papers",
        label: "Test Papers",
        children: [
          { to: "/test-papers?mode=form", label: "Create" },
          { to: "/test-papers?mode=manage", label: "Manage / Update" },
        ],
      },
    ],
  },
  {
    id: "learners",
    label: "Learners",
    icon: GraduationCap,
    items: [
      { to: "/feedback", label: "Learner Feedback" },
      { to: "/activity", label: "Learner Activity" },
      { to: "/announcements", label: "Updates & Guides" },
    ],
  },
];

const ADMIN_ROUTE_PRELOADERS: Record<string, () => Promise<unknown>> = {
  "/curriculum": () => import("@/pages/CurriculumPage"),
  "/courses": () => import("@/pages/CoursesPage"),
  "/lessons": () => import("@/pages/LessonsPage"),
  "/lessons/audio": () => import("@/pages/LessonsAudioPage"),
  "/readings": () => import("@/pages/ReadingsPage"),
  "/stories": () => import("@/pages/StoriesPage"),
  "/readings/audio": () => import("@/pages/ReadingsAudioPage"),
  "/vocabulary": () => import("@/pages/VocabularyPage"),
  "/grammar": () => import("@/pages/GrammarPage"),
  "/exercises": () => import("@/pages/ExercisesPage"),
  "/test-papers": () => import("@/pages/TestPapersPage"),
  "/users": () => import("@/pages/UsersPage"),
  "/feedback": () => import("@/pages/FeedbackPage"),
  "/activity": () => import("@/pages/ActivityPage"),
  "/announcements": () => import("@/pages/AnnouncementsPage"),
};

function preloadAdminRoute(to: string): void {
  if (typeof window === "undefined") {
    return;
  }

  const routePath = (to.split("?")[0] ?? to).trim();
  if (!routePath) {
    return;
  }

  const preload = ADMIN_ROUTE_PRELOADERS[routePath];
  if (!preload) {
    return;
  }

  void preload();
}

function isPathActive(pathname: string, itemPath: string) {
  return pathname === itemPath || pathname.startsWith(`${itemPath}/`);
}

function isNavRouteActive(pathname: string, search: string, to: string) {
  const [targetPathRaw, targetQuery = ""] = to.split("?");
  const targetPath = targetPathRaw ?? "";

  if (!targetPath) {
    return false;
  }

  if (!isPathActive(pathname, targetPath)) {
    return false;
  }

  if (!targetQuery) {
    return true;
  }

  const expectedParams = new URLSearchParams(targetQuery);
  const currentParams = new URLSearchParams(search);

  for (const [key, value] of expectedParams.entries()) {
    if (currentParams.get(key) !== value) {
      return false;
    }
  }

  return true;
}

export function AdminLayout() {
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const accessLevel = useAdminAuthStore((state) => state.accessLevel);
  const clear = useAdminAuthStore((state) => state.clear);
  const expandedSections = useAdminNavigationStore(
    (state) => state.expandedSections,
  );
  const expandedItems = useAdminNavigationStore((state) => state.expandedItems);
  const ensureDefaults = useAdminNavigationStore(
    (state) => state.ensureDefaults,
  );
  const toggleSection = useAdminNavigationStore((state) => state.toggleSection);
  const toggleItem = useAdminNavigationStore((state) => state.toggleItem);
  const expandSections = useAdminNavigationStore(
    (state) => state.expandSections,
  );
  const expandItems = useAdminNavigationStore((state) => state.expandItems);
  const handleSignOut = () => {
    clear();
    void clearAdminFirebaseSession();
  };
  const managerHiddenRoutes = ["/users", "/feedback", "/activity", "/announcements"];
  const visibleNavSections =
    accessLevel === "manager"
      ? NAV_SECTIONS.map((section) => ({
          ...section,
          items: section.items.filter(
            (item) => !managerHiddenRoutes.includes(item.to),
          ),
        })).filter((section) => section.items.length > 0)
      : NAV_SECTIONS;
  const mobileNavigationSections = visibleNavSections.map((section) => ({
    ...section,
    links: section.items.flatMap((item) =>
      item.children?.length ? item.children : [{ to: item.to, label: item.label }],
    ),
  }));
  const activeMobileLabel = mobileNavigationSections
    .flatMap((section) => section.links)
    .find((item) => isNavRouteActive(location.pathname, location.search, item.to))
    ?.label ?? "Choose a page";
  const activeSectionIds = useMemo(
    () =>
      visibleNavSections
        .filter((section) =>
          section.items.some((item) => {
            if (isNavRouteActive(location.pathname, location.search, item.to)) {
              return true;
            }

            return (
              item.children?.some((child) =>
                isNavRouteActive(location.pathname, location.search, child.to),
              ) ?? false
            );
          }),
        )
        .map((section) => section.id),
    [location.pathname, location.search, visibleNavSections],
  );

  const activeItemKeys = useMemo(
    () =>
      visibleNavSections.flatMap((section) =>
        section.items
          .filter((item) => {
            if (isNavRouteActive(location.pathname, location.search, item.to)) {
              return true;
            }

            return (
              item.children?.some((child) =>
                isNavRouteActive(location.pathname, location.search, child.to),
              ) ?? false
            );
          })
          .map((item) => `${section.id}:${item.to}`),
      ),
    [location.pathname, location.search, visibleNavSections],
  );

  const defaultExpandedSections = useMemo(() => {
    const initial: Record<string, boolean> = {};
    for (const section of visibleNavSections) {
      initial[section.id] = section.id === "curriculum";
    }
    return initial;
  }, [visibleNavSections]);

  const defaultExpandedItems = useMemo(() => {
    const initial: Record<string, boolean> = {};

    for (const section of NAV_SECTIONS) {
      for (const item of section.items) {
        if (item.children?.length) {
          initial[`${section.id}:${item.to}`] = section.id === "lesson-content";
        }
      }
    }

    return initial;
  }, []);

  useEffect(() => {
    ensureDefaults(defaultExpandedSections, defaultExpandedItems);
  }, [defaultExpandedItems, defaultExpandedSections, ensureDefaults]);

  useEffect(() => {
    expandSections(activeSectionIds);
  }, [activeSectionIds, expandSections]);

  useEffect(() => {
    expandItems(activeItemKeys);
  }, [activeItemKeys, expandItems]);

  const managerRestricted =
    accessLevel === "manager" &&
    ["/users", "/feedback", "/activity", "/announcements"].some((path) =>
      location.pathname.startsWith(path),
    );

  if (managerRestricted) {
    return <ManagerRestrictedPage pathname={location.pathname} />;
  }

  return (
    <div className="relative h-dvh overflow-hidden bg-background text-foreground">
      <aside className="custom-scrollbar fixed inset-y-0 left-0 z-30 hidden w-60 overflow-y-auto border-r border-border/60 bg-card/80 px-3 py-4 backdrop-blur-sm lg:flex lg:flex-col xl:w-64">
        <div className="mb-6 flex items-center gap-3 rounded-md border border-border/50 bg-card px-3 py-3 shadow-sm">
          <div className="flex h-9 w-9 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <GraduationCap size={18} />
          </div>
          <div>
            <p className="text-sm font-black tracking-tight">HSKAcademy</p>
            <p className="text-xs uppercase tracking-wider text-muted-foreground">
              Admin Console
            </p>
          </div>
        </div>

        <nav className="space-y-3">
          {visibleNavSections.map((section) => {
            const sectionIsActive = section.items.some((item) => {
              if (
                isNavRouteActive(location.pathname, location.search, item.to)
              ) {
                return true;
              }

              return (
                item.children?.some((child) =>
                  isNavRouteActive(
                    location.pathname,
                    location.search,
                    child.to,
                  ),
                ) ?? false
              );
            });
            const isExpanded = expandedSections[section.id] ?? false;
            const Icon = section.icon;

            return (
              <div
                key={section.id}
                className="rounded-md border border-border/50 bg-card/50 p-2"
              >
                <button
                  type="button"
                  className={[
                    "flex w-full items-center justify-between rounded-md px-2 py-1.5 text-sm font-semibold transition-all",
                    sectionIsActive
                      ? "bg-primary/10 text-primary"
                      : "text-foreground hover:bg-accent",
                  ].join(" ")}
                  onClick={() => {
                    toggleSection(section.id);
                  }}
                >
                  <span className="flex items-center gap-2">
                    <Icon size={14} />
                    {section.label}
                  </span>
                  <ChevronDown
                    size={14}
                    className={[
                      "transition-transform",
                      isExpanded ? "rotate-180" : "rotate-0",
                    ].join(" ")}
                  />
                </button>

                {isExpanded ? (
                  <div className="mt-2 space-y-1 border-l border-border/60 pl-3">
                    {section.items.map((item) => {
                      const itemKey = `${section.id}:${item.to}`;
                      const itemHasChildren = Boolean(item.children?.length);
                      const itemIsActive =
                        isNavRouteActive(
                          location.pathname,
                          location.search,
                          item.to,
                        ) ||
                        (item.children?.some((child) =>
                          isNavRouteActive(
                            location.pathname,
                            location.search,
                            child.to,
                          ),
                        ) ??
                          false);

                      if (!itemHasChildren) {
                        return (
                          <NavLink
                            key={item.to}
                            to={item.to}
                            onMouseEnter={() => {
                              preloadAdminRoute(item.to);
                            }}
                            onFocus={() => {
                              preloadAdminRoute(item.to);
                            }}
                            className={[
                              "flex items-center justify-between rounded-md border px-3 py-2 text-sm font-medium transition-all",
                              itemIsActive
                                ? "border-primary/30 bg-primary/10 text-primary"
                                : "border-transparent text-muted-foreground hover:border-border hover:bg-accent hover:text-accent-foreground",
                            ].join(" ")}
                          >
                            <span>{item.label}</span>
                            <FileJson size={14} className="opacity-50" />
                          </NavLink>
                        );
                      }

                      const itemExpanded = expandedItems[itemKey] ?? false;

                      return (
                        <div key={itemKey} className="space-y-1">
                          <button
                            type="button"
                            className={[
                              "flex w-full items-center justify-between rounded-md border px-3 py-2 text-sm font-medium transition-all",
                              itemIsActive
                                ? "border-primary/30 bg-primary/10 text-primary"
                                : "border-transparent text-muted-foreground hover:border-border hover:bg-accent hover:text-accent-foreground",
                            ].join(" ")}
                            onClick={() => {
                              toggleItem(itemKey);
                            }}
                          >
                            <span>{item.label}</span>
                            <ChevronDown
                              size={14}
                              className={[
                                "transition-transform",
                                itemExpanded ? "rotate-180" : "rotate-0",
                              ].join(" ")}
                            />
                          </button>

                          {itemExpanded ? (
                            <div className="space-y-1 border-l border-border/50 pl-3">
                              {item.children?.map((child) => {
                                const childIsActive = isNavRouteActive(
                                  location.pathname,
                                  location.search,
                                  child.to,
                                );

                                return (
                                  <NavLink
                                    key={`${itemKey}:${child.to}`}
                                    to={child.to}
                                    onMouseEnter={() => {
                                      preloadAdminRoute(child.to);
                                    }}
                                    onFocus={() => {
                                      preloadAdminRoute(child.to);
                                    }}
                                    className={[
                                      "flex items-center justify-between rounded-md border px-3 py-1.5 text-xs font-semibold uppercase tracking-wider transition-all",
                                      childIsActive
                                        ? "border-primary/30 bg-primary/10 text-primary"
                                        : "border-transparent text-muted-foreground hover:border-border hover:bg-accent hover:text-accent-foreground",
                                    ].join(" ")}
                                  >
                                    <span>{child.label}</span>
                                    <FileJson
                                      size={12}
                                      className="opacity-50"
                                    />
                                  </NavLink>
                                );
                              })}
                            </div>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            );
          })}
        </nav>

        <button
          type="button"
          onClick={handleSignOut}
          className="admin-button mt-auto w-full justify-start gap-2 border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive"
        >
          <LogOut size={14} />
          Sign Out
        </button>
      </aside>

      <div className="flex h-full min-w-0 flex-col lg:pl-60 xl:pl-64">
        <header className="sticky top-0 z-20 border-b border-border/60 bg-card/80 backdrop-blur-sm">
          <div className="flex h-16 items-center justify-between gap-2 px-3 pt-[env(safe-area-inset-top)] sm:gap-3 sm:px-4 md:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-2">
              <BookOpen size={18} className="shrink-0 text-primary" />
              <h1 className="truncate text-xs font-bold uppercase tracking-[0.14em] text-muted-foreground sm:text-sm sm:tracking-widest">
                <span className="sm:hidden">Admin Console</span>
                <span className="hidden sm:inline">
                HSK Content Management
                </span>
              </h1>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <ThemeToggle />
              <button
                type="button"
                onClick={handleSignOut}
                aria-label="Sign out of admin console"
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-border bg-card px-2.5 text-xs font-semibold text-muted-foreground shadow-sm transition hover:border-destructive/35 hover:bg-destructive/5 hover:text-destructive sm:px-3 lg:hidden"
              >
                <LogOut size={14} />
                <span>Sign out</span>
              </button>
            </div>
          </div>

          <nav className="border-t border-border/60 lg:hidden" aria-label="Admin Navigation">
            <button
              type="button"
              aria-expanded={mobileMenuOpen}
              aria-controls="admin-mobile-navigation"
              onClick={() => setMobileMenuOpen((open) => !open)}
              className="flex h-11 w-full items-center justify-between gap-3 px-3 text-sm font-semibold"
            >
              <span className="text-muted-foreground">Navigation</span>
              <span className="min-w-0 flex-1 truncate text-right text-foreground">{activeMobileLabel}</span>
              <ChevronDown size={16} className={`shrink-0 transition-transform ${mobileMenuOpen ? "rotate-180" : ""}`} />
            </button>
            {mobileMenuOpen ? (
              <div id="admin-mobile-navigation" className="custom-scrollbar max-h-[70dvh] overflow-y-auto border-t border-border/60 bg-card/95 p-3 shadow-lg backdrop-blur-sm">
                <div className="grid gap-3 sm:grid-cols-2">
                  {mobileNavigationSections.map((section) => {
                    const Icon = section.icon;
                    return (
                      <section key={section.id} className="rounded-xl border border-border/60 bg-background/70 p-3">
                        <h2 className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                          <Icon size={14} />{section.label}
                        </h2>
                        <div className="grid gap-1">
                          {section.items.map((item) => {
                            const links = item.children?.length
                              ? item.children
                              : [{ to: item.to, label: item.label }];
                            return (
                              <div key={`${section.id}:${item.to}`}>
                                {item.children?.length ? <p className="px-2 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/80">{item.label}</p> : null}
                                {links.map((link) => {
                                  const isActive = isNavRouteActive(location.pathname, location.search, link.to);
                                  return (
                                    <NavLink
                                      key={link.to}
                                      to={link.to}
                                      onClick={() => setMobileMenuOpen(false)}
                                      onMouseEnter={() => preloadAdminRoute(link.to)}
                                      onFocus={() => preloadAdminRoute(link.to)}
                                      className={`flex min-h-10 items-center rounded-lg px-2.5 text-sm font-medium transition-colors ${isActive ? "bg-primary/10 text-primary" : "text-foreground hover:bg-accent"}`}
                                    >
                                      {link.label}
                                    </NavLink>
                                  );
                                })}
                              </div>
                            );
                          })}
                        </div>
                      </section>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </nav>
        </header>

        <main data-admin-scroll-container className="custom-scrollbar min-h-0 flex-1 overflow-y-auto overflow-x-hidden [scrollbar-gutter:stable] p-2.5 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-4 md:p-6 lg:p-8">
          <div className="mx-auto w-full min-w-0">
            <Outlet />
          </div>
        </main>
        <AdminScrollControls />
      </div>
    </div>
  );
}

function ManagerRestrictedPage({ pathname }: { pathname: string }) {
  const area = pathname.startsWith("/users")
    ? "Users & Admins"
    : pathname.startsWith("/feedback")
      ? "Feedback"
      : "Insights";

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-6">
      <div className="w-full max-w-lg rounded-md border border-border bg-card p-6 shadow-sm">
        <p className="text-sm font-semibold text-primary">Administrator only</p>
        <h1 className="mt-2 text-2xl font-bold">{area} is restricted</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          Your manager account can manage courses, lessons, test papers, and
          lesson content. Only the administrator can access {area.toLowerCase()}
          .
        </p>
      </div>
    </div>
  );
}
