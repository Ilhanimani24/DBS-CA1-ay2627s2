const adminModel = require("../models/adminModel");

async function getSalesOrderSummary(req, res) {
  res.set("Cache-Control", "no-store");
  try {
    // Each filter should have a single value. Reject repeated parameters and nested objects.
    if (Object.values(req.query).some((value) => typeof value !== "string")) {
      return res.status(400).json({ success: false, message: "Choose one value per filter." });
    }
    const report = await adminModel.getSalesOrderSummary(req.query);
    res.json({ success: true, ...report });
  } catch (err) {
    // The function raises P0001 for invalid combinations. Invalid calendar dates
    // can fail during PostgreSQL's argument conversion before the function runs.
    if (err.code === "P0001") {
      return res.status(400).json({ success: false, message: err.message });
    }
    if (err.code === "22007" || err.code === "22008") {
      return res.status(400).json({ success: false, message: "Enter valid dates in YYYY-MM-DD format." });
    }
    console.error(err);
    res.status(500).json({ success: false, message: "Could not load the sales order summary." });
  }
}

module.exports = { getSalesOrderSummary };
