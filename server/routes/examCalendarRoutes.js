const express = require("express");
const mongoose = require("mongoose");
const multer = require("multer");
const path = require("path");
const { GoogleGenAI } = require("@google/genai");
const authMiddleware = require("../middleware/authMiddleware");
const Exam = require("../models/Exam");
const AcademicEvent = require("../models/AcademicEvent");
const { extractDocumentText } = require("../utils/extractDocumentText");
const { generateWithRetry } = require("../utils/geminiClient");
const { normalizeTimePair } = require("../utils/normalizeTimetable");

const router = express.Router();

const ALLOWED_EXTENSIONS = new Set([
  ".pdf",
  ".pptx",
  ".docx",
  ".txt",
  ".csv",
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase();
    if (ALLOWED_EXTENSIONS.has(ext)) return cb(null, true);
    return cb(
      new Error(
        "Unsupported file type. Upload PDF, PPTX, DOCX, TXT, CSV, PNG, JPG, JPEG, or WEBP."
      )
    );
  },
});

function normalizeDateYYYYMMDD(raw) {
  if (typeof raw !== "string") return "";
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  // Support DD/MM/YYYY or DD-MM-YYYY
  const dmy = trimmed.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (dmy) {
    const day = dmy[1].padStart(2, "0");
    const month = dmy[2].padStart(2, "0");
    return `${dmy[3]}-${month}-${day}`;
  }
  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    return `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, "0")}-${String(parsed.getDate()).padStart(2, "0")}`;
  }
  return "";
}

async function buildGeminiContents(file, prompt) {
  const ext = path.extname(file.originalname || "").toLowerCase();
  const isImage =
    ["image/png", "image/jpeg", "image/jpg", "image/webp"].includes(
      file.mimetype
    ) || [".png", ".jpg", ".jpeg", ".webp"].includes(ext);
  const isPdf = ext === ".pdf";

  if (isImage || isPdf) {
    const inlineMimeType = isPdf
      ? "application/pdf"
      : ext === ".png"
        ? "image/png"
        : ext === ".webp"
          ? "image/webp"
          : "image/jpeg";
    return [
      {
        role: "user",
        parts: [
          {
            inlineData: {
              mimeType: inlineMimeType,
              data: file.buffer.toString("base64"),
            },
          },
          { text: prompt },
        ],
      },
    ];
  }

  const extracted = await extractDocumentText(file);
  const text = extracted.text?.trim();
  if (!text) {
    throw Object.assign(
      new Error("No readable text found in this document."),
      { status: 422 }
    );
  }
  return `${prompt}\n\nDOCUMENT CONTENT:\n${text.slice(0, 30000)}`;
}

// ==================== EXAMS ====================

router.get("/exams", authMiddleware, async (req, res) => {
  try {
    const exams = await Exam.find({ userId: req.userId })
      .sort({ examDate: 1, startTime: 1 })
      .lean();
    return res.json({ exams });
  } catch (error) {
    console.error("Fetch exams error:", error);
    return res.status(500).json({ message: "Failed to load exams." });
  }
});

router.post("/exams", authMiddleware, async (req, res) => {
  try {
    const subject = typeof req.body.subject === "string" ? req.body.subject.trim() : "";
    const examDate = normalizeDateYYYYMMDD(req.body.examDate);
    if (!subject || !examDate) {
      return res.status(400).json({ message: "Subject and valid exam date are required." });
    }

    const times = normalizeTimePair(
      String(req.body.startTime || "10:00"),
      String(req.body.endTime || "13:00")
    ) || { startTime: "10:00", endTime: "13:00" };

    const exam = await Exam.create({
      userId: req.userId,
      subject,
      examType: typeof req.body.examType === "string" ? req.body.examType.trim() || "Exam" : "Exam",
      examDate,
      startTime: times.startTime,
      endTime: times.endTime,
      room: typeof req.body.room === "string" ? req.body.room.trim() : "",
      notes: typeof req.body.notes === "string" ? req.body.notes.trim() : "",
    });

    return res.status(201).json({ message: "Exam added.", exam });
  } catch (error) {
    console.error("Create exam error:", error);
    return res.status(500).json({ message: "Failed to save exam." });
  }
});

