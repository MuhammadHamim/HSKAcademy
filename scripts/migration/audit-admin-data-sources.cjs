#!/usr/bin/env node

const fs = require("node:fs");
const path = require("node:path");

const rootDir = process.cwd();
const adminFeaturesDir = path.join(
  rootDir,
  "apps",
  "admin-panel",
  "src",
  "features",
);

const MATRIX = [
  {
    feature: "Admin auth login",
    backendFiles: ["apps/admin-panel/src/features/auth/LoginPanel.tsx"],
    firebaseFiles: [
      "apps/admin-panel/src/features/auth/LoginPanel.tsx",
      "apps/admin-panel/src/features/auth/services/firebase-admin-auth.service.ts",
    ],
  },
  {
    feature: "Courses CRUD",
    backendFiles: [
      "apps/admin-panel/src/features/courses/services/admin-course-data.service.ts",
    ],
    firebaseFiles: [
      "apps/admin-panel/src/features/courses/services/admin-course-data.service.ts",
    ],
  },
  {
    feature: "Feedback review/status",
    backendFiles: [
      "apps/admin-panel/src/features/feedback/FeedbackManager.tsx",
    ],
    firebaseFiles: [
      "apps/admin-panel/src/features/feedback/FeedbackManager.tsx",
      "apps/admin-panel/src/features/feedback/services/firestore-admin-feedback.service.ts",
    ],
  },
  {
    feature: "Vocabulary management",
    backendFiles: [
      "apps/admin-panel/src/features/vocabulary/VocabularyManager.tsx",
    ],
    firebaseFiles: [
      "apps/admin-panel/src/features/vocabulary/services/admin-vocabulary-data.service.ts",
    ],
  },
  {
    feature: "Grammar management",
    backendFiles: ["apps/admin-panel/src/features/grammar/GrammarManager.tsx"],
    firebaseFiles: [
      "apps/admin-panel/src/features/grammar/services/admin-grammar-data.service.ts",
    ],
  },
  {
    feature: "Lessons management",
    backendFiles: [
      "apps/admin-panel/src/features/lessons/LessonsManager.tsx",
      "apps/admin-panel/src/features/lessons/LessonBulkCreatePanel.tsx",
    ],
    firebaseFiles: [
      "apps/admin-panel/src/features/lessons/services/admin-lesson-data.service.ts",
    ],
  },
  {
    feature: "Readings management",
    backendFiles: [
      "apps/admin-panel/src/features/readings/ReadingsManager.tsx",
    ],
    firebaseFiles: [
      "apps/admin-panel/src/features/readings/services/admin-reading-data.service.ts",
    ],
  },
  {
    feature: "Exercises management",
    backendFiles: [
      "apps/admin-panel/src/features/exercises/ExercisesManager.tsx",
    ],
    firebaseFiles: [
      "apps/admin-panel/src/features/exercises/services/admin-exercise-data.service.ts",
    ],
  },
  {
    feature: "Users management",
    backendFiles: [
      "apps/admin-panel/src/features/users/UsersManager.tsx",
      "apps/admin-panel/src/features/users/services/admin-user-data.service.ts",
    ],
    firebaseFiles: [
      "apps/admin-panel/src/features/users/services/admin-user-data.service.ts",
    ],
  },
  {
    feature: "Media upload + synthesize",
    backendFiles: [
      "apps/admin-panel/src/features/content/services/admin-media-data.service.ts",
      "apps/admin-panel/src/features/content/MediaUploadManager.tsx",
      "apps/admin-panel/src/features/content/shared/AudioUploadCard.tsx",
      "apps/admin-panel/src/features/content/shared/AudioUrlField.tsx",
      "apps/admin-panel/src/features/exercises/components/exercise-options-builder/BulkImageUploadField.tsx",
      "apps/admin-panel/src/features/exercises/components/exercise-options-builder/ImageUrlUploadField.tsx",
    ],
    firebaseFiles: [
      "apps/admin-panel/src/features/content/services/admin-media-data.service.ts",
    ],
  },
  {
    feature: "Import/export",
    backendFiles: [
      "apps/admin-panel/src/features/content/services/admin-import-export-data.service.ts",
      "apps/admin-panel/src/features/content/ImportExportManager.tsx",
      "apps/admin-panel/src/features/content/shared/courseBulkImport.ts",
      "apps/admin-panel/src/features/exercises/components/ExerciseImportSection.tsx",
    ],
    firebaseFiles: [
      "apps/admin-panel/src/features/content/services/admin-import-export-data.service.ts",
    ],
  },
  {
    feature: "Curriculum options query",
    backendFiles: [
      "apps/admin-panel/src/features/content/shared/useCurriculumOptions.ts",
      "apps/admin-panel/src/features/courses/services/admin-course-data.service.ts",
      "apps/admin-panel/src/features/readings/services/admin-reading-data.service.ts",
    ],
    firebaseFiles: [
      "apps/admin-panel/src/features/courses/services/admin-course-data.service.ts",
      "apps/admin-panel/src/features/readings/services/admin-reading-data.service.ts",
    ],
  },
];

