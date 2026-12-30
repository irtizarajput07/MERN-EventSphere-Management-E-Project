const mongoose = require("mongoose");

const sessionRegistrationSchema = new mongoose.Schema(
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

sessionRegistrationSchema.index(
  {
    attendee: 1,
    session: 1
  },
  {
    unique: true
  }
);

sessionRegistrationSchema.index({
  session: 1,
  status: 1
});

sessionRegistrationSchema.index({
  attendee: 1,
  status: 1,
  createdAt: -1
});

sessionRegistrationSchema.index({
  session: 1,
  createdAt: -1,
  _id: -1
});

const SessionRegistration = mongoose.model(
  "SessionRegistration",
  sessionRegistrationSchema
);

module.exports = SessionRegistration;