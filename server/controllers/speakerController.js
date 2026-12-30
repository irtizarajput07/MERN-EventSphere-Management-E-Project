const mongoose = require("mongoose");

const Speaker = require("../models/Speaker");
const Schedule = require("../models/Schedule");

const {
  lockExpoForReference,
  lockSessionForReference,
  lockSpeakerForReference
} = require("../utils/expoReferenceTransaction");

const {
  isValidRequestBody,
  isNonEmptyString,
  isValidObjectId,
  isValidEmail,
  handleResourceError
} = require("../utils/requestValidation");

const transactionOptions = {
  readPreference: "primary",
  readConcern: {
    level: "snapshot"
  },
  writeConcern: {
    w: "majority"
  }
};

const createHttpError = (
  statusCode,
  message,
  dependencies
) => {
  const error = new Error(message);

  error.statusCode = statusCode;

  if (dependencies !== undefined) {
    error.dependencies = dependencies;
  }

  return error;
};

const handleControllerError = (res, error) => {
  if (
    error.statusCode === 409 &&
    error.dependencies !== undefined
  ) {
    return res.status(409).json({
      message: error.message,
      dependencies: error.dependencies
    });
  }

  return handleResourceError(
    res,
    error,
    "Speaker",
    "Speaker not found"
  );
};

const validateSpeakerInput = (
  body,
  partial = false
) => {
  if (!isValidRequestBody(body)) {
    throw createHttpError(
      400,
      "Invalid speaker details"
    );
  }

  if (
    !partial &&
    (
      !body.expo ||
      !body.name ||
      !body.designation ||
      !body.bio
    )
  ) {
    throw createHttpError(
      400,
      "Please provide all required fields"
    );
  }

  const speakerData = {};

  if (!partial) {
    if (!isValidObjectId(body.expo)) {
      throw createHttpError(
        400,
        "Invalid Expo ID"
      );
    }

    speakerData.expo = body.expo;
  }

  const requiredTextFields = [
    {
      field: "name",
      message: "Speaker name must be non-empty text"
    },
    {
      field: "designation",
      message: "Speaker designation must be non-empty text"
    },
    {
      field: "bio",
      message: "Speaker bio must be non-empty text"
    }
  ];

  for (const item of requiredTextFields) {
    if (
      !partial ||
      body[item.field] !== undefined
    ) {
      if (!isNonEmptyString(body[item.field])) {
        throw createHttpError(
          400,
          item.message
        );
      }

      speakerData[item.field] =
        body[item.field].trim();
    }
  }

  if (body.company !== undefined) {
    if (
      typeof body.company !== "string" &&
      body.company !== null
    ) {
      throw createHttpError(
        400,
        "Speaker company must be text or null"
      );
    }

    speakerData.company =
      body.company === null
        ? null
        : body.company.trim();
  }

  if (body.email !== undefined) {
    if (body.email === null) {
      speakerData.email = null;
    } else {
      if (
        typeof body.email !== "string" ||
        (
          body.email.trim() !== "" &&
          !isValidEmail(body.email)
        )
      ) {
        throw createHttpError(
          400,
          "Please enter a valid email address"
        );
      }

      speakerData.email =
        body.email.trim().toLowerCase();
    }
  }

  if (body.image !== undefined) {
    if (
      typeof body.image !== "string" &&
      body.image !== null
    ) {
      throw createHttpError(
        400,
        "Speaker image must be text or null"
      );
    }

    speakerData.image = body.image;
  }

  if (body.session !== undefined) {
    if (
      body.session === null ||
      body.session === ""
    ) {
      speakerData.session = null;
    } else {
      if (!isValidObjectId(body.session)) {
        throw createHttpError(
          400,
          "Invalid Session ID"
        );
      }

      speakerData.session = body.session;
    }
  }

  return speakerData;
};

const validateSessionReference = async (
  sessionId,
  expoId,
  dbSession
) => {
  if (
    sessionId === null ||
    sessionId === undefined
  ) {
    return null;
  }

  const sessionExists =
    await lockSessionForReference(
      sessionId,
      dbSession
    );

  if (
    !sessionExists ||
    String(sessionExists.expo) !== String(expoId)
  ) {
    throw createHttpError(
      404,
      "Session not found in this Expo"
    );
  }

  return sessionExists;
};