router.put("/exams/:id", authMiddleware, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid exam ID." });
    }
    const updates = {};
    if (typeof req.body.subject === "string") updates.subject = req.body.subject.trim();
    if (typeof req.body.examType === "string") updates.examType = req.body.examType.trim();
    if (typeof req.body.room === "string") updates.room = req.body.room.trim();
    if (typeof req.body.notes === "string") updates.notes = req.body.notes.trim();
    if (typeof req.body.status === "string" && ["upcoming", "completed"].includes(req.body.status)) {
      updates.status = req.body.status;
    }
    if (req.body.examDate) {
      const normalized = normalizeDateYYYYMMDD(req.body.examDate);
      if (normalized) updates.examDate = normalized;
    }
    if (req.body.startTime && req.body.endTime) {
      const times = normalizeTimePair(req.body.startTime, req.body.endTime);
      if (times) {
        updates.startTime = times.startTime;
        updates.endTime = times.endTime;
      }
    }

    const exam = await Exam.findOneAndUpdate(
      { _id: req.params.id, userId: req.userId },
      { $set: updates },
      { new: true }
    );
    if (!exam) return res.status(404).json({ message: "Exam not found." });
    return res.json({ message: "Exam updated.", exam });
  } catch (error) {
    console.error("Update exam error:", error);
    return res.status(500).json({ message: "Failed to update exam." });
  }
});

router.delete("/exams/:id", authMiddleware, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid exam ID." });
    }
    const deleted = await Exam.findOneAndDelete({ _id: req.params.id, userId: req.userId });
    if (!deleted) return res.status(404).json({ message: "Exam not found." });
    return res.json({ message: "Exam deleted." });
  } catch (error) {
    console.error("Delete exam error:", error);
    return res.status(500).json({ message: "Failed to delete exam." });
  }
});

router.post("/exams/upload", authMiddleware, upload.single("document"), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ message: "Select an exam schedule file." });
    if (!process.env.GEMINI_API_KEY) {
      return res.status(500).json({ message: "Gemini API key is missing." });
    }

    const prompt = `
Extract EVERY exam entry from this exam timetable/date-sheet without missing any row.
Return ONLY a valid JSON array. Each object MUST have:
- "subject": string (subject name / code)
- "examDate": string in "YYYY-MM-DD" format (if year is missing, use ${new Date().getFullYear()})
- "startTime": string in 24-hour "HH:mm" format (default "10:00" if omitted)
- "endTime": string in 24-hour "HH:mm" format (default "13:00" if omitted)
- "room": string (room/hall or "")
- "examType": string (e.g. "Mid-Sem", "End-Sem", "Practical", "Quiz", or "Exam")
- "notes": string (any extra info like shift/branch or "")
`;

    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    const contents = await buildGeminiContents(req.file, prompt);
    const response = await generateWithRetry(ai, {
      model: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
      contents,
      config: {
        maxOutputTokens: 8192,
        temperature: 0.1,
        responseMimeType: "application/json",
      },
    });

    const raw = response.text?.trim() || "";
    const jsonMatch = raw.match(/\[[\s\S]*\]/);
    const parsed = JSON.parse((jsonMatch ? jsonMatch[0] : raw).replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, ""));

    if (!Array.isArray(parsed) || parsed.length === 0) {
      return res.status(422).json({ message: "Could not extract any exams from this file." });
    }

    const normalized = [];
    for (const item of parsed.slice(0, 100)) {
      const subject = typeof item.subject === "string" ? item.subject.trim() : "";
      const examDate = normalizeDateYYYYMMDD(String(item.examDate || ""));
      if (!subject || !examDate) continue;
      const times = normalizeTimePair(
        String(item.startTime || "10:00"),
        String(item.endTime || "13:00")
      ) || { startTime: "10:00", endTime: "13:00" };

      normalized.push({
        userId: req.userId,
        subject: subject.slice(0, 140),
        examDate,
        startTime: times.startTime,
        endTime: times.endTime,
        room: typeof item.room === "string" ? item.room.trim().slice(0, 60) : "",
        examType: typeof item.examType === "string" ? item.examType.trim().slice(0, 40) || "Exam" : "Exam",
        notes: typeof item.notes === "string" ? item.notes.trim().slice(0, 200) : "",
      });
    }

    if (normalized.length === 0) {
      return res.status(422).json({ message: "Extracted exam entries had invalid dates or subjects." });
    }

    const saved = await Exam.insertMany(normalized);
    return res.json({
      message: `Extracted and saved ${saved.length} exams.`,
      exams: saved,
      totalExams: saved.length,
    });
  } catch (error) {
    console.error("Exam upload error:", error);
    return res.status(error?.status || 500).json({
      message: error?.message || "Could not process exam timetable.",
    });
  }
});

