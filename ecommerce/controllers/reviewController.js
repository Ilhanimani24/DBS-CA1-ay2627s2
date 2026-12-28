const reviewModel = require("../models/reviewModel");

// Pass missing or non-text values to PostgreSQL as NULL so the database can
// report a validation error instead of storing a JSON object as review text.
function readReviewText(body) {
  return typeof body.reviewText === "string" ? body.reviewText : null;
}

async function createReview(req, res, next) {
  try {
    const { productId, rating } = req.body;
    // The form supplies the review details. The verified login token identifies its author.
    const id = await reviewModel.createReview(req.user.id, productId, rating, readReviewText(req.body));
    res.status(201).json({ success: true, id });
  } catch (err) {
    next(err);
  }
}

async function getReviews(req, res, next) {
  try {
    // My Reviews always uses the signed-in member's ID to select their rows.
    const reviews = await reviewModel.getReviews(req.user.id);
    res.json({ success: true, reviews });
  } catch (err) {
    next(err);
  }
}

async function updateReview(req, res, next) {
  try {
    const { reviewId, rating } = req.body;
    const id = await reviewModel.updateReview(req.user.id, reviewId, rating, readReviewText(req.body));
    res.json({ success: true, id });
  } catch (err) {
    next(err);
  }
}

async function deleteReview(req, res, next) {
  try {
    const id = await reviewModel.deleteReview(req.user.id, req.body.reviewId);
    res.json({ success: true, id });
  } catch (err) {
    next(err);
  }
}

module.exports = { createReview, getReviews, updateReview, deleteReview };
