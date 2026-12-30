const mongoose = require("mongoose");

const Session = require("../models/Session");
const SessionRegistration = require(
  "../models/SessionRegistration"
);
const Expo = require("../models/Expo");
const Schedule = require("../models/Schedule");
const Speaker = require("../models/Speaker");

const {
  lockExpoForReference
} = require("../utils/expoReferenceTransaction");

class SessionRegistrationError extends Error {
  constructor(statusCode, message) {
    super(message);

    this.name = "SessionRegistrationError";
    this.statusCode = statusCode;
  }
}

const transactionOptions = {
  readPreference: "primary",
  readConcern: {
    level: "snapshot"
  },
  writeConcern: {
    w: "majority"
  }
};

const createHttpError = (statusCode, message) => {
  return new SessionRegistrationError(
    statusCode,
    message
  );
};

const isValidRequestBody = (value) => {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value)
  );
};

const isValidObjectId = (value) => {
  return (
    typeof value === "string" &&
    /^[a-fA-F0-9]{24}$/.test(value)
  );
};

const handleRegistrationError = (
  res,
  operation,
  error
) => {
  if (error instanceof SessionRegistrationError) {
    return res.status(error.statusCode).json({
      message: error.message
    });
  }

  if (error.code === 11000) {
    return res.status(400).json({
      message:
        "You are already registered for this session"
    });
  }

  if (
    error.name === "ValidationError" ||
    error.name === "CastError"
  ) {
    return res.status(400).json({
      message: "Invalid session registration details"
    });
  }

  console.error(
    `Session registration error (${operation}):`,
    error.name || "Error"
  );

  return res.status(500).json({
    message:
      "Something went wrong. Please try again later."
  });
};

const validateRegistrationCount = async (
  currentSession,
  dbSession
) => {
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
};

const validateSessionExpoForRegistration = async (
  currentSession,
  dbSession
) => {
  if (!currentSession.expo) {
    throw createHttpError(
      404,
      "Expo not found"
    );
  }

  const expo = await lockExpoForReference(
    currentSession.expo,
    dbSession
  );

  if (!expo) {
    throw createHttpError(
      404,
      "Expo not found"
    );
  }

  if (expo.status !== "published") {
    throw createHttpError(
      400,
      "This session is not available for registration"
    );
  }

  return expo;
};

const getAvailableSessions = async (req, res) => {
  try {
    const publishedExpoIds = await Expo.distinct(
      "_id",
      {
        status: "published"
      }
    );

    const sessions = await Session.find({
      expo: {
        $in: publishedExpoIds
      },
      status: "scheduled",
      $expr: {
        $lt: ["$registeredCount", "$capacity"]
      }
    })
      .populate({
        path: "expo",
        match: {
          status: "published"
        },
        select: "title venue"
      })
      .sort({
        date: 1,
        startTime: 1
      });

    const availableSessions = sessions.filter(
      (session) => session.expo
    );

    return res.status(200).json({
      message:
        "Available sessions fetched successfully",

      totalSessions: availableSessions.length,

      sessions: availableSessions
    });
  } catch (error) {
    return handleRegistrationError(
      res,
      "fetch available sessions",
      error
    );
  }
};

