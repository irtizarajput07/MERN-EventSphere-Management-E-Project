const mongoose = require("mongoose");

const productSchema = new mongoose.Schema(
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

    description: {
      type: String,
      required: true,
      trim: true
    },

    category: {
      type: String,
      required: true,
      trim: true
    },

    price: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isFinite,
        message: "Price must be a valid finite number"
      }
    },

    image: {
      type: String,
      default: ""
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

productSchema.index({
  exhibitor: 1,
  createdAt: -1
});

productSchema.index({
  exhibitor: 1,
  status: 1,
  name: 1,
  _id: 1
});

const Product = mongoose.model(
  "Product",
  productSchema
);

module.exports = Product;