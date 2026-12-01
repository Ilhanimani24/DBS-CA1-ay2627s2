const express = require("express");
const { verifyToken } = require("../middleware/auth");
const { createReview, getReviews } = require("../controllers/reviewController");
const router = express.Router();

// Both /api/review endpoints need a signed-in member. verifyToken fills req.user
// before Express passes the request to the matching controller.
router.use(verifyToken);
router.post("/create", createReview);
router.get("/retrieve/all", getReviews);
// Controllers call next(err) for unexpected failures. Log the details on the server.
router.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ success: false, message: "Could not complete the review request." });
});

module.exports = router;
