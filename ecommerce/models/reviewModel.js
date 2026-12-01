const { query } = require("../config/database");

async function createReview(memberId, productId, rating, reviewText) {
  // PostgreSQL binds $1 through $4 to the array values in order. The function
  // checks eligibility and returns one value, which AS id names in the result row.
  const result = await query("SELECT public.create_review($1, $2, $3, $4) AS id",
    [memberId, productId, rating, reviewText]);
  return result.rows[0].id;
}

async function getReviews(memberId) {
  // get_reviews returns a table, so each row becomes one entry on My Reviews.
  const result = await query("SELECT * FROM public.get_reviews($1)", [memberId]);
  return result.rows;
}

module.exports = { createReview, getReviews };
