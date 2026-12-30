const crypto = require("crypto");
const cors = require("cors");
const helmetPackage = require("helmet");

const {
  rateLimit
} = require("express-rate-limit");

const helmet = helmetPackage.default || helmetPackage;

const isProduction =
  process.env.NODE_ENV === "production";

const allowedOrigins = new Set();

if (!isProduction) {
  allowedOrigins.add("http://localhost:5173");
  allowedOrigins.add("http://127.0.0.1:5173");
}

const configuredClientURL =
  process.env.CLIENT_URL?.trim();

if (configuredClientURL) {
  let clientURL;

  try {
    clientURL = new URL(configuredClientURL);
  } catch {
    throw new Error(
      "Invalid CLIENT_URL configuration"
    );
  }

  if (
    !["http:", "https:"].includes(clientURL.protocol) ||
    clientURL.username ||
    clientURL.password
  ) {
    throw new Error(
      "Invalid CLIENT_URL configuration"
    );
  }

  allowedOrigins.add(clientURL.origin);
}

if (isProduction && allowedOrigins.size === 0) {
  throw new Error(
    "CLIENT_URL must be configured in production"
  );
}

const securityHeaders = helmet({
  contentSecurityPolicy: {
    directives: {
      upgradeInsecureRequests: isProduction
        ? []
        : null
    }
  },

  crossOriginResourcePolicy: {
    policy: "same-site"
  },

  strictTransportSecurity: isProduction
    ? {
        maxAge: 31536000,
        includeSubDomains: false
      }
    : false
});

const corsOptions = {
  origin: (origin, callback) => {
    if (!origin) {
      return callback(null, false);
    }

    if (allowedOrigins.has(origin)) {
      return callback(null, true);
    }

    const error = new Error(
      "Origin is not allowed by CORS"
    );

    error.status = 403;
    error.code = "CORS_ORIGIN_DENIED";

    return callback(error);
  },

  methods: [
    "GET",
    "HEAD",
    "POST",
    "PUT",
    "PATCH",
    "DELETE",
    "OPTIONS"
  ],

  exposedHeaders: [
    "Content-Disposition",
    "RateLimit",
    "RateLimit-Policy",
    "Retry-After"
  ],

  credentials: false,

  optionsSuccessStatus: 204
};

const corsMiddleware = cors(corsOptions);

const normalizeRateLimitEmail = (req) => {
  const email = req.body?.email;

  if (typeof email !== "string") {
    return "";
  }

  const normalizedEmail = email
    .trim()
    .toLowerCase();

  if (
    normalizedEmail.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
      normalizedEmail
    )
  ) {
    return "";
  }

  return normalizedEmail;
};

const getEmailRateLimitKey = (req) => {
  const email = normalizeRateLimitEmail(req);

  return crypto
    .createHash("sha256")
    .update(email)
    .digest("hex");
};

const createLimiter = ({
  identifier,
  windowMs,
  limit,
  message,
  options = {}
}) => {
  return rateLimit({
    identifier,
    windowMs,
    limit,

    standardHeaders: "draft-8",

    legacyHeaders: false,

    statusCode: 429,

    message: {
      message
    },

    ...options
  });
};

const apiLimiter = createLimiter({
  identifier: "general-api",

  windowMs: 60 * 1000,

  limit: 300,

  message:
    "Too many requests. Please try again later."
});

const loginLimiter = createLimiter({
  identifier: "login-ip",

  windowMs: 15 * 60 * 1000,

  limit: 10,

  message:
    "Too many login attempts. Please try again after 15 minutes.",

  options: {
    skipSuccessfulRequests: true
  }
});

const accountLoginLimiter = createLimiter({
  identifier: "login-account",

  windowMs: 15 * 60 * 1000,

  limit: 10,

  message:
    "Too many login attempts. Please try again after 15 minutes.",

  options: {
    skipSuccessfulRequests: true,

    skip: (req) => {
      return !normalizeRateLimitEmail(req);
    },

    keyGenerator: getEmailRateLimitKey
  }
});

const registrationLimiter = createLimiter({
  identifier: "registration",

  windowMs: 60 * 60 * 1000,

  limit: 10,

  message:
    "Too many registration attempts. Please try again later."
});

const forgotPasswordLimiter = createLimiter({
  identifier: "forgot-password-ip",

  windowMs: 15 * 60 * 1000,

  limit: 5,

  message:
    "Too many password reset requests. Please try again after 15 minutes."
});

const accountForgotPasswordLimiter = createLimiter({
  identifier: "forgot-password-account",

  windowMs: 15 * 60 * 1000,

  limit: 3,

  message:
    "Too many password reset requests. Please try again after 15 minutes.",

  options: {
    skip: (req) => {
      return !normalizeRateLimitEmail(req);
    },

    keyGenerator: getEmailRateLimitKey
  }
});

const resetPasswordLimiter = createLimiter({
  identifier: "reset-password",

  windowMs: 15 * 60 * 1000,

  limit: 10,

  message:
    "Too many password reset attempts. Please try again after 15 minutes."
});

const preventAuthCaching = (req, res, next) => {
  res.setHeader("Cache-Control", "no-store");

  return next();
};

const notFoundHandler = (req, res) => {
  return res.status(404).json({
    message: "API endpoint not found"
  });
};

const globalErrorHandler = (
  error,
  req,
  res,
  next
) => {
  if (res.headersSent) {
    return next(error);
  }

  if (error.code === "CORS_ORIGIN_DENIED") {
    return res.status(403).json({
      message: "Origin is not allowed by CORS"
    });
  }

  if (error.type === "entity.parse.failed") {
    return res.status(400).json({
      message: "Invalid JSON request body"
    });
  }

  if (error.type === "entity.too.large") {
    return res.status(413).json({
      message: "Request body is too large"
    });
  }

  if (
    error.type === "encoding.unsupported" ||
    error.type === "charset.unsupported"
  ) {
    return res.status(415).json({
      message: "Unsupported request content"
    });
  }

  if (
    error.type === "request.aborted" ||
    error.type === "request.size.invalid"
  ) {
    return res.status(400).json({
      message: "Invalid request body"
    });
  }

  if (error.name === "MulterError") {
    if (error.code === "LIMIT_FILE_SIZE") {
      return res.status(413).json({
        message: "Uploaded file is too large"
      });
    }

    return res.status(400).json({
      message: "Invalid file upload"
    });
  }

  const statusCode =
    error.statusCode || error.status;

  if (
    Number.isInteger(statusCode) &&
    statusCode >= 400 &&
    statusCode < 500
  ) {
    return res.status(statusCode).json({
      message: "Request could not be processed"
    });
  }

  console.error(
    "Unhandled server error:",
    error.name || "Error"
  );

  return res.status(500).json({
    message:
      "Something went wrong. Please try again later."
  });
};

module.exports = {
  securityHeaders,
  corsMiddleware,
  apiLimiter,
  loginLimiter,
  accountLoginLimiter,
  registrationLimiter,
  forgotPasswordLimiter,
  accountForgotPasswordLimiter,
  resetPasswordLimiter,
  preventAuthCaching,
  notFoundHandler,
  globalErrorHandler
};