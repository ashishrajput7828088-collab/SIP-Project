
const express = require("express");
const mongoose = require("mongoose");
const multer = require("multer");
const { extractDocumentText } = require("../utils/extractDocumentText");
const { normalizeExtractedClasses } = require("../utils/normalizeTimetable");
const { generateWithRetry } = require("../utils/geminiClient");
const { GoogleGenAI } = require("@google/genai");
const webPush = require("web-push");

const authMiddleware = require("../middleware/authMiddleware");
const TimetableClass = require("../models/TimetableClass");
const PushSubscription = require("../models/PushSubscription");

const router = express.Router();

const path = require("path");

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const extension = path
      .extname(file.originalname || "")
      .toLowerCase();

    const allowedExtensions = [
      ".pdf",
      ".pptx",
      ".docx",
      ".txt",
      ".csv",
      ".png",
      ".jpg",
      ".jpeg",
      ".webp",
    ];

    if (allowedExtensions.includes(extension)) {
      return cb(null, true);
    }

    cb(
      new Error(
        "Unsupported timetable file. Upload PDF, PPTX, DOCX, TXT, CSV, PNG, JPG, JPEG, or WEBP."
      )
    );
  },
});

function getUserId(req) {
  return (
    req.userId ||
    req.user?.id ||
    req.user?._id ||
    req.user?.userId
  );
}

function configurePush() {
  const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT } =
    process.env;

  if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY || !VAPID_SUBJECT) {
    throw new Error("Web Push VAPID environment variables are missing.");
  }

  webPush.setVapidDetails(
    VAPID_SUBJECT,
    VAPID_PUBLIC_KEY,
    VAPID_PRIVATE_KEY
  );
}

// Get saved classes
router.get("/", authMiddleware, async (req, res) => {
  try {
    const userId = getUserId(req);
    if (!userId) return res.status(401).json({ message: "Invalid login." });

    const classes = await TimetableClass.find({ userId, active: true })
      .sort({ dayOfWeek: 1, startTime: 1 });

    res.json({ classes });
  } catch (error) {
    console.error("Timetable GET error:", error);
    res.status(500).json({ message: "Could not load timetable." });
  }
});

// Extract weekly classes from supported timetable documents. User reviews before saving.

