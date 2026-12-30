const User = require("../models/User");
const RevokedToken = require("../models/RevokedToken");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const sendEmail = require("../config/email");

const PASSWORD_MIN_LENGTH = 6;
const PASSWORD_MAX_BYTES = 72;
const PASSWORD_HASH_ROUNDS = 10;
const RESET_TOKEN_EXPIRY = 15 * 60 * 1000;

const JWT_ISSUER = "eventsphere";
const JWT_AUDIENCE = "eventsphere-api";

const VALID_ROLES = [
  "admin",
  "attendee",
  "exhibitor"
];

const FORGOT_PASSWORD_MESSAGE =
  "If an attendee account exists with this email, a password reset link will be sent.";

const INVALID_RESET_MESSAGE =
  "Password reset link is invalid or has expired";

const dummyPasswordHash = bcrypt.hashSync(
  crypto.randomBytes(32).toString("hex"),
  PASSWORD_HASH_ROUNDS
);

const getRequestBody = (body) => {
  return (
    body &&
    typeof body === "object" &&
    !Array.isArray(body)
  )
    ? body
    : {};
};

const normalizeEmail = (email) => {
  if (typeof email !== "string") {
    return "";
  }

  return email.trim().toLowerCase();
};

const isValidEmail = (email) => {
  if (
    typeof email !== "string" ||
    email.length > 254 ||
    /[\s,;<>()\[\]\\:"\u0000-\u001f\u007f]/u.test(email) ||
    !/^[^@]+@[^@]+\.[^@]+$/.test(email)
  ) {
    return false;
  }

  const [localPart, domain] = email.split("@");

  if (
    !localPart ||
    !domain ||
    localPart.startsWith(".") ||
    localPart.endsWith(".") ||
    localPart.includes("..")
  ) {
    return false;
  }

  const domainLabels = domain.split(".");

  return domainLabels.every((label) => {
    return (
      label.length > 0 &&
      !label.startsWith("-") &&
      !label.endsWith("-") &&
      /^[\p{L}\p{N}\p{M}-]+$/u.test(label)
    );
  });
};

const validatePassword = (password) => {
  if (
    typeof password !== "string" ||
    password.length < PASSWORD_MIN_LENGTH
  ) {
    return "Password must be at least 6 characters";
  }

  if (
    Buffer.byteLength(password, "utf8") >
    PASSWORD_MAX_BYTES
  ) {
    return "Password must not exceed 72 bytes";
  }

  return null;
};

const isValidResetToken = (token) => {
  return (
    typeof token === "string" &&
    token.length === 64 &&
    /^[a-f0-9]{64}$/.test(token)
  );
};

const isValidTokenVersion = (tokenVersion) => {
  return (
    Number.isSafeInteger(tokenVersion) &&
    tokenVersion >= 0
  );
};

const getPublicUser = (user) => {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role
  };
};

const generateToken = (user) => {
  const tokenVersion = user.tokenVersion ?? 0;

  if (!isValidTokenVersion(tokenVersion)) {
    throw new Error("Invalid user token version");
  }

  if (!VALID_ROLES.includes(user.role)) {
    throw new Error("Invalid user role");
  }

  return jwt.sign(
    {
      id: String(user._id),
      role: user.role,
      tokenVersion
    },
    process.env.JWT_SECRET,
    {
      algorithm: "HS256",
      expiresIn: "7d",
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      jwtid: crypto.randomBytes(32).toString("hex")
    }
  );
};

const hashResetToken = (token) => {
  return crypto
    .createHash("sha256")
    .update(token)
    .digest("hex");
};