const getAttendeeSessions = async (req, res) => {
  try {
    const { expo } = req.query;

    if (
      expo !== undefined &&
      !isValidObjectId(expo)
    ) {
      return res.status(400).json({
        message: "Invalid Expo ID"
      });
    }

    const expoFilter = {
      status: "published"
    };

    if (expo) {
      expoFilter._id = expo;
    }

    const publishedExpos = await Expo.find(
      expoFilter
    )
      .select(
        "_id title venue location startDate endDate"
      )
      .lean();

    if (
      expo &&
      publishedExpos.length === 0
    ) {
      return res.status(404).json({
        message: "Published Expo not found"
      });
    }

    const expoIds = publishedExpos.map(
      (item) => item._id
    );

    const sessions = await Session.find({
      expo: {
        $in: expoIds
      },
      status: "scheduled"
    })
      .populate({
        path: "expo",
        match: {
          status: "published"
        },
        select:
          "title venue location startDate endDate"
      })
      .sort({
        date: 1,
        startTime: 1,
        _id: 1
      })
      .lean();

    const sessionIds = sessions.map(
      (session) => session._id
    );

    const [
      registrations,
      schedules,
      speakers
    ] = await Promise.all([
      SessionRegistration.find({
        attendee: req.user._id,
        session: {
          $in: sessionIds
        }
      })
        .select("_id session status")
        .lean(),

      Schedule.find({
        expo: {
          $in: expoIds
        },
        session: {
          $in: sessionIds
        }
      })
        .select(
          "expo session speaker title type location date startTime endTime"
        )
        .populate(
          "speaker",
          "name designation company bio image"
        )
        .sort({
          date: 1,
          startTime: 1,
          _id: 1
        })
        .lean(),

      Speaker.find({
        expo: {
          $in: expoIds
        },
        session: {
          $in: sessionIds
        }
      })
        .select(
          "expo session name designation company bio image"
        )
        .sort({
          name: 1
        })
        .lean()
    ]);

    const registrationMap = new Map(
      registrations.map((registration) => [
        String(registration.session),
        registration
      ])
    );

    const scheduleMap = new Map();

    schedules.forEach((schedule) => {
      const sessionId = String(
        schedule.session
      );

      if (!scheduleMap.has(sessionId)) {
        scheduleMap.set(sessionId, []);
      }

      scheduleMap.get(sessionId).push(schedule);
    });

    const speakerMap = new Map();

    speakers.forEach((speaker) => {
      const sessionId = String(
        speaker.session
      );

      if (!speakerMap.has(sessionId)) {
        speakerMap.set(sessionId, []);
      }

      speakerMap.get(sessionId).push(speaker);
    });

    const attendeeSessions = sessions
      .filter((session) => session.expo)
      .map((session) => {
        const sessionId = String(session._id);

        const sessionExpoId = String(
          session.expo._id
        );

        const registration =
          registrationMap.get(sessionId) || null;

        const linkedSchedules = (
          scheduleMap.get(sessionId) || []
        ).filter(
          (schedule) =>
            String(schedule.expo) ===
            sessionExpoId
        );

        const directSpeakers = (
          speakerMap.get(sessionId) || []
        ).filter(
          (speaker) =>
            String(speaker.expo) ===
            sessionExpoId
        );

        const workshopSchedule =
          linkedSchedules.find(
            (schedule) =>
              String(schedule.type).toLowerCase() ===
              "workshop"
          );

        const sessionType = workshopSchedule
          ? "workshop"
          : "session";

        const uniqueSpeakers = new Map();

        directSpeakers.forEach((speaker) => {
          uniqueSpeakers.set(
            String(speaker._id),
            {
              _id: speaker._id,
              name: speaker.name,
              designation:
                speaker.designation || "",
              company: speaker.company || "",
              bio: speaker.bio || "",
              image: speaker.image || ""
            }
          );
        });

        linkedSchedules.forEach((schedule) => {
          if (schedule.speaker?._id) {
            const speaker = schedule.speaker;

            uniqueSpeakers.set(
              String(speaker._id),
              {
                _id: speaker._id,
                name: speaker.name,
                designation:
                  speaker.designation || "",
                company: speaker.company || "",
                bio: speaker.bio || "",
                image: speaker.image || ""
              }
            );
          }
        });

        const sessionSpeakers = Array.from(
          uniqueSpeakers.values()
        );

        const locationSchedule =
          linkedSchedules.find(
            (schedule) =>
              typeof schedule.location === "string" &&
              schedule.location.trim()
          );

        const capacity = Number(
          session.capacity || 0
        );

        const registeredCount = Number(
          session.registeredCount || 0
        );

        const remainingSeats = Math.max(
          0,
          capacity - registeredCount
        );

        const isFull = remainingSeats === 0;

        const isRegistered =
          registration?.status === "registered";

        const registrationStatus =
          registration?.status || "not-registered";

        return {
          _id: session._id,
          expo: session.expo,
          title: session.title,
          description: session.description,
          type: sessionType,
          date: session.date,
          startTime: session.startTime,
          endTime: session.endTime,

          location: locationSchedule
            ? locationSchedule.location
            : "",

          capacity,
          registeredCount,
          remainingSeats,
          isFull,

          status: session.status,
          isRegistered,
          registrationStatus,

          registrationId:
            registration?._id || null,

          canRegister:
            !isRegistered && !isFull,

          speakers: sessionSpeakers,

          schedules: linkedSchedules.map(
            (schedule) => ({
              _id: schedule._id,
              title: schedule.title,
              type: schedule.type,
              location: schedule.location || "",
              date: schedule.date,
              startTime: schedule.startTime,
              endTime: schedule.endTime,

              speakerId:
                schedule.speaker?._id || null
            })
          )
        };
      });

    const totalAvailableSessions =
      attendeeSessions.filter(
        (session) => !session.isFull
      ).length;

    const totalFullSessions =
      attendeeSessions.filter(
        (session) => session.isFull
      ).length;

    const totalRegisteredSessions =
      attendeeSessions.filter(
        (session) => session.isRegistered
      ).length;

    const totalWorkshops =
      attendeeSessions.filter(
        (session) => session.type === "workshop"
      ).length;

    return res.status(200).json({
      message:
        "Attendee sessions fetched successfully",

      totalSessions: attendeeSessions.length,
      totalAvailableSessions,
      totalFullSessions,
      totalRegisteredSessions,
      totalWorkshops,

      sessions: attendeeSessions
    });
  } catch (error) {
    return handleRegistrationError(
      res,
      "fetch attendee sessions",
      error
    );
  }
};

