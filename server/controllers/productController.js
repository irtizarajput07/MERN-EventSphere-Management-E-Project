const mongoose = require("mongoose");

const Product = require("../models/Product");

const {
  transactionOptions,
  createHttpError,
  lockExhibitorProfileForReference
} = require("../utils/exhibitorProfileReferenceTransaction");

const {
  isValidRequestBody,
  isNonEmptyString,
  isValidObjectId,
  parseNonNegativeNumber,
  handleResourceError
} = require("../utils/requestValidation");

const PRODUCT_STATUSES = [
  "active",
  "inactive"
];

const validateProductInput = (
  body,
  partial = false
) => {
  if (!isValidRequestBody(body)) {
    throw createHttpError(
      400,
      "Invalid product details"
    );
  }

  if (
    !partial &&
    (
      !body.name ||
      !body.description ||
      !body.category ||
      body.price === undefined
    )
  ) {
    throw createHttpError(
      400,
      "Please provide all required product details"
    );
  }

  const productData = {};

  const requiredTextFields = [
    {
      field: "name",
      message: "Product name must be non-empty text"
    },
    {
      field: "description",
      message: "Product description must be non-empty text"
    },
    {
      field: "category",
      message: "Product category must be non-empty text"
    }
  ];

  for (const item of requiredTextFields) {
    if (
      !partial ||
      body[item.field] !== undefined
    ) {
      if (
        !isNonEmptyString(
          body[item.field]
        )
      ) {
        throw createHttpError(
          400,
          item.message
        );
      }

      productData[item.field] =
        body[item.field].trim();
    }
  }

  if (
    !partial ||
    body.price !== undefined
  ) {
    const price =
      parseNonNegativeNumber(body.price);

    if (price === null) {
      throw createHttpError(
        400,
        "Price must be a valid number greater than or equal to 0"
      );
    }

    productData.price = price;
  }

  if (body.image !== undefined) {
    if (
      typeof body.image !== "string" &&
      body.image !== null
    ) {
      throw createHttpError(
        400,
        "Product image must be text or null"
      );
    }

    productData.image = body.image;
  }

  if (
    partial &&
    body.status !== undefined
  ) {
    if (
      !PRODUCT_STATUSES.includes(
        body.status
      )
    ) {
      throw createHttpError(
        400,
        "Invalid product status"
      );
    }

    productData.status = body.status;
  }

  return productData;
};

const createProduct = async (req, res) => {
  try {
    const productData =
      validateProductInput(req.body);

    const product =
      await mongoose.connection.transaction(
        async (dbSession) => {
          const profile =
            await lockExhibitorProfileForReference(
              req.user._id,
              dbSession
            );

          if (!profile) {
            throw createHttpError(
              400,
              "Please create your exhibitor profile first"
            );
          }

          const [createdProduct] =
            await Product.create(
              [
                {
                  exhibitor: req.user._id,
                  ...productData
                }
              ],
              {
                session: dbSession
              }
            );

          return createdProduct;
        },
        transactionOptions
      );

    return res.status(201).json({
      message: "Product created successfully",
      product
    });

  } catch (error) {
    return handleResourceError(
      res,
      error,
      "Product",
      "Product not found"
    );
  }
};

const getMyProducts = async (req, res) => {
  try {
    const products = await Product.find({
      exhibitor: req.user._id
    }).sort({
      createdAt: -1
    });

    return res.status(200).json({
      message: "Your products fetched successfully",
      totalProducts: products.length,
      products
    });

  } catch (error) {
    return handleResourceError(
      res,
      error,
      "Product",
      "Product not found"
    );
  }
};

const updateProduct = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        message: "Invalid Product ID"
      });
    }

    const product = await Product.findOne({
      _id: id,
      exhibitor: req.user._id
    });

    if (!product) {
      return res.status(404).json({
        message: "Product not found"
      });
    }

    const productData =
      validateProductInput(
        req.body,
        true
      );

    for (
      const [field, value] of
      Object.entries(productData)
    ) {
      product[field] = value;
    }

    await product.save();

    return res.status(200).json({
      message: "Product updated successfully",
      product
    });

  } catch (error) {
    return handleResourceError(
      res,
      error,
      "Product",
      "Product not found"
    );
  }
};

const deleteProduct = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        message: "Invalid Product ID"
      });
    }

    const product =
      await Product.findOneAndDelete({
        _id: id,
        exhibitor: req.user._id
      });

    if (!product) {
      return res.status(404).json({
        message: "Product not found"
      });
    }

    return res.status(200).json({
      message: "Product deleted successfully"
    });

  } catch (error) {
    return handleResourceError(
      res,
      error,
      "Product",
      "Product not found"
    );
  }
};

module.exports = {
  createProduct,
  getMyProducts,
  updateProduct,
  deleteProduct
};