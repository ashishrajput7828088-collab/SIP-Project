
const express = require("express");
const mongoose = require("mongoose");
const FocusSession = require("../models/FocusSession");
const Task = require("../models/Task");
const authMiddleware = require("../middleware/authMiddleware");

const router = express.Router();

// SAVE A COMPLETED FOCUS SESSION
router.post("/", authMiddleware, async (req, res) => {
  try {
    const {
      taskId,
      taskTitle,
      durationMinutes,
      startedAt,
      completedAt,
    } = req.body;

    const duration = Number(durationMinutes);
    const start = new Date(startedAt);
    const end = new Date(completedAt);

    if (
      !Number.isFinite(duration) ||
      !Number.isInteger(duration) ||
      duration < 1 ||
      duration > 180
    ) {
      return res.status(400).json({
        message: "Duration must be between 1 and 180 whole minutes.",
      });
    }

    if (
      !startedAt ||
      !completedAt ||
      Number.isNaN(start.getTime()) ||
      Number.isNaN(end.getTime()) ||
      end <= start
    ) {
      return res.status(400).json({
        message: "Valid session start and completion times are required.",
      });
    }

    // Do not accept a claimed duration that greatly exceeds elapsed time.
    const elapsedMinutes = (end - start) / 60000;

    if (elapsedMinutes < duration - 1) {
      return res.status(400).json({
        message: "The recorded session duration does not match its timestamps.",
      });
    }

    let savedTaskId = null;
    let savedTaskTitle = "General Focus";

    if (taskId) {
      if (!mongoose.isValidObjectId(taskId)) {
        return res.status(400).json({
          message: "Invalid task ID.",
        });
      }

      const task = await Task.findOne({
        _id: taskId,
        userId: req.userId,
      });

      if (!task) {
        return res.status(404).json({
          message: "Task not found.",
        });
      }

      savedTaskId = task._id;
      savedTaskTitle = task.title;
    } else if (typeof taskTitle === "string" && taskTitle.trim()) {
      savedTaskTitle = taskTitle.trim().slice(0, 150);
    }

    const session = await FocusSession.create({
      userId: req.userId,
      taskId: savedTaskId,
      taskTitle: savedTaskTitle,
      durationMinutes: duration,
      startedAt: start,
      completedAt: end,
      status: "completed",
    });

    res.status(201).json({
      message: "Focus session saved successfully.",
      session,
    });
  } catch (error) {
    res.status(500).json({
      message: "Failed to save focus session.",
      error: error.message,
    });
  }
});

// GET LOGGED-IN USER'S FOCUS HISTORY
router.get("/", authMiddleware, async (req, res) => {
  try {
    const sessions = await FocusSession.find({
      userId: req.userId,
    }).sort({ completedAt: -1 });

    res.status(200).json(sessions);
  } catch (error) {
    res.status(500).json({
      message: "Failed to fetch focus history.",
      error: error.message,
    });
  }
});

// GET FOCUS STATS (today, this week, total, streak)
router.get("/stats", authMiddleware, async (req, res) => {
  try {
    const sessions = await FocusSession.find({ userId: req.userId })
      .sort({ completedAt: -1 })
      .lean();

    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const dayOfWeek = now.getDay();
    const startOfWeek = new Date(startOfToday);
    startOfWeek.setDate(startOfToday.getDate() - (dayOfWeek === 0 ? 6 : dayOfWeek - 1));

    let totalMinutes = 0;
    let todayMinutes = 0;
    let weekMinutes = 0;
    const activeDayKeys = new Set();

    for (const s of sessions) {
      const mins = Number(s.durationMinutes) || 0;
      totalMinutes += mins;
      const completed = new Date(s.completedAt);
      if (completed >= startOfToday) todayMinutes += mins;
      if (completed >= startOfWeek) weekMinutes += mins;

      const key = `${completed.getFullYear()}-${String(completed.getMonth() + 1).padStart(2, "0")}-${String(completed.getDate()).padStart(2, "0")}`;
      activeDayKeys.add(key);
    }

    let streakDays = 0;
    const cursor = new Date(startOfToday);
    while (true) {
      const key = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}-${String(cursor.getDate()).padStart(2, "0")}`;
      if (activeDayKeys.has(key)) {
        streakDays += 1;
        cursor.setDate(cursor.getDate() - 1);
      } else if (streakDays === 0) {
        // Allow streak to start from yesterday if user hasn't focused today yet
        cursor.setDate(cursor.getDate() - 1);
        const yKey = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}-${String(cursor.getDate()).padStart(2, "0")}`;
        if (activeDayKeys.has(yKey)) {
          streakDays += 1;
          cursor.setDate(cursor.getDate() - 1);
        } else {
          break;
        }
      } else {
        break;
      }
    }

    return res.json({
      totalSessions: sessions.length,
      totalMinutes,
      todayMinutes,
      weekMinutes,
      streakDays,
    });
  } catch (error) {
    return res.status(500).json({
      message: "Failed to calculate focus stats.",
      error: error.message,
    });
  }
});

// DELETE A FOCUS SESSION
router.delete("/:id", authMiddleware, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid focus session ID." });
    }

    const deleted = await FocusSession.findOneAndDelete({
      _id: req.params.id,
      userId: req.userId,
    });

    if (!deleted) {
      return res.status(404).json({ message: "Focus session not found." });
    }

    return res.json({ message: "Focus session deleted." });
  } catch (error) {
    return res.status(500).json({
      message: "Failed to delete focus session.",
      error: error.message,
    });
  }
});

module.exports = router;
