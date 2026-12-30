const mongoose = require("mongoose");

const expoSchema = new mongoose.Schema(
  {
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

    venue: {
      type: String,
      required: true,
      trim: true
    },

    location: {
      type: String,
      required: true,
      trim: true
    },

    startDate: {
      type: Date,
      required: true
    },

    endDate: {
      type: Date,
      required: true
    },

    registrationDeadline: {
      type: Date
    },

    status: {
      type: String,
      enum: [
        "draft",
        "published",
        "cancelled",
        "completed"
      ],
      default: "draft"
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },

    registrationRevision: {
      type: Number,
      min: 0,
      select: false,
      validate: {
        validator: Number.isSafeInteger,
        message: "Invalid registration revision"
      }
    }
  },
  {
    timestamps: true
  }
);

expoSchema.index({
  status: 1,
  startDate: 1,
  title: 1
});

const Expo = mongoose.model(
  "Expo",
  expoSchema
);

module.exports = Expo;