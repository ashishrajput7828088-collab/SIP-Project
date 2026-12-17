const mongoose = require("mongoose");

const academicEventSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    startDate: {
      type: String, // YYYY-MM-DD
      required: true,
    },
    endDate: {
      type: String, // YYYY-MM-DD
      default: "",
    },
    category: {
      type: String,
      enum: ["holiday", "exam", "semester", "event", "deadline", "other"],
      default: "event",
    },
    description: {
      type: String,
      default: "",
      trim: true,
    },
  },
  { timestamps: true }
);

academicEventSchema.index({ userId: 1, startDate: 1 });

module.exports =
  mongoose.models.AcademicEvent ||
  mongoose.model("AcademicEvent", academicEventSchema);
