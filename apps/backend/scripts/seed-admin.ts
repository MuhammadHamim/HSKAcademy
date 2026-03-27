/**
 * Admin seed script — creates the initial admin user.
 * Run once: npm run seed:admin (from workspace root)
 */
import "reflect-metadata";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import { AdminModel } from "../src/app/modules/admin/admin.model.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../.env") });

const MONGODB_URI =
  process.env.MONGODB_URI ?? "mongodb://localhost:27017/hsk-academy";
const EMAIL = process.env.SEED_ADMIN_EMAIL ?? "admin@hsk.academy";
const PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? "Admin@123456";
const NAME = process.env.SEED_ADMIN_NAME ?? "HSK Admin";

async function seed() {
  await mongoose.connect(MONGODB_URI);
  console.log("✅ Connected to MongoDB");

  const existing = await AdminModel.findOne({
    email: EMAIL.toLowerCase(),
  }).exec();
  if (existing) {
    console.log(`⚠️  Admin user already exists: ${EMAIL}`);
    await mongoose.disconnect();
    return;
  }

  const passwordHash = await bcrypt.hash(PASSWORD, 10);
  await AdminModel.create({
    email: EMAIL.toLowerCase(),
    name: NAME,
    passwordHash,
    createdBy: {
      source: "script",
      name: "seed-admin",
      email: EMAIL.toLowerCase(),
    },
  });
  console.log(`✅ Admin user created: ${EMAIL} / ${PASSWORD}`);
  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error("❌ Seed failed:", err);
  process.exit(1);
});
