import { API_URL } from "./apiConfig.js";

const logoutSession = async (
  tokenKey,
  userKey
) => {
  const token =
    localStorage.getItem(tokenKey);

  if (token) {
    let response;

    try {
      response = await fetch(
        `${API_URL}/auth/logout`,
        {
          method: "POST",

          headers: {
            Authorization: `Bearer ${token}`
          },

          cache: "no-store",

          signal: AbortSignal.timeout(15000)
        }
      );
    } catch {
      throw new Error(
        "Unable to confirm secure logout. Please try again."
      );
    }

    const data = await response
      .json()
      .catch(() => null);

    const confirmed =
      response.status === 200 &&
      data?.message === "Logout successful";

    const invalidSession =
      response.status === 401 &&
      [
        "Invalid or expired token",
        "User not found",
        "Not authorized, token missing"
      ].includes(data?.message);

    if (!confirmed && !invalidSession) {
      throw new Error(
        data?.message ||
        "Unable to confirm secure logout. Please try again."
      );
    }
  }

  if (
    localStorage.getItem(tokenKey) !== token
  ) {
    return false;
  }

  localStorage.removeItem(tokenKey);

  localStorage.removeItem(userKey);

  return true;
};

export const adminLogout = () => {
  return logoutSession(
    "token",
    "adminUser"
  );
};

export const exhibitorLogout = () => {
  return logoutSession(
    "exhibitorToken",
    "exhibitorUser"
  );
};

export const attendeeLogout = () => {
  return logoutSession(
    "attendeeToken",
    "attendeeUser"
  );
};