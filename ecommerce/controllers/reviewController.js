const reviewModel = require("../models/reviewModel");

async function createReview(req, res, next) {
  try {
    const { productId, rating, reviewText } = req.body;
    // The form supplies the review details. The verified login token identifies its author.
    const id = await reviewModel.createReview(req.user.id, productId, rating, reviewText);
    res.status(201).json({ success: true, id });
  } catch (err) {
    // PostgreSQL uses P0001 for the messages raised by create_review,
    // such as the completed-purchase rule. Show that reason on the form.
    if (err.code === "P0001") {
      return res.status(400).json({ success: false, message: err.message });
    }
    // These codes cover input PostgreSQL cannot read as an integer or fit into one.
    if (err.code === "22P02" || err.code === "22003") {
      return res.status(400).json({ success: false, message: "Product ID and rating must be whole numbers in range." });
    }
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

module.exports = { createReview, getReviews };
