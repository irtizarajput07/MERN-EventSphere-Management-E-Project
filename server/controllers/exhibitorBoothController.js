const mongoose = require("mongoose");

const Booth = require("../models/Booth");
const Expo = require("../models/Expo");
const ExhibitorApplication = require("../models/ExhibitorApplication");

const {
  transactionOptions,
  lockExhibitorProfileForReference
} = require("../utils/exhibitorProfileReferenceTransaction");

const {
  isValidRequestBody,
  isValidObjectId,
  handleResourceError
} = require("../utils/requestValidation");

const createRequestError = (
  message,
  statusCode = 400
) => {
  const error = new Error(message);

  error.statusCode = statusCode;

  return error;
};

const isDuplicateReservationError = (error) => {
  return (
    error.code === 11000 &&
    (
      error.keyPattern?.exhibitor ||
      String(error.message || "").includes(
        "unique_active_expo_exhibitor"
      )
    )
  );
};

const handleBoothError = (res, error) => {
  if (isDuplicateReservationError(error)) {
    return res.status(400).json({
      message:
        "You have already reserved a booth for this expo"
    });
  }

  return handleResourceError(
    res,
    error,
    "Booth",
    "Booth not found"
  );
};

const getAvailableBooths = async (req, res) => {
  try {
    const { expo } = req.query;

    const filter = {
      status: "available",
      exhibitor: null
    };

    if (expo !== undefined && expo !== "") {
      if (!isValidObjectId(expo)) {
        return res.status(400).json({
          message: "Invalid Expo ID"
        });
      }

      filter.expo = expo;
    }

    const booths = await Booth.find(filter)
      .populate(
        "expo",
        "title venue location startDate endDate"
      )
      .sort({
        boothNumber: 1
      });

    return res.status(200).json({
      message:
        "Available booths fetched successfully",

      totalBooths: booths.length,
      booths
    });

  } catch (error) {
    return handleBoothError(res, error);
  }
};

const getBoothFloorPlan = async (req, res) => {
  try {
    const { expo } = req.query;

    if (!expo) {
      return res.status(400).json({
        message: "Expo ID is required"
      });
    }

    if (!isValidObjectId(expo)) {
      return res.status(400).json({
        message: "Invalid Expo ID"
      });
    }

    const approvedApplication =
      await ExhibitorApplication.findOne({
        exhibitor: req.user._id,
        expo,
        status: "approved"
      })
        .select("_id")
        .lean();

    if (!approvedApplication) {
      return res.status(403).json({
        message:
          "You need an approved application for this expo to access the floor plan"
      });
    }

    const expoDetails = await Expo.findById(expo)
      .select(
        "title venue location startDate endDate"
      )
      .lean();

    if (!expoDetails) {
      return res.status(404).json({
        message: "Expo not found"
      });
    }

    const expoBooths = await Booth.find({
      expo
    })
      .select(
        "_id expo boothNumber size price status exhibitor floorRow floorColumn"
      )
      .sort({
        floorRow: 1,
        floorColumn: 1,
        boothNumber: 1
      })
      .lean();

    const currentExhibitorId = String(
      req.user._id
    );

    const hasExistingReservation = expoBooths.some(
      (booth) =>
        String(booth.exhibitor || "") ===
          currentExhibitorId &&
        ["reserved", "booked"].includes(
          booth.status
        )
    );

    const booths = expoBooths.map((booth) => {
      const isMyBooth =
        String(booth.exhibitor || "") ===
          currentExhibitorId &&
        ["reserved", "booked"].includes(
          booth.status
        );

      const isPositioned =
        Number.isInteger(booth.floorRow) &&
        Number.isInteger(booth.floorColumn) &&
        booth.floorRow >= 1 &&
        booth.floorRow <= 100 &&
        booth.floorColumn >= 1 &&
        booth.floorColumn <= 100;

      const canReserve =
        booth.status === "available" &&
        booth.exhibitor == null &&
        !hasExistingReservation;

      return {
        _id: booth._id,
        expo: booth.expo,
        boothNumber: booth.boothNumber,
        size: booth.size,
        price: booth.price,
        status: booth.status,

        floorRow: isPositioned
          ? booth.floorRow
          : null,

        floorColumn: isPositioned
          ? booth.floorColumn
          : null,

        isPositioned,
        isMyBooth,
        canReserve
      };
    });

    const availableBooths = booths.filter(
      (booth) => booth.status === "available"
    ).length;

    const reservedBooths = booths.filter(
      (booth) => booth.status === "reserved"
    ).length;

    const bookedBooths = booths.filter(
      (booth) => booth.status === "booked"
    ).length;

    const positionedBooths = booths.filter(
      (booth) => booth.isPositioned
    ).length;

    const unpositionedBooths =
      booths.length - positionedBooths;

    return res.status(200).json({
      message:
        "Booth floor plan fetched successfully",

      expo: expoDetails,

      totalBooths: booths.length,

      availableBooths,
      reservedBooths,
      bookedBooths,

      positionedBooths,
      unpositionedBooths,
      hasExistingReservation,

      booths
    });

  } catch (error) {
    return handleBoothError(res, error);
  }
};

