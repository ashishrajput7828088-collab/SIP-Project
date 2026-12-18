const {
  startClassReminderScheduler,
} = require("./services/classReminderScheduler");
const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, ".env") });

const { createRateLimiter } = require("./middleware/rateLimit");

const authRoutes = require("./routes/authRoutes");
const taskRoutes = require("./routes/taskRoutes");
const activityRoutes = require("./routes/activityRoutes");
const focusRoutes = require("./routes/focusRoutes");
const avatar3DRoutes = require("./routes/avatar3DRoutes");
const aiRoutes = require("./routes/aiRoutes");
const academicPlannerRoutes = require("./routes/academicPlannerRoutes");
const timetableRoutes = require("./routes/timetableRoutes");
const dashboardRoutes = require("./routes/dashboardRoutes");
const examCalendarRoutes = require("./routes/examCalendarRoutes");

const app = express();
const PORT = process.env.PORT || 5000;

const allowedOrigins = (
  process.env.CLIENT_ORIGIN || "http://localhost:5173,http://127.0.0.1:5173"
)
  .split(",")
  .map((origin) => origin.trim().replace(/\/+$/, ""))
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      // Allow requests with no Origin header (e.g. curl, mobile apps, same-origin)
      if (!origin) return callback(null, true);
      const cleanOrigin = origin.replace(/\/+$/, "");
      if (
        allowedOrigins.includes(cleanOrigin) ||
        (process.env.VERCEL && cleanOrigin.endsWith(".vercel.app"))
      ) {
        return callback(null, true);
      }
      return callback(new Error("Not allowed by CORS"));
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);

app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  next();
});

app.use(express.json({ limit: "1mb" }));

const authLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 60,
  message: "Too many authentication attempts. Please wait a few minutes.",
});

const aiLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 25,
  message: "Too many AI requests. Please wait a moment before trying again.",
});

let dbConnectPromise = null;

async function connectDB() {
  if (mongoose.connection.readyState === 1) return mongoose.connection;
  if (!process.env.MONGO_URI) {
    throw new Error("MONGO_URI is not set in environment variables.");
  }
  if (!dbConnectPromise) {
    dbConnectPromise = mongoose
      .connect(process.env.MONGO_URI, {
        maxPoolSize: 10,
        serverSelectionTimeoutMS: 5000,
        connectTimeoutMS: 5000,
        socketTimeoutMS: 15000,
      })
      .catch((err) => {
        dbConnectPromise = null;
        throw err;
      });
  }
  return dbConnectPromise;
}

app.use("/api", async (req, res, next) => {
  if (req.path === "/health") {
    try {
      if (process.env.MONGO_URI && mongoose.connection.readyState !== 1) {
        await connectDB();
      }
    } catch {
      // /api/health reports mongoConnected: false instead of failing
    }
    return next();
  }
  try {
    await connectDB();
    return next();
  } catch (err) {
    console.error("Database connection error:", err.message);
    return res.status(503).json({
      message:
        "Database is not connected. Please set a valid MONGO_URI in environment variables.",
    });
  }
});

app.use("/api/auth", authLimiter, authRoutes);
app.use("/api/tasks", taskRoutes);
app.use("/api/activities", activityRoutes);
app.use("/api/focus", focusRoutes);
app.use("/api/avatar3d", avatar3DRoutes);
app.use("/api/ai", aiLimiter, aiRoutes);
app.use("/api/planner", aiLimiter, academicPlannerRoutes);
app.use("/api/timetable", timetableRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/academic", examCalendarRoutes);

app.get("/", (req, res) => {
  res.json({ status: "ok", message: "AVEN Backend is Running" });
});

app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    mongoConnected: mongoose.connection.readyState === 1,
    jwtConfigured: Boolean(process.env.JWT_SECRET),
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
  });
});

// 404 handler for unknown API routes
app.use("/api", (req, res) => {
  res.status(404).json({ message: `API route not found: ${req.method} ${req.originalUrl}` });
});

// Centralized error handler (returns clean JSON for CORS, JSON parse, etc.)
app.use((err, req, res, next) => {
  if (err && err.message === "Not allowed by CORS") {
    return res.status(403).json({ message: "Origin not allowed by CORS policy." });
  }
  if (err && err.type === "entity.parse.failed") {
    return res.status(400).json({ message: "Invalid JSON payload." });
  }
  console.error("Unhandled server error:", err);
  return res.status(err?.status || 500).json({
    message: err?.message || "Internal server error.",
  });
});

if (!process.env.JWT_SECRET) {
  console.warn(
    "WARNING: JWT_SECRET is not set in server/.env. Authentication routes will return 500 until configured."
  );
}

if (require.main === module) {
  if (!process.env.MONGO_URI) {
    console.error("ERROR: MONGO_URI is not set in server/.env.");
    process.exit(1);
  }

  const server = app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });

  server.on("error", (err) => {
    console.error("Server listen error:", err.message);
  });

  connectDB()
    .then(() => {
      console.log("MongoDB connected successfully");
      startClassReminderScheduler();
    })
    .catch((error) => {
      console.error("MongoDB connection failed:", error.message);
      console.warn(
        "API server is listening, but database routes will return 503 until MONGO_URI is valid."
      );
    });
}

module.exports = { app, connectDB };
