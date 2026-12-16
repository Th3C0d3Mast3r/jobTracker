// server.js
import express from "express";
import dotenv from "dotenv";
import cookieParser from "cookie-parser";
import cors from "cors";
import mongoose from "mongoose";
import authRoutes from "./src/routes/authRoutes.js";
import jobRoutes from "./src/routes/jobRoutes.js";
import scraperRoutes from "./src/routes/scraperRoutes.js";
import mailRoutes from "./src/routes/mailRoutes.js";
import { runGmailSync } from "./src/services/gmailSync.js";
import sqlRoutes from "./src/sql/routes.js";
import { sqlEnabled, waitForDb, migrate } from "./src/sql/db.js";

dotenv.config();

const app = express();

// --- Database Connection ---
// Self-hosted (Docker) runs on PostgreSQL; the original setup uses MongoDB.
const USE_SQL = sqlEnabled();

const connectDB = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI, {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });
    console.log("[SUCCESS] MongoDB Connected");
  } catch (err) {
    console.error("[FAILED] MongoDB Connection:", err.message);
    process.exit(1);
  }
};
if (!USE_SQL) connectDB();

// --- Middlewares ---
const defaultJson = express.json();
app.use((req, res, next) => (req.path.startsWith("/api/v2") ? next() : defaultJson(req, res, next)));
app.use(cookieParser());

// CORS setup: allow frontend requests
app.use(
  cors({
    origin: ["http://localhost:3000", "http://localhost:3001", "http://localhost:3002", "http://localhost:3003"],
    credentials: true, // allows cookies
  })
);

// --- Routes ---
app.use("/api/auth", authRoutes);
app.use("/api/jobs", jobRoutes);

// Sync batches can be larger than express.json's 100 KB default (up to 500 changes of 64 KB each, capped here).
if (USE_SQL) app.use("/api/v2", express.json({ limit: "4mb" }), sqlRoutes);

app.get("/api/health", (req, res) => res.json({ ok: true, storage: USE_SQL ? "postgres" : "mongodb" }));

// --- Default Route ---
app.get("/", (req, res) => {
  res.send("🚀 Job Tracker Backend is Running Smoothly!");
});

app.use("/api", scraperRoutes);

// --- Error Handling Middleware ---
app.use((err, req, res, next) => {
  console.error("🔥 Server Error:", err);
  res.status(500).json({ message: "Internal Server Error", error: err.message });
});

app.use("/api/mail", mailRoutes);

// setInterval(async () => {
//   console.log("Running Gmail Sync...");
//   await runGmailSync();
// }, 5 * 60 * 1000); // 5 mins

// --- Start Server ---
const PORT = process.env.PORT || 6500;
const start = async () => {
  if (USE_SQL) {
    await waitForDb();
    await migrate();
    console.log("[SUCCESS] PostgreSQL ready");
    if (!process.env.JOBTRACKER_CONFIGURED) {
      console.log(
        "\n  Running with default settings (no .env). To choose your own port, passwords and options,\n" +
        "  stop this and run ./jobtracker.sh (macOS/Linux) or .\\jobtracker.ps1 (Windows),\n" +
        "  or: docker compose run --rm setup\n"
      );
    }
    if (!process.env.JWT_SECRET) console.log("[INFO] JWT_SECRET not set; using a generated one stored in the database.");
  }
  app.listen(PORT, () => console.log(`[LIVE] Server @ ${PORT}`));
};
start().catch((e) => {
  console.error("[FAILED] Startup:", e.message);
  process.exit(1);
});
