const mongoose = require("mongoose");

const Bookmark = require("../models/Bookmark");
const Session = require("../models/Session");
const SessionBookmark = require("../models/SessionBookmark");

const {
  lockExpoForReference,
  lockSessionForReference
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

class BookmarkError extends Error {
  constructor(statusCode, message) {
    super(message);

    this.name = "BookmarkError";
    this.statusCode = statusCode;
  }
}

const isValidObjectId = (value) => {
  return (
    typeof value === "string" &&
    /^[a-fA-F0-9]{24}$/.test(value)
  );
};

const isValidRequestBody = (body) => {
  return (
    body !== null &&
    typeof body === "object" &&
    !Array.isArray(body)
  );
};

const createHttpError = (statusCode, message) => {
  return new BookmarkError(statusCode, message);
};

const handleBookmarkError = (
  res,
  error,
  duplicateMessage = null
) => {
  if (error instanceof BookmarkError) {
    return res.status(error.statusCode).json({
      message: error.message
    });
  }

  if (error?.code === 11000 && duplicateMessage) {
    return res.status(400).json({
      message: duplicateMessage
    });
  }

  console.error(
    "Bookmark operation failed:",
    error?.name || "Error"
  );

  return res.status(500).json({
    message: "Something went wrong. Please try again later."
  });
};

const lockPublishedSessionForReference = async (
  sessionId,
  dbSession
) => {
  const existingSession = await Session.findById(
    sessionId
  ).session(dbSession);

  if (!existingSession) {
    throw createHttpError(
      404,
      "Session not found"
    );
  }

  if (!existingSession.expo) {
    throw createHttpError(
      404,
      "Published Expo not found"
    );
  }

  const expo = await lockExpoForReference(
    existingSession.expo,
    dbSession
  );

  if (
    !expo ||
    expo.status !== "published"
  ) {
    throw createHttpError(
      404,
      "Published Expo not found"
    );
  }

  const session = await lockSessionForReference(
    existingSession._id,
    dbSession
  );

  if (!session) {
    throw createHttpError(
      404,
      "Session not found"
    );
  }

  if (
    !session.expo ||
    String(session.expo) !== String(expo._id)
  ) {
    throw createHttpError(
      404,
      "Published Expo not found"
    );
  }

  return session;
};

const addBookmark = async (req, res) => {
  try {
    const { expoId } = isValidRequestBody(req.body)
      ? req.body
      : {};

    const attendeeId = req.user._id;

    if (!isValidObjectId(expoId)) {
      return res.status(400).json({
        message: "Valid Expo ID is required"
      });
    }

    const bookmark = await mongoose.connection.transaction(
      async (dbSession) => {
        const expo = await lockExpoForReference(
          expoId,
          dbSession
        );

        if (
          !expo ||
          expo.status !== "published"
        ) {
          throw createHttpError(
            404,
            "Published Expo not found"
          );
        }

        const existingBookmark = await Bookmark.findOne({
          attendee: attendeeId,
          expo: expoId
        }).session(dbSession);

        if (existingBookmark) {
          throw createHttpError(
            400,
            "Expo is already bookmarked"
          );
        }

        const [createdBookmark] = await Bookmark.create(
          [
            {
              attendee: attendeeId,
              expo: expoId
            }
          ],
          {
            session: dbSession
          }
        );

        return createdBookmark;
      },
      transactionOptions
    );

    return res.status(201).json({
      message: "Expo bookmarked successfully",
      bookmark
    });
  } catch (error) {
    return handleBookmarkError(
      res,
      error,
      "Expo is already bookmarked"
    );
  }
};

const getMyBookmarks = async (req, res) => {
  try {
    const bookmarks = await Bookmark.find({
      attendee: req.user._id
    })
      .populate(
        "expo",
        "title description venue location startDate endDate status"
      )
      .sort({
        createdAt: -1
      });

    return res.status(200).json({
      message: "Bookmarks fetched successfully",
      totalBookmarks: bookmarks.length,
      bookmarks
    });
  } catch (error) {
    return handleBookmarkError(res, error);
  }
};

const removeBookmark = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        message: "Invalid Bookmark ID"
      });
    }

    const bookmark = await Bookmark.findOneAndDelete({
      _id: id,
      attendee: req.user._id
    });

    if (!bookmark) {
      return res.status(404).json({
        message: "Bookmark not found"
      });
    }

    return res.status(200).json({
      message: "Bookmark removed successfully"
    });
  } catch (error) {
    return handleBookmarkError(res, error);
  }
};

const addSessionBookmark = async (req, res) => {
  try {
    const { sessionId } = isValidRequestBody(req.body)
      ? req.body
      : {};

    const attendeeId = req.user._id;

    if (!isValidObjectId(sessionId)) {
      return res.status(400).json({
        message: "Valid Session ID is required"
      });
    }

    const bookmark = await mongoose.connection.transaction(
      async (dbSession) => {
        const session =
          await lockPublishedSessionForReference(
            sessionId,
            dbSession
          );

        if (session.status !== "scheduled") {
          throw createHttpError(
            400,
            "Only scheduled sessions can be bookmarked"
          );
        }

        const existingBookmark =
          await SessionBookmark.findOne({
            attendee: attendeeId,
            session: sessionId
          }).session(dbSession);

        if (existingBookmark) {
          throw createHttpError(
            400,
            "Session is already bookmarked"
          );
        }

        const [createdBookmark] =
          await SessionBookmark.create(
            [
              {
                attendee: attendeeId,
                session: sessionId
              }
            ],
            {
              session: dbSession
            }
          );

        return createdBookmark;
      },
      transactionOptions
    );

    return res.status(201).json({
      message: "Session bookmarked successfully",
      bookmark
    });
  } catch (error) {
    return handleBookmarkError(
      res,
      error,
      "Session is already bookmarked"
    );
  }
};

const getMySessionBookmarks = async (req, res) => {
  try {
    const bookmarks = await SessionBookmark.find({
      attendee: req.user._id
    })
      .populate({
        path: "session",
        select: [
          "expo",
          "title",
          "description",
          "date",
          "startTime",
          "endTime",
          "capacity",
          "registeredCount",
          "status",
          "type",
          "location"
        ].join(" "),
        populate: {
          path: "expo",
          select:
            "title venue location startDate endDate status"
        }
      })
      .sort({
        createdAt: -1
      });

    return res.status(200).json({
      message: "Session bookmarks fetched successfully",
      totalBookmarks: bookmarks.length,
      bookmarks
    });
  } catch (error) {
    return handleBookmarkError(res, error);
  }
};

const removeSessionBookmark = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        message: "Invalid Session Bookmark ID"
      });
    }

    const bookmark =
      await SessionBookmark.findOneAndDelete({
        _id: id,
        attendee: req.user._id
      });

    if (!bookmark) {
      return res.status(404).json({
        message: "Session bookmark not found"
      });
    }

    return res.status(200).json({
      message: "Session bookmark removed successfully"
    });
  } catch (error) {
    return handleBookmarkError(res, error);
  }
};

module.exports = {
  addBookmark,
  getMyBookmarks,
  removeBookmark,
  addSessionBookmark,
  getMySessionBookmarks,
  removeSessionBookmark
};