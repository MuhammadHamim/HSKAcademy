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

type NavItem = {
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
    ],
  },
  {
    id: "lesson-content",
    label: "Lesson Content",
    icon: BookOpen,
    items: [
      { to: "/readings", label: "Readings" },
      { to: "/vocabulary", label: "Vocabulary" },
      { to: "/grammar", label: "Grammar" },
      { to: "/exercises", label: "Exercises" },
    ],
  },
];

function isPathActive(pathname: string, itemPath: string) {
  return pathname === itemPath || pathname.startsWith(`${itemPath}/`);
}

export function AdminLayout() {
  const location = useLocation();
  const clear = useAdminAuthStore((state) => state.clear);
  const activeSectionIds = useMemo(
    () =>
      NAV_SECTIONS.filter((section) =>
        section.items.some((item) => isPathActive(location.pathname, item.to)),
      ).map((section) => section.id),
    [location.pathname],
  );

  const [expandedSections, setExpandedSections] = useState<
    Record<string, boolean>
  >(() => {
    const initial: Record<string, boolean> = {};
    for (const section of NAV_SECTIONS) {
      initial[section.id] = section.id === "curriculum";
    }
    return initial;
  });

  useEffect(() => {
    setExpandedSections((prev) => {
      let changed = false;
      const next = { ...prev };

      for (const sectionId of activeSectionIds) {
        if (!next[sectionId]) {
          next[sectionId] = true;
          changed = true;
        }
      }

      return changed ? next : prev;
    });
  }, [activeSectionIds]);

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      <aside className="custom-scrollbar sticky top-0 hidden h-screen w-64 shrink-0 overflow-y-auto border-r border-border/60 bg-white/80 px-3 py-4 backdrop-blur-sm lg:flex lg:flex-col">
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
          {NAV_SECTIONS.map((section) => {
            const sectionIsActive = section.items.some((item) =>
              isPathActive(location.pathname, item.to),
            );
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
                    setExpandedSections((prev) => ({
                      ...prev,
                      [section.id]: !isExpanded,
                    }));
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
                    {section.items.map((item) => (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        className={({ isActive }) =>
                          [
                            "flex items-center justify-between rounded-md border px-3 py-2 text-sm font-medium transition-all",
                            isActive
                              ? "border-primary/30 bg-primary/10 text-primary"
                              : "border-transparent text-muted-foreground hover:border-border hover:bg-accent hover:text-accent-foreground",
                          ].join(" ")
                        }
                      >
                        <span>{item.label}</span>
                        <FileJson size={14} className="opacity-50" />
                      </NavLink>
                    ))}
                  </div>
                ) : null}
              </div>
            );
          })}
        </nav>

        <button
          type="button"
          onClick={clear}
          className="admin-button mt-auto w-full justify-start gap-2 border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive"
        >
          <LogOut size={14} />
          Sign Out
        </button>
      </aside>

      <div className="flex min-h-screen flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-border/60 bg-card/80 px-4 backdrop-blur-sm md:px-8">
          <div className="flex items-center gap-2">
            <BookOpen size={18} className="text-primary" />
            <h1 className="text-sm font-bold uppercase tracking-widest text-muted-foreground">
              HSK Content Management
            </h1>
          </div>
        </header>

        <main className="custom-scrollbar flex-1 overflow-y-auto p-4 md:p-8">
          <div className="mx-auto w-full">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
