const Expo = require("../models/Expo");
const Session = require("../models/Session");
const Speaker = require("../models/Speaker");

const lockExpoForReference = async (expoId, session) => {
  if (
    !session ||
    !session.inTransaction()
  ) {
    throw new Error(
      "An active MongoDB transaction is required"
    );
  }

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
  );

  return expo;
};

const lockSessionForReference = async (
  sessionId,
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

  const session = await Session.findOneAndUpdate(
    {
      _id: sessionId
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

  return session;
};

const lockSpeakerForReference = async (
  speakerId,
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

  const speaker = await Speaker.findOneAndUpdate(
    {
      _id: speakerId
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

  return speaker;
};

module.exports = {
  lockExpoForReference,
  lockSessionForReference,
  lockSpeakerForReference
};