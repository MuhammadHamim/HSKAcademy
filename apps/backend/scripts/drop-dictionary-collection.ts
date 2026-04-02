import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { MongoClient } from "mongodb";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../.env") });

const MONGODB_URI = process.env.MONGODB_URI;
const DICTIONARY_COLLECTION_NAME = "dictionaryentries";

if (!MONGODB_URI) {
  throw new Error("MONGODB_URI is required");
}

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
  const mongoUri = MONGODB_URI;
  if (!mongoUri) {
    throw new Error("MONGODB_URI is required");
  }

  const client = new MongoClient(mongoUri);
  const dbName = resolveDbName(mongoUri);

  try {
    await client.connect();

    const db = client.db(dbName);
    const exists = await db
      .listCollections({ name: DICTIONARY_COLLECTION_NAME }, { nameOnly: true })
      .hasNext();

    if (!exists) {
      console.info(`[skip] Collection ${DICTIONARY_COLLECTION_NAME} not found`);
      return;
    }

    await db.collection(DICTIONARY_COLLECTION_NAME).drop();
    console.info(`[drop] Collection ${DICTIONARY_COLLECTION_NAME} removed`);
  } finally {
    await client.close();
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`[error] ${message}`);
  process.exit(1);
});
