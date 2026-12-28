const express = require("express");
const { verifyToken } = require("../middleware/auth");
const { createComment, getComments, deleteComment } = require("../controllers/commentController");
const router = express.Router();

// Verify the login token before any comment controller reads req.user.id.
router.use(verifyToken);
router.post("/create", createComment);
router.get("/retrieve/all", getComments);
router.delete("/delete", deleteComment);

// Controllers pass database errors here with next(err). The SQL functions
// use P0001 for invalid input and P0002 for missing or unavailable records.
router.use((err, req, res, next) => {
  if (err.code === "P0001" || err.code === "P0002") {
    return res.status(err.code === "P0002" ? 404 : 400).json({ success: false, message: err.message });
  }
  // PostgreSQL can reject a malformed or oversized integer before the function runs.
  if (err.code === "22P02" || err.code === "22003") {
    return res.status(400).json({ success: false, message: "Choose a valid review or comment." });
  }
  console.error(err);
  res.status(500).json({ success: false, message: "Could not complete the comment request." });
});

module.exports = router;
