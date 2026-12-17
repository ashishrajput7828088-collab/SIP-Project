
const express = require("express");
const mongoose = require("mongoose");
const Activity = require("../models/Activity");
const authMiddleware = require("../middleware/authMiddleware");

const router = express.Router();

function pickActivityUpdates(body) {
  const allowed = {};
  const stringFields = [
    "type",
    "title",
    "subject",
    "date",
    "startTime",
    "endTime",
    "time",
    "location",
    "description",
    "topic",
    "priority",
    "submissionLink",
    "status",
  ];

  for (const field of stringFields) {
    if (typeof body[field] === "string") {
      allowed[field] = body[field].trim();
    }
  }

  if (body.deadline !== undefined) {
    allowed.deadline = body.deadline || null;
  }

  if (body.duration !== undefined) {
    allowed.duration = Number(body.duration);
  }

  return allowed;
}

// CREATE ACTIVITY
router.post("/", authMiddleware, async (req, res) => {
  try {
    const {
      type,
      title,
      subject,
      date,
      deadline,
      startTime,
      endTime,
      time,
      location,
      description,
      topic,
      duration,
      priority,
      submissionLink,
    } = req.body;

    // Validate required fields
    if (
      !type ||
      !title ||
      !title.trim() ||
      !date
    ) {
      return res.status(400).json({
        message: "Type, title and date are required.",
      });
    }

    const activity = await Activity.create({
      userId: req.userId,
      type,
      title: title.trim(),
      subject,
      date,
      deadline: deadline || null,
      startTime,
      endTime,
      time,
      location,
      description,
      topic,
      duration,
      priority,
      submissionLink,
    });

    return res.status(201).json({
      message: "Activity saved successfully!",
      activity,
    });
  } catch (error) {
    if (error.name === "ValidationError") {
      return res.status(400).json({
        message: error.message,
      });
    }

    console.error("Create activity error:", error);

    return res.status(500).json({
      message: "Failed to save activity.",
    });
  }
});

// GET ACTIVITIES FOR THE LOGGED-IN STUDENT


 // GET ACTIVITIES FOR THE LOGGED-IN STUDENT
router.get("/", authMiddleware, async (req, res) => {
  try {
    const activities = await Activity.find({
      userId: req.userId,
    }).sort({ date: 1, createdAt: -1 });

    return res.status(200).json(activities);
  } catch (error) {
    console.error("Fetch activities error:", error);

    return res.status(500).json({
      message: "Failed to fetch activities.",
    });
  }
});

// UPDATE ACTIVITY
async function updateActivityHandler(req, res) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        message: "Invalid activity ID.",
      });
    }

    const updates = pickActivityUpdates(req.body);
    if (updates.status && !["pending", "completed"].includes(updates.status)) {
      return res.status(400).json({
        message: "Status must be pending or completed.",
      });
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        message: "No valid fields provided to update.",
      });
    }

    const activity = await Activity.findOneAndUpdate(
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

    if (!activity) {
      return res.status(404).json({
        message: "Activity not found.",
      });
    }

    return res.status(200).json({
      message: "Activity updated successfully!",
      activity,
    });
  } catch (error) {
    if (error.name === "ValidationError") {
      return res.status(400).json({ message: error.message });
    }

    console.error("Update activity error:", error);

    return res.status(500).json({
      message: "Failed to update activity.",
    });
  }
}

router.put("/:id", authMiddleware, updateActivityHandler);
router.patch("/:id", authMiddleware, updateActivityHandler);

// DELETE ACTIVITY
router.delete("/:id", authMiddleware, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        message: "Invalid activity ID.",
      });
    }

    const activity = await Activity.findOneAndDelete({
      _id: req.params.id,
      userId: req.userId,
    });

    if (!activity) {
      return res.status(404).json({
        message: "Activity not found.",
      });
    }

    return res.status(200).json({
      message: "Activity deleted successfully.",
    });
  } catch (error) {
    console.error("Delete activity error:", error);
    return res.status(500).json({
      message: "Failed to delete activity.",
    });
  }
});


module.exports = router;
