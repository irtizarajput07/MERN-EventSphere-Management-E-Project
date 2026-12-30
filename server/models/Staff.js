const mongoose = require("mongoose");

const {
  isValidEmail,
  isValidPhone
} = require("../utils/requestValidation");

const staffSchema = new mongoose.Schema(
  {
    exhibitor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },

    name: {
      type: String,
      required: true,
      trim: true
    },

    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      validate: {
        validator: isValidEmail,
        message: "Please enter a valid email address"
      }
    },

    phone: {
      type: String,
      required: true,
      trim: true,
      validate: {
        validator: isValidPhone,
        message: "Please enter a valid phone number"
      }
    },

    designation: {
      type: String,
      required: true,
      trim: true
    },

    status: {
      type: String,
      enum: ["active", "inactive"],
      default: "active"
    }
  },
  {
    timestamps: true
  }
);

staffSchema.index({
  exhibitor: 1,
  createdAt: -1
});

const Staff = mongoose.model(
  "Staff",
  staffSchema
);

module.exports = Staff;