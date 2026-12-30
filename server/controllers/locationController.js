const mongoose = require("mongoose");

const Location = require("../models/Location");
const Expo = require("../models/Expo");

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

const handleLocationError = (res, error) => {
  return handleResourceError(
    res,
    error,
    "Location",
    "Location not found"
  );
};

const escapeRegex = (value) => {
  return value.replace(
    /[.*+?^${}()|[\]\\]/g,
    "\\$&"
  );
};

const getLocationTypes = () => {
  return Location.schema.path("type").enumValues;
};

const validateLocationInput = (
  body,
  partial = false
) => {
  if (!isValidRequestBody(body)) {
    throw createHttpError(
      400,
      "Invalid location details"
    );
  }

  if (
    !partial &&
    (
      !body.expo ||
      !body.name ||
      !body.building ||
      !body.floor ||
      body.capacity === undefined
    )
  ) {
    throw createHttpError(
      400,
      "Please provide all required fields"
    );
  }

  const locationData = {};

  if (!partial) {
    if (!isValidObjectId(body.expo)) {
      throw createHttpError(
        400,
        "Invalid Expo ID"
      );
    }

    locationData.expo = body.expo;
  }

  const requiredTextFields = [
    {
      field: "name",
      message: "Location name must be non-empty text"
    },
    {
      field: "building",
      message: "Building must be non-empty text"
    },
    {
      field: "floor",
      message: "Floor must be non-empty text"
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

      locationData[item.field] =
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
        "Location description must be text or null"
      );
    }

    locationData.description =
      body.description === null
        ? null
        : body.description.trim();
  }

  if (
    !partial ||
    body.capacity !== undefined
  ) {
    const capacity =
      parseNonNegativeNumber(body.capacity);

    if (
      capacity === null ||
      capacity < 1
    ) {
      throw createHttpError(
        400,
        "Capacity must be a valid number greater than or equal to 1"
      );
    }

    locationData.capacity = capacity;
  }

  if (body.type !== undefined) {
    if (
      typeof body.type !== "string" ||
      !getLocationTypes().includes(body.type)
    ) {
      throw createHttpError(
        400,
        "Invalid location type"
      );
    }

    locationData.type = body.type;
  }

  return locationData;
};

const buildLocationFilter = (query) => {
  const {
    expo,
    search,
    type
  } = query;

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

  if (
    type !== undefined &&
    type !== "" &&
    type !== "all"
  ) {
    if (
      typeof type !== "string" ||
      !getLocationTypes().includes(type)
    ) {
      throw createHttpError(
        400,
        "Invalid location type"
      );
    }

    filter.type = type;
  }

  if (search !== undefined) {
    if (typeof search !== "string") {
      throw createHttpError(
        400,
        "Invalid search value"
      );
    }

    const searchValue = search.trim();

    if (searchValue.length > 200) {
      throw createHttpError(
        400,
        "Search must not exceed 200 characters"
      );
    }

    if (searchValue) {
      const safeSearch =
        escapeRegex(searchValue);

      filter.$or = [
        {
          name: {
            $regex: safeSearch,
            $options: "i"
          }
        },
        {
          description: {
            $regex: safeSearch,
            $options: "i"
          }
        },
        {
          building: {
            $regex: safeSearch,
            $options: "i"
          }
        },
        {
          floor: {
            $regex: safeSearch,
            $options: "i"
          }
        }
      ];
    }
  }

  return filter;
};

const createLocation = async (req, res) => {
  try {
    const locationData =
      validateLocationInput(req.body);

    const location =
      await mongoose.connection.transaction(
        async (dbSession) => {
          const expoExists =
            await lockExpoForReference(
              locationData.expo,
              dbSession
            );

          if (!expoExists) {
            throw createHttpError(
              404,
              "Expo not found"
            );
          }

          const [createdLocation] =
            await Location.create(
              [
                locationData
              ],
              {
                session: dbSession
              }
            );

          return createdLocation;
        },
        transactionOptions
      );

    return res.status(201).json({
      message: "Location created successfully",
      location
    });
  } catch (error) {
    return handleLocationError(res, error);
  }
};

const getAllLocations = async (req, res) => {
  try {
    const filter =
      buildLocationFilter(req.query);

    const locations = await Location.find(filter)
      .populate("expo", "title venue")
      .sort({
        createdAt: -1
      });

    return res.status(200).json({
      message: "Locations fetched successfully",
      totalLocations: locations.length,
      locations
    });
  } catch (error) {
    return handleLocationError(res, error);
  }
};

const getAttendeeLocations = async (req, res) => {
  try {
    const filter =
      buildLocationFilter(req.query);

    const expoFilter = {
      status: "published"
    };

    if (filter.expo) {
      expoFilter._id = filter.expo;
    }

    const publishedExpos =
      await Expo.find(expoFilter)
        .select(
          "_id title venue location startDate endDate status"
        )
        .lean();

    if (
      filter.expo &&
      publishedExpos.length === 0
    ) {
      throw createHttpError(
        404,
        "Published Expo not found"
      );
    }

    const publishedExpoIds =
      publishedExpos.map(
        (expo) => expo._id
      );

    const locations = await Location.find({
      ...filter,
      expo: {
        $in: publishedExpoIds
      }
    })
      .populate({
        path: "expo",
        match: {
          status: "published"
        },
        select:
          "title venue location startDate endDate status"
      })
      .sort({
        building: 1,
        floor: 1,
        name: 1
      })
      .lean();

    const attendeeLocations =
      locations.filter(
        (location) => location.expo
      );

    const locationTypes = [
      ...new Set(
        attendeeLocations.map(
          (location) =>
            location.type || "other"
        )
      )
    ].sort();

    const buildings = [
      ...new Set(
        attendeeLocations
          .map(
            (location) => location.building
          )
          .filter(Boolean)
      )
    ].sort();

    const floors = [
      ...new Set(
        attendeeLocations
          .map(
            (location) => location.floor
          )
          .filter(Boolean)
      )
    ].sort();

    return res.status(200).json({
      message: "Attendee locations fetched successfully",
      totalLocations: attendeeLocations.length,
      totalExpos: publishedExpos.length,
      totalBuildings: buildings.length,
      totalFloors: floors.length,
      locationTypes,
      buildings,
      floors,
      locations: attendeeLocations
    });
  } catch (error) {
    return handleLocationError(res, error);
  }
};

const updateLocation = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      throw createHttpError(
        400,
        "Invalid Location ID"
      );
    }

    const locationData =
      validateLocationInput(
        req.body,
        true
      );

    const location =
      await Location.findById(id);

    if (!location) {
      throw createHttpError(
        404,
        "Location not found"
      );
    }

    for (
      const [field, value] of
      Object.entries(locationData)
    ) {
      location[field] = value;
    }

    await location.save();

    return res.status(200).json({
      message: "Location updated successfully",
      location
    });
  } catch (error) {
    return handleLocationError(res, error);
  }
};

const deleteLocation = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      throw createHttpError(
        400,
        "Invalid Location ID"
      );
    }

    const location =
      await Location.findByIdAndDelete(id);

    if (!location) {
      throw createHttpError(
        404,
        "Location not found"
      );
    }

    return res.status(200).json({
      message: "Location deleted successfully"
    });
  } catch (error) {
    return handleLocationError(res, error);
  }
};

module.exports = {
  createLocation,
  getAllLocations,
  getAttendeeLocations,
  updateLocation,
  deleteLocation
};