function readFileSafe(relativePath) {
  const absolutePath = path.join(rootDir, relativePath);
  try {
    return fs.readFileSync(absolutePath, "utf8");
  } catch {
    return null;
  }
}

function hasBackendSignal(content) {
  if (!content) return false;
  return (
    content.includes('"@repo/queries"') || content.includes("'@repo/queries'")
  );
}

function hasFirebaseSignal(content) {
  if (!content) return false;
  return (
    content.includes("isFirebaseAdminDataSourceEnabled") ||
    content.includes("FromFirestore") ||
    content.includes("InFirestore") ||
    content.includes('"firebase/firestore"') ||
    content.includes("'firebase/firestore'") ||
    content.includes("firestoreDb")
  );
}

function summarizeStatus(hasBackend, hasFirebase) {
  if (hasBackend && hasFirebase) return "HYBRID";
  if (hasFirebase) return "FIREBASE_ONLY";
  if (hasBackend) return "BACKEND_ONLY";
  return "UNKNOWN";
}

function run() {
  if (!fs.existsSync(adminFeaturesDir)) {
    console.error("Admin features directory not found:", adminFeaturesDir);
    process.exitCode = 1;
    return;
  }

  const rows = MATRIX.map((entry) => {
    const backendDetected = entry.backendFiles.some((filePath) =>
      hasBackendSignal(readFileSafe(filePath)),
    );
    const firebaseDetected = entry.firebaseFiles.some((filePath) =>
      hasFirebaseSignal(readFileSafe(filePath)),
    );

    return {
      feature: entry.feature,
      status: summarizeStatus(backendDetected, firebaseDetected),
      backendDetected,
      firebaseDetected,
    };
  });

  const totals = rows.reduce(
    (accumulator, row) => {
      accumulator.total += 1;
      if (row.status === "BACKEND_ONLY") accumulator.backendOnly += 1;
      if (row.status === "HYBRID") accumulator.hybrid += 1;
      if (row.status === "FIREBASE_ONLY") accumulator.firebaseOnly += 1;
      if (row.status === "UNKNOWN") accumulator.unknown += 1;
      return accumulator;
    },
    {
      total: 0,
      backendOnly: 0,
      hybrid: 0,
      firebaseOnly: 0,
      unknown: 0,
    },
  );

  const report = {
    generatedAt: new Date().toISOString(),
    rows,
    totals,
  };

  const outputDir = path.join(rootDir, "migration-artifacts");
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  const outputPath = path.join(outputDir, "admin-data-source-audit.json");
  fs.writeFileSync(outputPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");

  console.log("Admin data source audit completed.");
  console.log(`Output: ${outputPath}`);
  console.log(
    `Totals => total:${totals.total} backend-only:${totals.backendOnly} hybrid:${totals.hybrid} firebase-only:${totals.firebaseOnly} unknown:${totals.unknown}`,
  );
}

run();
