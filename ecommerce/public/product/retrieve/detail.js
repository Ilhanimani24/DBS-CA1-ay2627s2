import { request } from "/review/api.js";

export async function loadProduct(id) {
  if (!/^[1-9]\d*$/.test(id)) throw new Error("Product not found.");
  // The first response includes every review for this product and its comments.
  const { product, reviews } = await request(`/api/product/retrieve/${id}`);
  document.title = `${product.name} · HydroMax Shop`;
  document.getElementById("pageTitle").textContent = product.name;
  document.getElementById("pageSubtitle").textContent = [
    product.productType, `S$${Number(product.unitPrice).toFixed(2)}`, `${product.stockQuantity} in stock`,
  ].join(" · ");
  document.getElementById("description").textContent = product.description;
  document.getElementById("writeReview").addEventListener("click", () => {
    localStorage.setItem("selectedProductId", product.id);
    location.assign("/review/create/");
  });
  document.getElementById("reviewCount").textContent = `Reviews (${reviews.length})`;
  const list = document.getElementById("reviewList");
  if (!reviews.length) list.textContent = "No reviews yet for this product.";
  for (const review of reviews) list.append(buildDiscussion(review));
  document.getElementById("detailStatus").hidden = true;
  document.getElementById("productInfo").hidden = false;
  // My Reviews links to a particular discussion, which only exists after loading.
  const selected = document.getElementById(location.hash.slice(1));
  if (selected?.classList.contains("discussion")) {
    selected.classList.add("selected-review");
    selected.scrollIntoView();
  }
}

function actionButton(label, onClick) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "text-action";
  button.textContent = label;
  button.addEventListener("click", onClick);
  return button;
}

function buildComment(comment, reply, remove) {
  const item = document.createElement("li");
  if (comment.isDeleted) {
    // Keep this list item as the attachment point for the remaining replies.
    const placeholder = document.createElement("em");
    placeholder.textContent = "Comment deleted";
    item.append(placeholder);
    return item;
  }
  const author = document.createElement("strong");
  author.textContent = comment.memberUsername + (comment.isMine ? " (you)" : "");
  const body = document.createElement("p");
  // Display the member's words literally, even if they include HTML tags.
  body.textContent = comment.commentText;
  item.append(author, body);
  // These flags control the buttons. PostgreSQL checks permission again on every write.
  if (comment.canReply) item.append(actionButton("Reply", () => reply(comment)));
  if (comment.isMine) {
    const button = actionButton("Delete", () => remove(comment.id));
    button.classList.add("delete-comment");
    item.append(button);
  }
  return item;
}

function renderThread(card, comments, reply, remove) {
  const list = card.querySelector(".comment-list");
  // Deleted placeholders keep the thread connected but do not count as comments.
  const count = comments.filter((comment) => !comment.isDeleted).length;
  card.querySelector(".comment-count").textContent = `Comments (${count})`;
  list.replaceChildren();
  // First, index each list item by comment ID. This lets us find a parent
  // even if its reply appeared earlier in the response.
  const items = new Map();
  for (const comment of comments) {
    items.set(comment.id, buildComment(comment, reply, remove));
  }
  // Next, group the items by parent. The null key holds top-level comments.
  // Replies to the same parent share one nested list under that parent's item.
  const branches = new Map([[null, list]]);
  for (const comment of comments) {
    if (!branches.has(comment.parentId)) {
      const replies = document.createElement("ol");
      items.get(comment.parentId).append(replies);
      branches.set(comment.parentId, replies);
    }
    branches.get(comment.parentId).append(items.get(comment.id));
  }
}

function buildDiscussion(review) {
  const template = document.getElementById("discussionTemplate");
  const card = template.content.firstElementChild.cloneNode(true);
  card.id = `review-${review.id}`;
  card.querySelector(".reviewer").textContent = review.memberUsername + (review.isMine ? " (you)" : "");
  card.querySelector(".stars").textContent = `${"★".repeat(review.rating)} · ${review.rating} / 5`;
  card.querySelector(".last-updated").textContent = `Updated ${new Date(review.updatedAt).toLocaleString()}`;
  card.querySelector(".review-content").textContent = review.reviewText;

  const form = card.querySelector(".comment-form");
  const input = form.querySelector("textarea");
  const submit = form.querySelector("button[type=submit]");
  const cancel = form.querySelector(".cancel-reply");
  const status = card.querySelector(".comment-status");
  // Each call to buildDiscussion keeps its own reply target, so selecting Reply
  // on one review cannot redirect a draft on another review.
  let parentId = null;

  function setReply(parent) {
    parentId = parent ? parent.id : null;
    // Review authors see the form only after selecting another member's comment.
    form.hidden = review.isMine && !parent;
    card.querySelector(".author-note").hidden = !form.hidden;
    cancel.hidden = !parent;
    form.querySelector(".comment-label").textContent = parent ? `Reply to ${parent.memberUsername}` : "Add a comment";
    submit.textContent = parent ? "Post reply" : "Post comment";
    status.textContent = "";
    if (parent) input.focus();
  }

  // Refresh only this discussion so drafts on other reviews stay intact.
  async function save(url, method, body, message) {
    // Prevent a second submission while this card is saving and refreshing.
    card.inert = true;
    status.textContent = "Saving…";
    try {
      await request(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      // Clear a draft only after a successful post. Deleting a separate
      // comment should leave the current reply target and draft in place.
      if (method === "POST") input.value = "";
      if (method === "POST" || body.commentId === parentId) setReply(null);
      status.textContent = message;
      try {
        const { comments } = await request(`/api/comment/retrieve/all?reviewId=${review.id}`);
        renderThread(card, comments, setReply, deleteComment);
      } catch {
        // The write succeeded. Reloading the page avoids posting the same text twice.
        status.textContent = `${message} Reload the page to see the latest comments.`;
      }
    } catch (error) {
      status.textContent = error.message;
    } finally {
      card.inert = false;
    }
  }

  function deleteComment(commentId) {
    if (window.confirm("Delete your comment? Any replies will stay visible.")) {
      save("/api/comment/delete", "DELETE", { commentId }, "Comment deleted.");
    }
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    save("/api/comment/create", "POST", {
      reviewId: review.id, parentId, commentText: input.value,
    }, parentId ? "Reply posted." : "Comment posted.");
  });
  cancel.addEventListener("click", () => {
    input.value = "";
    setReply(null);
  });
  setReply(null);
  renderThread(card, review.comments, setReply, deleteComment);
  return card;
}