// ==================== FULL-YEAR ACADEMIC CALENDAR ====================

router.get("/events", authMiddleware, async (req, res) => {
  try {
    const events = await AcademicEvent.find({ userId: req.userId })
      .sort({ startDate: 1 })
      .lean();
    return res.json({ events });
  } catch (error) {
    console.error("Fetch calendar events error:", error);
    return res.status(500).json({ message: "Failed to load academic calendar." });
  }
});

router.post("/events", authMiddleware, async (req, res) => {
  try {
    const title = typeof req.body.title === "string" ? req.body.title.trim() : "";
    const startDate = normalizeDateYYYYMMDD(req.body.startDate);
    if (!title || !startDate) {
      return res.status(400).json({ message: "Title and valid start date are required." });
    }

    const endDate = req.body.endDate ? normalizeDateYYYYMMDD(req.body.endDate) : startDate;
    const validCategories = new Set(["holiday", "exam", "semester", "event", "deadline", "other"]);
    const category = validCategories.has(req.body.category) ? req.body.category : "event";

    const event = await AcademicEvent.create({
      userId: req.userId,
      title,
      startDate,
      endDate: endDate || startDate,
      category,
      description: typeof req.body.description === "string" ? req.body.description.trim() : "",
    });

    return res.status(201).json({ message: "Academic event added.", event });
  } catch (error) {
    console.error("Create calendar event error:", error);
    return res.status(500).json({ message: "Failed to save academic event." });
  }
});

router.delete("/events/:id", authMiddleware, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid event ID." });
    }
    const deleted = await AcademicEvent.findOneAndDelete({ _id: req.params.id, userId: req.userId });
    if (!deleted) return res.status(404).json({ message: "Event not found." });
    return res.json({ message: "Event deleted." });
  } catch (error) {
    console.error("Delete calendar event error:", error);
    return res.status(500).json({ message: "Failed to delete event." });
  }
});

router.post("/events/upload", authMiddleware, upload.single("document"), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ message: "Select an academic calendar file." });
    if (!process.env.GEMINI_API_KEY) {
      return res.status(500).json({ message: "Gemini API key is missing." });
    }

    const prompt = `
Extract EVERY academic event, holiday, exam window, registration date, and semester milestone from this full-year academic calendar without missing any entry.
Return ONLY a valid JSON array. Each object MUST have:
- "title": string (event name)
- "startDate": string in "YYYY-MM-DD" format
- "endDate": string in "YYYY-MM-DD" format (same as startDate if single-day event)
- "category": one of "holiday", "exam", "semester", "event", "deadline", "other"
- "description": string (optional details or "")
`;

    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    const contents = await buildGeminiContents(req.file, prompt);
    const response = await generateWithRetry(ai, {
      model: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
      contents,
      config: {
        maxOutputTokens: 8192,
        temperature: 0.1,
        responseMimeType: "application/json",
      },
    });

    const raw = response.text?.trim() || "";
    const jsonMatch = raw.match(/\[[\s\S]*\]/);
    const parsed = JSON.parse((jsonMatch ? jsonMatch[0] : raw).replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, ""));

    if (!Array.isArray(parsed) || parsed.length === 0) {
      return res.status(422).json({ message: "Could not extract any events from this calendar." });
    }

    const validCategories = new Set(["holiday", "exam", "semester", "event", "deadline", "other"]);
    const normalized = [];
    for (const item of parsed.slice(0, 200)) {
      const title = typeof item.title === "string" ? item.title.trim() : "";
      const startDate = normalizeDateYYYYMMDD(String(item.startDate || ""));
      if (!title || !startDate) continue;
      const endDate = normalizeDateYYYYMMDD(String(item.endDate || "")) || startDate;
      const category = validCategories.has(item.category) ? item.category : "event";

      normalized.push({
        userId: req.userId,
        title: title.slice(0, 160),
        startDate,
        endDate,
        category,
        description: typeof item.description === "string" ? item.description.trim().slice(0, 240) : "",
      });
    }

    if (normalized.length === 0) {
      return res.status(422).json({ message: "Extracted calendar events had invalid dates or titles." });
    }

    const saved = await AcademicEvent.insertMany(normalized);
    return res.json({
      message: `Extracted and saved ${saved.length} academic calendar events.`,
      events: saved,
      totalEvents: saved.length,
    });
  } catch (error) {
    console.error("Academic calendar upload error:", error);
    return res.status(error?.status || 500).json({
      message: error?.message || "Could not process academic calendar.",
    });
  }
});

module.exports = router;
