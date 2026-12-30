const mongoose = require("mongoose");

const Feedback = require("../models/Feedback");

const {
  lockExpoForReference
} = require("../utils/expoReferenceTransaction");

const transactionOptions = {
  readPreference: "primary",

  readConcern: {
    level: "snapshot"
  },

  writeConcern: {
    w: "majority"
  }
};

class FeedbackError extends Error {
  constructor(statusCode, message) {
    super(message);

    this.name = "FeedbackError";
    this.statusCode = statusCode;
  }
}

const isValidObjectId = (value) => {
  return (
    typeof value === "string" &&
    value.length === 24 &&
    /^[a-fA-F0-9]{24}$/.test(value)
  );
};

const getRequestBody = (body) => {
  return (
    body &&
    typeof body === "object" &&
    !Array.isArray(body)
  )
    ? body
    : {};
};

const handleFeedbackError = (
  res,
  operation,
  error
) => {
  if (error instanceof FeedbackError) {
    return res.status(error.statusCode).json({
      message: error.message
    });
  }

  if (
    operation === "create feedback" &&
    error.code === 11000
  ) {
    return res.status(400).json({
      message:
        "You have already submitted feedback for this Expo"
    });
  }

  console.error(
    `Feedback error (${operation}):`,
    error.name || "Error"
  );

  return res.status(500).json({
    message:
      "Something went wrong. Please try again later."
  });
};

const createFeedback = async (req, res) => {
  try {
    const {
      expoId,
      rating,
      comment
    } = getRequestBody(req.body);

    if (!isValidObjectId(expoId)) {
      return res.status(400).json({
        message: "Valid Expo ID is required"
      });
    }

    if (
      !Number.isInteger(rating) ||
      rating < 1 ||
      rating > 5
    ) {
      return res.status(400).json({
        message:
          "Rating must be an integer between 1 and 5"
      });
    }

    if (
      typeof comment !== "string" ||
      comment.trim().length < 5 ||
      comment.trim().length > 1000
    ) {
      return res.status(400).json({
        message:
          "Comment must be between 5 and 1000 characters"
      });
    }

    const attendeeId = req.user._id;

    const normalizedComment = comment.trim();

    await Feedback.init();

    const feedback =
      await mongoose.connection.transaction(
        async (dbSession) => {
          const expo = await lockExpoForReference(
            expoId,
            dbSession
          );

          if (
            !expo ||
            expo.status !== "published"
          ) {
            throw new FeedbackError(
              404,
              "Published Expo not found"
            );
          }

          const [createdFeedback] =
            await Feedback.create(
              [
                {
                  attendee: attendeeId,
                  expo: expoId,
                  rating,
                  comment: normalizedComment
                }
              ],
              {
                session: dbSession
              }
            );

          return createdFeedback;
        },
        transactionOptions
      );

    return res.status(201).json({
      message: "Feedback submitted successfully",
      feedback
    });
  } catch (error) {
    return handleFeedbackError(
      res,
      "create feedback",
      error
    );
  }
};

const getMyFeedback = async (req, res) => {
  try {
    const feedback = await Feedback.find({
      attendee: req.user._id
    })
      .populate(
        "expo",
        "title venue startDate endDate status"
      )
      .sort({
        createdAt: -1
      });

    return res.status(200).json({
      message: "Feedback fetched successfully",

      totalFeedback: feedback.length,

      feedback
    });
  } catch (error) {
    return handleFeedbackError(
      res,
      "fetch attendee feedback",
      error
    );
  }
};

const deleteFeedback = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        message: "Invalid Feedback ID"
      });
    }

    const feedback =
      await Feedback.findOneAndDelete({
        _id: id,
        attendee: req.user._id
      });

    if (!feedback) {
      return res.status(404).json({
        message: "Feedback not found"
      });
    }

    return res.status(200).json({
      message: "Feedback deleted successfully"
    });
  } catch (error) {
    return handleFeedbackError(
      res,
      "delete attendee feedback",
      error
    );
  }
};

const getAllFeedback = async (req, res) => {
  try {
    const { expoId } = req.query;

    const filter = {};

    if (
      expoId !== undefined &&
      expoId !== ""
    ) {
      if (!isValidObjectId(expoId)) {
        return res.status(400).json({
          message: "Invalid Expo ID"
        });
      }

      filter.expo = expoId;
    }

    const feedback = await Feedback.find(filter)
      .populate(
        "attendee",
        "name email"
      )
      .populate(
        "expo",
        "title venue"
      )
      .sort({
        createdAt: -1
      });

    const totalFeedback = feedback.length;

    const averageRating = totalFeedback
      ? feedback.reduce(
          (sum, item) => sum + item.rating,
          0
        ) / totalFeedback
      : 0;

    return res.status(200).json({
      message: "All feedback fetched successfully",

      totalFeedback,

      averageRating: Number(
        averageRating.toFixed(2)
      ),

      feedback
    });
  } catch (error) {
    return handleFeedbackError(
      res,
      "fetch admin feedback",
      error
    );
  }
};

const adminDeleteFeedback = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        message: "Invalid Feedback ID"
      });
    }

    const feedback =
      await Feedback.findByIdAndDelete(id);

    if (!feedback) {
      return res.status(404).json({
        message: "Feedback not found"
      });
    }

    return res.status(200).json({
      message:
        "Feedback deleted successfully by Admin"
    });
  } catch (error) {
    return handleFeedbackError(
      res,
      "admin delete feedback",
      error
    );
  }
};

module.exports = {
  createFeedback,
  getMyFeedback,
  deleteFeedback,
  getAllFeedback,
  adminDeleteFeedback
};