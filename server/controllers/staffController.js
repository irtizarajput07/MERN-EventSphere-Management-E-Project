const mongoose = require("mongoose");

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
  isValidEmail,
  isValidPhone,
  handleResourceError
} = require("../utils/requestValidation");

const STAFF_STATUSES = [
  "active",
  "inactive"
];

const validateStaffInput = (
  body,
  partial = false
) => {
  if (!isValidRequestBody(body)) {
    throw createHttpError(
      400,
      "Invalid staff details"
    );
  }

  if (
    !partial &&
    (
      !body.name ||
      !body.email ||
      !body.phone ||
      !body.designation
    )
  ) {
    throw createHttpError(
      400,
      "Please provide all required staff details"
    );
  }

  const staffData = {};

  if (
    !partial ||
    body.name !== undefined
  ) {
    if (!isNonEmptyString(body.name)) {
      throw createHttpError(
        400,
        "Staff name must be non-empty text"
      );
    }

    staffData.name = body.name.trim();
  }

  if (
    !partial ||
    body.email !== undefined
  ) {
    if (!isValidEmail(body.email)) {
      throw createHttpError(
        400,
        "Please enter a valid email address"
      );
    }

    staffData.email =
      body.email.trim().toLowerCase();
  }

  if (
    !partial ||
    body.phone !== undefined
  ) {
    if (!isValidPhone(body.phone)) {
      throw createHttpError(
        400,
        "Please enter a valid phone number"
      );
    }

    staffData.phone = body.phone.trim();
  }

  if (
    !partial ||
    body.designation !== undefined
  ) {
    if (
      !isNonEmptyString(
        body.designation
      )
    ) {
      throw createHttpError(
        400,
        "Staff designation must be non-empty text"
      );
    }

    staffData.designation =
      body.designation.trim();
  }

  if (
    partial &&
    body.status !== undefined
  ) {
    if (
      !STAFF_STATUSES.includes(
        body.status
      )
    ) {
      throw createHttpError(
        400,
        "Invalid staff status"
      );
    }

    staffData.status = body.status;
  }

  return staffData;
};

const createStaff = async (req, res) => {
  try {
    const staffData =
      validateStaffInput(req.body);

    const staff =
      await mongoose.connection.transaction(
        async (dbSession) => {
          const profile =
            await lockExhibitorProfileForReference(
              req.user._id,
              dbSession
            );

          if (!profile) {
            throw createHttpError(
              400,
              "Please create your exhibitor profile first"
            );
          }

          const [createdStaff] =
            await Staff.create(
              [
                {
                  exhibitor: req.user._id,
                  ...staffData
                }
              ],
              {
                session: dbSession
              }
            );

          return createdStaff;
        },
        transactionOptions
      );

    return res.status(201).json({
      message: "Staff member added successfully",
      staff
    });

  } catch (error) {
    return handleResourceError(
      res,
      error,
      "Staff",
      "Staff member not found"
    );
  }
};

const getMyStaff = async (req, res) => {
  try {
    const staff = await Staff.find({
      exhibitor: req.user._id
    }).sort({
      createdAt: -1
    });

    return res.status(200).json({
      message: "Your staff fetched successfully",
      totalStaff: staff.length,
      staff
    });

  } catch (error) {
    return handleResourceError(
      res,
      error,
      "Staff",
      "Staff member not found"
    );
  }
};

const updateStaff = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        message: "Invalid Staff ID"
      });
    }

    const staff = await Staff.findOne({
      _id: id,
      exhibitor: req.user._id
    });

    if (!staff) {
      return res.status(404).json({
        message: "Staff member not found"
      });
    }

    const staffData =
      validateStaffInput(
        req.body,
        true
      );

    for (
      const [field, value] of
      Object.entries(staffData)
    ) {
      staff[field] = value;
    }

    await staff.save();

    return res.status(200).json({
      message: "Staff member updated successfully",
      staff
    });

  } catch (error) {
    return handleResourceError(
      res,
      error,
      "Staff",
      "Staff member not found"
    );
  }
};

const deleteStaff = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        message: "Invalid Staff ID"
      });
    }

    const staff =
      await Staff.findOneAndDelete({
        _id: id,
        exhibitor: req.user._id
      });

    if (!staff) {
      return res.status(404).json({
        message: "Staff member not found"
      });
    }

    return res.status(200).json({
      message: "Staff member deleted successfully"
    });

  } catch (error) {
    return handleResourceError(
      res,
      error,
      "Staff",
      "Staff member not found"
    );
  }
};

module.exports = {
  createStaff,
  getMyStaff,
  updateStaff,
  deleteStaff
};