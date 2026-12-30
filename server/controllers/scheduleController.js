const mongoose = require("mongoose");

const Schedule = require("../models/Schedule");
const Expo = require("../models/Expo");

const {
  lockExpoForReference,
  lockSessionForReference,
  lockSpeakerForReference
} = require("../utils/expoReferenceTransaction");

const {
  isValidRequestBody,
  isNonEmptyString,
  isValidObjectId,
  handleResourceError
} = require("../utils/requestValidation");

const {
  parseEventDate,
  getSessionTimeMinutes
} = require("../utils/eventValidation");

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
  message
) => {
  const error = new Error(message);

  error.statusCode = statusCode;

  return error;
};

const handleControllerError = (res, error) => {
  return handleResourceError(
    res,
    error,
    "Schedule",
    "Schedule not found"
  );
};

const getScheduleTypes = () => {
  return Schedule.schema.path("type").enumValues;
};

const validateScheduleInput = (
  body,
  partial = false
) => {
  if (!isValidRequestBody(body)) {
    throw createHttpError(
      400,
      "Invalid schedule details"
    );
  }

  if (
    !partial &&
    (
      !body.expo ||
      !body.title ||
      !body.date ||
      !body.startTime ||
      !body.endTime ||
      !body.location
    )
  ) {
    throw createHttpError(
      400,
      "Please provide all required fields"
    );
  }

  const scheduleData = {};

  if (!partial) {
    if (!isValidObjectId(body.expo)) {
      throw createHttpError(
        400,
        "Invalid Expo ID"
      );
    }

    scheduleData.expo = body.expo;
  }

  const requiredTextFields = [
    {
      field: "title",
      message: "Schedule title must be non-empty text"
    },
    {
      field: "location",
      message: "Schedule location must be non-empty text"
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

      scheduleData[item.field] =
        body[item.field].trim();
    }
  }

  if (body.description !== undefined) {
    if (
      typeof body.description !== "string" &&
      body.description !== null
    ) {
      throw createHttpError(
        400,
        "Schedule description must be text or null"
      );
    }

    scheduleData.description =
      body.description === null
        ? null
        : body.description.trim();
  }

  if (body.type !== undefined) {
    if (
      typeof body.type !== "string" ||
      !getScheduleTypes().includes(body.type)
    ) {
      throw createHttpError(
        400,
        "Invalid schedule type"
      );
    }

    scheduleData.type = body.type;
  }

  if (
    !partial ||
    body.date !== undefined
  ) {
    const scheduleDate =
      parseEventDate(body.date);

    if (scheduleDate === null) {
      throw createHttpError(
        400,
        "Invalid schedule date"
      );
    }

    scheduleData.date = scheduleDate;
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
        "Invalid start time"
      );
    }

    scheduleData.startTime =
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
        "Invalid end time"
      );
    }

    scheduleData.endTime =
      body.endTime.trim();
  }

  const optionalReferences = [
    {
      field: "session",
      message: "Invalid Session ID"
    },
    {
      field: "speaker",
      message: "Invalid Speaker ID"
    }
  ];

  for (const item of optionalReferences) {
    if (body[item.field] !== undefined) {
      const value = body[item.field];

      if (
        value === null ||
        value === ""
      ) {
        scheduleData[item.field] = null;
      } else {
        if (!isValidObjectId(value)) {
          throw createHttpError(
            400,
            item.message
          );
        }

        scheduleData[item.field] = value;
      }
    }
  }

  return scheduleData;
};

const validateScheduleDateRange = (
  scheduleDate,
  expo
) => {
  const date = new Date(scheduleDate);

  if (!Number.isFinite(date.getTime())) {
    throw createHttpError(
      400,
      "Invalid schedule date"
    );
  }

  if (
    date < new Date(expo.startDate) ||
    date > new Date(expo.endDate)
  ) {
    throw createHttpError(
      400,
      "Schedule date must be within Expo dates"
    );
  }
};

const validateScheduleTimeRange = (
  startTime,
  endTime
) => {
  const startMinutes =
    getSessionTimeMinutes(startTime);

  const endMinutes =
    getSessionTimeMinutes(endTime);

  if (startMinutes === null) {
    throw createHttpError(
      400,
      "Invalid start time"
    );
  }

  if (endMinutes === null) {
    throw createHttpError(
      400,
      "Invalid end time"
    );
  }

  if (startMinutes >= endMinutes) {
    throw createHttpError(
      400,
      "End time must be later than start time"
    );
  }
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

const validateSpeakerReference = async (
  speakerId,
  expoId,
  dbSession
) => {
  if (
    speakerId === null ||
    speakerId === undefined
  ) {
    return null;
  }

  const speakerExists =
    await lockSpeakerForReference(
      speakerId,
      dbSession
    );

  if (
    !speakerExists ||
    String(speakerExists.expo) !== String(expoId)
  ) {
    throw createHttpError(
      404,
      "Speaker not found in this Expo"
    );
  }

  return speakerExists;
};

const createSchedule = async (req, res) => {
  try {
    const scheduleData =
      validateScheduleInput(req.body);

    validateScheduleTimeRange(
      scheduleData.startTime,
      scheduleData.endTime
    );

    const schedule =
      await mongoose.connection.transaction(
        async (dbSession) => {
          const expoExists =
            await lockExpoForReference(
              scheduleData.expo,
              dbSession
            );

          if (!expoExists) {
            throw createHttpError(
              404,
              "Expo not found"
            );
          }

          validateScheduleDateRange(
            scheduleData.date,
            expoExists
          );

          await validateSessionReference(
            scheduleData.session,
            expoExists._id,
            dbSession
          );

          await validateSpeakerReference(
            scheduleData.speaker,
            expoExists._id,
            dbSession
          );

          const [createdSchedule] =
            await Schedule.create(
              [
                {
                  ...scheduleData,
                  session:
                    scheduleData.session ?? null,
                  speaker:
                    scheduleData.speaker ?? null
                }
              ],
              {
                session: dbSession
              }
            );

          return createdSchedule;
        },
        transactionOptions
      );

    return res.status(201).json({
      message: "Schedule created successfully",
      schedule
    });
  } catch (error) {
    return handleControllerError(res, error);
  }
};

const getAllSchedules = async (req, res) => {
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

    const schedules = await Schedule.find(filter)
      .populate("expo", "title venue")
      .populate(
        "session",
        "title date startTime endTime"
      )
      .populate(
        "speaker",
        "name designation company"
      )
      .sort({
        date: 1,
        startTime: 1
      });

    return res.status(200).json({
      message: "Schedules fetched successfully",
      totalSchedules: schedules.length,
      schedules
    });
  } catch (error) {
    return handleControllerError(res, error);
  }
};

