const express = require("express");

require("dotenv").config();

const jwtSecret = process.env.JWT_SECRET;

if (
  typeof jwtSecret !== "string" ||
  !jwtSecret.trim() ||
  Buffer.byteLength(jwtSecret, "utf8") < 32
) {
  console.error(
    "Server startup failed: JWT_SECRET must contain at least 32 bytes."
  );

  process.exit(1);
}

const mongoose = require("mongoose");
const connectDB = require("./config/db");
const RevokedToken = require("./models/RevokedToken");

const startReminderScheduler = require(
  "./services/reminderScheduler"
);

const {
  securityHeaders,
  corsMiddleware,
  apiLimiter,
  notFoundHandler,
  globalErrorHandler
} = require("./middleware/securityMiddleware");

const authRoutes = require("./routes/authRoutes");
const userRoutes = require("./routes/userRoutes");
const adminRoutes = require("./routes/adminRoutes");
const expoRoutes = require("./routes/expoRoutes");
const boothRoutes = require("./routes/boothRoutes");
const exhibitorRoutes = require("./routes/exhibitorRoutes");
const applicationRoutes = require("./routes/applicationRoutes");
const exhibitorBoothRoutes = require("./routes/exhibitorBoothRoutes");
const productRoutes = require("./routes/productRoutes");
const staffRoutes = require("./routes/staffRoutes");
const expoRegistrationRoutes = require("./routes/expoRegistrationRoutes");
const sessionRoutes = require("./routes/sessionRoutes");
const sessionRegistrationRoutes = require("./routes/sessionRegistrationRoutes");
const speakerRoutes = require("./routes/speakerRoutes");
const scheduleRoutes = require("./routes/scheduleRoutes");
const locationRoutes = require("./routes/locationRoutes");
const bookmarkRoutes = require("./routes/bookmarkRoutes");
const reminderRoutes = require("./routes/reminderRoutes");
const feedbackRoutes = require("./routes/feedbackRoutes");
const supportRoutes = require("./routes/supportRoutes");

const app = express();

app.disable("x-powered-by");

app.set("trust proxy", false);

app.use(securityHeaders);

app.use(corsMiddleware);

app.use("/api", apiLimiter);

app.use(
  express.json({
    limit: "100kb",
    strict: true
  })
);

app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/expos", expoRoutes);
app.use("/api/booths", boothRoutes);
app.use("/api/exhibitors", exhibitorRoutes);
app.use("/api/applications", applicationRoutes);
app.use("/api/exhibitor-booths", exhibitorBoothRoutes);
app.use("/api/products", productRoutes);
app.use("/api/staff", staffRoutes);
app.use("/api/registrations", expoRegistrationRoutes);
app.use("/api/sessions", sessionRoutes);
app.use("/api/session-registrations", sessionRegistrationRoutes);
app.use("/api/speakers", speakerRoutes);
app.use("/api/schedules", scheduleRoutes);
app.use("/api/locations", locationRoutes);
app.use("/api/bookmarks", bookmarkRoutes);
app.use("/api/reminders", reminderRoutes);
app.use("/api/feedback", feedbackRoutes);
app.use("/api/support", supportRoutes);

app.get("/", (req, res) => {
  res.send(
    "EventSphere Management API is Running!"
  );
});

app.use(notFoundHandler);

app.use(globalErrorHandler);

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  try {
    await connectDB();

    if (mongoose.connection.readyState !== 1) {
      await mongoose.connection.asPromise();
    }

    if (mongoose.connection.readyState !== 1) {
      throw new Error(
        "MongoDB connection is not ready"
      );
    }

    try {
      await RevokedToken.createCollection();
    } catch (error) {
      if (error?.code !== 48) {
        throw error;
      }
    }

    await RevokedToken.createIndexes();

    const indexes =
      await RevokedToken.collection.indexes();

    const ttlIndex = indexes.find(
      (index) =>
        Object.keys(index.key).length === 1 &&
        index.key.expiresAt === 1 &&
        index.expireAfterSeconds === 0
    );

    if (!ttlIndex) {
      throw new Error(
        "Token revocation TTL index is missing"
      );
    }

    app.listen(PORT, () => {
      console.log(
        `EventSphere Server running on port ${PORT}`
      );

      console.log(
        "API security headers enabled successfully."
      );

      console.log(
        "Restricted CORS configured successfully."
      );

      console.log(
        "API rate limiting enabled successfully."
      );

      console.log(
        "Token revocation storage initialized successfully."
      );

      startReminderScheduler();
    });
  } catch (error) {
    console.error(
      "Server startup failed:",
      error?.name || "Error"
    );

    process.exit(1);
  }
};

startServer();