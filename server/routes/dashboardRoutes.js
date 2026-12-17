const express = require("express");
const Task = require("../models/Task");
const Activity = require("../models/Activity");
const FocusSession = require("../models/FocusSession");
const TimetableClass = require("../models/TimetableClass");
const Note = require("../models/Note");
const authMiddleware = require("../middleware/authMiddleware");

const router = express.Router();

router.get("/summary", authMiddleware, async (req, res) => {
  try {
    const userId = req.userId;
    const now = new Date();
    const todayDayOfWeek = now.getDay();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    const [tasks, activities, focusSessions, todaysClasses, notesCount] =
      await Promise.all([
        Task.find({ userId }).sort({ deadline: 1 }).lean(),
        Activity.find({ userId }).sort({ date: 1, createdAt: -1 }).lean(),
        FocusSession.find({ userId }).sort({ completedAt: -1 }).lean(),
        TimetableClass.find({ userId, active: true, dayOfWeek: todayDayOfWeek })
          .sort({ startTime: 1 })
          .lean(),
        Note.countDocuments({ userId }),
      ]);

    const completedTasks = tasks.filter((t) => t.status === "completed").length;
    const completedActivities = activities.filter(
      (a) => a.status === "completed"
    ).length;

    const totalMinutes = focusSessions.reduce(
      (sum, s) => sum + (Number(s.durationMinutes) || 0),
      0
    );
    const todayFocusMinutes = focusSessions
      .filter((s) => new Date(s.completedAt) >= startOfToday)
      .reduce((sum, s) => sum + (Number(s.durationMinutes) || 0), 0);

    return res.json({
      stats: {
        totalTasks: tasks.length,
        completedTasks,
        totalActivities: activities.length,
        completedActivities,
        totalFocusMinutes,
        todayFocusMinutes,
        focusSessionsCount: focusSessions.length,
        todaysClassesCount: todaysClasses.length,
        savedNotesCount: notesCount,
      },
      todaysClasses,
    });
  } catch (error) {
    console.error("Dashboard summary error:", error);
    return res.status(500).json({ message: "Failed to load dashboard summary." });
  }
});

module.exports = router;
