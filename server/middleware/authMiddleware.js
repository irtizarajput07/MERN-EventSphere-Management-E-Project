const jwt = require("jsonwebtoken");
const User = require("../models/User");
const RevokedToken = require("../models/RevokedToken");

const JWT_ISSUER = "eventsphere";
const JWT_AUDIENCE = "eventsphere-api";

const VALID_ROLES = [
  "admin",
  "exhibitor",
  "attendee"
];

const INVALID_TOKEN_MESSAGE =
  "Invalid or expired token";

const isValidObjectId = (value) => {
  return (
    typeof value === "string" &&
    value.length === 24 &&
    /^[a-fA-F0-9]{24}$/.test(value)
  );
};

const isValidTokenVersion = (value) => {
  return (
    Number.isSafeInteger(value) &&
    value >= 0
  );
};

const isValidTokenId = (value) => {
  return (
    typeof value === "string" &&
    value.length === 64 &&
    /^[a-f0-9]{64}$/.test(value)
  );
};

const rejectInvalidToken = (res) => {
  return res.status(401).json({
    message: INVALID_TOKEN_MESSAGE
  });
};

const protect = async (req, res, next) => {
  const authorization =
    req.headers.authorization;

  if (!authorization) {
    return res.status(401).json({
      message:
        "Not authorized, token missing"
    });
  }

  if (typeof authorization !== "string") {
    return rejectInvalidToken(res);
  }

  const tokenMatch = authorization.match(
    /^Bearer[ \t]+(\S+)$/i
  );

  if (!tokenMatch) {
    return rejectInvalidToken(res);
  }

  const token = tokenMatch[1];

  let decoded;

  try {
    decoded = jwt.verify(
      token,
      process.env.JWT_SECRET,
      {
        algorithms: ["HS256"],
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE
      }
    );
  } catch (error) {
    return rejectInvalidToken(res);
  }

  if (
    !decoded ||
    typeof decoded !== "object" ||
    Array.isArray(decoded) ||
    !isValidObjectId(decoded.id) ||
    !VALID_ROLES.includes(decoded.role) ||
    !isValidTokenId(decoded.jti) ||
    !Number.isSafeInteger(decoded.iat) ||
    decoded.iat < 0 ||
    !Number.isSafeInteger(decoded.exp) ||
    decoded.exp <= decoded.iat ||
    !Number.isFinite(
      new Date(decoded.exp * 1000).getTime()
    )
  ) {
    return rejectInvalidToken(res);
  }

  const tokenVersion = decoded.tokenVersion;

  if (!isValidTokenVersion(tokenVersion)) {
    return rejectInvalidToken(res);
  }

  try {
    const revokedToken =
      await RevokedToken.exists({
        _id: decoded.jti
      }).read("primary");

    if (revokedToken) {
      return rejectInvalidToken(res);
    }

    const user = await User.findById(
      decoded.id
    )
      .select("+tokenVersion")
      .read("primary");

    if (!user) {
      return res.status(401).json({
        message: "User not found"
      });
    }

    if (
      !VALID_ROLES.includes(user.role) ||
      decoded.role !== user.role
    ) {
      return rejectInvalidToken(res);
    }

    const currentTokenVersion =
      user.tokenVersion ?? 0;

    if (
      !isValidTokenVersion(
        currentTokenVersion
      ) ||
      tokenVersion !== currentTokenVersion
    ) {
      return rejectInvalidToken(res);
    }

    req.user = user;

    req.authTokenClaims = {
      jti: decoded.jti,
      exp: decoded.exp
    };

    return next();
  } catch (error) {
    console.error(
      "Authorization error:",
      error?.name || "Error"
    );

    return res.status(500).json({
      message:
        "Something went wrong. Please try again later."
    });
  }
};

const authorizeRoles = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        message:
          "Not authorized, token missing"
      });
    }

    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        message:
          "You do not have permission to access this resource"
      });
    }

    return next();
  };
};

module.exports = {
  protect,
  authorizeRoles
};