const express = require("express");
const { verifyToken } = require("../middleware/auth");
const { createReview, getReviews, updateReview, deleteReview } = require("../controllers/reviewController");
const router = express.Router();

// All review operations use the member identified by the verified login token.
router.use(verifyToken);
router.post("/create", createReview);
router.get("/retrieve/all", getReviews);
router.put("/update", updateReview);
router.delete("/delete", deleteReview);

router.use((err, req, res, next) => {
  // The review functions raise P0001 for validation and P0002 for an unavailable review.
  if (err.code === "P0001" || err.code === "P0002") {
    return res.status(err.code === "P0002" ? 404 : 400).json({ success: false, message: err.message });
  }
  if (err.code === "22P02" || err.code === "22003") {
    return res.status(400).json({ success: false, message: "Use whole numbers within range for IDs and ratings." });
  }
  console.error(err);
  res.status(500).json({ success: false, message: "Could not complete the review request." });
});

module.exports = router;
