const fs = require("fs");
const path = require("path");

const root = process.cwd();
const lockPath = path.join(root, "package-lock.json");
const lock = JSON.parse(fs.readFileSync(lockPath, "utf8"));

const workspacePackageFiles = [
  "package.json",
  "apps/admin-panel/package.json",
  "apps/backend/package.json",
  "apps/learning-web/package.json",
  "packages/forms/package.json",
  "packages/hooks/package.json",
  "packages/queries/package.json",
  "packages/types/package.json",
  "packages/ui/package.json",
  "packages/utils/package.json",
];

function findResolvedVersion(depName) {
  const directKey = `node_modules/${depName}`;
  if (lock.packages[directKey] && lock.packages[directKey].version) {
    return lock.packages[directKey].version;
  }

  for (const [key, value] of Object.entries(lock.packages)) {
    if (key.endsWith(`/node_modules/${depName}`) && value && value.version) {
      return value.version;
    }
  }

  return null;
}

function replaceLatestWithConcrete(map, context, missing) {
  if (!map) return;

  for (const [dep, versionSpec] of Object.entries(map)) {
    if (versionSpec !== "latest") continue;

    const resolved = findResolvedVersion(dep);
    if (!resolved) {
      missing.push(`${context} -> ${dep}`);
      continue;
    }

    map[dep] = `^${resolved}`;
  }
}

const missing = [];

for (const relPath of workspacePackageFiles) {
  const absPath = path.join(root, relPath);
  const pkg = JSON.parse(fs.readFileSync(absPath, "utf8"));

  replaceLatestWithConcrete(pkg.dependencies, `${relPath}:dependencies`, missing);
  replaceLatestWithConcrete(pkg.devDependencies, `${relPath}:devDependencies`, missing);
  replaceLatestWithConcrete(pkg.overrides, `${relPath}:overrides`, missing);

  fs.writeFileSync(absPath, `${JSON.stringify(pkg, null, 2)}\n`);
  console.log(`updated ${relPath}`);
}

if (missing.length) {
  console.error("Missing resolved versions for:\n" + missing.join("\n"));
  process.exit(1);
}

console.log("done");
