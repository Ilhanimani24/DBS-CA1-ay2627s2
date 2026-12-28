-- Run after seeding the CA1 database. Re-running keeps existing reviews and comments.
BEGIN;

-- One member can review many products. Repeat purchases qualify for the same review.
CREATE TABLE IF NOT EXISTS public.review (
    id SERIAL PRIMARY KEY,
    member_id INTEGER NOT NULL REFERENCES public.member(id),
    product_id INTEGER NOT NULL REFERENCES public.product(id),
    rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
    review_text TEXT NOT NULL CHECK (review_text ~ '[^[:space:]]'),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (member_id, product_id)
);

-- A top-level comment has no parent. A reply must belong to its parent's review.
CREATE TABLE IF NOT EXISTS public.comment (
    id SERIAL PRIMARY KEY,
    review_id INTEGER NOT NULL REFERENCES public.review(id) ON DELETE CASCADE,
    member_id INTEGER NOT NULL REFERENCES public.member(id),
    parent_id INTEGER,
    comment_text TEXT NOT NULL CHECK (comment_text ~ '[^[:space:]]'),
    UNIQUE (review_id, id),
    CHECK (parent_id <> id),
    FOREIGN KEY (review_id, parent_id) REFERENCES public.comment(review_id, id)
);

CREATE OR REPLACE FUNCTION public.create_review(
    p_member_id INTEGER, p_product_id INTEGER, p_rating INTEGER, p_review_text TEXT
) RETURNS INTEGER AS $$
DECLARE
    new_review_id INTEGER;
BEGIN
    -- Reject missing or invalid input before saving. The text must contain
    -- at least one character other than whitespace.
    IF p_rating IS NULL OR p_rating NOT BETWEEN 1 AND 5 THEN
        RAISE EXCEPTION 'Choose a rating from 1 to 5.';
    END IF;
    IF p_review_text IS NULL OR p_review_text !~ '[^[:space:]]' THEN
        RAISE EXCEPTION 'Enter some review text.';
    END IF;
    -- The order identifies the buyer and status, while its items identify the products.
    -- EXISTS needs only one completed purchase, even if the member bought it twice.
    IF NOT EXISTS (
        SELECT 1
        FROM public.sale_order AS so
        JOIN public.sale_order_item AS item ON item.sale_order_id = so.id
        WHERE so.member_id = p_member_id AND item.product_id = p_product_id
          AND so.status = 'COMPLETED'
    ) THEN
        RAISE EXCEPTION 'You can only review a product from one of your completed orders.';
    END IF;

    -- The unique member/product pair prevents duplicates even if two requests arrive together.
    -- RETURNING captures the new review ID so the caller can identify the saved review.
    INSERT INTO public.review (member_id, product_id, rating, review_text)
    VALUES (p_member_id, p_product_id, p_rating, btrim(p_review_text))
    ON CONFLICT (member_id, product_id) DO NOTHING
    RETURNING id INTO new_review_id;

    -- PL/pgSQL sets FOUND to false when ON CONFLICT skips the insert.
    IF NOT FOUND THEN
        RAISE EXCEPTION 'You have already reviewed this product.';
    END IF;
    RETURN new_review_id;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION public.get_reviews(p_member_id INTEGER)
RETURNS TABLE (id INTEGER, product_id INTEGER, product_name VARCHAR, rating INTEGER,
               review_text TEXT, updated_at TIMESTAMPTZ) AS $$
BEGIN
    -- RETURN QUERY sends all matching rows back to My Reviews. The product join
    -- supplies the display name, and the member filter selects this author's reviews.
    RETURN QUERY
        SELECT r.id, r.product_id, p.name, r.rating, r.review_text, r.updated_at
        FROM public.review AS r
        JOIN public.product AS p ON p.id = r.product_id
        WHERE r.member_id = p_member_id
        -- Show the most recently updated reviews first. The higher ID comes first on a tie.
        ORDER BY r.updated_at DESC, r.id DESC;
END;
$$ LANGUAGE plpgsql STABLE;

CREATE OR REPLACE FUNCTION public.update_review(
    p_member_id INTEGER, p_review_id INTEGER, p_rating INTEGER, p_review_text TEXT
) RETURNS INTEGER AS $$
BEGIN
    IF p_review_id IS NULL OR p_review_id <= 0 THEN
        RAISE EXCEPTION 'Choose a review to update.';
    END IF;
    IF p_rating IS NULL OR p_rating NOT BETWEEN 1 AND 5 THEN
        RAISE EXCEPTION 'Choose a rating from 1 to 5.';
    END IF;
    IF p_review_text IS NULL OR p_review_text !~ '[^[:space:]]' THEN
        RAISE EXCEPTION 'Enter some review text.';
    END IF;

    -- Check ownership in the same statement that changes the review.
    UPDATE public.review
       SET rating = p_rating, review_text = btrim(p_review_text), updated_at = CURRENT_TIMESTAMP
     WHERE id = p_review_id AND member_id = p_member_id;

    -- Give the same response for a missing review and one owned by another member.
    IF NOT FOUND THEN
        RAISE EXCEPTION 'This review is not in My Reviews.' USING ERRCODE = 'P0002';
    END IF;
    RETURN p_review_id;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION public.delete_review(
    p_member_id INTEGER, p_review_id INTEGER
) RETURNS INTEGER AS $$
BEGIN
    IF p_review_id IS NULL OR p_review_id <= 0 THEN
        RAISE EXCEPTION 'Choose a review to delete.';
    END IF;

    -- ON DELETE CASCADE removes all comments and replies for this review only.
    DELETE FROM public.review
     WHERE id = p_review_id AND member_id = p_member_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'This review is not in My Reviews.' USING ERRCODE = 'P0002';
    END IF;
    RETURN p_review_id;
END;
$$ LANGUAGE plpgsql;

COMMIT;
