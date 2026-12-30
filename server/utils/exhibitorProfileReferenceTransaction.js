const ExhibitorProfile = require("../models/ExhibitorProfile");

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
  message,
  dependencies
) => {
  const error = new Error(message);

  error.statusCode = statusCode;

  if (dependencies !== undefined) {
    error.dependencies = dependencies;
  }

  return error;
};

const lockExhibitorProfileForReference = async (
  userId,
  dbSession
) => {
  if (
    !dbSession ||
    !dbSession.inTransaction()
  ) {
    throw new Error(
      "An active MongoDB transaction is required"
    );
  }

  const profile =
    await ExhibitorProfile.findOneAndUpdate(
      {
        user: userId
      },
      {
        $inc: {
          referenceRevision: 1
        }
      },
      {
        session: dbSession,
        returnDocument: "after",
        timestamps: false
      }
    );

  return profile;
};

module.exports = {
  transactionOptions,
  createHttpError,
  lockExhibitorProfileForReference
};