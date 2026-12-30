const mongoose = require("mongoose");

const User = require("../models/User");
const ExhibitorProfile = require("../models/ExhibitorProfile");
const ExhibitorApplication = require("../models/ExhibitorApplication");
const Expo = require("../models/Expo");
const Booth = require("../models/Booth");
const Product = require("../models/Product");
const Staff = require("../models/Staff");

const {
  transactionOptions,
  createHttpError,
  lockExhibitorProfileForReference
} = require("../utils/exhibitorProfileReferenceTransaction");

const {
  isValidRequestBody,
  isNonEmptyString,
  isValidObjectId,
  isValidPhone,
  handleResourceError
} = require("../utils/requestValidation");

const isValidWebsite = (value) => {
  if (value === null) {
    return true;
  }

  if (typeof value !== "string") {
    return false;
  }

  const website = value.trim();

  if (!website) {
    return true;
  }

  if (/[\s\\\u0000-\u001f\u007f]/.test(website)) {
    return false;
  }

  const hasProtocol = /^https?:\/\//i.test(website);

  if (
    !hasProtocol &&
    (
      website.startsWith("/") ||
      website.includes("://")
    )
  ) {
    return false;
  }

  if (
    hasProtocol &&
    !/^https?:\/\/[^/]/i.test(website)
  ) {
    return false;
  }

  try {
    const url = new URL(
      hasProtocol
        ? website
        : `https://${website}`
    );

    if (
      !["http:", "https:"].includes(url.protocol) ||
      !url.hostname ||
      url.username ||
      url.password
    ) {
      return false;
    }

    return (
      hasProtocol ||
      url.hostname.includes(".") ||
      url.hostname === "localhost" ||
      url.hostname.startsWith("[")
    );
  } catch (error) {
    return false;
  }
};

const validateProfileInput = (body, partial = false) => {
  if (!isValidRequestBody(body)) {
    throw createHttpError(
      400,
      "Invalid exhibitor profile details"
    );
  }

  if (
    !partial &&
    (
      !body.companyName ||
      !body.industry ||
      !body.description ||
      !body.phone ||
      !body.address
    )
  ) {
    throw createHttpError(
      400,
      "Please fill all required fields"
    );
  }

  const profileData = {};

  const requiredTextFields = [
    {
      field: "companyName",
      message: "Company name must be non-empty text"
    },
    {
      field: "industry",
      message: "Industry must be non-empty text"
    },
    {
      field: "description",
      message: "Company description must be non-empty text"
    },
    {
      field: "address",
      message: "Address must be non-empty text"
    }
  ];

  for (const item of requiredTextFields) {
    if (!partial || body[item.field] !== undefined) {
      if (!isNonEmptyString(body[item.field])) {
        throw createHttpError(
          400,
          item.message
        );
      }

      profileData[item.field] =
        body[item.field].trim();
    }
  }

  if (!partial || body.phone !== undefined) {
    if (!isValidPhone(body.phone)) {
      throw createHttpError(
        400,
        "Please enter a valid phone number"
      );
    }

    profileData.phone = body.phone.trim();
  }

  if (body.website !== undefined) {
    if (!isValidWebsite(body.website)) {
      throw createHttpError(
        400,
        "Please enter a valid website URL"
      );
    }

    profileData.website =
      body.website === null
        ? null
        : body.website.trim();
  }

  if (body.logo !== undefined) {
    if (
      typeof body.logo !== "string" &&
      body.logo !== null
    ) {
      throw createHttpError(
        400,
        "Company logo must be text or null"
      );
    }

    profileData.logo = body.logo;
  }

  return profileData;
};

const handleProfileError = (res, error) => {
  if (error.code === 11000) {
    return res.status(400).json({
      message: "Exhibitor profile already exists"
    });
  }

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
    "Exhibitor profile",
    "Exhibitor profile not found"
  );
};

