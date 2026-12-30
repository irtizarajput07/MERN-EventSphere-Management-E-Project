const mongoose = require("mongoose");

const Expo = require("../models/Expo");
const Session = require("../models/Session");
const Schedule = require("../models/Schedule");

const {
  isValidRequestBody,
  isNonEmptyString,
  isValidObjectId,
  handleResourceError
} = require("../utils/requestValidation");

const {
  parseEventDate
} = require("../utils/eventValidation");

const EXPO_STATUSES = [
  "draft",
  "published",
  "cancelled",
  "completed"
];

const EXPO_DEPENDENT_COLLECTIONS = [
  "booths",
  "exhibitorapplications",
  "exporegistrations",
  "sessions",
  "speakers",
  "schedules",
  "locations",
  "feedbacks",
  "bookmarks",
  "reminders",
  "sessionbookmarks",
  "sessionreminders",
  "products",
  "staffs"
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

const createRequestError = (
  message,
  statusCode = 400,
  dependencies = null
) => {
  const error = new Error(message);

  error.statusCode = statusCode;

  if (dependencies) {
    error.dependencies = dependencies;
  }

  return error;
};

const handleExpoError = (res, error) => {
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
    "Expo",
    "Expo not found"
  );
};

const validateExpoInput = (
  body,
  partial = false
) => {
  if (!isValidRequestBody(body)) {
    throw createRequestError(
      "Invalid expo details"
    );
  }

  if (
    !partial &&
    (
      !body.title ||
      !body.description ||
      !body.venue ||
      !body.location ||
      !body.startDate ||
      !body.endDate
    )
  ) {
    throw createRequestError(
      "Please fill all required fields"
    );
  }

  const expoData = {};

  const requiredTextFields = [
    {
      field: "title",
      message: "Expo title must be non-empty text"
    },
    {
      field: "description",
      message: "Expo description must be non-empty text"
    },
    {
      field: "venue",
      message: "Expo venue must be non-empty text"
    },
    {
      field: "location",
      message: "Expo location must be non-empty text"
    }
  ];

  for (const item of requiredTextFields) {
    if (
      !partial ||
      body[item.field] !== undefined
    ) {
      if (!isNonEmptyString(body[item.field])) {
        throw createRequestError(
          item.message
        );
      }

      expoData[item.field] =
        body[item.field].trim();
    }
  }

  if (
    !partial ||
    body.startDate !== undefined
  ) {
    const startDate = parseEventDate(
      body.startDate
    );

    if (!startDate) {
      throw createRequestError(
        "Invalid start date"
      );
    }

    expoData.startDate = startDate;
  }

  if (
    !partial ||
    body.endDate !== undefined
  ) {
    const endDate = parseEventDate(
      body.endDate
    );

    if (!endDate) {
      throw createRequestError(
        "Invalid end date"
      );
    }

    expoData.endDate = endDate;
  }

  if (body.registrationDeadline !== undefined) {
    if (
      body.registrationDeadline === null ||
      (
        typeof body.registrationDeadline === "string" &&
        !body.registrationDeadline.trim()
      )
    ) {
      expoData.registrationDeadline = null;
    } else {
      const registrationDeadline =
        parseEventDate(
          body.registrationDeadline
        );

      if (!registrationDeadline) {
        throw createRequestError(
          "Invalid registration deadline"
        );
      }

      expoData.registrationDeadline =
        registrationDeadline;
    }
  }

  if (
    partial &&
    body.status !== undefined
  ) {
    if (!EXPO_STATUSES.includes(body.status)) {
      throw createRequestError(
        "Invalid expo status"
      );
    }

    expoData.status = body.status;
  }

  return expoData;
};

const validateExpoDateRange = (
  startDate,
  endDate
) => {
  if (
    !(startDate instanceof Date) ||
    !Number.isFinite(startDate.getTime())
  ) {
    throw createRequestError(
      "Invalid start date"
    );
  }

  if (
    !(endDate instanceof Date) ||
    !Number.isFinite(endDate.getTime())
  ) {
    throw createRequestError(
      "Invalid end date"
    );
  }

  if (endDate < startDate) {
    throw createRequestError(
      "End date cannot be before start date"
    );
  }
};

const validateLinkedDateRanges = async (
  expoId,
  startDate,
  endDate,
  dbSession
) => {
  const filter = {
    expo: expoId,

    $or: [
      {
        date: {
          $lt: startDate
        }
      },
      {
        date: {
          $gt: endDate
        }
      }
    ]
  };

  const sessions =
    await Session.countDocuments(
      filter
    ).session(dbSession);

  const schedules =
    await Schedule.countDocuments(
      filter
    ).session(dbSession);

  if (sessions > 0 || schedules > 0) {
    throw createRequestError(
      "Expo dates cannot exclude linked session or schedule dates.",
      409,
      {
        sessions,
        schedules
      }
    );
  }
};

