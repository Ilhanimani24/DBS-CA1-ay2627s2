-- Run after the five original shop tables have been created and seeded.
-- Example for pgAdmin
-- SELECT * FROM public.get_sale_order_summary(
--     p_status => 'COMPLETED', p_group_by => 'products', p_sort_by => 'total_amount'
-- );
CREATE OR REPLACE FUNCTION public.get_sale_order_summary(
    p_start_date DATE DEFAULT NULL,
    p_end_date DATE DEFAULT NULL,
    p_product_type TEXT DEFAULT NULL,
    p_gender TEXT DEFAULT NULL,
    p_status TEXT DEFAULT NULL,
    p_sort_by TEXT DEFAULT 'order_date',
    p_group_by TEXT DEFAULT 'items'
) RETURNS TABLE (
    total_orders BIGINT, total_customers BIGINT, total_revenue NUMERIC,
    avg_order_value NUMERIC, completed_orders BIGINT, empty_orders BIGINT,
    product_types JSON, data JSON
) AS $$
BEGIN
    IF p_start_date > p_end_date THEN
        RAISE EXCEPTION 'Start date cannot be after end date.';
    END IF;
    IF p_gender NOT IN ('M', 'F') OR p_status NOT IN ('COMPLETED', 'PACKING', 'CANCELLED') THEN
        RAISE EXCEPTION 'Choose a valid gender and order status.';
    END IF;
    IF p_group_by IS NULL OR p_group_by NOT IN ('items', 'orders', 'products', 'members') THEN
        RAISE EXCEPTION 'Choose a valid grouping.';
    END IF;
    IF p_sort_by IS NULL OR NOT (
        p_sort_by IN ('order_date', 'total_amount', 'quantity')
        OR (p_sort_by = 'customer_name' AND p_group_by <> 'products')
        OR (p_sort_by = 'status' AND p_group_by IN ('items', 'orders'))
        OR (p_sort_by = 'order_count' AND p_group_by IN ('products', 'members'))
        OR (p_sort_by = 'product_name' AND p_group_by IN ('products', 'items'))
    ) THEN
        RAISE EXCEPTION 'Choose a valid sort option for this grouping.';
    END IF;

    RETURN QUERY
    WITH lines AS (
        -- Keep orders that have no items, unless a specific product type is requested.
        -- The original schema stores the price on the product only.
        SELECT so.id AS order_id, so.order_datetime, so.status,
               m.id AS member_id, m.username AS customer_name, m.gender,
               i.id AS item_id, p.id AS product_id, p.name AS product_name,
               p.product_type, i.quantity, p.unit_price, i.quantity * p.unit_price AS total_amount
        FROM public.sale_order so
        JOIN public.member m ON m.id = so.member_id
        LEFT JOIN public.sale_order_item i ON i.sale_order_id = so.id
        LEFT JOIN public.product p ON p.id = i.product_id
        WHERE (p_start_date IS NULL OR so.order_datetime >= p_start_date)
          -- The exclusive upper bound includes every time on the end date.
          AND (p_end_date IS NULL OR so.order_datetime < p_end_date + INTERVAL '1 day')
          AND (p_product_type IS NULL OR p.product_type = p_product_type)
          AND (p_gender IS NULL OR m.gender = p_gender)
          AND (p_status IS NULL OR so.status = p_status)
    ), orders AS (
        -- Count an order once, even if several of its items matched the filters.
        -- SUM stays NULL for an empty order so AVG skips it.
        SELECT order_id, order_datetime, status, member_id, customer_name, gender,
               COUNT(item_id) AS item_count, SUM(quantity) AS quantity, SUM(total_amount) AS total_amount
        FROM lines
        GROUP BY order_id, order_datetime, status, member_id, customer_name, gender
    ), products AS (
        -- GROUP BY totals each product first. The window function then finds
        -- the largest total in this result to scale the comparison bars.
        SELECT product_id, product_name, product_type, COUNT(DISTINCT order_id) AS order_count,
               MAX(order_datetime) AS order_datetime, SUM(quantity) AS quantity,
               SUM(total_amount) AS total_amount, MAX(SUM(total_amount)) OVER () AS max_amount
        FROM lines
        WHERE item_id IS NOT NULL
        GROUP BY product_id, product_name, product_type
    ), members AS (
        SELECT member_id, customer_name, gender, COUNT(*) AS order_count,
               MAX(order_datetime) AS order_datetime, SUM(quantity) AS quantity,
               SUM(total_amount) AS total_amount, MAX(SUM(total_amount)) OVER () AS max_amount
        FROM orders
        GROUP BY member_id, customer_name, gender
    ), report AS (
        -- Only the chosen grouping contributes rows. Keep a common set of sort
        -- keys alongside the JSON record so the same ORDER BY works for all views.
        SELECT to_json(l) AS record, order_datetime, total_amount, quantity, customer_name,
               product_name, status, NULL::BIGINT AS order_count, order_id AS sort_id, item_id
        FROM lines l WHERE p_group_by = 'items'
        UNION ALL
        SELECT to_json(o), order_datetime, total_amount, quantity, customer_name,
               NULL, status, NULL, order_id, NULL
        FROM orders o WHERE p_group_by = 'orders'
        UNION ALL
        SELECT to_json(p), order_datetime, total_amount, quantity, NULL,
               product_name, NULL, order_count, product_id, NULL
        FROM products p WHERE p_group_by = 'products'
        UNION ALL
        SELECT to_json(m), order_datetime, total_amount, quantity, customer_name,
               NULL, NULL, order_count, member_id, NULL
        FROM members m WHERE p_group_by = 'members'
    )
    SELECT COUNT(*), COUNT(DISTINCT o.member_id),
           COALESCE(ROUND(SUM(o.total_amount) FILTER (WHERE o.status = 'COMPLETED'), 2), 0),
           COALESCE(ROUND(AVG(o.total_amount) FILTER (WHERE o.status = 'COMPLETED'), 2), 0),
           COUNT(*) FILTER (WHERE o.status = 'COMPLETED' AND o.item_count > 0),
           COUNT(*) FILTER (WHERE o.item_count = 0),
           -- Keep all categories available even after a search returns no matches.
           COALESCE((SELECT json_agg(DISTINCT product_type ORDER BY product_type)
                     FROM public.product WHERE product_type IS NOT NULL), '[]'::json),
           -- Sort before collecting the rows. IDs break ties consistently across exports.
           COALESCE((SELECT json_agg(r.record ORDER BY
               CASE WHEN p_sort_by = 'total_amount' THEN r.total_amount END DESC NULLS LAST,
               CASE WHEN p_sort_by = 'quantity' THEN r.quantity END DESC NULLS LAST,
               CASE WHEN p_sort_by = 'order_count' THEN r.order_count END DESC NULLS LAST,
               CASE WHEN p_sort_by = 'customer_name' THEN r.customer_name END,
               CASE WHEN p_sort_by = 'product_name' THEN r.product_name END,
               CASE WHEN p_sort_by = 'status' THEN r.status END,
               r.order_datetime DESC, r.sort_id, r.item_id)
             FROM report r), '[]'::json)
    FROM orders o;
END;
$$ LANGUAGE plpgsql STABLE;

-- Calendar limits come from all orders, including orders with no items.
-- Use date-only strings so the browser never shifts a boundary across time zones.
CREATE OR REPLACE FUNCTION public.get_sale_order_date_range()
RETURNS TABLE (first_order_date TEXT, last_order_date TEXT) AS $$
    SELECT to_char(MIN(order_datetime), 'YYYY-MM-DD'),
           to_char(MAX(order_datetime), 'YYYY-MM-DD')
    FROM public.sale_order;
$$ LANGUAGE sql STABLE;
