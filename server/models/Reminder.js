const mongoose = require("mongoose");

const reminderSchema = new mongoose.Schema(
  {
    attendee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },

    expo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Expo",
      required: true
    },

    reminderDate: {
      type: Date,
      required: true
    },

    message: {
      type: String,
      default: "Your expo is coming soon.",
      trim: true
    },

    status: {
      type: String,
      enum: ["active", "completed", "cancelled"],
      default: "active"
    },

    notificationStatus: {
      type: String,
      enum: [
        "pending",
        "processing",
        "sent",
        "failed",
        "skipped",
        "uncertain"
      ],
      default: "pending"
    },

    notificationAttemptId: {
      type: String,
      default: null
    },

    notificationStartedAt: {
      type: Date,
      default: null
    },

    notificationSentAt: {
      type: Date,
      default: null
    },

    notificationError: {
      type: String,
      default: ""
    }
  },
  {
    timestamps: true
  }
);

reminderSchema.index({
  status: 1,
  notificationStatus: 1,
  reminderDate: 1
});

reminderSchema.index({
  attendee: 1,
  reminderDate: 1
});

reminderSchema.index({
  expo: 1
});

const Reminder = mongoose.model(
  "Reminder",
  reminderSchema
);

module.exports = Reminder;