const getExpoDependencies = async (
  expoId,
  session
) => {
  const dependencies = {};

  const filter = {
    expo: {
      $in: [
        expoId,
        String(expoId)
      ]
    }
  };

  for (
    const collectionName of
    EXPO_DEPENDENT_COLLECTIONS
  ) {
    const count = await Expo.db.db
      .collection(collectionName)
      .countDocuments(
        filter,
        {
          session
        }
      );

    if (count > 0) {
      dependencies[collectionName] = count;
    }
  }

  return dependencies;
};

const createExpo = async (req, res) => {
  try {
    const expoData = validateExpoInput(
      req.body
    );

    validateExpoDateRange(
      expoData.startDate,
      expoData.endDate
    );

    const expo = await Expo.create({
      ...expoData,
      createdBy: req.user._id
    });

    return res.status(201).json({
      message: "Expo created successfully",
      expo
    });

  } catch (error) {
    return handleExpoError(res, error);
  }
};

const getAllExpos = async (req, res) => {
  try {
    const expos = await Expo.find()
      .populate("createdBy", "name email")
      .sort({
        createdAt: -1
      });

    return res.status(200).json({
      message: "Expos fetched successfully",
      totalExpos: expos.length,
      expos
    });

  } catch (error) {
    return handleExpoError(res, error);
  }
};

const getPublishedExpos = async (
  req,
  res
) => {
  try {
    const expos = await Expo.find({
      status: "published"
    }).sort({
      startDate: 1
    });

    return res.status(200).json({
      message: "Published expos fetched successfully",
      totalExpos: expos.length,
      expos
    });

  } catch (error) {
    return handleExpoError(res, error);
  }
};

const updateExpo = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        message: "Invalid Expo ID"
      });
    }

    const expoData = validateExpoInput(
      req.body,
      true
    );

    const expo = await Expo.db.transaction(
      async (dbSession) => {
        const existingExpo =
          await Expo.findById(id)
            .session(dbSession);

        if (!existingExpo) {
          throw createRequestError(
            "Expo not found",
            404
          );
        }

        const targetStartDate =
          expoData.startDate !== undefined
            ? expoData.startDate
            : existingExpo.startDate;

        const targetEndDate =
          expoData.endDate !== undefined
            ? expoData.endDate
            : existingExpo.endDate;

        validateExpoDateRange(
          targetStartDate,
          targetEndDate
        );

        const startDateChanged =
          expoData.startDate !== undefined &&
          expoData.startDate.getTime() !==
            existingExpo.startDate?.getTime();

        const endDateChanged =
          expoData.endDate !== undefined &&
          expoData.endDate.getTime() !==
            existingExpo.endDate?.getTime();

        if (
          startDateChanged ||
          endDateChanged
        ) {
          await validateLinkedDateRanges(
            existingExpo._id,
            targetStartDate,
            targetEndDate,
            dbSession
          );
        }

        for (
          const [field, value] of
          Object.entries(expoData)
        ) {
          existingExpo[field] = value;
        }

        await existingExpo.save({
          session: dbSession
        });

        return existingExpo;
      },
      transactionOptions
    );

    return res.status(200).json({
      message: "Expo updated successfully",
      expo
    });

  } catch (error) {
    return handleExpoError(res, error);
  }
};

const deleteExpo = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        message: "Invalid Expo ID"
      });
    }

    const expoId =
      new mongoose.Types.ObjectId(id);

    await Expo.db.transaction(
      async (session) => {
        const expo = await Expo.findOneAndUpdate(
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
        ).select("_id");

        if (!expo) {
          throw createRequestError(
            "Expo not found",
            404
          );
        }

        const dependencies =
          await getExpoDependencies(
            expo._id,
            session
          );

        if (
          Object.keys(dependencies).length > 0
        ) {
          throw createRequestError(
            "Cannot delete an Expo with linked records. Remove the related records first.",
            409,
            dependencies
          );
        }

        const result = await Expo.deleteOne(
          {
            _id: expo._id
          },
          {
            session
          }
        );

        if (result.deletedCount !== 1) {
          throw createRequestError(
            "Expo could not be deleted. Please try again.",
            409
          );
        }
      },
      transactionOptions
    );

    return res.status(200).json({
      message: "Expo deleted successfully"
    });

  } catch (error) {
    if (
      (
        Number.isInteger(error.statusCode) &&
        error.statusCode >= 400 &&
        error.statusCode < 500
      ) ||
      [
        "ValidationError",
        "CastError",
        "DocumentNotFoundError"
      ].includes(error.name) ||
      error.code === 11000
    ) {
      return handleExpoError(res, error);
    }

    console.error(
      "Expo Deletion Error:",
      error.name || "Error"
    );

    return res.status(500).json({
      message:
        "Something went wrong while processing the Expo deletion"
    });
  }
};

module.exports = {
  createExpo,
  getAllExpos,
  getPublishedExpos,
  updateExpo,
  deleteExpo
};