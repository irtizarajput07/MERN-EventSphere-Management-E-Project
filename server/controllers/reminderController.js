const mongoose = require("mongoose");

const Reminder = require("../models/Reminder");
const Session = require("../models/Session");
const SessionReminder = require("../models/SessionReminder");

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

const allowedReminderStatuses = [
  "active",
  "completed",
  "cancelled"
];

class ReminderError extends Error {
  constructor(statusCode, message) {
    super(message);

    this.name = "ReminderError";
    this.statusCode = statusCode;
  }
}

const createHttpError = (statusCode, message) => {
  return new ReminderError(statusCode, message);
};

const handleReminderError = (res, error) => {
  if (error instanceof ReminderError) {
    return res.status(error.statusCode).json({
      message: error.message
    });
  }

  console.error(
    "Reminder operation failed:",
    error?.name || "Error"
  );

  return res.status(500).json({
    message: "Something went wrong. Please try again later."
  });
};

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

const parseReminderDate = (value) => {
  if (typeof value !== "string") {
    return null;
  }

  const normalized = value.trim();

  const match = normalized.match(
    /^(\d{4}-\d{2}-\d{2})(?:[T ](?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-](?:[01]\d|2[0-3]):?[0-5]\d)?)?$/i
  );

  if (!match) {
    return null;
  }

  const calendarDate = new Date(
    `${match[1]}T00:00:00.000Z`
  );

  if (
    !Number.isFinite(calendarDate.getTime()) ||
    calendarDate.toISOString().slice(0, 10) !== match[1]
  ) {
    return null;
  }

  const date = new Date(normalized);

  return Number.isFinite(date.getTime())
    ? date
    : null;
};

const validateReminderMessage = (
  message,
  isSessionReminder = false
) => {
  if (message === undefined) {
    return null;
  }

  if (typeof message !== "string") {
    return "Reminder message must be text";
  }

  if (
    isSessionReminder &&
    message.trim().length > 500
  ) {
    return "Reminder message cannot exceed 500 characters";
  }

  return null;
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

const getSessionStartDate = (session) => {
  if (
    !session ||
    !session.date ||
    !session.startTime
  ) {
    return null;
  }

  const sessionDate = new Date(session.date);

  if (Number.isNaN(sessionDate.getTime())) {
    return null;
  }

  const time = String(session.startTime).trim();

  const match = time.match(
    /^(\d{1,2}):([0-5]\d)\s*(AM|PM)?$/i
  );

  if (!match) {
    return null;
  }

  let hours = Number(match[1]);
  const minutes = Number(match[2]);
  const period = match[3]?.toUpperCase();

  if (period) {
    if (hours < 1 || hours > 12) {
      return null;
    }

    if (period === "AM" && hours === 12) {
      hours = 0;
    }

    if (period === "PM" && hours !== 12) {
      hours += 12;
    }
  } else {
    if (hours < 0 || hours > 23) {
      return null;
    }
  }

  const datePart = sessionDate
    .toISOString()
    .slice(0, 10);

  const hourPart = String(hours).padStart(2, "0");
  const minutePart = String(minutes).padStart(2, "0");

  const startDate = new Date(
    `${datePart}T${hourPart}:${minutePart}:00+05:00`
  );

  if (Number.isNaN(startDate.getTime())) {
    return null;
  }

  return startDate;
};

const validateExpoReminderDate = (date, expo) => {
  if (date <= new Date()) {
    throw createHttpError(
      400,
      "Reminder date must be in the future"
    );
  }

  if (!expo || !expo.startDate) {
    throw createHttpError(
      400,
      "Expo start date is invalid"
    );
  }

  const expoStartDate = new Date(expo.startDate);

  if (Number.isNaN(expoStartDate.getTime())) {
    throw createHttpError(
      400,
      "Expo start date is invalid"
    );
  }

  if (date >= expoStartDate) {
    throw createHttpError(
      400,
      "Reminder must be scheduled before the Expo starts"
    );
  }

  return date;
};

const validateSessionReminderDate = (
  reminderDate,
  session
) => {
  const date = parseReminderDate(reminderDate);

  if (!date) {
    throw createHttpError(
      400,
      "Valid reminder date is required"
    );
  }

  if (date <= new Date()) {
    throw createHttpError(
      400,
      "Reminder date must be in the future"
    );
  }

  const sessionStartDate =
    getSessionStartDate(session);

  if (!sessionStartDate) {
    throw createHttpError(
      400,
      "Session start date or time is invalid"
    );
  }

  if (date >= sessionStartDate) {
    throw createHttpError(
      400,
      "Reminder must be scheduled before the Session starts"
    );
  }

  return date;
};

const saveReminderUpdate = async (
  Model,
  reminder,
  updates,
  populateExpo = false,
  dbSession = null
) => {
  const notificationStatus =
    reminder.notificationStatus || "pending";

  const dateChanged =
    updates.reminderDate !== undefined &&
    new Date(updates.reminderDate).getTime() !==
      new Date(reminder.reminderDate).getTime();

  const nextStatus =
    updates.status ?? reminder.status;

  if (
    notificationStatus === "processing" &&
    (dateChanged || updates.message !== undefined)
  ) {
    throw createHttpError(
      409,
      "Reminder email is being processed. Please try again shortly."
    );
  }

  if (dateChanged) {
    updates.notificationStatus =
      nextStatus === "active" ? "pending" : "skipped";

    updates.notificationAttemptId = null;
    updates.notificationStartedAt = null;
    updates.notificationSentAt = null;

    updates.notificationError =
      nextStatus === "active"
        ? ""
        : "Reminder is no longer active.";
  } else if (
    nextStatus !== "active" &&
    notificationStatus === "pending"
  ) {
    updates.notificationStatus = "skipped";

    updates.notificationError =
      "Reminder is no longer active.";
  }

  const filter = {
    _id: reminder._id,
    attendee: reminder.attendee,
    status: "active",
    reminderDate: reminder.reminderDate,

    notificationAttemptId:
      reminder.notificationAttemptId ?? null,

    notificationStatus:
      notificationStatus === "pending"
        ? {
            $in: ["pending", null]
          }
        : notificationStatus
  };

  if (reminder.updatedAt) {
    filter.updatedAt = reminder.updatedAt;
  }

  if (Model === SessionReminder) {
    filter.session = reminder.session;
  } else {
    filter.expo = reminder.expo;
  }

  const options = {
    returnDocument: "after",
    runValidators: true
  };

  if (dbSession) {
    options.session = dbSession;
  }

  let query = Model.findOneAndUpdate(
    filter,
    {
      $set: updates
    },
    options
  );

  if (populateExpo) {
    query = query.populate("expo");
  }

  const updatedReminder = await query;

  if (!updatedReminder) {
    throw createHttpError(
      409,
      "Reminder changed during processing. Please refresh and try again."
    );
  }

  return updatedReminder;
};

const createReminder = async (req, res) => {
  try {
    const {
      expoId,
      reminderDate,
      message
    } = isValidRequestBody(req.body)
      ? req.body
      : {};

    if (!isValidObjectId(expoId)) {
      return res.status(400).json({
        message: "Valid Expo ID is required"
      });
    }

    const date = parseReminderDate(reminderDate);

    if (!date) {
      return res.status(400).json({
        message: "Valid reminder date is required"
      });
    }

    const reminder = await mongoose.connection.transaction(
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

        validateExpoReminderDate(
          date,
          expo
        );

        const messageError =
          validateReminderMessage(message);

        if (messageError) {
          throw createHttpError(
            400,
            messageError
          );
        }

        const [createdReminder] = await Reminder.create(
          [
            {
              attendee: req.user._id,
              expo: expoId,
              reminderDate: date,
              message
            }
          ],
          {
            session: dbSession
          }
        );

        return createdReminder;
      },
      transactionOptions
    );

    return res.status(201).json({
      message: "Reminder created successfully",
      reminder
    });
  } catch (error) {
    return handleReminderError(res, error);
  }
};

