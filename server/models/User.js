const mongoose = require("mongoose");

const removeSensitiveFields = (doc, ret) => {
  delete ret.password;
  delete ret.resetPasswordToken;
  delete ret.resetPasswordExpires;
  delete ret.tokenVersion;

  return ret;
};

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true
    },

    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true
    },

    password: {
      type: String,
      required: true,
      minlength: 6,
      select: false
    },

    role: {
      type: String,
      enum: ["admin", "exhibitor", "attendee"],
      default: "attendee"
    },

    resetPasswordToken: {
      type: String,
      select: false
    },

    resetPasswordExpires: {
      type: Date,
      select: false
    },

    tokenVersion: {
      type: Number,
      default: 0,
      min: 0,
      select: false,
      validate: {
        validator: Number.isSafeInteger,
        message: "Invalid token version"
      }
    }
  },
  {
    timestamps: true,

    toJSON: {
      transform: removeSensitiveFields
    },

    toObject: {
      transform: removeSensitiveFields
    }
  }
);

userSchema.index({
  role: 1,
  createdAt: -1
});

userSchema.index({
  resetPasswordToken: 1,
  role: 1,
  resetPasswordExpires: 1
});

const User = mongoose.model("User", userSchema);

module.exports = User;