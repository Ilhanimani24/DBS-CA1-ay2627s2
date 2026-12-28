const { query } = require("../config/database");

async function createComment(memberId, reviewId, commentText, parentId) {
  // PostgreSQL binds each array value to its numbered placeholder. Quotes in
  // a member's comment stay part of the text and cannot change the SQL.
  const result = await query("SELECT public.create_comment($1, $2, $3, $4) AS id",
    [memberId, reviewId, commentText, parentId]);
  return result.rows[0].id;
}

async function getComments(reviewId, memberId) {
  // get_comments returns a table. The query helper converts column names
  // such as parent_id and can_reply to parentId and canReply for the browser.
  const result = await query("SELECT * FROM public.get_comments($1, $2)", [reviewId, memberId]);
  return result.rows;
}

async function deleteComment(memberId, commentId) {
  // The function returns the requested ID even when replies still need a placeholder.
  const result = await query("SELECT public.delete_comment($1, $2) AS id", [memberId, commentId]);
  return result.rows[0].id;
}

module.exports = { createComment, getComments, deleteComment };
