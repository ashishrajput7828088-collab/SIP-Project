const express = require("express");
const mongoose = require("mongoose");
const Task = require("../models/Task");
const authMiddleware = require("../middleware/authMiddleware");

const router = express.Router();

function pickTaskFields(body) {
  const allowed = {};
  if (typeof body.title === "string") allowed.title = body.title.trim();
  if (typeof body.subject === "string") allowed.subject = body.subject.trim();
  if (typeof body.description === "string") allowed.description = body.description.trim();
  if (typeof body.type === "string") allowed.type = body.type.trim();
  if (body.deadline !== undefined) allowed.deadline = body.deadline;
  if (body.duration !== undefined) allowed.duration = Number(body.duration);
  if (typeof body.priority === "string") allowed.priority = body.priority;
  if (typeof body.status === "string") allowed.status = body.status;
  return allowed;
}

// CREATE TASK
router.post("/", authMiddleware, async (req, res) => {
  try {
    const fields = pickTaskFields(req.body);
    if (!fields.title) {
      return res.status(400).json({ message: "Task title is required." });
    }

    if (!fields.deadline) {
      const endOfDay = new Date();
      endOfDay.setHours(23, 59, 0, 0);
      fields.deadline = endOfDay;
    } else if (Number.isNaN(new Date(fields.deadline).getTime())) {
      return res.status(400).json({ message: "Invalid task deadline." });
    }

    const task = await Task.create({
      ...fields,
      userId: req.userId,
    });

    return res.status(201).json({
      message: "Task created successfully.",
      task,
    });
  } catch (error) {
    if (error.name === "ValidationError") {
      return res.status(400).json({ message: error.message });
    }
    console.error("Create task error:", error);
    return res.status(500).json({ message: "Failed to create task." });
  }
});

// GET LOGGED-IN USER'S TASKS
router.get("/", authMiddleware, async (req, res) => {
  try {
    const tasks = await Task.find({
      userId: req.userId,
    }).sort({ deadline: 1 });

    return res.status(200).json(tasks);
  } catch (error) {
    console.error("Fetch tasks error:", error);
    return res.status(500).json({ message: "Failed to fetch tasks." });
  }
});

// UPDATE TASK
async function updateTaskHandler(req, res) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid task ID." });
    }

    const updates = pickTaskFields(req.body);
    const task = await Task.findOneAndUpdate(
      {
        _id: req.params.id,
        userId: req.userId,
      },
      { $set: updates },
      {
        new: true,
        runValidators: true,
      }
    );

    if (!task) {
      return res.status(404).json({ message: "Task not found." });
    }

    return res.status(200).json({
      message: "Task updated successfully.",
      task,
    });
  } catch (error) {
    if (error.name === "ValidationError") {
      return res.status(400).json({ message: error.message });
    }
    console.error("Update task error:", error);
    return res.status(500).json({ message: "Failed to update task." });
  }
}

router.put("/:id", authMiddleware, updateTaskHandler);
router.patch("/:id", authMiddleware, updateTaskHandler);

// DELETE TASK
router.delete("/:id", authMiddleware, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid task ID." });
    }

    const task = await Task.findOneAndDelete({
      _id: req.params.id,
      userId: req.userId,
    });

    if (!task) {
      return res.status(404).json({ message: "Task not found." });
    }

    return res.status(200).json({ message: "Task deleted successfully." });
  } catch (error) {
    console.error("Delete task error:", error);
    return res.status(500).json({ message: "Failed to delete task." });
  }
});

module.exports = router;
