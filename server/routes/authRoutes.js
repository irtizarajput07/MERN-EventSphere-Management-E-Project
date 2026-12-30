const express = require("express");

const router = express.Router();

const {
  registerUser,
  registerExhibitor,
  loginUser,
  logoutUser,
  forgotPassword,
  resetPassword
} = require("../controllers/authController");

const {
  protect
} = require("../middleware/authMiddleware");

const {
  loginLimiter,
  accountLoginLimiter,
  registrationLimiter,
  forgotPasswordLimiter,
  accountForgotPasswordLimiter,
  resetPasswordLimiter,
  preventAuthCaching
} = require("../middleware/securityMiddleware");

router.use(preventAuthCaching);

router.post(
  "/register",
  registrationLimiter,
  registerUser
);

router.post(
  "/exhibitor/register",
  registrationLimiter,
  registerExhibitor
);

router.post(
  "/login",
  loginLimiter,
  accountLoginLimiter,
  loginUser
);

router.post(
  "/logout",
  protect,
  logoutUser
);

router.post(
  "/forgot-password",
  forgotPasswordLimiter,
  accountForgotPasswordLimiter,
  forgotPassword
);

router.post(
  "/reset-password/:token",
  resetPasswordLimiter,
  resetPassword
);

module.exports = router;