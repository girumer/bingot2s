const express = require("express");
const router = express.Router();
const transactionController = require("../controllers/transactionController");
const { verifyAdmin } = require("../middleware/adminMiddleware");

// parse SMS (existing)
router.post("/parseytytyttransaction", transactionController.parseTransaction);

// Only the bot may confirm deposits (it sends the secret API key).
// Before this, anyone on the internet could claim a pending deposit.
const requireBotKey = (req, res, next) => {
  const apiKey = req.headers['x-api-key'];
  if (!process.env.INTERNAL_API_SECRET || apiKey !== process.env.INTERNAL_API_SECRET) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  next();
};

// deposit confirmation (called by the bot)
router.post("/deposit", requireBotKey, transactionController.depositAmount);
router.get("/pending-transactions", verifyAdmin, transactionController.getPendingTransactions);
module.exports = router;
