const mongoose = require("mongoose");

const examSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    subject: {
      type: String,
      required: true,
      trim: true,
    },
    examType: {
      type: String,
      default: "Exam",
      trim: true,
    },
    examDate: {
      type: String, // YYYY-MM-DD
      required: true,
    },
    startTime: {
      type: String,
      default: "10:00",
    },
    endTime: {
      type: String,
      default: "13:00",
    },
    room: {
      type: String,
      default: "",
      trim: true,
    },
    notes: {
      type: String,
      default: "",
      trim: true,
    },
    status: {
      type: String,
      enum: ["upcoming", "completed"],
      default: "upcoming",
    },
  },
  { timestamps: true }
);

examSchema.index({ userId: 1, examDate: 1 });

module.exports = mongoose.models.Exam || mongoose.model("Exam", examSchema);
