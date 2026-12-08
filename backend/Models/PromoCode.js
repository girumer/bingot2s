const mongoose = require("mongoose");

const PromoCodeSchema = new mongoose.Schema({
  code: { type: String, required: true, unique: true, uppercase: true, trim: true },
  bonusAmount: { type: Number, default: 20 },
  maxRedemptions: { type: Number, default: 50 },
  redeemedCount: { type: Number, default: 0 },
  redeemedBy: { type: [Number], default: [] }, // telegramIds that already used it
  active: { type: Boolean, default: true },
  createdAt: { type: Date, default: Date.now },
});

module.exports = mongoose.model("PromoCode", PromoCodeSchema);
