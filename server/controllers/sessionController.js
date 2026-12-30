const mongoose = require("mongoose");

const Session = require("../models/Session");
const SessionRegistration = require("../models/SessionRegistration");
const SessionBookmark = require("../models/SessionBookmark");
const SessionReminder = require("../models/SessionReminder");
const Speaker = require("../models/Speaker");
const Schedule = require("../models/Schedule");

const {
  lockExpoForReference,
  lockSessionForReference
} = require("../utils/expoReferenceTransaction");

const {
  isValidRequestBody,
  isNonEmptyString,
  isValidObjectId,
  parseNonNegativeNumber,
  handleResourceError
} = require("../utils/requestValidation");

const {
  parseEventDate,
  getSessionTimeMinutes
} = require("../utils/eventValidation");

const SESSION_STATUSES = [
  "scheduled",
  "cancelled",
  "completed"
];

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

const handleControllerError = (
  res,
  error
) => {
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
    "Session",
    "Session not found"
  );
};

const validateSessionInput = (
  body,
  partial = false
) => {
  if (!isValidRequestBody(body)) {
    throw createHttpError(
      400,
      "Invalid session details"
    );
  }

  if (
    !partial &&
    (
      !body.expo ||
      !body.title ||
      !body.description ||
      !body.date ||
      !body.startTime ||
      !body.endTime ||
      body.capacity === undefined
    )
  ) {
    throw createHttpError(
      400,
      "Please provide all required fields"
    );
  }

  const sessionData = {};

  if (
    !partial ||
    body.expo !== undefined
  ) {
    if (!isValidObjectId(body.expo)) {
      throw createHttpError(
        400,
        "Invalid Expo ID"
      );
    }

    sessionData.expo = body.expo;
  }

  if (
    !partial ||
    body.title !== undefined
  ) {
    if (!isNonEmptyString(body.title)) {
      throw createHttpError(
        400,
        "Session title must be non-empty text"
      );
    }

    sessionData.title = body.title.trim();
  }

  if (
    !partial ||
    body.description !== undefined
  ) {
    if (!isNonEmptyString(body.description)) {
      throw createHttpError(
        400,
        "Session description must be non-empty text"
      );
    }

    sessionData.description =
      body.description.trim();
  }

  if (
    !partial ||
    body.date !== undefined
  ) {
    const date = parseEventDate(body.date);

    if (!date) {
      throw createHttpError(
        400,
        "Invalid session date"
      );
    }

    sessionData.date = date;
  }

  if (
    !partial ||
    body.startTime !== undefined
  ) {
    if (
      getSessionTimeMinutes(
        body.startTime
      ) === null
    ) {
      throw createHttpError(
        400,
        "Invalid session start time"
      );
    }

    sessionData.startTime =
      body.startTime.trim();
  }

  if (
    !partial ||
    body.endTime !== undefined
  ) {
    if (
      getSessionTimeMinutes(
        body.endTime
      ) === null
    ) {
      throw createHttpError(
        400,
        "Invalid session end time"
      );
    }

    sessionData.endTime =
      body.endTime.trim();
  }

  if (
    !partial ||
    body.capacity !== undefined
  ) {
    const capacity =
      parseNonNegativeNumber(
        body.capacity
      );

    if (
      capacity === null ||
      !Number.isSafeInteger(capacity) ||
      capacity < 1
    ) {
      throw createHttpError(
        400,
        "Capacity must be a whole number greater than zero"
      );
    }

    sessionData.capacity = capacity;
  }

  if (
    partial &&
    body.status !== undefined
  ) {
    if (
      !SESSION_STATUSES.includes(
        body.status
      )
    ) {
      throw createHttpError(
        400,
        "Invalid session status"
      );
    }

    sessionData.status = body.status;
  }

  return sessionData;
};

const validateSessionTimeRange = (
  startTime,
  endTime
) => {
  const startMinutes =
    getSessionTimeMinutes(
      startTime
    );

  const endMinutes =
    getSessionTimeMinutes(
      endTime
    );

  if (startMinutes === null) {
    throw createHttpError(
      400,
      "Invalid session start time"
    );
  }

  if (endMinutes === null) {
    throw createHttpError(
      400,
      "Invalid session end time"
    );
  }

  if (endMinutes <= startMinutes) {
    throw createHttpError(
      400,
      "End time must be after start time"
    );
  }
};

