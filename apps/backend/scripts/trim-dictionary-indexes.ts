import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { MongoClient } from "mongodb";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../.env") });

const MONGODB_URI = process.env.MONGODB_URI;

if (!MONGODB_URI) {
  throw new Error("MONGODB_URI is required");
}

const DICTIONARY_COLLECTION_NAME = "dictionaryentries";
const INDEXES_TO_DROP = [
  "searchTokens.partial_1_hskLevel_1",
  "pinyinToneAgnostic_1_hskLevel_1",
] as const;

const toMb = (bytes: number | undefined) =>
  `${((bytes ?? 0) / (1024 * 1024)).toFixed(2)} MB`;

const getCollectionStats = async (
  db: ReturnType<MongoClient["db"]>,
  collectionName: string,
) => {
  return db.command({ collStats: collectionName }) as Promise<{
    totalIndexSize?: number;
    storageSize?: number;
  }>;
};

const resolveDbName = (uri: string): string => {
  const parsed = new URL(uri);
  const name = parsed.pathname.replace(/^\//, "").split("?")[0];

  if (!name) {
    throw new Error(
      "MONGODB_URI must include a database name (for example mongodb+srv://.../HSKAcademy)",
    );
  }

  return name;
};

async function main() {
  const client = new MongoClient(MONGODB_URI);
  const dbName = resolveDbName(MONGODB_URI);

  try {
    await client.connect();

    const db = client.db(dbName);
    const dictionaryCollection = db.collection(DICTIONARY_COLLECTION_NAME);

    const beforeStats = await getCollectionStats(
      db,
      DICTIONARY_COLLECTION_NAME,
    );
    console.info(
      `[before] indexSize=${toMb(beforeStats.totalIndexSize)} storageSize=${toMb(
        beforeStats.storageSize,
      )}`,
    );

    const existingIndexes = await dictionaryCollection.indexes();
    const indexNames = new Set(existingIndexes.map((index) => index.name));

    for (const indexName of INDEXES_TO_DROP) {
      if (!indexNames.has(indexName)) {
        console.info(`[skip] ${indexName} not found`);
        continue;
      }

      await dictionaryCollection.dropIndex(indexName);
      console.info(`[drop] ${indexName}`);
    }

    const afterStats = await getCollectionStats(db, DICTIONARY_COLLECTION_NAME);
    console.info(
      `[after] indexSize=${toMb(afterStats.totalIndexSize)} storageSize=${toMb(
        afterStats.storageSize,
      )}`,
    );
  } finally {
    await client.close();
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`[error] ${message}`);
  process.exit(1);
});
