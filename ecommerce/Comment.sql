-- Run after Review.sql. A deleted comment only needs a placeholder while it has replies.
BEGIN;

ALTER TABLE public.comment ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN NOT NULL DEFAULT FALSE;
-- delete_comment checks for children by review and parent. This index lets
-- PostgreSQL find those replies without scanning every comment in the table.
CREATE INDEX IF NOT EXISTS comment_parent_idx ON public.comment (review_id, parent_id);

CREATE OR REPLACE FUNCTION public.create_comment(
    p_member_id INTEGER, p_review_id INTEGER, p_comment_text TEXT, p_parent_id INTEGER DEFAULT NULL
) RETURNS INTEGER AS $$
DECLARE
    review_author INTEGER;
    parent_author INTEGER;
    new_comment_id INTEGER;
BEGIN
    -- Require at least one character other than whitespace, even for direct calls in pgAdmin.
    IF p_comment_text IS NULL OR p_comment_text !~ '[^[:space:]]' THEN
        RAISE EXCEPTION 'Enter some comment text.';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.member WHERE id = p_member_id) THEN
        RAISE EXCEPTION 'Member not found.' USING ERRCODE = 'P0002';
    END IF;

    -- Lock this review during changes to its thread so a reply cannot race a deletion.
    SELECT member_id INTO review_author FROM public.review WHERE id = p_review_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Review not found.' USING ERRCODE = 'P0002';
    END IF;

    -- A NULL parent starts a new discussion. Only other members can do that.
    IF p_parent_id IS NULL THEN
        IF review_author = p_member_id THEN
            RAISE EXCEPTION 'You can only reply to other members on your own review.';
        END IF;
    ELSE
        -- A reply must point to a visible comment on this same review.
        SELECT member_id INTO parent_author FROM public.comment
        WHERE id = p_parent_id AND review_id = p_review_id AND NOT is_deleted;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'That comment is unavailable on this review.' USING ERRCODE = 'P0002';
        END IF;
        -- The review author may answer another member, but cannot reply to their own reply.
        IF review_author = p_member_id AND parent_author = p_member_id THEN
            RAISE EXCEPTION 'You can only reply to other members on your own review.';
        END IF;
    END IF;

    -- RETURNING gives the caller the ID from this insert, even when other members post at once.
    INSERT INTO public.comment (review_id, member_id, comment_text, parent_id)
    VALUES (p_review_id, p_member_id, btrim(p_comment_text), p_parent_id)
    RETURNING id INTO new_comment_id;
    RETURN new_comment_id;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION public.get_comments(p_review_id INTEGER, p_member_id INTEGER DEFAULT NULL)
RETURNS TABLE (id INTEGER, review_id INTEGER, parent_id INTEGER, member_username VARCHAR,
               comment_text TEXT, is_deleted BOOLEAN, is_mine BOOLEAN, can_reply BOOLEAN) AS $$
DECLARE
    review_author INTEGER;
BEGIN
    SELECT r.member_id INTO review_author FROM public.review AS r WHERE r.id = p_review_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Review not found.' USING ERRCODE = 'P0002';
    END IF;

    -- Keep a deleted parent's ID so replies stay connected. The CASE expressions
    -- hide the parent's username and text from everyone viewing the discussion.
    RETURN QUERY
        SELECT c.id, c.review_id, c.parent_id,
               CASE WHEN NOT c.is_deleted THEN m.username END,
               CASE WHEN NOT c.is_deleted THEN c.comment_text END,
               c.is_deleted,
               -- is_mine controls Delete and can_reply controls Reply. Both are
               -- false when get_comments is called without a viewing member.
               NOT c.is_deleted AND p_member_id IS NOT NULL AND c.member_id = p_member_id,
               NOT c.is_deleted AND p_member_id IS NOT NULL
                   AND (review_author <> p_member_id OR c.member_id <> p_member_id)
        FROM public.comment AS c
        JOIN public.member AS m ON m.id = c.member_id
        WHERE c.review_id = p_review_id
        ORDER BY c.id;
END;
$$ LANGUAGE plpgsql STABLE;

CREATE OR REPLACE FUNCTION public.delete_comment(p_member_id INTEGER, p_comment_id INTEGER)
RETURNS INTEGER AS $$
DECLARE
    current_id INTEGER := p_comment_id;
BEGIN
    -- Take the same review lock as create_comment before changing the thread.
    PERFORM 1 FROM public.review AS r
    JOIN public.comment AS c ON c.review_id = r.id
    WHERE c.id = p_comment_id AND c.member_id = p_member_id
    FOR UPDATE OF r;

    -- Check ownership in the UPDATE itself. Replacing the text keeps the row
    -- available as a parent until we know whether any replies still need it.
    UPDATE public.comment SET is_deleted = TRUE, comment_text = '[deleted]'
    WHERE id = p_comment_id AND member_id = p_member_id AND NOT is_deleted;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'This comment is unavailable or belongs to another member.' USING ERRCODE = 'P0002';
    END IF;

    -- Remove a deleted leaf, then check its parent. RETURNING sets current_id
    -- to NULL at the root or when no row qualifies, ending the loop.
    WHILE current_id IS NOT NULL LOOP
        DELETE FROM public.comment AS c
        WHERE c.id = current_id AND c.is_deleted AND NOT EXISTS (
            SELECT 1 FROM public.comment AS child
            WHERE child.review_id = c.review_id AND child.parent_id = c.id
        )
        RETURNING c.parent_id INTO current_id;
    END LOOP;
    RETURN p_comment_id;
END;
$$ LANGUAGE plpgsql;

COMMIT;
