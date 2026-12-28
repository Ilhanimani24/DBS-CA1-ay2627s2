const { query } = require("../config/database");

const getAllProducts = async () => {
  // LEFT JOIN keeps products with no reviews. COUNT(r.id) skips their NULL
  // review IDs, so those products display a count of zero.
  const result = await query(
    `SELECT p.*, COUNT(r.id)::INTEGER AS review_count
     FROM public.product p
     LEFT JOIN public.review r ON r.product_id = p.id
     GROUP BY p.id ORDER BY p.id`
  );
  return result.rows;
};

const getProductById = async (id) => {
  const result = await query("SELECT * FROM public.product WHERE id = $1", [id]);
  return result.rows[0];
};

const getProductWithReviews = async (id, memberId) => {
  const product = await getProductById(id);
  if (!product) return { product, reviews: [] };
  // Each review gets its own array of comments in a single product request.
  // json_agg collects the rows from get_comments in ID order. COALESCE returns
  // an empty array when the review has no comments, so the page can always loop over it.
  const reviews = await query(
    `SELECT r.id, r.rating, r.review_text, r.updated_at,
            m.username AS member_username, r.member_id = $2 AS is_mine,
            COALESCE((SELECT json_agg(c ORDER BY c.id)
                      FROM public.get_comments(r.id, $2) c), '[]'::json) AS comments
     FROM public.review r
     JOIN public.member m ON r.member_id = m.id
     WHERE r.product_id = $1
     ORDER BY r.updated_at DESC, r.id DESC`,
    [id, memberId]
  );
  return { product, reviews: reviews.rows };
};

module.exports = { getAllProducts, getProductById, getProductWithReviews };
