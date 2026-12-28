import { request } from "/review/api.js";
import { setupReviewForm } from "/review/reviewForm.js";

const rating = document.getElementById("rating");
const reviewText = document.getElementById("reviewText");

function showReview(review) {
  rating.value = review.rating;
  reviewText.value = review.reviewText;
}

async function updateReview(reviewId) {
  await request("/api/review/update", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ reviewId, rating: rating.value, reviewText: reviewText.value }),
  });
  return "Review updated.";
}

setupReviewForm(showReview, updateReview);
