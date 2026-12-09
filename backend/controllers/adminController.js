const BingoBord = require('../Models/BingoBord');
const  Transaction=require('../Models/Transaction');
const PromoCode = require('../Models/PromoCode');
const bcrypt = require('bcryptjs');
const axios = require('axios');
const jwt = require('jsonwebtoken');
const { secretkey } = require('../config/jwtconfig');
//const bot = require("../src/bot");
// Admin login
exports.adminLogin = async (req, res) => {
  try {
    const { username, password } = req.body;
    const admin = await BingoBord.findOne({ username, role: 'admin' });
    if (!admin) return res.status(401).json({ message: 'Admin not found' });

    const isMatch = await bcrypt.compare(password, admin.password);
    if (!isMatch) return res.status(401).json({ message: 'Wrong password' });

    const token = jwt.sign({ username, role: 'admin' }, secretkey, { expiresIn: '1d' });
    res.json({ message: 'Login successful', token });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};

// Get all users
exports.getAllUsers = async (req, res) => {
  try {
    // Get query params for pagination
    let { page = 1, limit = 10 } = req.query;
    page = parseInt(page, 10);
    limit = parseInt(limit, 10);

    const skip = (page - 1) * limit;

    // Fetch users with role client or admin
    const users = await BingoBord.find({ role: { $in: ['client', 'admin'] } })
      .select('-password') // Exclude password
      .skip(skip)
      .limit(limit);

    // Count total users with role client or admin
    const totalUsers = await BingoBord.countDocuments({ role: { $in: ['client', 'admin'] } });

    const totalPages = Math.ceil(totalUsers / limit);

    res.json({
      users,
      totalUsers,
      totalPages,
      currentPage: page,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};



// Get total deposits and withdrawals
exports.getTransactions = async (req, res) => {
  try {
    // Calculate total deposit amount
    const totalDeposit = await Transaction.aggregate([
      { $match: { method: 'deposit' } },
      { $group: { _id: null, totalAmount: { $sum: "$amount" } } }
    ]);

    // Calculate total withdrawal amount
    const totalWithdrawal = await Transaction.aggregate([
      { $match: { method: 'withdrawal' } },
      { $group: { _id: null, totalAmount: { $sum: "$amount" } } }
    ]);
    
    // Fetch all transactions to display in a list
    const transactions = await Transaction.find().sort({ createdAt: -1 }).limit(100);

    // Extract the total amounts, defaulting to 0 if no transactions are found
    const totalDepositAmount = totalDeposit.length > 0 ? totalDeposit[0].totalAmount : 0;
    const totalWithdrawalAmount = totalWithdrawal.length > 0 ? totalWithdrawal[0].totalAmount : 0;

    // Send a single response object that contains all the data your frontend needs
    res.json({ 
      totalDeposit: totalDepositAmount, 
      totalWithdraw: totalWithdrawalAmount,
      transactions: transactions // The list of transactions
    });
  } catch (err) {
    console.error("Server error:", err);
    res.status(500).json({ message: 'Server error' });
  }
};

exports.registerUser = async (req, res) => {
  try {
    const { username, phoneNumber, password, role } = req.body;

    if (!username || !phoneNumber || !password || !role) {
      return res.status(400).json({ message: 'All fields are required' });
    }

    // Check if username or phoneNumber exists
    const existing = await BingoBord.findOne({
      $or: [{ username }, { phoneNumber }]
    });
    if (existing) {
      return res.status(400).json({ message: 'Username or phone number already exists' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const newUser = new BingoBord({
      username,
      phoneNumber,
      password: hashedPassword,
      role, // client or admin
      Wallet: 0,
      coins: 0,
    });

    await newUser.save();
    res.json({ message: 'User registered successfully', user: { username, phoneNumber, role } });

  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};


exports.broadcastToAllCustomers = async (req, res) => {
    try {
        const allUsers = await BingoBord.find({}, 'telegramId');
        const token = process.env.BOT_TOKEN; // main bot token
        const supportUrl = /^https?:\/\//.test(process.env.SUPPORT_GROUP || "")
            ? process.env.SUPPORT_GROUP
            : "https://" + (process.env.SUPPORT_GROUP || "t.me/adeyebingo");

        const message = `🎉🎉🎉 ፕሮሞ ፕሮሞ ፕሮሞ! Promo Code ተለቀቀ ተለቀቀ!!! 🔥🔥🔥🔥
🔥🔥🔥🔥 10 ብር ለ 100 ሰዎች ጀመረ ጀመረ። 🔥🔥🔥🔥
🎁 ኮድ:- <code>100200</code> (ኮፒ ለማድረግ ይንኩት)
🎁🎁 ቦቱ ላይ ገብተው "🎁 Promo Code" የሚለውን በመጫን ኮዱን ያስገቡ። ቀድመው የሚገቡ የመጀመሪያ 100 ሰዎች ተሸላሚ ይሆናሉ። 🏃‍♂️🏃‍♂️
⚠️ ኮዱን ለመጠቀም ቢያንስ 50 ብር ዲፖዚት ማድረግ ያስፈልጋል።`;

        let successCount = 0;
        let failCount = 0;

        for (const user of allUsers) {
            if (user.telegramId) {
                try {
                    await axios.post(`https://api.telegram.org/bot${token}/sendMessage`, {
                        chat_id: user.telegramId,
                        text: message,
                        parse_mode: 'HTML',
                        reply_markup: {
                            inline_keyboard: [
                                [{ text: "🎁 Promo Code", callback_data: "promo" }],
                                [
                                    { text: "🎮 Play Bingo", callback_data: "play" },
                                    { text: "🎱 Fast Keno", callback_data: "keno" }
                                ],
                                [{ text: "💬 ሳፖርት ግሩፕ", url: supportUrl }]
                            ]
                        }
                    });
                    successCount++;
                } catch (error) {
                     if (error.response?.data?.error_code === 403) {
        // Silently skip blocked users (or log once at the end)
        failCount++;
    } else {
        console.log(`Failed to send to ${user.telegramId}:`, error.response?.data || error.message);
        failCount++;
    }
                }
                // Small delay to avoid hitting rate limits
                await new Promise(resolve => setTimeout(resolve, 50));
            }
        }

        console.log(`Broadcast completed. Sent to ${successCount}, failed for ${failCount}.`);
        return res.status(200).json({
            message: `Broadcast sent to ${successCount} users, failed for ${failCount}.`
        });

    } catch (err) {
        console.error("Broadcast failed:", err);
        return res.status(500).json({ error: "Failed to broadcast message." });
    }
};
// Register user (admin can choose role)
/* exports.broadcastToAllCustomers = async (req, res) => {
  try {
    const allUsers = await BingoBord.find({}, 'telegramId');

    const imageUrl = process.env.BROADCAST_IMAGE_URL; // or local path
    const message = `ዛሬም ያሸነፉ 🔥🔥🔥
ጨዋታ ባሽነፉ ግዜ አንድ ኮይን እንደሚጨምርሎት ያቃሉ ?🔥🔥🔥
ያሎትንስ ኮይን ወድ ዋሌት እንድሚቅይሩስ ያቃሉ?🔥🔥🔥
ኮይኖን ወደ ዋሌት ለመቀየር convert coins የሚልውን ይጠቀሙ
ያሎትን ቀሪ ኮይን ለማወቅ ሜኑ ውስጥ ገበተው cheak your coin balance የሚለውን ይመልክቱ
ሲምዘግቡ ነፃ የመጫውቻ ቦነስ 🔥🔥🔥
በሪፍራል ሊነክ ሲያስመዝግቡ የሚያሰመዝገቡት ስው ከሚያስግባው ዲፖዚት የማያቋርጥ 10% ኮሚሽን
ለዲፖዚት እና ዊዝድሮዋል መመርያ
[እዚህ ይጫኑ](${process.env.SUPPORT_GROUP})
ለበለጠ መረጃ ከታች ባለው ቻናላችን ያናግሩን በተጨማሪም
ለእገዛ [እዚህ ይጫኑ](${process.env.SUPPORT_USERNAME})`;

    let successCount = 0;
    let failCount = 0;

    for (const user of allUsers) {
      if (user.telegramId) {
        try {
          await bot.sendPhoto(user.telegramId, imageUrl, {
            caption: message,
            parse_mode: 'Markdown'
          });
          successCount++;
        } catch (error) {
          console.error(`Failed to to send to ${user.telegramId}:`, error.message);
          failCount++;
        }

        await new Promise(resolve => setTimeout(resolve, 50));
      }
    }

    console.log(`Broadcast completed. Sent to ${successCount}, failed for ${failCount}.`);
    return res.status(200).json({
      message: `Broadcast sent to ${successCount} users, failed for ${failCount}.`
    });

  } catch (err) {
    console.error("Broadcast failed:", err);
    return res.status(500).json({ error: "Failed to broadcast message." });
  }
}; */

// Delete user by ID
exports.deleteUser = async (req, res) => {
  try {
    const { userId } = req.params;

    const deleted = await BingoBord.findByIdAndDelete(userId);
    if (!deleted) return res.status(404).json({ message: 'User not found' });

    res.json({ message: 'User deleted successfully' });

  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};

// ---------- Promo codes ----------
function genPromoCode() {
  return "PROMO" + Math.random().toString(36).slice(2, 7).toUpperCase();
}

exports.createPromo = async (req, res) => {
  try {
    let { code, bonusAmount, maxRedemptions } = req.body;
    code = (code && String(code).trim()) ? String(code).trim().toUpperCase() : genPromoCode();
    bonusAmount = Number(bonusAmount);
    maxRedemptions = Number(maxRedemptions);
    if (!bonusAmount || bonusAmount <= 0) bonusAmount = 20;
    if (!maxRedemptions || maxRedemptions <= 0) maxRedemptions = 50;

    const exists = await PromoCode.findOne({ code });
    if (exists) return res.status(400).json({ error: "That code already exists. Pick another." });

    const promo = await PromoCode.create({ code, bonusAmount, maxRedemptions });
    return res.status(201).json({ message: `Promo code ${promo.code} created.`, promo });
  } catch (err) {
    console.error("createPromo error:", err);
    return res.status(500).json({ error: "Failed to create promo code." });
  }
};

exports.listPromos = async (req, res) => {
  try {
    const promos = await PromoCode.find({}, "-redeemedBy").sort({ createdAt: -1 }).limit(200);
    return res.json(promos);
  } catch (err) {
    console.error("listPromos error:", err);
    return res.status(500).json({ error: "Failed to load promo codes." });
  }
};

exports.togglePromo = async (req, res) => {
  try {
    const code = String(req.body.code || "").trim().toUpperCase();
    const promo = await PromoCode.findOne({ code });
    if (!promo) return res.status(404).json({ error: "Promo code not found." });
    promo.active = !promo.active;
    await promo.save();
    return res.json({ message: `Promo ${promo.code} is now ${promo.active ? "active" : "disabled"}.`, promo });
  } catch (err) {
    console.error("togglePromo error:", err);
    return res.status(500).json({ error: "Failed to update promo code." });
  }
};
