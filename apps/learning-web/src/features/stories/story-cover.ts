const THEMES = [
  "from-emerald-700 via-teal-800 to-slate-900",
  "from-amber-600 via-orange-800 to-rose-950",
  "from-sky-700 via-indigo-800 to-slate-950",
  "from-fuchsia-700 via-purple-900 to-slate-950",
  "from-lime-700 via-emerald-900 to-slate-950",
  "from-rose-700 via-red-900 to-slate-950",
  "from-cyan-700 via-teal-900 to-slate-950",
  "from-violet-700 via-indigo-900 to-slate-950",
] as const;

export function storyCoverTheme(slug: string) {
  let hash = 0;
  for (const character of slug)
    hash = (hash * 31 + character.charCodeAt(0)) | 0;
  return THEMES[Math.abs(hash) % THEMES.length];
}
