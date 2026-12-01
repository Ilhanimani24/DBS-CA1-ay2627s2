import { request } from "/review/api.js";

const productSelect = document.getElementById("product");
const submitButton = document.getElementById("submitReview");
const status = document.getElementById("status");

async function loadProducts() {
  try {
    const { products } = await request("/api/product/retrieve/all");
    for (const product of products) {
      productSelect.add(new Option(product.name, product.id));
    }
    // The Products page saves the ID when a member clicks Write a Review.
    // Use it once so a later visit can start with a fresh selection.
    productSelect.value = localStorage.getItem("selectedProductId") || "";
    localStorage.removeItem("selectedProductId");
    localStorage.removeItem("selectedProductName");
    submitButton.disabled = products.length === 0;
    status.textContent = products.length ? "" : "There are no products to review.";
  } catch (error) {
    status.textContent = error.message;
  }
}

document.getElementById("reviewForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  // Prevent a second click while PostgreSQL checks and saves the review.
  submitButton.disabled = true;
  status.textContent = "Posting review…";
  try {
    await request("/api/review/create", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        productId: productSelect.value,
        rating: document.getElementById("rating").value,
        reviewText: document.getElementById("reviewText").value,
      }),
    });
    // Open My Reviews after the server confirms the save. On failure, keep the draft on screen.
    window.location.assign("/review/retrieve/all/");
  } catch (error) {
    status.textContent = error.message;
    submitButton.disabled = false;
  }
});

loadProducts();
