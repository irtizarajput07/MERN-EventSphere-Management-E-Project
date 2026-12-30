const parseEventDate = (value) => {
  if (typeof value !== "string") {
    return null;
  }

  const normalized = value.trim();

  const match = normalized.match(
    /^(\d{4}-\d{2}-\d{2})(?:T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-](?:[01]\d|2[0-3]):?[0-5]\d)?)?$/i
  );

  if (!match) {
    return null;
  }

  const calendarDate = new Date(
    `${match[1]}T00:00:00.000Z`
  );

  if (
    !Number.isFinite(calendarDate.getTime()) ||
    calendarDate.toISOString().slice(0, 10) !== match[1]
  ) {
    return null;
  }

  const date = new Date(normalized);

  return Number.isFinite(date.getTime())
    ? date
    : null;
};

const getSessionTimeMinutes = (value) => {
  if (typeof value !== "string") {
    return null;
  }

  const match = value.trim().match(
    /^(\d{1,2}):([0-5]\d)\s*(AM|PM)?$/i
  );

  if (!match) {
    return null;
  }

  let hours = Number(match[1]);

  const minutes = Number(match[2]);

  const period = match[3]?.toUpperCase();

  if (period) {
    if (hours < 1 || hours > 12) {
      return null;
    }

    hours =
      (hours % 12) +
      (period === "PM" ? 12 : 0);
  } else if (hours > 23) {
    return null;
  }

  return hours * 60 + minutes;
};

module.exports = {
  parseEventDate,
  getSessionTimeMinutes
};