const createSpeaker = async (req, res) => {
  try {
    const speakerData =
      validateSpeakerInput(req.body);

    const speaker =
      await mongoose.connection.transaction(
        async (dbSession) => {
          const expoExists =
            await lockExpoForReference(
              speakerData.expo,
              dbSession
            );

          if (!expoExists) {
            throw createHttpError(
              404,
              "Expo not found"
            );
          }

          await validateSessionReference(
            speakerData.session,
            expoExists._id,
            dbSession
          );

          const [createdSpeaker] =
            await Speaker.create(
              [
                {
                  ...speakerData,
                  session: speakerData.session ?? null
                }
              ],
              {
                session: dbSession
              }
            );

          return createdSpeaker;
        },
        transactionOptions
      );

    return res.status(201).json({
      message: "Speaker created successfully",
      speaker
    });
  } catch (error) {
    return handleControllerError(res, error);
  }
};

const getAllSpeakers = async (req, res) => {
  try {
    const { expo } = req.query;

    const filter = {};

    if (
      expo !== undefined &&
      expo !== ""
    ) {
      if (!isValidObjectId(expo)) {
        throw createHttpError(
          400,
          "Invalid Expo ID"
        );
      }

      filter.expo = expo;
    }

    const speakers = await Speaker.find(filter)
      .populate("expo", "title venue")
      .populate(
        "session",
        "title date startTime endTime"
      )
      .sort({
        createdAt: -1
      });

    return res.status(200).json({
      message: "Speakers fetched successfully",
      totalSpeakers: speakers.length,
      speakers
    });
  } catch (error) {
    return handleControllerError(res, error);
  }
};

const updateSpeaker = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      throw createHttpError(
        400,
        "Invalid Speaker ID"
      );
    }

    const speakerData =
      validateSpeakerInput(req.body, true);

    const speaker =
      await mongoose.connection.transaction(
        async (dbSession) => {
          const existingSpeaker =
            await Speaker.findById(id)
              .session(dbSession);

          if (!existingSpeaker) {
            throw createHttpError(
              404,
              "Speaker not found"
            );
          }

          const expoExists =
            await lockExpoForReference(
              existingSpeaker.expo,
              dbSession
            );

          if (!expoExists) {
            throw createHttpError(
              404,
              "Expo not found"
            );
          }

          const targetSessionId =
            speakerData.session !== undefined
              ? speakerData.session
              : existingSpeaker.session;

          await validateSessionReference(
            targetSessionId,
            expoExists._id,
            dbSession
          );

          const currentSpeaker =
            await lockSpeakerForReference(
              existingSpeaker._id,
              dbSession
            );

          if (!currentSpeaker) {
            throw createHttpError(
              404,
              "Speaker not found"
            );
          }

          for (
            const [field, value] of
            Object.entries(speakerData)
          ) {
            currentSpeaker[field] = value;
          }

          await currentSpeaker.save({
            session: dbSession
          });

          return currentSpeaker;
        },
        transactionOptions
      );

    return res.status(200).json({
      message: "Speaker updated successfully",
      speaker
    });
  } catch (error) {
    return handleControllerError(res, error);
  }
};

const deleteSpeaker = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      throw createHttpError(
        400,
        "Invalid Speaker ID"
      );
    }

    await mongoose.connection.transaction(
      async (dbSession) => {
        const existingSpeaker =
          await Speaker.findById(id)
            .session(dbSession);

        if (!existingSpeaker) {
          throw createHttpError(
            404,
            "Speaker not found"
          );
        }

        await lockExpoForReference(
          existingSpeaker.expo,
          dbSession
        );

        const speaker =
          await lockSpeakerForReference(
            existingSpeaker._id,
            dbSession
          );

        if (!speaker) {
          throw createHttpError(
            404,
            "Speaker not found"
          );
        }

        const linkedSchedules =
          await Schedule.countDocuments({
            speaker: speaker._id
          }).session(dbSession);

        if (linkedSchedules > 0) {
          throw createHttpError(
            409,
            "Cannot delete a speaker with linked schedules. Remove or unlink the related schedules first.",
            {
              schedules: linkedSchedules
            }
          );
        }

        const deletedSpeaker =
          await Speaker.findByIdAndDelete(
            speaker._id,
            {
              session: dbSession
            }
          );

        if (!deletedSpeaker) {
          throw createHttpError(
            404,
            "Speaker not found"
          );
        }
      },
      transactionOptions
    );

    return res.status(200).json({
      message: "Speaker deleted successfully"
    });
  } catch (error) {
    return handleControllerError(res, error);
  }
};

module.exports = {
  createSpeaker,
  getAllSpeakers,
  updateSpeaker,
  deleteSpeaker
};