const validateSessionDateRange = (
  sessionDate,
  expo
) => {
  if (
    !(sessionDate instanceof Date) ||
    !Number.isFinite(sessionDate.getTime())
  ) {
    throw createHttpError(
      400,
      "Invalid session date"
    );
  }

  const expoStartDate =
    new Date(expo.startDate);

  const expoEndDate =
    new Date(expo.endDate);

  if (
    sessionDate < expoStartDate ||
    sessionDate > expoEndDate
  ) {
    throw createHttpError(
      400,
      "Session date must be within the Expo dates"
    );
  }
};

const getSessionDependencies = async (
  sessionId,
  dbSession
) => {
  const models = [
    {
      name: "sessionregistrations",
      model: SessionRegistration
    },
    {
      name: "sessionbookmarks",
      model: SessionBookmark
    },
    {
      name: "sessionreminders",
      model: SessionReminder
    },
    {
      name: "speakers",
      model: Speaker
    },
    {
      name: "schedules",
      model: Schedule
    }
  ];

  const dependencies = {};

  for (const item of models) {
    dependencies[item.name] =
      await item.model.countDocuments({
        session: sessionId
      }).session(dbSession);
  }

  return dependencies;
};

const hasSessionDependencies = (
  dependencies
) => {
  return Object.values(dependencies).some(
    (count) => count > 0
  );
};

const createSession = async (req, res) => {
  try {
    const sessionData =
      validateSessionInput(req.body);

    validateSessionTimeRange(
      sessionData.startTime,
      sessionData.endTime
    );

    const session =
      await mongoose.connection.transaction(
        async (dbSession) => {
          const expoExists =
            await lockExpoForReference(
              sessionData.expo,
              dbSession
            );

          if (!expoExists) {
            throw createHttpError(
              404,
              "Expo not found"
            );
          }

          validateSessionDateRange(
            sessionData.date,
            expoExists
          );

          const [createdSession] =
            await Session.create(
              [
                sessionData
              ],
              {
                session: dbSession
              }
            );

          return createdSession;
        },
        transactionOptions
      );

    return res.status(201).json({
      message: "Session created successfully",
      session
    });

  } catch (error) {
    return handleControllerError(
      res,
      error
    );
  }
};

const getAllSessions = async (req, res) => {
  try {
    const { expo } = req.query;

    const filter = {};

    if (
      expo !== undefined &&
      expo !== ""
    ) {
      if (!isValidObjectId(expo)) {
        return res.status(400).json({
          message: "Invalid Expo ID"
        });
      }

      filter.expo = expo;
    }

    const sessions = await Session.find(
      filter
    )
      .populate("expo", "title venue")
      .sort({
        date: 1,
        startTime: 1
      });

    return res.status(200).json({
      message: "Sessions fetched successfully",
      totalSessions: sessions.length,
      sessions
    });

  } catch (error) {
    return handleControllerError(
      res,
      error
    );
  }
};