const createProfile = async (req, res) => {
  try {
    const profileData = validateProfileInput(req.body);

    const existingProfile =
      await ExhibitorProfile.findOne({
        user: req.user._id
      });

    if (existingProfile) {
      return res.status(400).json({
        message: "Exhibitor profile already exists"
      });
    }

    const profile = await ExhibitorProfile.create({
      user: req.user._id,
      ...profileData
    });

    return res.status(201).json({
      message: "Exhibitor profile created successfully",
      profile
    });

  } catch (error) {
    return handleProfileError(res, error);
  }
};

const getMyProfile = async (req, res) => {
  try {
    const profile =
      await ExhibitorProfile.findOne({
        user: req.user._id
      }).populate("user", "name email");

    if (!profile) {
      return res.status(404).json({
        message: "Exhibitor profile not found"
      });
    }

    return res.status(200).json({
      message: "Exhibitor profile fetched successfully",
      profile
    });

  } catch (error) {
    return handleProfileError(res, error);
  }
};

const updateProfile = async (req, res) => {
  try {
    const profile =
      await ExhibitorProfile.findOne({
        user: req.user._id
      });

    if (!profile) {
      return res.status(404).json({
        message: "Exhibitor profile not found"
      });
    }

    const profileData = validateProfileInput(
      req.body,
      true
    );

    for (const [field, value] of Object.entries(profileData)) {
      profile[field] = value;
    }

    await profile.save();

    return res.status(200).json({
      message: "Exhibitor profile updated successfully",
      profile
    });

  } catch (error) {
    return handleProfileError(res, error);
  }
};

const deleteProfile = async (req, res) => {
  try {
    await mongoose.connection.transaction(
      async (dbSession) => {
        const profile =
          await lockExhibitorProfileForReference(
            req.user._id,
            dbSession
          );

        if (!profile) {
          throw createHttpError(
            404,
            "Exhibitor profile not found"
          );
        }

        const applications =
          await ExhibitorApplication.countDocuments({
            exhibitor: req.user._id
          }).session(dbSession);

        const booths = await Booth.countDocuments({
          exhibitor: req.user._id,
          status: {
            $in: ["reserved", "booked"]
          }
        }).session(dbSession);

        const products = await Product.countDocuments({
          exhibitor: req.user._id
        }).session(dbSession);

        const staff = await Staff.countDocuments({
          exhibitor: req.user._id
        }).session(dbSession);

        const dependencies = {
          applications,
          booths,
          products,
          staff
        };

        const totalDependencies = Object.values(
          dependencies
        ).reduce(
          (total, count) => total + count,
          0
        );

        if (totalDependencies > 0) {
          throw createHttpError(
            409,
            "Cannot delete an exhibitor profile with linked records. Remove the related records first.",
            dependencies
          );
        }

        const result =
          await ExhibitorProfile.deleteOne(
            {
              _id: profile._id,
              user: req.user._id
            },
            {
              session: dbSession
            }
          );

        if (result.deletedCount !== 1) {
          throw createHttpError(
            404,
            "Exhibitor profile not found"
          );
        }
      },
      transactionOptions
    );

    return res.status(200).json({
      message: "Exhibitor profile deleted successfully"
    });

  } catch (error) {
    return handleProfileError(res, error);
  }
};

const escapeRegex = (value) => {
  return value.replace(
    /[.*+?^${}()|[\]\\]/g,
    "\\$&"
  );
};

const searchExhibitors = async (req, res) => {
  try {
    const {
      search = "",
      industry = ""
    } = req.query;

    if (
      typeof search !== "string" ||
      typeof industry !== "string"
    ) {
      return res.status(400).json({
        message: "Invalid search parameters"
      });
    }

    const searchValue = search.trim();
    const industryValue = industry.trim();

    if (
      searchValue.length > 100 ||
      industryValue.length > 100
    ) {
      return res.status(400).json({
        message:
          "Search and industry must not exceed 100 characters"
      });
    }

    const approvedApplications =
      await ExhibitorApplication.distinct(
        "exhibitor",
        {
          status: "approved"
        }
      );

    const filter = {
      user: {
        $in: approvedApplications
      }
    };

    if (searchValue) {
      filter.companyName = {
        $regex: escapeRegex(searchValue),
        $options: "i"
      };
    }

    if (industryValue) {
      filter.industry = {
        $regex: escapeRegex(industryValue),
        $options: "i"
      };
    }

    const exhibitors =
      await ExhibitorProfile.find(filter)
        .select(
          "companyName industry description website logo"
        )
        .sort({
          companyName: 1
        });

    return res.status(200).json({
      message: "Exhibitors fetched successfully",
      totalExhibitors: exhibitors.length,
      exhibitors
    });

  } catch (error) {
    return handleProfileError(res, error);
  }
};