const registerForSession = async (req, res) => {
  try {
    const body =
      req.body === undefined
        ? {}
        : req.body;

    if (!isValidRequestBody(body)) {
      return res.status(400).json({
        message:
          "Invalid session registration details"
      });
    }

    const { sessionId } = body;

    if (!sessionId) {
      return res.status(400).json({
        message: "Please provide Session ID"
      });
    }

    if (!isValidObjectId(sessionId)) {
      return res.status(400).json({
        message: "Invalid Session ID"
      });
    }

    await SessionRegistration.init();

    const result =
      await mongoose.connection.transaction(
        async (dbSession) => {
          const currentSession =
            await Session.findById(
              sessionId
            ).session(dbSession);

          if (!currentSession) {
            throw createHttpError(
              404,
              "Session not found"
            );
          }

          if (
            currentSession.status !== "scheduled"
          ) {
            throw createHttpError(
              400,
              "This session is not available for registration"
            );
          }

          await validateSessionExpoForRegistration(
            currentSession,
            dbSession
          );

          const existingRegistration =
            await SessionRegistration.findOne({
              attendee: req.user._id,
              session: sessionId
            }).session(dbSession);

          if (
            existingRegistration &&
            existingRegistration.status ===
              "registered"
          ) {
            throw createHttpError(
              400,
              "You are already registered for this session"
            );
          }

          if (
            !Number.isSafeInteger(
              currentSession.capacity
            ) ||
            currentSession.capacity < 1
          ) {
            throw createHttpError(
              409,
              "Session capacity is invalid. Please contact Admin."
            );
          }

          await validateRegistrationCount(
            currentSession,
            dbSession
          );

          const updatedSession =
            await Session.findOneAndUpdate(
              {
                _id: sessionId,
                expo: currentSession.expo,
                status: "scheduled",

                registeredCount: {
                  $gte: 0
                },

                $expr: {
                  $lt: [
                    "$registeredCount",
                    "$capacity"
                  ]
                }
              },
              {
                $inc: {
                  registeredCount: 1
                }
              },
              {
                returnDocument: "after",
                runValidators: true,
                session: dbSession
              }
            );

          if (!updatedSession) {
            throw createHttpError(
              400,
              "Session is full or unavailable"
            );
          }

          if (existingRegistration) {
            const restoredRegistration =
              await SessionRegistration.findOneAndUpdate(
                {
                  _id: existingRegistration._id,
                  attendee: req.user._id,
                  session: sessionId,
                  status: "cancelled"
                },
                {
                  $set: {
                    status: "registered"
                  }
                },
                {
                  returnDocument: "after",
                  runValidators: true,
                  session: dbSession
                }
              );

            if (!restoredRegistration) {
              throw createHttpError(
                409,
                "Registration could not be restored. Please try again."
              );
            }

            return {
              restored: true,

              registration: restoredRegistration
            };
          }

          const [registration] =
            await SessionRegistration.create(
              [
                {
                  attendee: req.user._id,
                  session: sessionId,
                  status: "registered"
                }
              ],
              {
                session: dbSession
              }
            );

          return {
            restored: false,

            registration
          };
        },
        transactionOptions
      );

    if (result.restored) {
      return res.status(200).json({
        message:
          "Session registration restored successfully",

        registration: result.registration
      });
    }

    return res.status(201).json({
      message:
        "Session registration successful",

      registration: result.registration
    });
  } catch (error) {
    return handleRegistrationError(
      res,
      "register for session",
      error
    );
  }
};