const updateSession = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        message: "Invalid Session ID"
      });
    }

    const sessionData =
      validateSessionInput(
        req.body,
        true
      );

    const session =
      await mongoose.connection.transaction(
        async (dbSession) => {
          const existingSession =
            await Session.findById(id)
              .session(dbSession);

          if (!existingSession) {
            throw createHttpError(
              404,
              "Session not found"
            );
          }

          const targetExpoId =
            sessionData.expo !== undefined
              ? sessionData.expo
              : String(existingSession.expo);

          if (!isValidObjectId(targetExpoId)) {
            throw createHttpError(
              400,
              "Invalid Expo ID"
            );
          }

          const currentExpoId = String(
            existingSession.expo
          );

          const normalizedTargetExpoId =
            new mongoose.Types.ObjectId(
              targetExpoId
            ).toString();

          const isExpoChanged =
            currentExpoId !==
            normalizedTargetExpoId;

          const expoIds = [
            ...new Set([
              currentExpoId,
              normalizedTargetExpoId
            ])
          ].sort();

          let expoExists = null;

          for (const expoId of expoIds) {
            const lockedExpo =
              await lockExpoForReference(
                expoId,
                dbSession
              );

            if (
              expoId ===
              normalizedTargetExpoId
            ) {
              expoExists = lockedExpo;
            }
          }

          if (!expoExists) {
            throw createHttpError(
              404,
              "Expo not found"
            );
          }

          const currentSession =
            await lockSessionForReference(
              existingSession._id,
              dbSession
            );

          if (!currentSession) {
            throw createHttpError(
              404,
              "Session not found"
            );
          }

          if (isExpoChanged) {
            const dependencies =
              await getSessionDependencies(
                currentSession._id,
                dbSession
              );

            if (
              hasSessionDependencies(
                dependencies
              ) ||
              currentSession.registeredCount > 0
            ) {
              throw createHttpError(
                409,
                "Cannot move a session with linked records to another Expo.",
                dependencies
              );
            }
          }

          const targetDate =
            sessionData.date !== undefined
              ? sessionData.date
              : currentSession.date;

          validateSessionDateRange(
            targetDate,
            expoExists
          );

          if (
            sessionData.startTime !== undefined ||
            sessionData.endTime !== undefined
          ) {
            const targetStartTime =
              sessionData.startTime !== undefined
                ? sessionData.startTime
                : currentSession.startTime;

            const targetEndTime =
              sessionData.endTime !== undefined
                ? sessionData.endTime
                : currentSession.endTime;

            validateSessionTimeRange(
              targetStartTime,
              targetEndTime
            );
          }

          if (
            sessionData.capacity !== undefined ||
            isExpoChanged
          ) {
            const actualRegisteredCount =
              await SessionRegistration.countDocuments({
                session: currentSession._id,
                status: "registered"
              }).session(dbSession);

            if (
              !Number.isSafeInteger(
                currentSession.registeredCount
              ) ||
              currentSession.registeredCount < 0 ||
              actualRegisteredCount !==
                currentSession.registeredCount
            ) {
              throw createHttpError(
                409,
                "Session registration count is inconsistent. Please contact Admin."
              );
            }

            if (
              sessionData.capacity !== undefined &&
              sessionData.capacity <
                currentSession.registeredCount
            ) {
              throw createHttpError(
                400,
                `Capacity cannot be less than registered attendees (${currentSession.registeredCount})`
              );
            }
          }

          for (
            const [field, value] of
            Object.entries(sessionData)
          ) {
            currentSession[field] = value;
          }

          await currentSession.save({
            session: dbSession
          });

          return currentSession;
        },
        transactionOptions
      );

    return res.status(200).json({
      message: "Session updated successfully",
      session
    });

  } catch (error) {
    return handleControllerError(
      res,
      error
    );
  }
};

const deleteSession = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        message: "Invalid Session ID"
      });
    }

    await mongoose.connection.transaction(
      async (dbSession) => {
        const existingSession =
          await Session.findById(id)
            .session(dbSession);

        if (!existingSession) {
          throw createHttpError(
            404,
            "Session not found"
          );
        }

        await lockExpoForReference(
          existingSession.expo,
          dbSession
        );

        const session =
          await lockSessionForReference(
            existingSession._id,
            dbSession
          );

        if (!session) {
          throw createHttpError(
            404,
            "Session not found"
          );
        }

        const activeRegistrations =
          await SessionRegistration.countDocuments({
            session: session._id,
            status: "registered"
          }).session(dbSession);

        const dependencies =
          await getSessionDependencies(
            session._id,
            dbSession
          );

        if (
          activeRegistrations > 0 ||
          session.registeredCount > 0
        ) {
          throw createHttpError(
            409,
            "Cannot delete a session with active registrations. Cancel the registrations first.",
            dependencies
          );
        }

        if (
          !Number.isSafeInteger(
            session.registeredCount
          ) ||
          session.registeredCount < 0 ||
          activeRegistrations !==
            session.registeredCount
        ) {
          throw createHttpError(
            409,
            "Session registration count is inconsistent. Please contact Admin."
          );
        }

        if (
          hasSessionDependencies(
            dependencies
          )
        ) {
          throw createHttpError(
            409,
            "Cannot delete a session with linked records. Remove or unlink the related records first.",
            dependencies
          );
        }

        const deletedSession =
          await Session.findByIdAndDelete(
            session._id,
            {
              session: dbSession
            }
          );

        if (!deletedSession) {
          throw createHttpError(
            404,
            "Session not found"
          );
        }
      },
      transactionOptions
    );

    return res.status(200).json({
      message: "Session deleted successfully"
    });

  } catch (error) {
    return handleControllerError(
      res,
      error
    );
  }
};

module.exports = {
  createSession,
  getAllSessions,
  updateSession,
  deleteSession
};