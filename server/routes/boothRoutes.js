const express = require("express");
const router = express.Router();

const {
  createBooth,
  getAllBooths,
  getAttendeeBoothFloorPlan,
  updateBooth,
  deleteBooth
} = require("../controllers/boothController");

const {
  protect,
  authorizeRoles
} = require("../middleware/authMiddleware");

router.get(
  "/attendee/floor-plan",
  protect,
  authorizeRoles("attendee"),
  getAttendeeBoothFloorPlan
);

router.use(protect, authorizeRoles("admin"));

router.post("/", createBooth);

router.get("/", getAllBooths);

router.put("/:id", updateBooth);

router.delete("/:id", deleteBooth);

module.exports = router;