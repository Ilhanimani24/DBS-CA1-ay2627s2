import { request } from "/review/api.js";
import { setupReviewForm } from "/review/reviewForm.js";

function showReview(review) {
  document.getElementById("rating").textContent = `${"★".repeat(review.rating)} · ${review.rating} / 5`;
  document.getElementById("reviewText").textContent = review.reviewText;
}

async function deleteReview(reviewId) {
  await request("/api/review/delete", {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ reviewId }),
  });
  return "Review deleted.";
}

setupReviewForm(showReview, deleteReview);
