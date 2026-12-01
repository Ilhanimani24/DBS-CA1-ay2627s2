import { request } from "/review/api.js";

async function loadReviews() {
  const status = document.getElementById("status");
  try {
    const { reviews } = await request("/api/review/retrieve/all");
    const list = document.getElementById("reviews");
    // Build one card per row in the newest-first order returned by get_reviews.
    for (const review of reviews) {
      const card = document.createElement("article");
      card.className = "review-panel";
      const title = document.createElement("h2");
      title.textContent = review.productName;
      const rating = document.createElement("p");
      rating.textContent = `${"★".repeat(review.rating)} · ${review.rating} / 5`;
      const body = document.createElement("p");
      // textContent displays the member's words literally, including any HTML characters.
      body.textContent = review.reviewText;
      const details = document.createElement("small");
      details.textContent = `Review #${review.id} · Last updated ${new Date(review.updatedAt).toLocaleString()}`;
      card.append(title, rating, body, details);
      list.append(card);
    }
    status.textContent = reviews.length ? "" : "You haven’t reviewed any products yet.";
  } catch (error) {
    status.textContent = error.message;
  }
}

loadReviews();
