import { request } from "/review/api.js";

// Both actions start from My Reviews. Only the review ID travels in the URL.
export async function setupReviewForm(showReview, submitReview) {
  const form = document.getElementById("reviewForm");
  const status = document.getElementById("status");
  const button = document.getElementById("submitReview");
  const id = new URLSearchParams(location.search).get("id");

  try {
    const { reviews } = await request("/api/review/retrieve/all");
    const review = reviews.find((item) => String(item.id) === id);
    if (!review) throw new Error("This review is not in My Reviews.");

    document.getElementById("productName").textContent = review.productName;
    document.getElementById("reviewId").textContent = `Review #${review.id}`;
    showReview(review);
    status.textContent = "";
    form.hidden = false;

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (button.disabled) return;
      button.disabled = true;
      status.textContent = "";
      try {
        const message = await submitReview(review.id);
        sessionStorage.setItem("reviewMessage", message);
        location.replace("/review/retrieve/all/");
      } catch (error) {
        status.textContent = error.message;
        button.disabled = false;
      }
    });
  } catch (error) {
    status.textContent = error.message;
    document.getElementById("back").hidden = false;
  }
}