const getMySessionRegistrations = async (
  req,
  res
) => {
  try {
    const registrations =
      await SessionRegistration.find({
        attendee: req.user._id,
        status: "registered"
      })
        .populate({
          path: "session",

          populate: {
            path: "expo",
            select: "title venue"
          }
        })
        .sort({
          createdAt: -1
        });

    return res.status(200).json({
      message:
        "Your session registrations fetched successfully",

      totalRegistrations: registrations.length,

      registrations
    });
  } catch (error) {
    return handleRegistrationError(
      res,
      "fetch attendee registrations",
      error
    );
  }
};

const cancelSessionRegistrationRecord = async (
  registrationFilter
) => {
  return mongoose.connection.transaction(
    async (dbSession) => {
      const existingRegistration =
        await SessionRegistration.findOne({
          ...registrationFilter,
          status: "registered"
        }).session(dbSession);

      if (!existingRegistration) {
        return null;
      }

      const currentSession =
        await Session.findById(
          existingRegistration.session
        ).session(dbSession);

      let updatedSession = null;

      if (currentSession) {
        await validateRegistrationCount(
          currentSession,
          dbSession
        );

        updatedSession =
          await Session.findOneAndUpdate(
            {
              _id: currentSession._id,

              registeredCount: {
                $gt: 0
              }
            },
            {
              $inc: {
                registeredCount: -1
              }
            },
            {
              returnDocument: "after",
              runValidators: true,
              session: dbSession
            }
          );

        if (!updatedSession) {
          throw createHttpError(
            409,
            "Unable to update the session registration count"
          );
        }
      }

      const registration =
        await SessionRegistration.findOneAndUpdate(
          {
            ...registrationFilter,
            _id: existingRegistration._id,
            status: "registered"
          },
          {
            $set: {
              status: "cancelled"
            }
          },
          {
            returnDocument: "after",
            runValidators: true,
            session: dbSession
          }
        );

      if (!registration) {
        throw createHttpError(
          409,
          "Registration could not be cancelled. Please try again."
        );
      }

      return {
        registration,
        updatedSession
      };
    },
    transactionOptions
  );
};

const cancelSessionRegistration = async (
  req,
  res
) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        message: "Invalid Registration ID"
      });
    }

    const result =
      await cancelSessionRegistrationRecord({
        _id: id,

        attendee: req.user._id
      });

    if (!result) {
      return res.status(404).json({
        message:
          "Active session registration not found"
      });
    }

    return res.status(200).json({
      message:
        "Session registration cancelled successfully",

      registration: result.registration
    });
  } catch (error) {
    return handleRegistrationError(
      res,
      "cancel attendee registration",
      error
    );
  }
};

