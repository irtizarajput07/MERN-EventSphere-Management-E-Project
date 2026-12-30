const express = require("express");
const router = express.Router();

const {
  protect,
  authorizeRoles
} = require("../middleware/authMiddleware");

const {
  preventAuthCaching
} = require("../middleware/securityMiddleware");

const {
  getDashboardStats
} = require("../controllers/adminController");

router.use(preventAuthCaching);

router.get(
  "/dashboard",
  protect,
  authorizeRoles("admin"),
  (req, res) => {
    res.status(200).json({
      message: "Welcome to Admin Dashboard",
      admin: {
        id: req.user._id,
        name: req.user.name,
        email: req.user.email,
        role: req.user.role
      }
    });
  }
);

router.get(
  "/dashboard/stats",
  protect,
  authorizeRoles("admin"),
  getDashboardStats
);

module.exports = router;  