const reserveBooth = async (req, res) => {
  try {
    if (!isValidRequestBody(req.body)) {
      return res.status(400).json({
        message: "Invalid booth reservation details"
      });
    }

    const { boothId } = req.body;

    if (!boothId) {
      return res.status(400).json({
        message: "Booth ID is required"
      });
    }

    if (!isValidObjectId(boothId)) {
      return res.status(400).json({
        message: "Invalid Booth ID"
      });
    }

    await Booth.init();

    const reservedBooth =
      await mongoose.connection.transaction(
        async (dbSession) => {
          const booth =
            await Booth.findById(boothId)
              .select("expo status exhibitor")
              .session(dbSession);

          if (!booth) {
            throw createRequestError(
              "Booth not found",
              404
            );
          }

          const exhibitorProfile =
            await lockExhibitorProfileForReference(
              req.user._id,
              dbSession
            );

          if (!exhibitorProfile) {
            throw createRequestError(
              "Please create your exhibitor profile first",
              400
            );
          }

          const approvedApplication =
            await ExhibitorApplication.findOneAndUpdate(
              {
                exhibitor: req.user._id,
                expo: booth.expo,
                status: "approved"
              },
              {
                $inc: {
                  boothReservationRevision: 1
                }
              },
              {
                session: dbSession,
                returnDocument: "after",
                timestamps: false
              }
            ).select("_id");

          if (!approvedApplication) {
            throw createRequestError(
              "You need an approved application for this expo to reserve a booth",
              403
            );
          }

          const existingExpo = await Expo.exists({
            _id: booth.expo
          }).session(dbSession);

          if (!existingExpo) {
            throw createRequestError(
              "Expo not found",
              404
            );
          }

          const existingReservation =
            await Booth.findOne({
              expo: booth.expo,
              exhibitor: req.user._id,

              status: {
                $in: ["reserved", "booked"]
              }
            })
              .select("_id")
              .session(dbSession);

          if (existingReservation) {
            throw createRequestError(
              "You have already reserved a booth for this expo",
              400
            );
          }

          const updatedBooth =
            await Booth.findOneAndUpdate(
              {
                _id: boothId,
                expo: booth.expo,
                status: "available",
                exhibitor: null
              },
              {
                $set: {
                  status: "booked",
                  exhibitor: req.user._id
                }
              },
              {
                session: dbSession,
                returnDocument: "after",
                runValidators: true
              }
            ).populate({
              path: "expo",

              select:
                "title venue location",

              options: {
                session: dbSession
              }
            });

          if (!updatedBooth) {
            throw createRequestError(
              "This booth is no longer available",
              409
            );
          }

          return updatedBooth;
        },
        transactionOptions
      );

    return res.status(200).json({
      message: "Booth reserved successfully",
      booth: reservedBooth
    });

  } catch (error) {
    if (isDuplicateReservationError(error)) {
      return res.status(400).json({
        message:
          "You have already reserved a booth for this expo"
      });
    }

    if (
      Number.isInteger(error.statusCode) &&
      error.statusCode >= 400 &&
      error.statusCode < 500
    ) {
      return res.status(error.statusCode).json({
        message: error.message
      });
    }

    if (
      error.name === "ValidationError" ||
      error.name === "CastError"
    ) {
      return res.status(400).json({
        message: "Invalid booth reservation details"
      });
    }

    console.error(
      "Booth Reservation Error:",
      error.name || "Error"
    );

    return res.status(500).json({
      message:
        "Something went wrong while processing your booth reservation"
    });
  }
};

const getMyBooths = async (req, res) => {
  try {
    const booths = await Booth.find({
      exhibitor: req.user._id,

      status: {
        $in: ["reserved", "booked"]
      }
    })
      .populate(
        "expo",
        "title venue location startDate endDate"
      )
      .sort({
        createdAt: -1
      });

    return res.status(200).json({
      message:
        "Your reserved booths fetched successfully",

      totalBooths: booths.length,
      booths
    });

  } catch (error) {
    return handleBoothError(res, error);
  }
};

module.exports = {
  getAvailableBooths,
  getBoothFloorPlan,
  reserveBooth,
  getMyBooths
};