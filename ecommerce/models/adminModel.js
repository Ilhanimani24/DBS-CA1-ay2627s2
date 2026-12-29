const { query } = require("../config/database");

async function getSalesOrderSummary({ startDate, endDate, productType, gender, status, sortBy, groupBy }) {
  // NULL leaves a filter open. PostgreSQL handles filtering, grouping, totals and sorting.
  const result = await query(
    `SELECT * FROM public.get_sale_order_summary($1, $2, $3, $4, $5, $6, $7)
     CROSS JOIN public.get_sale_order_date_range()`,
    [startDate || null, endDate || null, productType || null, gender || null,
      status || null, sortBy || "order_date", groupBy || "items"]
  );
  // Both functions return one row, even when the current search has no matches.
  const { data, productTypes, firstOrderDate, lastOrderDate, ...summary } = result.rows[0];
  return { summary, productTypes, firstOrderDate, lastOrderDate, data };
}

module.exports = { getSalesOrderSummary };
