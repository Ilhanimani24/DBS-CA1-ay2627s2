const commentModel = require("../models/commentModel");

async function createComment(req, res, next) {
  try {
    // Top-level comments and replies share this endpoint. A reply supplies its parent's ID.
    const { reviewId, commentText, parentId = null } = req.body;
    // Send non-text input as NULL so create_comment can return its usual validation message.
    const text = typeof commentText === "string" ? commentText : null;
    const id = await commentModel.createComment(req.user.id, reviewId, text, parentId);
    res.status(201).json({ success: true, id });
  } catch (err) {
    next(err);
  }
}

async function getComments(req, res, next) {
  try {
    // The URL selects the review. The signed-in member determines which actions appear.
    const comments = await commentModel.getComments(req.query.reviewId, req.user.id);
    res.json({ success: true, comments });
  } catch (err) {
    next(err);
  }
}

async function deleteComment(req, res, next) {
  try {
    // Take the member ID from the verified token so callers cannot choose another owner.
    const id = await commentModel.deleteComment(req.user.id, req.body.commentId);
    res.json({ success: true, id });
  } catch (err) {
    next(err);
  }
}

module.exports = { createComment, getComments, deleteComment };