const getAllExhibitors = async (req, res) => {
  try {
    const users = await User.find({
      role: "exhibitor"
    })
      .select("name email createdAt")
      .sort({
        createdAt: -1
      })
      .lean();

    const profiles =
      await ExhibitorProfile.find({
        user: {
          $in: users.map((user) => user._id)
        }
      }).lean();

    const profileMap = new Map(
      profiles.map((profile) => [
        profile.user.toString(),
        profile
      ])
    );

    const exhibitors = users.map((user) => ({
      ...user,
      profile:
        profileMap.get(user._id.toString()) || null
    }));

    return res.status(200).json({
      message: "All exhibitors fetched successfully",
      totalExhibitors: exhibitors.length,
      exhibitors
    });

  } catch (error) {
    return handleProfileError(res, error);
  }
};

const formatFloorPosition = (booth) => {
  const validPosition =
    Number.isInteger(booth.floorRow) &&
    Number.isInteger(booth.floorColumn) &&
    booth.floorRow >= 1 &&
    booth.floorRow <= 100 &&
    booth.floorColumn >= 1 &&
    booth.floorColumn <= 100;

  return {
    floorRow: validPosition
      ? booth.floorRow
      : null,

    floorColumn: validPosition
      ? booth.floorColumn
      : null,

    isPositioned: validPosition
  };
};

