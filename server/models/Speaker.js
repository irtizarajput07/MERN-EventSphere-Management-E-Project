const mongoose = require("mongoose");

const speakerSchema = new mongoose.Schema(
  {
    expo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Expo",
      required: true
    },

    session: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Session",
      default: null
    },

    name: {
      type: String,
      required: true,
      trim: true
    },

    designation: {
      type: String,
      required: true,
      trim: true
    },

    company: {
      type: String,
      default: "",
      trim: true
    },

    bio: {
      type: String,
      required: true,
      trim: true
    },

    email: {
      type: String,
      lowercase: true,
      trim: true,
      default: ""
    },

    image: {
      type: String,
      default: ""
    },

    referenceRevision: {
      type: Number,
      min: 0,
      select: false,
      validate: {
        validator: Number.isSafeInteger,
        message: "Invalid speaker reference revision"
      }
    }
  },
  {
    timestamps: true
  }
);

speakerSchema.index({
  expo: 1,
  createdAt: -1
});

speakerSchema.index({
  session: 1
});

const Speaker = mongoose.model(
  "Speaker",
  speakerSchema
);

module.exports = Speaker;