router.post(
  "/upload",
  authMiddleware,
  upload.single("document"),
  async (req, res) => {
    try {
      const userId = getUserId(req);

      if (!userId) {
        return res.status(401).json({ message: "Please log in again." });
      }

      if (!req.file) {
        return res.status(400).json({ message: "Select a timetable file." });
      }

      if (!process.env.GEMINI_API_KEY) {
        return res.status(500).json({ message: "Gemini API key is missing." });
      }


      // 1. Process image screenshots directly; extract text from documents.
      const ai = new GoogleGenAI({
        apiKey: process.env.GEMINI_API_KEY,
      });

      const prompt = `
Extract EVERY recurring weekly class from this timetable without missing any cell or row.

Return ONLY a valid JSON array of objects. Each object MUST have:
- "subject": string (course code/name, e.g. "25252105 (SPFM)" or "NEC" or "Data Structures")
- "dayOfWeek": integer (0=Sunday, 1=Monday, 2=Tuesday, 3=Wednesday, 4=Thursday, 5=Friday, 6=Saturday)
- "startTime": string in 24-hour "HH:mm" format (e.g. "09:00", "14:00")
- "endTime": string in 24-hour "HH:mm" format (e.g. "10:00", "18:00")
- "room": string (e.g. "RM-J117", "RM-MAC LAB", or "" if unknown)
- "faculty": string (e.g. "RK+VS", "DKD", "PROJECT MENTOR", or "" if unknown)

CRITICAL RULES FOR REAL COLLEGE TIMETABLES:
1. 12-HOUR AFTERNOON TIMES: College timetables often omit AM/PM (e.g., "12:00-1:00", "2:00-3:00", "4:00-5:00", "5:00-6:00"). Convert afternoon hours 1:00..7:00 to 13:00..19:00 (e.g., 2:00-3:00 -> "14:00" to "15:00", 5:00-6:00 -> "17:00" to "18:00").
2. MERGED CELLS (MULTI-HOUR BLOCKS): If a cell spans multiple time columns (for example across "4:00-5:00" and "5:00-6:00", or across "11:00-12:00" and "12:00-1:00"), output the full merged range (e.g., startTime "16:00", endTime "18:00", or "11:00" to "13:00").
3. COMPACT CELL FORMAT: Cells like "25252106(RK+VS)(RM-J117)" mean subject="25252106", faculty="RK+VS", room="RM-J117". Cells like "25252105(KT)(RM-J117)(SPFM)" mean subject="25252105 (SPFM)", faculty="KT", room="RM-J117".
4. DO NOT MISS SHORT CODES: Include entries like "NEC", "LAB", "PROJECT", "TUTORIAL", etc.
5. SKIP NON-CLASSES: Skip "-", blank/empty cells, and "LUNCH" / "BREAK" / "RECESS" rows or columns.
6. Scan every day row and every time column carefully. Do not invent classes that are not in the timetable.
`;


const ext = path.extname(req.file.originalname || "").toLowerCase();
const isImage =
  ["image/png", "image/jpeg", "image/jpg", "image/webp"].includes(req.file.mimetype) ||
  [".png", ".jpg", ".jpeg", ".webp"].includes(ext);

const isPdf = ext === ".pdf";

let contents;
let extracted = { text: "", pages: undefined, slides: undefined };

if (isImage || isPdf) {
  const inlineMimeType = isPdf
    ? "application/pdf"
    : ext === ".png"
      ? "image/png"
      : ext === ".webp"
        ? "image/webp"
        : "image/jpeg";
  // Let Gemini visually read images and PDF documents.
  contents = [
    {
      role: "user",
      parts: [
        {
          inlineData: {
            mimeType: inlineMimeType,
            data: req.file.buffer.toString("base64"),
          },
        },
        { text: prompt },
      ],
    },
  ];

  if (isPdf) {
    try {
      extracted = await extractDocumentText(req.file);
    } catch (error) {
      console.warn("PDF text extraction skipped:", error.message);
    }
  }
} else {
  extracted = await extractDocumentText(req.file);
  const text = extracted.text?.trim();

  if (!text) {
    return res.status(422).json({
      message:
        "No readable text found in this document. Please upload a clearer file.",
    });
  }

  if (text.length > 30000) {
    return res.status(413).json({
      message: "Please upload a smaller or week-wise timetable.",
    });
  }

  contents = `${prompt}\n\nTIMETABLE:\n${text}`;
}

      // 2. Ask Gemini to extract the classes (with automatic retry/fallback on 503).
      const response = await generateWithRetry(ai, {
        model: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
        contents,
        config: {
          maxOutputTokens: 8192,
          temperature: 0.1,
          responseMimeType: "application/json",
        },
      });


      // 3. Parse, normalize, and validate AI output before changing saved data.
      const raw = response.text?.trim() || "";
      const jsonMatch = raw.match(/\[[\s\S]*\]/);
      const json = (jsonMatch ? jsonMatch[0] : raw)
        .replace(/^```(?:json)?\s*/i, "")
        .replace(/\s*```$/, "");

      const parsed = JSON.parse(json);

      if (!Array.isArray(parsed) || parsed.length === 0) {
        return res.status(422).json({
          message:
            "AI could not identify any classes. Please upload a clearer timetable.",
        });
      }

      if (parsed.length > 120) {
        return res.status(422).json({
          message: "Too many classes were extracted. Please check the timetable file.",
        });
      }

      const { classes, dropped } = normalizeExtractedClasses(parsed);

      if (classes.length === 0) {
        return res.status(422).json({
          message:
            "AI returned incomplete or invalid class details. Your existing timetable has not been changed.",
        });
      }

      if (req.query.mode === "preview") {
        return res.json({
          message: `Extracted ${classes.length} classes for review.`,
          fileName: req.file.originalname,
          totalPages: extracted.pages,
          totalSlides: extracted.slides,
          classes,
          totalClasses: classes.length,
          droppedEntries: dropped,
          previewOnly: true,
        });
      }

      // 4. Save the new timetable first. Keep the old timetable if insertion fails.
      const saved = await TimetableClass.insertMany(
        classes.map((item) => ({
          userId,
          ...item,
          active: true,
        }))
      );

      // Only after successful insertion, remove the user's previous timetable.
      await TimetableClass.deleteMany({
        userId,
        _id: { $nin: saved.map((item) => item._id) },
      });

      // 5. Return the saved schedule to the frontend.
      return res.json({
        message: "Timetable processed and saved successfully.",
        fileName: req.file.originalname,
        totalPages: extracted.pages,
        totalSlides: extracted.slides,
        classes: saved,
        totalClasses: saved.length,
        reminders:
          "Timetable saved. Reminder delivery depends on the class reminder scheduler and push subscription.",
      });
    } catch (error) {
      console.error("Timetable upload/save error:", error);

      if (error?.status === 401 || error?.status === 403) {
        return res.status(502).json({
          message:
            "Gemini API key was rejected (403 PERMISSION_DENIED). Please set a valid Google AI Studio key (starting with AIza...) in server/.env.",
        });
      }

      return res.status(500).json({
        message: "Could not process and save the timetable.",
      });
    }
  }
);


