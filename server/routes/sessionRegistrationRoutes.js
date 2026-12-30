const express = require("express");
const router = express.Router();

const {
  getAvailableSessions,
  getAttendeeSessions,
  registerForSession,
  getMySessionRegistrations,
  cancelSessionRegistration,
  getAllSessionRegistrations,
  adminCancelSessionRegistration
} = require("../controllers/sessionRegistrationController");

const {
  protect,
  authorizeRoles
} = require("../middleware/authMiddleware");

router.get(
  "/admin/all",
  protect,
  authorizeRoles("admin"),
  getAllSessionRegistrations
);

router.delete(
  "/admin/:id",
  protect,
  authorizeRoles("admin"),
  adminCancelSessionRegistration
);

router.use(
  protect,
  authorizeRoles("attendee")
);

router.get("/available", getAvailableSessions);

router.get("/sessions", getAttendeeSessions);

router.post("/", registerForSession);

router.get("/my", getMySessionRegistrations);

router.delete("/:id", cancelSessionRegistration);

module.exports = router;