const getAllSessionRegistrations = async (
  req,
  res
) => {
  try {
    const {
      expo,
      session,
      status
    } = req.query;

    const filter = {};

    if (
      expo !== undefined &&
      !isValidObjectId(expo)
    ) {
      return res.status(400).json({
        message: "Invalid Expo ID"
      });
    }

    if (
      session !== undefined &&
      !isValidObjectId(session)
    ) {
      return res.status(400).json({
        message: "Invalid Session ID"
      });
    }

    if (
      status !== undefined &&
      !["registered", "cancelled"].includes(
        status
      )
    ) {
      return res.status(400).json({
        message: "Invalid registration status"
      });
    }

    if (status !== undefined) {
      filter.status = status;
    }

    if (expo !== undefined) {
      const sessionFilter = {
        expo
      };

      if (session !== undefined) {
        sessionFilter._id = session;
      }

      const sessionIds = await Session.distinct(
        "_id",
        sessionFilter
      );

      filter.session = {
        $in: sessionIds
      };
    } else if (session !== undefined) {
      filter.session = session;
    }

    const registrations =
      await SessionRegistration.find(filter)
        .populate(
          "attendee",
          "name email"
        )
        .populate({
          path: "session",

          select:
            "expo title description date startTime endTime capacity registeredCount status",

          populate: {
            path: "expo",
            select:
              "title venue location startDate endDate status"
          }
        })
        .sort({
          createdAt: -1,
          _id: -1
        })
        .lean();

    const sessionIds = Array.from(
      new Set(
        registrations
          .filter(
            (registration) =>
              registration.session?._id
          )
          .map(
            (registration) =>
              String(registration.session._id)
          )
      )
    );

    const workshopSchedules =
      await Schedule.find({
        session: {
          $in: sessionIds
        },
        type: "workshop"
      })
        .select("expo session")
        .lean();

    const workshopMap = new Set(
      workshopSchedules.map(
        (schedule) =>
          `${String(schedule.session)}:${String(schedule.expo)}`
      )
    );

    const formattedRegistrations =
      registrations.map((registration) => {
        const currentSession =
          registration.session;

        if (!currentSession) {
          return {
            ...registration,
            session: null
          };
        }

        const capacity = Number(
          currentSession.capacity || 0
        );

        const registeredCount = Number(
          currentSession.registeredCount || 0
        );

        const remainingSeats = Math.max(
          0,
          capacity - registeredCount
        );

        const sessionKey = `${String(
          currentSession._id
        )}:${String(
          currentSession.expo?._id || ""
        )}`;

        const type = workshopMap.has(sessionKey)
          ? "workshop"
          : "session";

        return {
          ...registration,

          session: {
            ...currentSession,
            type,
            capacity,
            registeredCount,
            remainingSeats,
            isFull: remainingSeats === 0
          }
        };
      });

    const totalRegistrations =
      formattedRegistrations.length;

    const totalRegistered =
      formattedRegistrations.filter(
        (registration) =>
          registration.status === "registered"
      ).length;

    const totalCancelled =
      formattedRegistrations.filter(
        (registration) =>
          registration.status === "cancelled"
      ).length;

    const totalWorkshopRegistrations =
      formattedRegistrations.filter(
        (registration) =>
          registration.session?.type === "workshop"
      ).length;

    const totalSessionRegistrations =
      formattedRegistrations.filter(
        (registration) =>
          registration.session?.type === "session"
      ).length;

    return res.status(200).json({
      message:
        "All session registrations fetched successfully",

      totalRegistrations,
      totalRegistered,
      totalCancelled,
      totalSessionRegistrations,
      totalWorkshopRegistrations,

      registrations: formattedRegistrations
    });
  } catch (error) {
    return handleRegistrationError(
      res,
      "fetch all session registrations",
      error
    );
  }
};

const adminCancelSessionRegistration = async (
  req,
  res
) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        message: "Invalid Registration ID"
      });
    }

    const result =
      await cancelSessionRegistrationRecord({
        _id: id
      });

    if (!result) {
      return res.status(404).json({
        message:
          "Active session registration not found"
      });
    }

    const updatedSession =
      result.updatedSession;

    const session = updatedSession
      ? {
          _id: updatedSession._id,
          title: updatedSession.title,
          capacity: updatedSession.capacity,

          registeredCount:
            updatedSession.registeredCount,

          remainingSeats: Math.max(
            0,
            updatedSession.capacity -
              updatedSession.registeredCount
          )
        }
      : null;

    return res.status(200).json({
      message:
        "Session registration cancelled successfully by Admin",

      registration: result.registration,

      session
    });
  } catch (error) {
    return handleRegistrationError(
      res,
      "admin cancel session registration",
      error
    );
  }
};

module.exports = {
  getAvailableSessions,
  getAttendeeSessions,
  registerForSession,
  getMySessionRegistrations,
  cancelSessionRegistration,
  getAllSessionRegistrations,
  adminCancelSessionRegistration
};