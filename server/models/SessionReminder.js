const mongoose = require("mongoose");

const sessionReminderSchema = new mongoose.Schema(
  {
    attendee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },

    session: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Session",
      required: true
    },

    reminderDate: {
      type: Date,
      required: true
    },

    message: {
      type: String,
      default: "Your session is coming soon.",
      trim: true,
      maxlength: 500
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

sessionReminderSchema.index({
  attendee: 1,
  reminderDate: 1
});

sessionReminderSchema.index({
  status: 1,
  notificationStatus: 1,
  reminderDate: 1
});

sessionReminderSchema.index({
  session: 1
});

const SessionReminder = mongoose.model(
  "SessionReminder",
  sessionReminderSchema
);

module.exports = SessionReminder;