const getMyReminders = async (req, res) => {
  try {
    const reminders = await Reminder.find({
      attendee: req.user._id
    })
      .populate(
        "expo",
        "title venue startDate endDate status"
      )
      .sort({
        reminderDate: 1
      });

    return res.status(200).json({
      message: "Reminders fetched successfully",
      totalReminders: reminders.length,
      reminders
    });
  } catch (error) {
    return handleReminderError(res, error);
  }
};

const updateOwnedReminder = async (
  req,
  res,
  Model,
  isSessionReminder = false
) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        message: isSessionReminder
          ? "Invalid Session Reminder ID"
          : "Invalid Reminder ID"
      });
    }

    if (!isValidRequestBody(req.body)) {
      return res.status(400).json({
        message: isSessionReminder
          ? "Invalid session reminder details"
          : "Invalid reminder details"
      });
    }

    const {
      reminderDate,
      message,
      status
    } = req.body;

    const performUpdate = async (
      dbSession = null
    ) => {
      let query = Model.findOne({
        _id: id,
        attendee: req.user._id
      });

      if (dbSession) {
        query = query.session(dbSession);
      }

      const reminder = await query;

      if (!reminder) {
        throw createHttpError(
          404,
          isSessionReminder
            ? "Session reminder not found"
            : "Reminder not found"
        );
      }

      if (reminder.status !== "active") {
        throw createHttpError(
          400,
          "Only active reminders can be updated"
        );
      }

      const updates = {};

      if (reminderDate !== undefined) {
        if (isSessionReminder) {
          const session =
            await lockPublishedSessionForReference(
              reminder.session,
              dbSession
            );

          if (session.status !== "scheduled") {
            throw createHttpError(
              400,
              "This session is no longer scheduled"
            );
          }

          updates.reminderDate =
            validateSessionReminderDate(
              reminderDate,
              session
            );
        } else {
          const date =
            parseReminderDate(reminderDate);

          if (
            !date ||
            date <= new Date()
          ) {
            throw createHttpError(
              400,
              "Reminder date must be in the future"
            );
          }

          if (!reminder.expo) {
            throw createHttpError(
              404,
              "Expo not found"
            );
          }

          const expo =
            await lockExpoForReference(
              reminder.expo,
              dbSession
            );

          if (!expo) {
            throw createHttpError(
              404,
              "Expo not found"
            );
          }

          updates.reminderDate =
            validateExpoReminderDate(
              date,
              expo
            );
        }
      }

      if (message !== undefined) {
        const messageError =
          validateReminderMessage(
            message,
            isSessionReminder
          );

        if (messageError) {
          throw createHttpError(
            400,
            messageError
          );
        }

        updates.message =
          isSessionReminder
            ? message.trim() ||
              "Your session is coming soon."
            : message;
      }

      if (status !== undefined) {
        if (!allowedReminderStatuses.includes(status)) {
          throw createHttpError(
            400,
            "Invalid reminder status"
          );
        }

        updates.status = status;
      }

      return saveReminderUpdate(
        Model,
        reminder,
        updates,
        !isSessionReminder,
        dbSession
      );
    };

    const updatedReminder =
      reminderDate !== undefined
        ? await mongoose.connection.transaction(
            performUpdate,
            transactionOptions
          )
        : await performUpdate();

    return res.status(200).json({
      message: isSessionReminder
        ? "Session reminder updated successfully"
        : "Reminder updated successfully",

      reminder: updatedReminder
    });
  } catch (error) {
    return handleReminderError(res, error);
  }
};

