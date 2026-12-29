const byId = (id) => document.getElementById(id);
const form = byId("filters");
const viewButtons = document.querySelectorAll("#views button");
const money = new Intl.NumberFormat("en-SG", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dateFormat = new Intl.DateTimeFormat("en-SG", { day: "2-digit", month: "short", year: "numeric" });

// The table and CSV share the same columns. PostgreSQL supplies the rows in display order.
const columns = {
  items: ["orderId", "orderDatetime", "customerName", "gender", "productName", "productType", "quantity", "unitPrice", "totalAmount", "status"],
  orders: ["orderId", "orderDatetime", "customerName", "gender", "itemCount", "quantity", "totalAmount", "status"],
  products: ["productName", "productType", "orderCount", "quantity", "totalAmount", "orderDatetime"],
  members: ["customerName", "gender", "orderCount", "quantity", "totalAmount", "orderDatetime"],
};
const labels = {
  orderId: "Order ID", orderDatetime: "Order date", customerName: "Customer", gender: "Gender",
  productName: "Product", productType: "Category", quantity: "Qty", unitPrice: "Unit price",
  totalAmount: "Total amount", status: "Status", itemCount: "Line items", orderCount: "Orders",
};
const sorts = {
  order_date: "Latest order first", total_amount: "Highest amount", quantity: "Highest quantity",
  order_count: "Most orders", customer_name: "Customer A–Z", product_name: "Product A–Z", status: "Status A–Z",
};

let view = "items";
let rows = [];

function heading(key) {
  if (key === "orderDatetime" && columns[view].includes("orderCount")) return "Latest order";
  return labels[key];
}

function setView(nextView) {
  view = nextView;
  for (const button of viewButtons) {
    button.setAttribute("aria-pressed", String(button.dataset.view === view));
  }
  // Keep the current sort when it also makes sense for the new grouping.
  const sort = byId("sortBy");
  const previous = sort.value;
  const options = ["order_date", "total_amount", "quantity"];
  if (columns[view].includes("orderCount")) options.push("order_count");
  if (columns[view].includes("customerName")) options.push("customer_name");
  if (columns[view].includes("productName")) options.push("product_name");
  if (columns[view].includes("status")) options.push("status");
  sort.replaceChildren(...options.map((key) => new Option(sorts[key], key)));
  sort.value = options.includes(previous) ? previous : "order_date";
  const header = byId("summaryHead");
  header.replaceChildren();
  for (const key of columns[view]) {
    const cell = document.createElement("th");
    cell.scope = "col";
    cell.textContent = heading(key);
    cell.dataset.column = key;
    header.append(cell);
  }
}

function updateStatCards(summary) {
  // A multi-item order only contributes once to the order count and average.
  // Those values come from the order totals in get_sale_order_summary.
  byId("statTotalOrders").textContent = summary?.totalOrders ?? "–";
  byId("statTotalCustomers").textContent = summary?.totalCustomers ?? "–";
  byId("statTotalRevenue").textContent = summary ? `S$${money.format(summary.totalRevenue)}` : "–";
  byId("statAvgOrder").textContent = summary ? `S$${money.format(summary.avgOrderValue)}` : "–";
  byId("orderNote").textContent = Number(summary?.emptyOrders)
    ? `${summary.emptyOrders} without items` : "All matching orders";
  byId("revenueNote").textContent = summary
    ? `${summary.completedOrders} completed ${Number(summary.completedOrders) === 1 ? "sale" : "sales"}`
    : "Completed sales";
}

function cellText(row, key, csv = false) {
  const value = row[key];
  if (key === "productName" && row.itemId === null) return "No items";
  if (value == null) return csv ? "" : "–";
  if (key === "orderDatetime") {
    // Use the calendar date stored in PostgreSQL without converting to UTC.
    return csv ? value.slice(0, 10) : dateFormat.format(new Date(value));
  }
  if (key === "unitPrice" || key === "totalAmount") {
    return csv ? Number(value).toFixed(2) : `S$${money.format(value)}`;
  }
  if (key === "gender") return { M: "Male", F: "Female" }[value] || value;
  if (key === "orderId" && !csv) return `#${value}`;
  return String(value);
}

function renderTable(emptyMessage = "No matching results. Try a wider date range or reset the filters.") {
  const body = byId("summaryTableBody");
  body.replaceChildren();
  if (!rows.length) {
    const cell = body.insertRow().insertCell();
    cell.colSpan = columns[view].length;
    cell.className = "table-placeholder";
    cell.textContent = emptyMessage;
    return;
  }
  for (const row of rows) {
    const tr = body.insertRow();
    for (const key of columns[view]) {
      const cell = tr.insertCell();
      cell.dataset.column = key;
      // textContent keeps product names and usernames as plain text.
      if (key === "status") {
        const badge = document.createElement("span");
        badge.className = "status-badge";
        badge.dataset.status = row.status;
        badge.textContent = cellText(row, key);
        cell.append(badge);
      } else {
        cell.textContent = cellText(row, key);
        // Only the product and member views include a maximum for the visual scale.
        if (key === "totalAmount" && row.maxAmount > 0 && row.totalAmount != null) {
          const bar = document.createElement("span");
          bar.className = "amount-bar";
          bar.setAttribute("aria-hidden", "true");
          bar.style.setProperty("--fill", `${100 * row.totalAmount / row.maxAmount}%`);
          cell.prepend(bar);
        }
      }
    }
  }
}

function setOrderDates(first, last) {
  const start = byId("startDate");
  const end = byId("endDate");
  for (const input of [start, end]) {
    input.min = first || "";
    input.max = last || "";
    input.disabled = !first || !last;
    if (input.disabled) input.value = "";
  }
  // Open each calendar at its end of the order history. Preserve a narrower
  // selection when switching views or filtering by category, gender or status.
  if (!start.value) start.value = first || "";
  if (!end.value) end.value = last || "";
}

async function loadSummary() {
  const params = new URLSearchParams(new FormData(form));
  params.set("groupBy", view);
  // Wait for the current request to finish before accepting another search.
  byId("filterFields").disabled = true;
  for (const button of viewButtons) button.disabled = true;
  byId("export").disabled = true;
  byId("message").textContent = "";
  byId("resultCount").textContent = "Loading…";
  rows = [];
  renderTable("Loading sales data…");
  updateStatCards(null);

  try {
    const response = await fetch(`/api/admin/dashboard/salesOrderSummary?${params}`, {
      headers: { Authorization: `Bearer ${localStorage.getItem("token")}` },
    });
    if (response.status === 401 || response.status === 403) {
      location.replace("/auth/login/");
      return;
    }
    const result = await response.json();
    if (!response.ok) throw new Error(result.message || "Could not load the sales order summary.");

    setOrderDates(result.firstOrderDate, result.lastOrderDate);
    const category = byId("productCategory");
    const selected = category.value;
    category.replaceChildren(new Option("All categories", ""),
      ...result.productTypes.map((type) => new Option(type, type)));
    category.value = selected;
    rows = result.data;
    renderTable();
    updateStatCards(result.summary);
    byId("resultCount").textContent = `${rows.length} ${rows.length === 1 ? "row" : "rows"}`;
    byId("export").disabled = !rows.length;
  } catch (error) {
    byId("message").textContent = error.message;
    byId("resultCount").textContent = "Search failed";
    renderTable("Check your filters and try again.");
  } finally {
    byId("filterFields").disabled = false;
    for (const button of viewButtons) button.disabled = false;
  }
}

// Quote commas, line breaks and quotes. Keep spreadsheet formula prefixes in
// member and product names as literal text when opening the file in Excel.
function csvField(value) {
  const text = /^\s*[=+@-]/.test(value) ? "'" + value : value;
  return '"' + text.replaceAll('"', '""') + '"';
}

function exportCSV() {
  if (!rows.length) return;
  const keys = columns[view];
  const records = [keys.map(heading), ...rows.map((row) => keys.map((key) => cellText(row, key, true)))];
  const csv = records.map((record) => record.map(csvField).join(",")).join("\r\n");
  const file = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);
  link.download = `sales-${view}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function resetFilters() {
  // Start with an unrestricted search so reset also picks up newly placed orders.
  form.reset();
  byId("sortBy").value = "order_date";
  setView("items");
  loadSummary();
}

byId("logout").addEventListener("click", () => {
  localStorage.clear();
  location.replace("/auth/login/");
});
byId("resetButton").addEventListener("click", resetFilters);
byId("export").addEventListener("click", exportCSV);
// Avoid exporting an earlier search while the displayed filters have pending changes.
form.addEventListener("input", () => {
  byId("export").disabled = true;
  byId("message").textContent = "";
  byId("resultCount").textContent = "Select Search to apply changes";
});
form.addEventListener("submit", (event) => {
  event.preventDefault();
  loadSummary();
});
for (const button of viewButtons) {
  button.addEventListener("click", () => {
    if (!form.reportValidity()) return;
    setView(button.dataset.view);
    loadSummary();
  });
}

if (!localStorage.getItem("token") || localStorage.getItem("role") !== "1") {
  location.replace("/auth/login/");
} else {
  byId("navUsername").textContent = localStorage.getItem("username") || "Admin";
  byId("dashboard").hidden = false;
  resetFilters();
}
