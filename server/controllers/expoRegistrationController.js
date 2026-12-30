const mongoose = require("mongoose");

const Expo = require("../models/Expo");
const ExpoRegistration = require(
  "../models/ExpoRegistration"
);

class RegistrationError extends Error {
  constructor(statusCode, message) {
    super(message);

    this.name = "RegistrationError";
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
  if (error instanceof RegistrationError) {
    return res.status(error.statusCode).json({
      message: error.message
    });
  }

  if (error.code === 11000) {
    return res.status(400).json({
      message:
        "You are already registered for this expo"
    });
  }

  if (
    error.name === "ValidationError" ||
    error.name === "CastError"
  ) {
    return res.status(400).json({
      message: "Invalid expo registration details"
    });
  }

  console.error(
    `Expo registration error (${operation}):`,
    error.name || "Error"
  );

  return res.status(500).json({
    message:
      "Something went wrong. Please try again later."
  });
};

const validateExpoForRegistration = (expo) => {
  if (!expo) {
    throw new RegistrationError(
      404,
      "Expo not found"
    );
  }

  if (expo.status !== "published") {
    throw new RegistrationError(
      400,
      "This expo is not open for registration"
    );
  }

  if (expo.registrationDeadline != null) {
    const deadline = new Date(
      expo.registrationDeadline
    ).getTime();

    if (!Number.isFinite(deadline)) {
      throw new RegistrationError(
        409,
        "Expo registration deadline is invalid. Please contact Admin."
      );
    }

    if (Date.now() > deadline) {
      throw new RegistrationError(
        400,
        "Expo registration deadline has passed"
      );
    }
  }
};

const cancelActiveRegistration = (
  registrationFilter
) => {
  return ExpoRegistration.findOneAndUpdate(
    {
      ...registrationFilter,
      status: "registered"
    },
    {
      $set: {
        status: "cancelled"
      }
    },
    {
      returnDocument: "after",
      runValidators: true
    }
  );
};

const getPublishedExpos = async (req, res) => {
  try {
    const expos = await Expo.find({
      status: "published"
    }).sort({
      startDate: 1
    });

    return res.status(200).json({
      message:
        "Published expos fetched successfully",

      totalExpos: expos.length,

      expos
    });
  } catch (error) {
    return handleRegistrationError(
      res,
      "fetch published expos",
      error
    );
  }
};

const registerForExpo = async (req, res) => {
  try {
    const body =
      req.body === undefined
        ? {}
        : req.body;

    if (!isValidRequestBody(body)) {
      return res.status(400).json({
        message: "Invalid expo registration details"
      });
    }

    const { expoId } = body;

    if (!expoId) {
      return res.status(400).json({
        message: "Expo ID is required"
      });
    }

    if (!isValidObjectId(expoId)) {
      return res.status(400).json({
        message: "Invalid Expo ID"
      });
    }

    const attendeeId = req.user._id;

    await ExpoRegistration.init();

    const result =
      await mongoose.connection.transaction(
        async (session) => {
          const expo =
            await Expo.findOneAndUpdate(
              {
                _id: expoId
              },
              {
                $inc: {
                  registrationRevision: 1
                }
              },
              {
                session,
                returnDocument: "after",
                timestamps: false
              }
            ).select(
              "status registrationDeadline"
            );

          validateExpoForRegistration(expo);

          const existingRegistration =
            await ExpoRegistration.findOne({
              attendee: attendeeId,
              expo: expoId
            }).session(session);

          if (existingRegistration) {
            if (
              existingRegistration.status ===
              "registered"
            ) {
              throw new RegistrationError(
                400,
                "You are already registered for this expo"
              );
            }

            const restoredRegistration =
              await ExpoRegistration.findOneAndUpdate(
                {
                  _id: existingRegistration._id,
                  attendee: attendeeId,
                  expo: expoId,
                  status: "cancelled"
                },
                {
                  $set: {
                    status: "registered"
                  }
                },
                {
                  session,
                  returnDocument: "after",
                  runValidators: true
                }
              );

            if (!restoredRegistration) {
              throw new RegistrationError(
                409,
                "Registration could not be restored. Please try again."
              );
            }

            validateExpoForRegistration(expo);

            return {
              statusCode: 200,

              message:
                "Expo registration restored successfully",

              registration: restoredRegistration
            };
          }

          const [registration] =
            await ExpoRegistration.create(
              [
                {
                  attendee: attendeeId,
                  expo: expoId,
                  status: "registered"
                }
              ],
              {
                session
              }
            );

          validateExpoForRegistration(expo);

          return {
            statusCode: 201,

            message:
              "Expo registration successful",

            registration
          };
        },
        transactionOptions
      );

    return res.status(result.statusCode).json({
      message: result.message,

      registration: result.registration
    });
  } catch (error) {
    return handleRegistrationError(
      res,
      "register for expo",
      error
    );
  }
};

const getMyRegistrations = async (req, res) => {
  try {
    const registrations =
      await ExpoRegistration.find({
        attendee: req.user._id,

        status: "registered"
      })
        .populate("expo")
        .sort({
          createdAt: -1
        });

    return res.status(200).json({
      message:
        "Your expo registrations fetched successfully",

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

const cancelRegistration = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        message: "Invalid Registration ID"
      });
    }

    const registration =
      await cancelActiveRegistration({
        _id: id,

        attendee: req.user._id
      });

    if (!registration) {
      return res.status(404).json({
        message: "Active registration not found"
      });
    }

    return res.status(200).json({
      message:
        "Expo registration cancelled successfully",

      registration
    });
  } catch (error) {
    return handleRegistrationError(
      res,
      "cancel attendee registration",
      error
    );
  }
};

const getAllExpoRegistrations = async (
  req,
  res
) => {
  try {
    const { expo, status } = req.query;

    const filter = {};

    if (expo !== undefined) {
      if (!isValidObjectId(expo)) {
        return res.status(400).json({
          message: "Invalid Expo ID"
        });
      }

      filter.expo = expo;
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

    const registrations =
      await ExpoRegistration.find(filter)
        .populate(
          "attendee",
          "name email"
        )
        .populate(
          "expo",
          "title venue location startDate endDate registrationDeadline status"
        )
        .sort({
          createdAt: -1,
          _id: -1
        })
        .lean();

    const totalRegistrations =
      registrations.length;

    const totalRegistered =
      registrations.filter(
        (registration) =>
          registration.status === "registered"
      ).length;

    const totalCancelled =
      registrations.filter(
        (registration) =>
          registration.status === "cancelled"
      ).length;

    return res.status(200).json({
      message:
        "All expo registrations fetched successfully",

      totalRegistrations,
      totalRegistered,
      totalCancelled,

      registrations
    });
  } catch (error) {
    return handleRegistrationError(
      res,
      "fetch all expo registrations",
      error
    );
  }
};

const adminCancelExpoRegistration = async (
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

    const registration =
      await cancelActiveRegistration({
        _id: id
      })
        .populate(
          "attendee",
          "name email"
        )
        .populate(
          "expo",
          "title venue location startDate endDate registrationDeadline status"
        );

    if (!registration) {
      return res.status(404).json({
        message:
          "Active expo registration not found"
      });
    }

    return res.status(200).json({
      message:
        "Expo registration cancelled successfully by Admin",

      registration
    });
  } catch (error) {
    return handleRegistrationError(
      res,
      "admin cancel expo registration",
      error
    );
  }
};

module.exports = {
  getPublishedExpos,
  registerForExpo,
  getMyRegistrations,
  cancelRegistration,
  getAllExpoRegistrations,
  adminCancelExpoRegistration
};