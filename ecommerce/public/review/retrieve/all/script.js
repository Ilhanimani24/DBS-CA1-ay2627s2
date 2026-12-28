import { request } from "/review/api.js";

function reviewLink(review, action) {
  const link = document.createElement("a");
  link.className = action === "Delete" ? "btn-review btn-delete" : "btn-review";
  link.href = `/review/${action.toLowerCase()}/?id=${review.id}`;
  link.textContent = action;
  link.setAttribute("aria-label", `${action} review for ${review.productName}`);
  return link;
}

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
      const actions = document.createElement("div");
      actions.className = "review-actions";
      // The query selects the product. The #review fragment tells detail.js
      // which discussion to highlight once all the reviews have loaded.
      const discussion = document.createElement("a");
      discussion.href = `/product/retrieve/?id=${review.productId}#review-${review.id}`;
      discussion.className = "discussion-link";
      discussion.textContent = "View comments";
      actions.append(reviewLink(review, "Update"), reviewLink(review, "Delete"), discussion);
      card.append(title, rating, body, details, actions);
      list.append(card);
    }
    // Show the update or deletion confirmation once, even after the page redirect.
    const message = sessionStorage.getItem("reviewMessage") || "";
    sessionStorage.removeItem("reviewMessage");
    const empty = reviews.length ? "" : "You haven’t reviewed any products yet.";
    status.textContent = [message, empty].filter(Boolean).join(" ");
  } catch (error) {
    status.textContent = error.message;
  }
}

loadReviews();
