const mongoose = require("mongoose");

const revokedTokenSchema = new mongoose.Schema(
  {
    _id: {
      type: String,
      required: true,
      match: /^[a-f0-9]{64}$/
    },

    expiresAt: {
      type: Date,
      required: true
    }
  },
  {
    collection: "revokedtokens",
    versionKey: false,
    autoCreate: false,
    autoIndex: false
  }
);

revokedTokenSchema.index(
  { expiresAt: 1 },
  { expireAfterSeconds: 0 }
);

module.exports = mongoose.model(
  "RevokedToken",
  revokedTokenSchema
);