const getPublishedExpos = async (req, res) => {
  try {
    const expos = await Expo.find({
      status: "published"
    })
      .select(
        "title description venue location startDate endDate registrationDeadline status"
      )
      .sort({
        startDate: 1
      });

    return res.status(200).json({
      message: "Published Expos fetched successfully",
      totalExpos: expos.length,
      expos
    });
  } catch (error) {
    return handleControllerError(res, error);
  }
};

const getAttendeeSchedules = async (req, res) => {
  try {
    const { expo } = req.query;

    if (
      expo === undefined ||
      expo === ""
    ) {
      throw createHttpError(
        400,
        "Please provide an Expo ID"
      );
    }

    if (!isValidObjectId(expo)) {
      throw createHttpError(
        400,
        "Invalid Expo ID"
      );
    }

    const expoExists = await Expo.findOne({
      _id: expo,
      status: "published"
    }).select(
      "title description venue location startDate endDate status"
    );

    if (!expoExists) {
      throw createHttpError(
        404,
        "Published Expo not found"
      );
    }

    const schedules = await Schedule.find({
      expo: expoExists._id
    })
      .populate(
        "session",
        "title description date startTime endTime"
      )
      .populate(
        "speaker",
        "name designation company"
      )
      .sort({
        date: 1,
        startTime: 1
      });

    return res.status(200).json({
      message: "Expo schedule fetched successfully",
      expo: expoExists,
      totalSchedules: schedules.length,
      schedules
    });
  } catch (error) {
    return handleControllerError(res, error);
  }
};

const updateSchedule = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      throw createHttpError(
        400,
        "Invalid Schedule ID"
      );
    }

    const scheduleData =
      validateScheduleInput(req.body, true);

    const schedule =
      await mongoose.connection.transaction(
        async (dbSession) => {
          const currentSchedule =
            await Schedule.findById(id)
              .session(dbSession);

          if (!currentSchedule) {
            throw createHttpError(
              404,
              "Schedule not found"
            );
          }

          const expoExists =
            await lockExpoForReference(
              currentSchedule.expo,
              dbSession
            );

          if (!expoExists) {
            throw createHttpError(
              404,
              "Expo not found"
            );
          }

          const targetDate =
            scheduleData.date !== undefined
              ? scheduleData.date
              : currentSchedule.date;

          const targetStartTime =
            scheduleData.startTime !== undefined
              ? scheduleData.startTime
              : currentSchedule.startTime;

          const targetEndTime =
            scheduleData.endTime !== undefined
              ? scheduleData.endTime
              : currentSchedule.endTime;

          validateScheduleDateRange(
            targetDate,
            expoExists
          );

          validateScheduleTimeRange(
            targetStartTime,
            targetEndTime
          );

          const targetSessionId =
            scheduleData.session !== undefined
              ? scheduleData.session
              : currentSchedule.session;

          const targetSpeakerId =
            scheduleData.speaker !== undefined
              ? scheduleData.speaker
              : currentSchedule.speaker;

          await validateSessionReference(
            targetSessionId,
            expoExists._id,
            dbSession
          );

          await validateSpeakerReference(
            targetSpeakerId,
            expoExists._id,
            dbSession
          );

          for (
            const [field, value] of
            Object.entries(scheduleData)
          ) {
            currentSchedule[field] = value;
          }

          await currentSchedule.save({
            session: dbSession
          });

          return currentSchedule;
        },
        transactionOptions
      );

    return res.status(200).json({
      message: "Schedule updated successfully",
      schedule
    });
  } catch (error) {
    return handleControllerError(res, error);
  }
};

const deleteSchedule = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      throw createHttpError(
        400,
        "Invalid Schedule ID"
      );
    }

    await mongoose.connection.transaction(
      async (dbSession) => {
        const currentSchedule =
          await Schedule.findById(id)
            .session(dbSession);

        if (!currentSchedule) {
          throw createHttpError(
            404,
            "Schedule not found"
          );
        }

        await lockExpoForReference(
          currentSchedule.expo,
          dbSession
        );

        const deletedSchedule =
          await Schedule.findByIdAndDelete(
            currentSchedule._id,
            {
              session: dbSession
            }
          );

        if (!deletedSchedule) {
          throw createHttpError(
            404,
            "Schedule not found"
          );
        }
      },
      transactionOptions
    );

    return res.status(200).json({
      message: "Schedule deleted successfully"
    });
  } catch (error) {
    return handleControllerError(res, error);
  }
};

module.exports = {
  createSchedule,
  getAllSchedules,
  getPublishedExpos,
  getAttendeeSchedules,
  updateSchedule,
  deleteSchedule
};