// Save classes after user reviews them
router.put("/", authMiddleware, async (req, res) => {
  try {
    const userId = getUserId(req);
    const classes = req.body.classes;

    if (!userId) return res.status(401).json({ message: "Invalid login." });
    if (!Array.isArray(classes) || classes.length > 100) {
      return res.status(400).json({ message: "Invalid timetable data." });
    }

    for (const item of classes) {
      if (
        !item.subject?.trim() ||
        !Number.isInteger(item.dayOfWeek) ||
        item.dayOfWeek < 0 ||
        item.dayOfWeek > 6 ||
        !/^([01]\d|2[0-3]):[0-5]\d$/.test(item.startTime) ||
        !/^([01]\d|2[0-3]):[0-5]\d$/.test(item.endTime) ||
        item.endTime <= item.startTime
      ) {
        return res.status(400).json({
          message: "One or more classes have invalid subjects or times.",
        });
      }
    }

    await TimetableClass.deleteMany({ userId });

    const saved = await TimetableClass.insertMany(
      classes.map((item) => ({
        userId,
        subject: item.subject.trim(),
        dayOfWeek: item.dayOfWeek,
        startTime: item.startTime,
        endTime: item.endTime,
        room: item.room || "",
        faculty: item.faculty || "",
        active: true,
      }))
    );

    res.json({ message: "Timetable saved.", classes: saved });
  } catch (error) {
    console.error("Timetable save error:", error);
    res.status(500).json({ message: "Could not save timetable." });
  }
});

// Delete a single saved class
router.delete("/:id", authMiddleware, async (req, res) => {
  try {
    const userId = getUserId(req);
    if (!userId) return res.status(401).json({ message: "Invalid login." });
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid class ID." });
    }

    const deleted = await TimetableClass.findOneAndDelete({
      _id: req.params.id,
      userId,
    });

    if (!deleted) {
      return res.status(404).json({ message: "Class not found." });
    }

    return res.json({ message: "Class removed." });
  } catch (error) {
    console.error("Timetable delete error:", error);
    return res.status(500).json({ message: "Could not delete class." });
  }
});

// Expose the public key, never the private key
router.get("/push/public-key", authMiddleware, (req, res) => {
  if (!process.env.VAPID_PUBLIC_KEY) {
    return res.status(500).json({ message: "VAPID public key is missing." });
  }
  res.json({ publicKey: process.env.VAPID_PUBLIC_KEY });
});

// Store this browser's subscription
router.post("/push/subscribe", authMiddleware, async (req, res) => {
  try {
    const userId = getUserId(req);
    const subscription = req.body.subscription;

    if (!userId) return res.status(401).json({ message: "Invalid login." });
    if (!subscription?.endpoint || !subscription?.keys?.p256dh ||
        !subscription?.keys?.auth) {
      return res.status(400).json({ message: "Invalid push subscription." });
    }

    await PushSubscription.findOneAndUpdate(
      { endpoint: subscription.endpoint },
      { userId, endpoint: subscription.endpoint, subscription },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    res.json({ message: "Push notifications enabled." });
  } catch (error) {
    console.error("Push subscribe error:", error);
    res.status(500).json({ message: "Could not save push subscription." });
  }
});

// Send a test push notification
router.post("/push/test", authMiddleware, async (req, res) => {
  try {
    configurePush();
    const userId = getUserId(req);
    if (!userId) return res.status(401).json({ message: "Invalid login." });

    const subscriptions = await PushSubscription.find({ userId });
    if (!subscriptions.length) {
      return res.status(404).json({ message: "Enable notifications first." });
    }

    const results = await Promise.allSettled(
      subscriptions.map((item) =>
        webPush
          .sendNotification(
            item.subscription,
            JSON.stringify({
              title: "AVEN Test Notification",
              body: "Your class reminder notifications are working!",
              url: "/timetable",
            })
          )
          .catch(async (err) => {
            if ([401, 403, 404, 410].includes(err?.statusCode)) {
              await PushSubscription.deleteOne({ _id: item._id }).catch(() => {});
            }
            throw err;
          })
      )
    );

    const delivered = results.filter((r) => r.status === "fulfilled").length;
    const failed = results.filter((r) => r.status === "rejected").length;

    if (delivered === 0 && failed > 0) {
      return res.status(410).json({
        message: "Old push subscription expired. Please click 'Allow / Re-sync Notifications' once.",
      });
    }

    res.json({
      message: "Test notification request sent.",
      deliveredToPushService: delivered,
      failed,
    });
  } catch (error) {
    console.error("Test push error:", error);
    res.status(500).json({ message: error.message || "Test notification failed." });
  }
});

router.use((error, req, res, next) => {
  if (error instanceof multer.MulterError) {
    return res.status(400).json({ message: error.message });
  }
  if (error.message && error.message.startsWith("Unsupported timetable file.")) {
    return res.status(400).json({ message: error.message });
  }
  next(error);
});

module.exports = router;
