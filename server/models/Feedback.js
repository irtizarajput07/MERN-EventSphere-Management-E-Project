const mongoose = require("mongoose");

const feedbackSchema = new mongoose.Schema(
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

    rating: {
      type: Number,
      required: true,
      min: 1,
      max: 5,
      validate: {
        validator: Number.isInteger,
        message: "Rating must be an integer between 1 and 5"
      }
    },

    comment: {
      type: String,
      required: true,
      trim: true,
      minlength: 5,
      maxlength: 1000
    }
  },
  {
    timestamps: true,
    autoIndex: true
  }
);

feedbackSchema.index(
  {
    attendee: 1,
    expo: 1
  },
  {
    unique: true
  }
);

feedbackSchema.index({
  attendee: 1,
  createdAt: -1
});

feedbackSchema.index({
  expo: 1,
  createdAt: -1
});

const Feedback = mongoose.model(
  "Feedback",
  feedbackSchema
);

module.exports = Feedback;