const buildAttendeeDirectory = async ({
  search = "",
  industry = "",
  expoId = "",
  profileId = null,
  page = 1,
  limit = 24,
  includeProducts = false
}) => {
  const expoFilter = {
    status: "published"
  };

  if (expoId) {
    expoFilter._id = expoId;
  }

  const publishedExpos = await Expo.find(expoFilter)
    .select(
      "title venue location startDate endDate"
    )
    .sort({
      startDate: 1,
      title: 1
    })
    .lean();

  if (publishedExpos.length === 0) {
    return {
      expoNotFound: Boolean(expoId),
      totalExhibitors: 0,
      exhibitors: []
    };
  }

  const publishedExpoIds = publishedExpos.map(
    (expo) => expo._id
  );

  const publishedExpoMap = new Map(
    publishedExpos.map((expo) => [
      String(expo._id),
      expo
    ])
  );

  const approvedApplications =
    await ExhibitorApplication.find({
      status: "approved",
      expo: {
        $in: publishedExpoIds
      }
    })
      .select("exhibitor expo")
      .lean();

  const approvedExhibitorIds = [
    ...new Set(
      approvedApplications
        .filter(
          (application) => application.exhibitor
        )
        .map(
          (application) =>
            String(application.exhibitor)
        )
    )
  ];

  if (approvedExhibitorIds.length === 0) {
    return {
      expoNotFound: false,
      totalExhibitors: 0,
      exhibitors: []
    };
  }

  const existingExhibitorIds = await User.distinct(
    "_id",
    {
      _id: {
        $in: approvedExhibitorIds
      },
      role: "exhibitor"
    }
  );

  const profileFilter = {
    user: {
      $in: existingExhibitorIds
    }
  };

  if (search) {
    const safeSearch = escapeRegex(search);

    profileFilter.$or = [
      {
        companyName: {
          $regex: safeSearch,
          $options: "i"
        }
      },
      {
        industry: {
          $regex: safeSearch,
          $options: "i"
        }
      }
    ];
  }

  if (industry) {
    profileFilter.industry = {
      $regex: escapeRegex(industry),
      $options: "i"
    };
  }

  if (profileId) {
    profileFilter._id = profileId;
  }

  const skip = (page - 1) * limit;

  const [totalExhibitors, profiles] =
    await Promise.all([
      ExhibitorProfile.countDocuments(profileFilter),

      ExhibitorProfile.find(profileFilter)
        .select(
          "user companyName industry description website logo"
        )
        .sort({
          companyName: 1,
          _id: 1
        })
        .skip(skip)
        .limit(limit)
        .lean()
    ]);

  if (profiles.length === 0) {
    return {
      expoNotFound: false,
      totalExhibitors,
      exhibitors: []
    };
  }

  const profileUserIds = profiles.map(
    (profile) => profile.user
  );

  const boothsPromise = Booth.find({
    exhibitor: {
      $in: profileUserIds
    },

    expo: {
      $in: publishedExpoIds
    },

    status: {
      $in: ["reserved", "booked"]
    }
  })
    .select(
      "expo exhibitor boothNumber size status floorRow floorColumn"
    )
    .sort({
      boothNumber: 1
    })
    .lean();

  const productsPromise = includeProducts
    ? Product.find({
        exhibitor: {
          $in: profileUserIds
        },
        status: "active"
      })
        .select(
          "exhibitor name description category price image status"
        )
        .sort({
          name: 1,
          _id: 1
        })
        .lean()
    : Promise.resolve([]);

  const [booths, products] = await Promise.all([
    boothsPromise,
    productsPromise
  ]);

  const applicationsByExhibitor = new Map();

  for (const application of approvedApplications) {
    if (
      !application.exhibitor ||
      !application.expo
    ) {
      continue;
    }

    const exhibitorId = String(
      application.exhibitor
    );

    const applicationExpoId = String(
      application.expo
    );

    if (!applicationsByExhibitor.has(exhibitorId)) {
      applicationsByExhibitor.set(
        exhibitorId,
        new Set()
      );
    }

    applicationsByExhibitor
      .get(exhibitorId)
      .add(applicationExpoId);
  }

  const boothsByExhibitorExpo = new Map();

  for (const booth of booths) {
    if (!booth.exhibitor || !booth.expo) {
      continue;
    }

    const key = `${booth.exhibitor}:${booth.expo}`;

    if (!boothsByExhibitorExpo.has(key)) {
      boothsByExhibitorExpo.set(key, []);
    }

    boothsByExhibitorExpo.get(key).push({
      _id: booth._id,
      boothNumber: booth.boothNumber,
      size: booth.size,
      status: booth.status,
      ...formatFloorPosition(booth)
    });
  }

  const productsByExhibitor = new Map();

  for (const product of products) {
    if (!product.exhibitor) {
      continue;
    }

    const exhibitorId = String(
      product.exhibitor
    );

    if (!productsByExhibitor.has(exhibitorId)) {
      productsByExhibitor.set(
        exhibitorId,
        []
      );
    }

    productsByExhibitor
      .get(exhibitorId)
      .push({
        _id: product._id,
        name: product.name,
        description: product.description,
        category: product.category,
        price: product.price,
        image: product.image || "",
        status: product.status
      });
  }

  const exhibitors = profiles.map((profile) => {
    const exhibitorId = String(profile.user);

    const approvedExpoSet =
      applicationsByExhibitor.get(exhibitorId) ||
      new Set();

    const exhibitorExpos = Array.from(approvedExpoSet)
      .map((approvedExpoId) => {
        const expo =
          publishedExpoMap.get(approvedExpoId);

        if (!expo) {
          return null;
        }

        const boothKey =
          `${exhibitorId}:${approvedExpoId}`;

        const assignedBooths =
          boothsByExhibitorExpo.get(boothKey) || [];

        return {
          _id: expo._id,
          title: expo.title,
          venue: expo.venue,
          location: expo.location,
          startDate: expo.startDate,
          endDate: expo.endDate,
          booths: assignedBooths
        };
      })
      .filter(Boolean)
      .sort(
        (first, second) =>
          new Date(first.startDate).getTime() -
          new Date(second.startDate).getTime()
      );

    const result = {
      _id: profile._id,
      companyName: profile.companyName,
      industry: profile.industry,
      description: profile.description,
      website: profile.website || "",
      logo: profile.logo || "",

      totalExpos: exhibitorExpos.length,

      totalBooths: exhibitorExpos.reduce(
        (total, expo) =>
          total + expo.booths.length,
        0
      ),

      expos: exhibitorExpos
    };

    if (includeProducts) {
      const activeProducts =
        productsByExhibitor.get(exhibitorId) || [];

      result.totalProducts = activeProducts.length;

      result.products = activeProducts;
    }

    return result;
  });

  return {
    expoNotFound: false,
    totalExhibitors,
    exhibitors
  };
};

