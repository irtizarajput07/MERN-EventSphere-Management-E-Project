const mongoose = require("mongoose");

const Booth = require("../models/Booth");
const Expo = require("../models/Expo");
const ExhibitorProfile = require("../models/ExhibitorProfile");
const ExhibitorApplication = require("../models/ExhibitorApplication");

const {
  lockExpoForReference
} = require("../utils/expoReferenceTransaction");

const {
  isValidRequestBody,
  isNonEmptyString,
  isValidObjectId,
  parseNonNegativeNumber,
  handleResourceError
} = require("../utils/requestValidation");

const BOOTH_SIZES = [
  "small",
  "medium",
  "large"
];

const BOOTH_STATUSES = [
  "available",
  "reserved",
  "booked"
];

const createHttpError = (statusCode, message) => {
  const error = new Error(message);

  error.statusCode = statusCode;

  return error;
};

const validateFloorPosition = (body) => {
  const { floorRow, floorColumn } = body;

  if (
    floorRow === undefined &&
    floorColumn === undefined
  ) {
    return {
      valid: true,
      values: {}
    };
  }

  if (
    floorRow === null &&
    floorColumn === null
  ) {
    return {
      valid: true,
      values: {
        floorRow: null,
        floorColumn: null
      }
    };
  }

  if (
    floorRow === undefined ||
    floorColumn === undefined ||
    floorRow === null ||
    floorColumn === null
  ) {
    return {
      valid: false,
      message:
        "Floor row and floor column must be provided together"
    };
  }

  if (
    !Number.isInteger(floorRow) ||
    floorRow < 1 ||
    floorRow > 100
  ) {
    return {
      valid: false,
      message:
        "Floor row must be a whole number between 1 and 100"
    };
  }

  if (
    !Number.isInteger(floorColumn) ||
    floorColumn < 1 ||
    floorColumn > 100
  ) {
    return {
      valid: false,
      message:
        "Floor column must be a whole number between 1 and 100"
    };
  }

  return {
    valid: true,
    values: {
      floorRow,
      floorColumn
    }
  };
};

const validateBoothInput = (body, partial = false) => {
  if (!isValidRequestBody(body)) {
    throw createHttpError(
      400,
      "Invalid booth details"
    );
  }

  if (
    !partial &&
    (
      !body.expo ||
      !body.boothNumber ||
      !body.size ||
      body.price === undefined
    )
  ) {
    throw createHttpError(
      400,
      "Please fill all required fields"
    );
  }

  const boothData = {};

  if (!partial) {
    if (!isValidObjectId(body.expo)) {
      throw createHttpError(
        400,
        "Invalid Expo ID"
      );
    }

    boothData.expo = body.expo;
  }

  if (!partial || body.boothNumber !== undefined) {
    if (!isNonEmptyString(body.boothNumber)) {
      throw createHttpError(
        400,
        "Booth number must be non-empty text"
      );
    }

    boothData.boothNumber = body.boothNumber.trim();
  }

  if (!partial || body.size !== undefined) {
    if (!BOOTH_SIZES.includes(body.size)) {
      throw createHttpError(
        400,
        "Booth size must be small, medium or large"
      );
    }

    boothData.size = body.size;
  }

  if (!partial || body.price !== undefined) {
    const price = parseNonNegativeNumber(
      body.price
    );

    if (price === null) {
      throw createHttpError(
        400,
        "Price must be a valid number greater than or equal to 0"
      );
    }

    boothData.price = price;
  }

  const floorPosition = validateFloorPosition(body);

  if (!floorPosition.valid) {
    throw createHttpError(
      400,
      floorPosition.message
    );
  }

  Object.assign(
    boothData,
    floorPosition.values
  );

  if (partial && body.status !== undefined) {
    if (!BOOTH_STATUSES.includes(body.status)) {
      throw createHttpError(
        400,
        "Invalid booth status"
      );
    }

    boothData.status = body.status;
  }

  return boothData;
};

const getDuplicateBoothMessage = (error) => {
  if (
    error.keyPattern?.floorRow ||
    error.keyPattern?.floorColumn ||
    String(error.message || "").includes(
      "unique_expo_floor_position"
    )
  ) {
    return "Another booth is already placed at this floor position";
  }

  if (
    error.keyPattern?.exhibitor ||
    String(error.message || "").includes(
      "unique_active_expo_exhibitor"
    )
  ) {
    return "This exhibitor already has an active booth reservation for this expo";
  }

  return "This booth number already exists in this Expo";
};

