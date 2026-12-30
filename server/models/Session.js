const mongoose = require("mongoose");

const sessionSchema = new mongoose.Schema(
  {
    expo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Expo",
      required: true
    },

    title: {
      type: String,
      required: true,
      trim: true
    },

    description: {
      type: String,
      required: true,
      trim: true
    },

    date: {
      type: Date,
      required: true
    },

    startTime: {
      type: String,
      required: true
    },

    endTime: {
      type: String,
      required: true
    },

    capacity: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isSafeInteger,
        message: "Capacity must be a whole number"
      }
    },

    registeredCount: {
      type: Number,
      default: 0,
      min: 0,
      validate: {
        validator: Number.isSafeInteger,
        message: "Registered count must be a whole number"
      }
    },

    status: {
      type: String,
      enum: [
        "scheduled",
        "cancelled",
        "completed"
      ],
      default: "scheduled"
    },

    referenceRevision: {
      type: Number,
      min: 0,
      select: false,
      validate: {
        validator: Number.isSafeInteger,
        message: "Invalid session reference revision"
      }
    }
  },
  {
    timestamps: true
  }
);

sessionSchema.index({
  expo: 1,
  date: 1,
  startTime: 1
});

sessionSchema.index({
  expo: 1,
  status: 1,
  date: 1,
  startTime: 1
});

sessionSchema.index({
  expo: 1,
  status: 1,
  date: 1,
  startTime: 1,
  _id: 1
});

const Session = mongoose.model(
  "Session",
  sessionSchema
);

module.exports = Session;