const express = require("express");
const User = require("../models/User");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const authMiddleware = require("../middleware/authMiddleware");

const router = express.Router();

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const VALID_STUDY_BUDDIES = new Set(["", "kitten", "panda", "bear", "bear-cub", "puppy"]);

function normalizeEmail(value) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

function serializeUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    college: user.college,
    branch: user.branch,
    year: user.year,
    semester: user.semester,
    careerGoal: user.careerGoal,
    studyBuddy: user.studyBuddy,
    availableHours: user.availableHours,
    preferredStudyTime: user.preferredStudyTime,
    avatar: user.avatar || "",
    avatarName: user.avatarName || "",
    notificationSettings: {
      enabled: user.notificationSettings?.enabled ?? true,
      firstClassLeadMinutes: user.notificationSettings?.firstClassLeadMinutes ?? 60,
      classLeadMinutes: user.notificationSettings?.classLeadMinutes ?? 10,
      repeatEvery10MinFirstClass: user.notificationSettings?.repeatEvery10MinFirstClass ?? true,
    },
  };
}

function signAuthToken(userId) {
  if (!process.env.JWT_SECRET) {
    throw new Error("JWT_SECRET_MISSING");
  }

  return jwt.sign({ userId }, process.env.JWT_SECRET, {
    expiresIn: "7d",
  });
}

// Signup
router.post("/signup", async (req, res) => {
  try {
    const rawName = typeof req.body.name === "string" ? req.body.name.trim() : "";
    const email = normalizeEmail(req.body.email);
    const password = typeof req.body.password === "string" ? req.body.password : "";

    if (!rawName || rawName.length < 2) {
      return res.status(400).json({
        message: "Please enter your full name (at least 2 characters).",
      });
    }

    if (!email || !EMAIL_REGEX.test(email)) {
      return res.status(400).json({
        message: "Please enter a valid email address.",
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        message: "Password must be at least 6 characters long.",
      });
    }

    const existingUser = await User.findOne({ email });

    if (existingUser) {
      return res.status(409).json({
        message: "An account with this email already exists. Please sign in.",
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const user = await User.create({
      name: rawName,
      email,
      password: hashedPassword,
    });

    const token = signAuthToken(user._id);

    return res.status(201).json({
      message: "Account created successfully.",
      token,
      user: serializeUser(user),
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        message: "An account with this email already exists. Please sign in.",
      });
    }

    if (error.message === "JWT_SECRET_MISSING") {
      console.error("Signup error: JWT_SECRET is not configured.");
      return res.status(500).json({
        message: "Server authentication is not configured properly.",
      });
    }

    console.error("Signup failed:", error);
    return res.status(500).json({
      message: "Could not create account. Please try again.",
    });
  }
});

// Login
router.post("/login", async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email);
    const password = typeof req.body.password === "string" ? req.body.password : "";

    if (!email || !EMAIL_REGEX.test(email)) {
      return res.status(400).json({
        message: "Please enter a valid email address.",
      });
    }

    if (!password) {
      return res.status(400).json({
        message: "Please enter your password.",
      });
    }

    const user = await User.findOne({ email }).lean();

    if (!user) {
      return res.status(401).json({
        message: "Invalid email or password.",
      });
    }

    const isPasswordCorrect = await bcrypt.compare(password, user.password);

    if (!isPasswordCorrect) {
      return res.status(401).json({
        message: "Invalid email or password.",
      });
    }

    const token = signAuthToken(user._id);

    return res.status(200).json({
      message: "Login successful.",
      token,
      user: serializeUser(user),
    });
  } catch (error) {
    if (error.message === "JWT_SECRET_MISSING") {
      console.error("Login error: JWT_SECRET is not configured.");
      return res.status(500).json({
        message: "Server authentication is not configured properly.",
      });
    }

    console.error("Login failed:", error);
    return res.status(500).json({
      message: "Login failed. Please try again.",
    });
  }
});

// Get the logged-in student's profile
router.get("/me", authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.userId).select("-password");

    if (!user) {
      return res.status(404).json({
        message: "User not found.",
      });
    }

    return res.json({ user: serializeUser(user) });
  } catch (error) {
    console.error("Fetch profile error:", error);
    return res.status(500).json({
      message: "Failed to fetch profile.",
    });
  }
});

