const isValidRequestBody = (body) => {
  return (
    body !== null &&
    typeof body === "object" &&
    !Array.isArray(body)
  );
};

const isNonEmptyString = (value) => {
  return (
    typeof value === "string" &&
    value.trim().length > 0
  );
};

const isValidObjectId = (value) => {
  return (
    typeof value === "string" &&
    /^[a-fA-F0-9]{24}$/.test(value)
  );
};

const isValidEmail = (value) => {
  if (!isNonEmptyString(value)) {
    return false;
  }

  const email = value.trim();

  return (
    email.length <= 254 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  );
};

const isValidPhone = (value) => {
  if (!isNonEmptyString(value)) {
    return false;
  }

  const phone = value.trim();

  if (phone.length > 64) {
    return false;
  }

  const match = phone.match(
    /^(\+?[\d ().-]+?)(?:\s*(?:ext\.?|x|#)\s*\d+)?$/i
  );

  return Boolean(
    match &&
    /\d/.test(match[1])
  );
};

const parseNonNegativeNumber = (value) => {
  if (
    typeof value !== "number" &&
    typeof value !== "string"
  ) {
    return null;
  }

  if (typeof value === "string") {
    const normalized = value.trim();

    if (
      !normalized ||
      !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(
        normalized
      )
    ) {
      return null;
    }
  }

  const number = Number(value);

  if (
    !Number.isFinite(number) ||
    number < 0
  ) {
    return null;
  }

  return number;
};

const handleResourceError = (
  res,
  error,
  resource,
  notFoundMessage
) => {
  if (
    error.name === "ValidationError" ||
    error.name === "CastError"
  ) {
    return res.status(400).json({
      message:
        `Invalid ${resource.toLowerCase()} details`
    });
  }

  if (error.name === "DocumentNotFoundError") {
    return res.status(404).json({
      message: notFoundMessage
    });
  }

  if (error.code === 11000) {
    return res.status(409).json({
      message: `${resource} already exists`
    });
  }

  if (
    Number.isInteger(error.statusCode) &&
    error.statusCode >= 400 &&
    error.statusCode < 500 &&
    typeof error.message === "string"
  ) {
    return res.status(error.statusCode).json({
      message: error.message
    });
  }

  console.error(
    `${resource} controller error:`,
    error.name || "Error"
  );

  return res.status(500).json({
    message:
      "Something went wrong. Please try again later."
  });
};

module.exports = {
  isValidRequestBody,
  isNonEmptyString,
  isValidObjectId,
  isValidEmail,
  isValidPhone,
  parseNonNegativeNumber,
  handleResourceError
};