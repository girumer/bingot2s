// backend/routes/wallet.js
// The old /deductDeposit route was removed: nothing used it, it was not safe
// when two requests came at once, and a stolen web login could use it to
// spend a player's balance. Cartelas are paid for over the socket instead.
const express = require("express");
const router = express.Router();

router.post("/deductDeposit", (req, res) => {
  res.status(410).json({ message: "Not available" });
});

module.exports = router;