// Update the logged-in student's profile
router.put("/profile", authMiddleware, async (req, res) => {
  try {
    const {
      name,
      college,
      branch,
      year,
      semester,
      careerGoal,
      studyBuddy,
      availableHours,
      preferredStudyTime,
      avatar,
      avatarName,
      notificationSettings,
    } = req.body;

    const updates = {};

    if (typeof name === "string") {
      const trimmedName = name.trim();
      if (!trimmedName) {
        return res.status(400).json({ message: "Name cannot be empty." });
      }
      updates.name = trimmedName;
    }

    if (typeof college === "string") updates.college = college.trim();
    if (typeof branch === "string") updates.branch = branch.trim();
    if (typeof careerGoal === "string") updates.careerGoal = careerGoal.trim();
    if (typeof preferredStudyTime === "string") {
      updates.preferredStudyTime = preferredStudyTime.trim();
    }

    if (typeof studyBuddy === "string") {
      const normalizedBuddy = studyBuddy.trim();
      if (!VALID_STUDY_BUDDIES.has(normalizedBuddy)) {
        return res.status(400).json({ message: "Invalid study buddy selection." });
      }
      updates.studyBuddy = normalizedBuddy === "bear-cub" ? "bear" : normalizedBuddy;
    }

    if (year !== undefined) {
      const value = Number(year);
      if (!Number.isInteger(value) || value < 1 || value > 6) {
        return res.status(400).json({ message: "Invalid year." });
      }
      updates.year = value;
    }

    if (semester !== undefined) {
      const value = Number(semester);
      if (!Number.isInteger(value) || value < 1 || value > 12) {
        return res.status(400).json({ message: "Invalid semester." });
      }
      updates.semester = value;
    }

    if (availableHours !== undefined) {
      const value = Number(availableHours);
      if (!Number.isFinite(value) || value < 0 || value > 24) {
        return res.status(400).json({
          message: "Available hours must be between 0 and 24.",
        });
      }
      updates.availableHours = value;
    }

    if (typeof avatar === "string") {
      if (avatar.length > 2 * 1024 * 1024) {
        return res.status(400).json({ message: "Avatar image is too large (max 2 MB)." });
      }
      updates.avatar = avatar;
    }

    if (typeof avatarName === "string") {
      updates.avatarName = avatarName.trim().slice(0, 40);
    }

    if (notificationSettings && typeof notificationSettings === "object") {
      const firstLead = Number(notificationSettings.firstClassLeadMinutes);
      const classLead = Number(notificationSettings.classLeadMinutes);
      updates.notificationSettings = {
        enabled:
          typeof notificationSettings.enabled === "boolean"
            ? notificationSettings.enabled
            : true,
        firstClassLeadMinutes:
          Number.isFinite(firstLead) && firstLead >= 0 && firstLead <= 180
            ? Math.round(firstLead)
            : 60,
        classLeadMinutes:
          Number.isFinite(classLead) && classLead >= 0 && classLead <= 120
            ? Math.round(classLead)
            : 10,
        repeatEvery10MinFirstClass:
          typeof notificationSettings.repeatEvery10MinFirstClass === "boolean"
            ? notificationSettings.repeatEvery10MinFirstClass
            : true,
      };
    }

    const user = await User.findByIdAndUpdate(
      req.userId,
      { $set: updates },
      { returnDocument: "after", runValidators: true }
    ).select("-password");

    if (!user) {
      return res.status(404).json({ message: "User not found." });
    }

    return res.json({
      message: "Profile updated successfully.",
      user: serializeUser(user),
    });
  } catch (error) {
    console.error("Profile update failed:", error);
    return res.status(500).json({
      message: "Failed to update profile.",
    });
  }
});

// Change password for the logged-in student
router.put("/password", authMiddleware, async (req, res) => {
  try {
    const currentPassword =
      typeof req.body.currentPassword === "string" ? req.body.currentPassword : "";
    const newPassword =
      typeof req.body.newPassword === "string" ? req.body.newPassword : "";

    if (!currentPassword || !newPassword) {
      return res.status(400).json({
        message: "Both current and new passwords are required.",
      });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({
        message: "New password must be at least 6 characters long.",
      });
    }

    const user = await User.findById(req.userId);
    if (!user) {
      return res.status(404).json({ message: "User not found." });
    }

    const isValid = await bcrypt.compare(currentPassword, user.password);
    if (!isValid) {
      return res.status(401).json({ message: "Current password is incorrect." });
    }

    user.password = await bcrypt.hash(newPassword, 10);
    await user.save();

    return res.json({ message: "Password updated successfully." });
  } catch (error) {
    console.error("Change password error:", error);
    return res.status(500).json({ message: "Failed to update password." });
  }
});

// Protected test route
router.get("/protected", authMiddleware, (req, res) => {
  res.json({
    message: "You have access to this protected route!",
    userId: req.userId,
  });
});

module.exports = router;
