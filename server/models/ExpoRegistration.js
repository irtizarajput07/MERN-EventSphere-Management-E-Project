const mongoose = require("mongoose");

const expoRegistrationSchema = new mongoose.Schema(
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

    status: {
      type: String,
      enum: ["registered", "cancelled"],
      default: "registered"
    }
  },
  {
    timestamps: true
  }
);

expoRegistrationSchema.index(
  {
    attendee: 1,
    expo: 1
  },
  {
    unique: true
  }
);

expoRegistrationSchema.index({
  expo: 1,
  status: 1
});

expoRegistrationSchema.index({
  attendee: 1,
  status: 1,
  createdAt: -1
});

expoRegistrationSchema.index({
  expo: 1,
  createdAt: -1,
  _id: -1
});

const ExpoRegistration = mongoose.model(
  "ExpoRegistration",
  expoRegistrationSchema
);

module.exports = ExpoRegistration;