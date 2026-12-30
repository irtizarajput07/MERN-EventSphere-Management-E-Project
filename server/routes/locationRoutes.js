const express = require("express");
const router = express.Router();

const {
  createLocation,
  getAllLocations,
  getAttendeeLocations,
  updateLocation,
  deleteLocation
} = require("../controllers/locationController");

const {
  protect,
  authorizeRoles
} = require("../middleware/authMiddleware");

router.get(
  "/attendee",
  protect,
  authorizeRoles("attendee"),
  getAttendeeLocations
);

router.use(
  protect,
  authorizeRoles("admin")
);

router.post("/", createLocation);

router.get("/", getAllLocations);

router.put("/:id", updateLocation);

router.delete("/:id", deleteLocation);

module.exports = router;