const getAttendeeExhibitorDirectory = async (req, res) => {
  try {
    const {
      search = "",
      industry = "",
      expo = "",
      page = "1",
      limit = "24"
    } = req.query;

    if (
      typeof search !== "string" ||
      typeof industry !== "string" ||
      typeof expo !== "string" ||
      typeof page !== "string" ||
      typeof limit !== "string"
    ) {
      return res.status(400).json({
        message: "Invalid directory query parameters"
      });
    }

    const searchValue = search.trim();
    const industryValue = industry.trim();
    const expoId = expo.trim();

    if (
      searchValue.length > 100 ||
      industryValue.length > 100
    ) {
      return res.status(400).json({
        message:
          "Search and industry must not exceed 100 characters"
      });
    }

    if (expoId && !isValidObjectId(expoId)) {
      return res.status(400).json({
        message: "Invalid Expo ID"
      });
    }

    const pageNumber = Number(page);
    const limitNumber = Number(limit);

    if (
      !/^\d+$/.test(page) ||
      !/^\d+$/.test(limit) ||
      !Number.isSafeInteger(pageNumber) ||
      !Number.isSafeInteger(limitNumber) ||
      pageNumber < 1 ||
      pageNumber > 100000 ||
      limitNumber < 1 ||
      limitNumber > 100
    ) {
      return res.status(400).json({
        message: "Invalid pagination parameters"
      });
    }

    const result = await buildAttendeeDirectory({
      search: searchValue,
      industry: industryValue,
      expoId,
      page: pageNumber,
      limit: limitNumber
    });

    if (result.expoNotFound) {
      return res.status(404).json({
        message: "Published Expo not found"
      });
    }

    return res.status(200).json({
      message:
        "Exhibitor directory fetched successfully",

      totalExhibitors:
        result.totalExhibitors,

      page: pageNumber,
      limit: limitNumber,

      totalPages: Math.ceil(
        result.totalExhibitors / limitNumber
      ),

      exhibitors: result.exhibitors
    });

  } catch (error) {
    console.error(
      "Attendee exhibitor directory error:",
      error.name || "Error"
    );

    return res.status(500).json({
      message: "Unable to fetch exhibitor directory"
    });
  }
};

const getAttendeeExhibitorDetails = async (req, res) => {
  try {
    const { id } = req.params;
    const { expo = "" } = req.query;

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        message: "Invalid Exhibitor Profile ID"
      });
    }

    if (typeof expo !== "string") {
      return res.status(400).json({
        message: "Invalid Expo ID"
      });
    }

    const expoId = expo.trim();

    if (expoId && !isValidObjectId(expoId)) {
      return res.status(400).json({
        message: "Invalid Expo ID"
      });
    }

    const result = await buildAttendeeDirectory({
      expoId,
      profileId: id,
      page: 1,
      limit: 1,
      includeProducts: true
    });

    if (result.expoNotFound) {
      return res.status(404).json({
        message: "Published Expo not found"
      });
    }

    if (result.exhibitors.length === 0) {
      return res.status(404).json({
        message:
          "Exhibitor not found in the directory"
      });
    }

    return res.status(200).json({
      message:
        "Exhibitor details fetched successfully",

      exhibitor: result.exhibitors[0]
    });

  } catch (error) {
    console.error(
      "Attendee exhibitor details error:",
      error.name || "Error"
    );

    return res.status(500).json({
      message: "Unable to fetch exhibitor details"
    });
  }
};

module.exports = {
  createProfile,
  getMyProfile,
  updateProfile,
  deleteProfile,
  searchExhibitors,
  getAllExhibitors,
  getAttendeeExhibitorDirectory,
  getAttendeeExhibitorDetails
};