const escapeHTML = (value) => {
  return String(value ?? "").replace(
    /[&<>"']/g,
    (character) => {
      const entities = {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
      };

      return entities[character];
    }
  );
};

const getResetURL = (resetToken) => {
  const clientURL = new URL(
    process.env.CLIENT_URL
  );

  if (
    !["http:", "https:"].includes(
      clientURL.protocol
    ) ||
    clientURL.username ||
    clientURL.password ||
    clientURL.search ||
    clientURL.hash
  ) {
    throw new Error(
      "Invalid CLIENT_URL configuration"
    );
  }

  const baseURL =
    clientURL.origin +
    clientURL.pathname.replace(/\/+$/, "");

  return `${baseURL}/reset-password/${resetToken}`;
};

const handleServerError = (
  res,
  operation,
  error
) => {
  console.error(
    `Authentication error (${operation}):`,
    error?.name || "Error"
  );

  return res.status(500).json({
    message:
      "Something went wrong. Please try again later."
  });
};

const registerAccount = async (
  req,
  res,
  role
) => {
  try {
    const {
      name,
      email,
      password
    } = getRequestBody(req.body);

    if (!name || !email || !password) {
      return res.status(400).json({
        message: "Please fill all required fields"
      });
    }

    if (
      typeof name !== "string" ||
      typeof email !== "string" ||
      typeof password !== "string"
    ) {
      return res.status(400).json({
        message:
          "Invalid registration information"
      });
    }

    const normalizedName = name.trim();

    const normalizedEmail =
      normalizeEmail(email);

    if (!normalizedName) {
      return res.status(400).json({
        message: "Name is required"
      });
    }

    if (
      role === "exhibitor" &&
      normalizedName.length < 2
    ) {
      return res.status(400).json({
        message:
          "Name must contain at least 2 characters"
      });
    }

    if (!isValidEmail(normalizedEmail)) {
      return res.status(400).json({
        message:
          "Please enter a valid email address"
      });
    }

    const passwordError =
      validatePassword(password);

    if (passwordError) {
      return res.status(400).json({
        message: passwordError
      });
    }

    await User.init();

    const existingUser = await User.findOne({
      email: normalizedEmail
    });

    if (existingUser) {
      return res.status(400).json({
        message: "Email already registered"
      });
    }

    const hashedPassword = await bcrypt.hash(
      password,
      PASSWORD_HASH_ROUNDS
    );

    const user = await User.create({
      name: normalizedName,
      email: normalizedEmail,
      password: hashedPassword,
      role
    });

    return res.status(201).json({
      message:
        role === "exhibitor"
          ? "Exhibitor registration successful"
          : "Attendee registration successful",

      token: generateToken(user),

      user: getPublicUser(user)
    });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({
        message: "Email already registered"
      });
    }

    if (error?.name === "ValidationError") {
      return res.status(400).json({
        message:
          "Invalid registration information"
      });
    }

    return handleServerError(
      res,
      "registration",
      error
    );
  }
};

const registerUser = async (req, res) => {
  return registerAccount(
    req,
    res,
    "attendee"
  );
};

const registerExhibitor = async (req, res) => {
  return registerAccount(
    req,
    res,
    "exhibitor"
  );
};

const loginUser = async (req, res) => {
  try {
    const {
      email,
      password
    } = getRequestBody(req.body);

    if (!email || !password) {
      return res.status(400).json({
        message:
          "Please enter email and password"
      });
    }

    if (
      typeof email !== "string" ||
      typeof password !== "string"
    ) {
      return res.status(400).json({
        message: "Invalid login information"
      });
    }

    const normalizedEmail =
      normalizeEmail(email);

    if (!normalizedEmail) {
      return res.status(400).json({
        message:
          "Please enter email and password"
      });
    }

    if (
      Buffer.byteLength(password, "utf8") >
      PASSWORD_MAX_BYTES
    ) {
      return res.status(401).json({
        message: "Invalid email or password"
      });
    }

    const user = await User.findOne({
      email: normalizedEmail
    }).select("+password +tokenVersion");

    const passwordMatches =
      await bcrypt.compare(
        password,
        user?.password || dummyPasswordHash
      );

    if (
      !user ||
      !user.password ||
      !passwordMatches
    ) {
      return res.status(401).json({
        message: "Invalid email or password"
      });
    }

    if (!VALID_ROLES.includes(user.role)) {
      return res.status(401).json({
        message: "Invalid email or password"
      });
    }

    return res.status(200).json({
      message: "Login successful",

      token: generateToken(user),

      user: getPublicUser(user)
    });
  } catch (error) {
    return handleServerError(
      res,
      "login",
      error
    );
  }
};

const logoutUser = async (req, res) => {
  try {
    const { jti, exp } =
      req.authTokenClaims || {};

    if (
      !isValidResetToken(jti) ||
      !Number.isSafeInteger(exp) ||
      exp <= 0
    ) {
      return res.status(401).json({
        message: "Invalid or expired token"
      });
    }

    const expiresAt = new Date(exp * 1000);

    if (!Number.isFinite(expiresAt.getTime())) {
      return res.status(401).json({
        message: "Invalid or expired token"
      });
    }

    try {
      const result = await RevokedToken.updateOne(
        {
          _id: jti
        },
        {
          $setOnInsert: {
            expiresAt
          }
        },
        {
          upsert: true,
          runValidators: true,
          writeConcern: {
            w: "majority"
          }
        }
      );

      if (!result.acknowledged) {
        throw new Error(
          "Token revocation was not acknowledged"
        );
      }
    } catch (error) {
      if (error?.code !== 11000) {
        throw error;
      }

      const revokedToken =
        await RevokedToken.exists({
          _id: jti
        }).read("primary");

      if (!revokedToken) {
        throw error;
      }
    }

    return res.status(200).json({
      message: "Logout successful"
    });
  } catch (error) {
    return handleServerError(
      res,
      "logout",
      error
    );
  }
};