const updateReminder = async (req, res) => {
  return updateOwnedReminder(
    req,
    res,
    Reminder
  );
};

const deleteReminder = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        message: "Invalid Reminder ID"
      });
    }

    const reminder = await Reminder.findOneAndDelete({
      _id: id,
      attendee: req.user._id
    });

    if (!reminder) {
      return res.status(404).json({
        message: "Reminder not found"
      });
    }

    return res.status(200).json({
      message: "Reminder deleted successfully"
    });
  } catch (error) {
    return handleReminderError(res, error);
  }
};

const createSessionReminder = async (req, res) => {
  try {
    const {
      sessionId,
      reminderDate,
      message
    } = isValidRequestBody(req.body)
      ? req.body
      : {};

    if (!isValidObjectId(sessionId)) {
      return res.status(400).json({
        message: "Valid Session ID is required"
      });
    }

    const reminder = await mongoose.connection.transaction(
      async (dbSession) => {
        const session =
          await lockPublishedSessionForReference(
            sessionId,
            dbSession
          );

        if (session.status !== "scheduled") {
          throw createHttpError(
            400,
            "Reminders can only be created for scheduled sessions"
          );
        }

        const date =
          validateSessionReminderDate(
            reminderDate,
            session
          );

        const messageError =
          validateReminderMessage(
            message,
            true
          );

        if (messageError) {
          throw createHttpError(
            400,
            messageError
          );
        }

        const [createdReminder] =
          await SessionReminder.create(
            [
              {
                attendee: req.user._id,
                session: sessionId,
                reminderDate: date,

                message:
                  typeof message === "string"
                    ? message.trim() ||
                      "Your session is coming soon."
                    : undefined
              }
            ],
            {
              session: dbSession
            }
          );

        return createdReminder;
      },
      transactionOptions
    );

    return res.status(201).json({
      message: "Session reminder created successfully",
      reminder
    });
  } catch (error) {
    return handleReminderError(res, error);
  }
};

const getMySessionReminders = async (req, res) => {
  try {
    const reminders = await SessionReminder.find({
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
        reminderDate: 1
      });

    return res.status(200).json({
      message: "Session reminders fetched successfully",
      totalReminders: reminders.length,
      reminders
    });
  } catch (error) {
    return handleReminderError(res, error);
  }
};

const updateSessionReminder = async (req, res) => {
  return updateOwnedReminder(
    req,
    res,
    SessionReminder,
    true
  );
};

const deleteSessionReminder = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        message: "Invalid Session Reminder ID"
      });
    }

    const reminder =
      await SessionReminder.findOneAndDelete({
        _id: id,
        attendee: req.user._id
      });

    if (!reminder) {
      return res.status(404).json({
        message: "Session reminder not found"
      });
    }

    return res.status(200).json({
      message: "Session reminder deleted successfully"
    });
  } catch (error) {
    return handleReminderError(res, error);
  }
};

module.exports = {
  createReminder,
  getMyReminders,
  updateReminder,
  deleteReminder,
  createSessionReminder,
  getMySessionReminders,
  updateSessionReminder,
  deleteSessionReminder
};