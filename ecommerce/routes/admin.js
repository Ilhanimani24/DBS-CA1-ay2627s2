const express = require("express");
const { verifyToken, verifyAdmin } = require("../middleware/auth");
const { getSalesOrderSummary } = require("../controllers/adminController");
const router = express.Router();

// verifyToken reads the signed role before verifyAdmin checks for role 1.
// The browser's role setting alone cannot grant access to sales data.
router.get("/dashboard/salesOrderSummary", verifyToken, verifyAdmin, getSalesOrderSummary);

module.exports = router;