const processPasswordResetRequest = async (
  normalizedEmail
) => {
  const resetToken = crypto
    .randomBytes(32)
    .toString("hex");

  const hashedToken =
    hashResetToken(resetToken);

  const resetURL = getResetURL(resetToken);

  const user = await User.findOneAndUpdate(
    {
      email: normalizedEmail,
      role: "attendee"
    },
    {
      $set: {
        resetPasswordToken: hashedToken,

        resetPasswordExpires: new Date(
          Date.now() + RESET_TOKEN_EXPIRY
        )
      }
    },
    {
      returnDocument: "after",
      runValidators: true
    }
  ).select("name email role");

  if (!user) {
    return;
  }

  const emailHTML = `
    <div style="font-family: Arial, sans-serif; padding: 20px;">
      <h2>EventSphere Management</h2>
      <h3>Password Reset Request</h3>

      <p>Hello ${escapeHTML(user.name)},</p>

      <p>
        We received a request to reset your password.
        Click the button below to create a new password.
      </p>

      <a
        href="${escapeHTML(resetURL)}"
        style="
          display: inline-block;
          padding: 12px 20px;
          background: #2563eb;
          color: white;
          text-decoration: none;
          border-radius: 5px;
        "
      >
        Reset Password
      </a>

      <p>This link will expire in 15 minutes.</p>

      <p>
        If you did not request this password reset,
        you can safely ignore this email.
      </p>
    </div>
  `;

  try {
    await sendEmail({
      to: user.email,

      subject:
        "EventSphere Management - Password Reset",

      html: emailHTML
    });
  } catch (emailError) {
    await User.updateOne(
      {
        _id: user._id,
        resetPasswordToken: hashedToken
      },
      {
        $unset: {
          resetPasswordToken: 1,
          resetPasswordExpires: 1
        }
      }
    );

    throw emailError;
  }
};

const forgotPassword = async (req, res) => {
  try {
    const {
      email
    } = getRequestBody(req.body);

    if (!email) {
      return res.status(400).json({
        message:
          "Please enter your email address"
      });
    }

    const normalizedEmail =
      normalizeEmail(email);

    if (!isValidEmail(normalizedEmail)) {
      return res.status(400).json({
        message:
          "Please enter a valid email address"
      });
    }

    res.status(200).json({
      message: FORGOT_PASSWORD_MESSAGE
    });

    processPasswordResetRequest(
      normalizedEmail
    ).catch((error) => {
      console.error(
        "Password reset request failed:",
        error?.name || "Error"
      );
    });
  } catch (error) {
    return handleServerError(
      res,
      "forgot password",
      error
    );
  }
};

const resetPassword = async (req, res) => {
  try {
    const { token } = req.params;

    const {
      password
    } = getRequestBody(req.body);

    if (!password) {
      return res.status(400).json({
        message:
          "Please enter your new password"
      });
    }

    const passwordError =
      validatePassword(password);

    if (passwordError) {
      return res.status(400).json({
        message: passwordError
      });
    }

    if (!isValidResetToken(token)) {
      return res.status(400).json({
        message: INVALID_RESET_MESSAGE
      });
    }

    const hashedToken =
      hashResetToken(token);

    const existingUser =
      await User.findOne({
        resetPasswordToken: hashedToken,

        resetPasswordExpires: {
          $gt: new Date()
        },

        role: "attendee"
      })
        .select("+tokenVersion")
        .lean();

    if (!existingUser) {
      return res.status(400).json({
        message: INVALID_RESET_MESSAGE
      });
    }

    const currentTokenVersion =
      existingUser.tokenVersion ?? 0;

    if (
      !isValidTokenVersion(
        currentTokenVersion
      ) ||
      currentTokenVersion >=
        Number.MAX_SAFE_INTEGER
    ) {
      throw new Error(
        "Invalid user token version"
      );
    }

    const nextTokenVersion =
      currentTokenVersion + 1;

    const tokenVersionFilter =
      currentTokenVersion === 0
        ? {
            $in: [0, null]
          }
        : currentTokenVersion;

    const hashedPassword =
      await bcrypt.hash(
        password,
        PASSWORD_HASH_ROUNDS
      );

    const updatedUser =
      await User.findOneAndUpdate(
        {
          _id: existingUser._id,

          resetPasswordToken: hashedToken,

          resetPasswordExpires: {
            $gt: new Date()
          },

          role: "attendee",

          tokenVersion: tokenVersionFilter
        },
        {
          $set: {
            password: hashedPassword,
            tokenVersion: nextTokenVersion
          },

          $unset: {
            resetPasswordToken: 1,
            resetPasswordExpires: 1
          }
        },
        {
          returnDocument: "after",
          runValidators: true
        }
      );

    if (!updatedUser) {
      return res.status(400).json({
        message: INVALID_RESET_MESSAGE
      });
    }

    return res.status(200).json({
      message:
        "Password has been reset successfully. Please log in with your new password."
    });
  } catch (error) {
    return handleServerError(
      res,
      "reset password",
      error
    );
  }
};

module.exports = {
  registerUser,
  registerExhibitor,
  loginUser,
  logoutUser,
  forgotPassword,
  resetPassword
};