const handleBoothError = (res, error) => {
  if (error.code === 11000) {
    return res.status(400).json({
      message: getDuplicateBoothMessage(error)
    });
  }

  return handleResourceError(
    res,
    error,
    "Booth",
    "Booth not found"
  );
};

const isValidFloorPosition = (booth) => {
  return (
    Number.isInteger(booth.floorRow) &&
    booth.floorRow >= 1 &&
    booth.floorRow <= 100 &&
    Number.isInteger(booth.floorColumn) &&
    booth.floorColumn >= 1 &&
    booth.floorColumn <= 100
  );
};

const createBooth = async (req, res) => {
  try {
    const boothData = validateBoothInput(req.body);

    const booth = await mongoose.connection.transaction(
      async (dbSession) => {
        const existingExpo = await lockExpoForReference(
          boothData.expo,
          dbSession
        );

        if (!existingExpo) {
          throw createHttpError(
            404,
            "Expo not found"
          );
        }

        if (
          boothData.floorRow != null &&
          boothData.floorColumn != null
        ) {
          const occupiedPosition = await Booth.findOne({
            expo: boothData.expo,
            floorRow: boothData.floorRow,
            floorColumn: boothData.floorColumn
          }).session(dbSession);

          if (occupiedPosition) {
            throw createHttpError(
              400,
              "Another booth is already placed at this floor position"
            );
          }
        }

        const [createdBooth] = await Booth.create(
          [boothData],
          {
            session: dbSession
          }
        );

        return createdBooth;
      },
      {
        readPreference: "primary",
        readConcern: {
          level: "snapshot"
        },
        writeConcern: {
          w: "majority"
        }
      }
    );

    return res.status(201).json({
      message: "Booth created successfully",
      booth
    });

  } catch (error) {
    return handleBoothError(res, error);
  }
};

const getAllBooths = async (req, res) => {
  try {
    const { expo } = req.query;

    const filter = {};

    if (expo !== undefined && expo !== "") {
      if (!isValidObjectId(expo)) {
        return res.status(400).json({
          message: "Invalid Expo ID"
        });
      }

      filter.expo = expo;
    }

    const booths = await Booth.find(filter)
      .populate("expo", "title venue")
      .populate("exhibitor", "name email")
      .sort({
        createdAt: -1
      });

    return res.status(200).json({
      message: "Booths fetched successfully",
      totalBooths: booths.length,
      booths
    });

  } catch (error) {
    return handleBoothError(res, error);
  }
};

