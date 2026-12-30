const configuredApiUrl = import.meta.env.VITE_API_BASE_URL?.trim();

if (!configuredApiUrl) {
  throw new Error("VITE_API_BASE_URL is required.");
}

let parsedApiUrl;

try {
  parsedApiUrl = new URL(configuredApiUrl);
} catch {
  throw new Error("VITE_API_BASE_URL must be a valid absolute URL.");
}

if (
  !/^https?:\/\//i.test(configuredApiUrl) ||
  !["http:", "https:"].includes(parsedApiUrl.protocol) ||
  parsedApiUrl.username ||
  parsedApiUrl.password ||
  parsedApiUrl.href.includes("?") ||
  parsedApiUrl.href.includes("#") ||
  !parsedApiUrl.pathname.replace(/\/+$/, "").endsWith("/api")
) {
  throw new Error(
    "VITE_API_BASE_URL must be an HTTP or HTTPS API URL ending in /api, without credentials, query or fragment."
  );
}

export const API_URL = parsedApiUrl.href.replace(/\/+$/, "");