const getAttendeeBoothFloorPlan = async (req, res) => {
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

    const selectedExpo = await Expo.findOne({
      _id: expo,
      status: "published"
    })
      .select(
        "title description venue location startDate endDate status"
      )
      .lean();

    if (!selectedExpo) {
      return res.status(404).json({
        message: "Published Expo not found"
      });
    }

    const booths = await Booth.find({
      expo: selectedExpo._id
    })
      .select(
        "_id boothNumber size price status exhibitor floorRow floorColumn"
      )
      .sort({
        boothNumber: 1
      })
      .lean();

    const bookedExhibitorIds = [
      ...new Set(
        booths
          .filter(
            (booth) =>
              booth.status === "booked" &&
              booth.exhibitor
          )
          .map(
            (booth) => String(booth.exhibitor)
          )
      )
    ];

    let exhibitorProfiles = [];

    if (bookedExhibitorIds.length > 0) {
      const approvedExhibitorIds =
        await ExhibitorApplication.distinct(
          "exhibitor",
          {
            expo: selectedExpo._id,
            exhibitor: {
              $in: bookedExhibitorIds
            },
            status: "approved"
          }
        );

      if (approvedExhibitorIds.length > 0) {
        exhibitorProfiles = await ExhibitorProfile.find({
          user: {
            $in: approvedExhibitorIds
          }
        })
          .select(
            "_id user companyName industry logo"
          )
          .lean();
      }
    }

    const exhibitorProfileMap = new Map(
      exhibitorProfiles.map((profile) => [
        String(profile.user),
        profile
      ])
    );

    const attendeeBooths = booths.map((booth) => {
      const isPositioned = isValidFloorPosition(
        booth
      );

      const exhibitorProfile =
        booth.status === "booked" && booth.exhibitor
          ? exhibitorProfileMap.get(
              String(booth.exhibitor)
            )
          : null;

      return {
        _id: booth._id,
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

        exhibitor: exhibitorProfile
          ? {
              _id: exhibitorProfile._id,
              companyName:
                exhibitorProfile.companyName,
              industry:
                exhibitorProfile.industry || "",
              logo:
                exhibitorProfile.logo || ""
            }
          : null
      };
    });

    const positionedBooths = attendeeBooths.filter(
      (booth) => booth.isPositioned
    );

    const unpositionedBooths = attendeeBooths.filter(
      (booth) => !booth.isPositioned
    );

    const totalAvailableBooths = attendeeBooths.filter(
      (booth) => booth.status === "available"
    ).length;

    const totalReservedBooths = attendeeBooths.filter(
      (booth) => booth.status === "reserved"
    ).length;

    const totalBookedBooths = attendeeBooths.filter(
      (booth) => booth.status === "booked"
    ).length;

    const totalRows = positionedBooths.reduce(
      (maximum, booth) =>
        Math.max(maximum, booth.floorRow),
      0
    );

    const totalColumns = positionedBooths.reduce(
      (maximum, booth) =>
        Math.max(maximum, booth.floorColumn),
      0
    );

    return res.status(200).json({
      message:
        "Attendee booth floor plan fetched successfully",

      expo: selectedExpo,

      totalBooths: attendeeBooths.length,
      totalAvailableBooths,
      totalReservedBooths,
      totalBookedBooths,

      totalPositionedBooths: positionedBooths.length,
      totalUnpositionedBooths: unpositionedBooths.length,

      floorPlan: {
        rows: totalRows,
        columns: totalColumns
      },

      booths: attendeeBooths
    });

  } catch (error) {
    return handleBoothError(res, error);
  }
};

const updateBooth = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        message: "Invalid Booth ID"
      });
    }

    const booth = await Booth.findById(id);

    if (!booth) {
      return res.status(404).json({
        message: "Booth not found"
      });
    }

    const updateData = validateBoothInput(
      req.body,
      true
    );

    if (
      updateData.floorRow != null &&
      updateData.floorColumn != null
    ) {
      const occupiedPosition = await Booth.findOne({
        _id: {
          $ne: booth._id
        },
        expo: booth.expo,
        floorRow: updateData.floorRow,
        floorColumn: updateData.floorColumn
      });

      if (occupiedPosition) {
        return res.status(400).json({
          message:
            "Another booth is already placed at this floor position"
        });
      }
    }

    const updateFilter = {
      _id: booth._id
    };

    if (updateData.status !== undefined) {
      updateFilter.status = booth.status;
      updateFilter.exhibitor = booth.exhibitor || null;
    }

    if (updateData.status === "available") {
      updateData.exhibitor = null;
    }

    if (Object.keys(updateData).length === 0) {
      return res.status(200).json({
        message: "Booth updated successfully",
        booth
      });
    }

    const updatedBooth = await Booth.findOneAndUpdate(
      updateFilter,
      {
        $set: updateData
      },
      {
        returnDocument: "after",
        runValidators: true
      }
    );

    if (!updatedBooth) {
      const existingBooth = await Booth.exists({
        _id: id
      });

      if (!existingBooth) {
        return res.status(404).json({
          message: "Booth not found"
        });
      }

      return res.status(409).json({
        message:
          "Booth changed while updating. Please refresh and try again."
      });
    }

    return res.status(200).json({
      message: "Booth updated successfully",
      booth: updatedBooth
    });

  } catch (error) {
    return handleBoothError(res, error);
  }
};

const deleteBooth = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        message: "Invalid Booth ID"
      });
    }

    const booth = await Booth.findOneAndDelete({
      _id: id,
      exhibitor: null
    });

    if (!booth) {
      const existingBooth = await Booth.exists({
        _id: id
      });

      if (!existingBooth) {
        return res.status(404).json({
          message: "Booth not found"
        });
      }

      return res.status(409).json({
        message:
          "Cannot delete a booth with an active reservation. Release the booth first."
      });
    }

    return res.status(200).json({
      message: "Booth deleted successfully"
    });

  } catch (error) {
    return handleBoothError(res, error);
  }
};

module.exports = {
  createBooth,
  getAllBooths,
  getAttendeeBoothFloorPlan,
  updateBooth,
  deleteBooth
};