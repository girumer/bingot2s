require('dotenv').config();
const TelegramBot = require('node-telegram-bot-api');
const mongoose = require('mongoose');
const BingoBord = require('../Models/BingoBord');
const Transaction = require('../Models/Transaction');
const PromoCode = require('../Models/PromoCode');
const axios = require('axios');

// ----------------------
// Connect to MongoDB
// ----------------------
// Global error handling
process.on('unhandledRejection', (reason, promise) => {
  console.error('⚠️ Unhandled Rejection at:', promise, 'reason:', reason);
  // Optionally notify admin
 // adminBot.sendMessage(ADMIN_ID, `⚠️ Unhandled Rejection:\n${reason}`);
});


process.on('uncaughtException', (err) => {
  console.error('💥 Uncaught Exception:', err);
  // Optionally notify admin
  //adminBot.sendMessage(ADMIN_ID, `💥 Uncaught Exception:\n${err.message}`);
});
// 1. Event loop lag monitor
let lastCheck = Date.now();
setInterval(() => {
  const now = Date.now();
  const lag = now - lastCheck - 1000;
  if (lag > 300) {
    console.error(`⚠️ Event loop lag detected: ${lag}ms`);
  }
  lastCheck = now;
}, 1000);
// 2. Memory usage monitor (every 5 minutes)
setInterval(() => {
  const mem = process.memoryUsage();
  console.log(`[MEMORY] RSS=${Math.round(mem.rss/1024/1024)}MB, HeapUsed=${Math.round(mem.heapUsed/1024/1024)}MB`);
}, 300000);
async function generateUniqueUsername(baseName, maxRetries = 5) {
  let attempt = 0;
  let username;

  while (attempt < maxRetries) {
    username =
      attempt === 0
        ? baseName
        : `${baseName}_${Math.floor(1000 + Math.random() * 9000)}`;

    // Use findOne instead of exists for better compatibility
    const existingUser = await BingoBord.findOne({ username });
    if (!existingUser) return username;

    attempt++;
  }

  return `${baseName}_${Date.now()}`;
}
      function escapeHtml(text) {
  return String(text).replace(/[&<>"]/g, function(m) {
    if (m === '&') return '&amp;';
    if (m === '<') return '&lt;';
    if (m === '>') return '&gt;';
    if (m === '"') return '&quot;';
    return m;
  });
}
const formatBalance = (amount) => {
    return Number(parseFloat(amount || 0).toFixed(2));
};
mongoose.connect(process.env.DATABASE_URL, {
  useNewUrlParser: true,
  useUnifiedTopology: true,
})
.then(() => console.log("MongoDB connected"))
.catch((e) => console.log(e));

// ----------------------
// Create bot
// ----------------------
// ----------------------
// Create bot (CLEAN VERSION)
// ----------------------
let bot;

// ONLY the first core (0) handles the polling connection
if (!process.env.NODE_APP_INSTANCE || process.env.NODE_APP_INSTANCE === '0') {
    bot = new TelegramBot(process.env.BOT_TOKEN, { polling: true });
    console.log("MASTER CORE (0): Telegram bot is running with polling...");
} 
else {
    // Other cores create the bot WITHOUT polling
    bot = new TelegramBot(process.env.BOT_TOKEN, { polling: false });
    console.log(`WORKER CORE (${process.env.NODE_APP_INSTANCE}): Logic worker active (no polling).`);
}

// Admin bot and IDs (these don't use polling, so they are fine on all cores)

const adminBot = new TelegramBot(process.env.ADMIN_BOT_TOKEN);
const ADMIN_ID = process.env.ADMIN_CHAT_ID;

async function ensureUser(chatId) { 
  try {
    const user = await BingoBord.findOne({ telegramId: chatId }); 
    if (!user) { 
      // Try to send a message, but if it fails, just log and return null.
      try {
        await bot.sendMessage(chatId, "❌ You are not registered. Please use /start to register."); 
      } catch (sendError) {
        console.error("Failed to send registration message:", sendError);
        // In worker cores, you might want to use adminBot to notify the admin
        // But for now, just log.
      }
      return null; 
    } 
  console.log(`Checking block for user: ${user.phoneNumber}`);
     const db = mongoose.connection.db;
    const blocked = await db.collection('blockednumbers').findOne({ phoneNumber: user.phoneNumber });
    if (blocked) {
      try {
        await bot.sendMessage(chatId, "⛔ Your account has been blocked due to suspicious activity. Contact support if you believe this is an error.");
      } catch (e) {}
      return null;
    }
    return user; 
  } catch (error) {
    console.error("Error in ensureUser:", error);
    return null;
  }
}
// ----------------------
// Main Menu
// ----------------------
const mainMenu = {
  reply_markup: {
    inline_keyboard: [
      [
       
        { text: "🎮 Play Bingo", callback_data: "play" },
        { text: "🎱 Fast Keno", callback_data: "keno" },
      ],
      [
 { text: "🔗 Invite", callback_data: "referral" },
{ text: "🪙 Convert Coins", callback_data: "transfer_coins_to_wallet" }, // <-- NEW BUTTON
       
        
 ],
[ 
   
          { text: "🎁 Promo Code", callback_data: "promo" },
      ],
    ]
  }
};



const commands = [
  { command: "start", description: "🏠 start" }, // Corrected line
  { command: "balance", description: "💰 Check your balance" },
  { command: "promo", description: "🎁 Promo Code" },
  { command: "play", description: "🎮 Play Bingo" },
  { command: "keno", description: "🎱 Fast Keno" },
  { command: "invite", description: "🎁 Invite friends" },
  { command: "deposit", description: "📥 Deposit funds" },
  { command: "coins", description: "🪙 Check your Coin balance" },
  { command: "withdraw", description: "📤 Withdraw" },
  { command: "history", description: "📜 game  history" },
  { command: "changeusername", description: "✏️ Change your username" },
  { command: "transferwallet", description: "➡️ Transfer funds" }, 
  
  { command: "help", description: "ℹ️ Help info" },
   
];

bot.setMyCommands(commands)
  .then(() => console.log("Bot menu commands set successfully"))
  .catch(console.error);

// ----------------------
// User States
// ----------------------
let userStates = {}; // { chatId: { step: "askName" | "askPhone" | "depositAmount" | "depositMessage", ... } }

// ----------------------
// /start command
// ----------------------
// ----------------------
// /start command (CORRECTED)
// ----------------------
// ----------------------
// Handle Commands (like /balance, /play, etc.)
// ----------------------
bot.onText(/\/(balance|play|deposit|history|help|withdraw|coins|keno|promo)/, async (msg, match) => {
    const chatId = msg.chat.id;
    const cmd = match[1]; // the command without '/'
  
    // Fetch the user
     const user = await ensureUser(chatId);
    if (!user) return; 
    // Call the same logic as your callback_query switch
    switch (cmd) {
      case "start":
        
        bot.sendMessage(chatId, "🏠 Main Menu:", mainMenu);
        break;
      case "balance":
        bot.sendMessage(chatId, `💰 Your wallet balance: ${user.Wallet} ETB`);
        break;
        case "coins": // <--- NEW CASE
    bot.sendMessage(chatId, `🪙 Your <b>Coin</b> balance: ${user.coins || 0} Coins`, { parse_mode: 'HTML' });
        break;
      case "withdraw":
        bot.sendMessage(chatId, "Choose your withdrawal method:", {
          reply_markup: {
            inline_keyboard: [
              [
                { text: "📲 Telebirr", callback_data: "withdraw_telebirr" },
                { text: "🏦 CBE Birr", callback_data: "withdraw_cbebirr" }
              ]
            ]
          }
        });
        break;
      case "history":
        if (!user.gameHistory || user.gameHistory.length === 0) {
          bot.sendMessage(chatId, "You have no game history yet.");
          return;
        }
        
        // Get last 10 items only
        const lastGames = user.gameHistory.slice(-10);
  
        let historyText = "📜 Your last 10 game history:\n";
        lastGames.forEach((g, i) => {
          historyText += `${i + 1}. Room: ${g.roomId}, Stake: ${g.stake}, Outcome: ${g.outcome}, gameid:${g.gameId},Date: ${g.timestamp?.toLocaleString() || "N/A"}\n`;
        });
  
        bot.sendMessage(chatId, historyText);
        break;
    case "play":
  if (user.Wallet < 7) {
    bot.sendMessage(chatId, `⚠️ Not enough Birr. Your balance: ${user.Wallet} ETB`);
    return;
  }
  bot.sendMessage(
    chatId,
    `🎮 <b>Choose your stake and start playing!</b>\n\n💰 Your balance: <b>${user.Wallet} ETB</b>`,
    {
      parse_mode: "HTML",
      reply_markup: {
        inline_keyboard: [
          [
            {
              text: "▶️ Play 7 ETB",
              web_app: {
                url: `${process.env.FRONTEND_URL}/CartelaSelction?roomId=7`
              }
            },
          
            {
              text: "▶️ Play 10 ETB",
              web_app: {
                url: `${process.env.FRONTEND_URL}/CartelaSelction?roomId=10`
              }
            }
          ]
        ]
      }
    }
  );
  break;
        // Case for when the user selects 'Play Bingo' from the main menu
// ... existing switch cases ...

       

// ... rest of the switch cases ...
      case "promo":
        userStates[chatId] = { step: "waitingForPromoCode" };
        bot.sendMessage(chatId, "🎁 Please send your promo code:");
        break;
      case "keno":
        bot.sendMessage(chatId, `🎱 <b>Fast Keno</b>\n\nPick 1–10 numbers from 1–80. A new draw every minute — match numbers to win!`, {
          parse_mode: "HTML",
          reply_markup: {
            inline_keyboard: [
              [{ text: "🎱 Play Fast Keno", web_app: { url: `${process.env.FRONTEND_URL}/FastKeno` } }]
            ]
          }
        });
        break;
      case "help":
        bot.sendMessage(chatId, "Use the menu to check balance, play games, or see your history. If you need further assistance, please contact our support team.", {
          reply_markup: {
            inline_keyboard: [
              [
                { text: "🤝 Contact Support", url: `https://t.me/${process.env.SUPPORT_USERNAME}` }
              ]
            ]
          }
        });
        break;
      case "deposit":
        bot.sendMessage(chatId, "💵 How much money do you want to deposit?");
        userStates[chatId] = { step: "depositAmount" };
        break;
    }
});
bot.onText(/^\/start\s?(\d+)?$/, async (msg, match) => {
    try {
        const chatId = msg.chat.id;
        const referrerId = match[1];

        let user = await BingoBord.findOne({ telegramId: chatId });

        if (!user) {
            userStates[chatId] = { step: "waitingForContact" };

            if (referrerId && !isNaN(referrerId) && Number(referrerId) !== chatId) {
                userStates[chatId].referrerId = Number(referrerId);
            }

            bot.sendMessage(chatId, "Welcome! Tap the button below to share your phone number and register:", {
                reply_markup: {
                    keyboard: [[{ text: "📱 Share Contact", request_contact: true }]],
                    resize_keyboard: true,
                    one_time_keyboard: true
                }
            });
        } else {
            bot.sendMessage(chatId, `Welcome back, ${user.username}!`, mainMenu);
        }
    } catch (error) {
        console.error("Error in /start handler:", error);
    }
});
bot.onText(/\/invite/, async (msg) => {
  const chatId = msg.chat.id;

  const user = await BingoBord.findOne({ telegramId: chatId });
  if (!user) {
    bot.sendMessage(chatId, "You are not registered. Please use /start to begin.");
    return;
  }

  const botInfo = await bot.getMe();
  const botUsername = botInfo.username;
  const referralLink = `https://t.me/${botUsername}?start=${chatId}`;

  const captionText = `
<i>Here is your personal invite link!</i>

ከታች ያለውን ሊንክ ለወዳጆቾ በመጋበዝ ጓደኛዎን ሲጋብዙ 5 ብር ያገኛሉ።

🔗 ${referralLink}

እየተዝናን አብረን  እንስራ
`;

  await bot.sendMessage(chatId, captionText, {
    parse_mode: "HTML",
    disable_web_page_preview: false,
  });
});
bot.onText(/\/changeusername/, async (msg) => {
    const chatId = msg.chat.id;

    const user = await BingoBord.findOne({ telegramId: chatId });
    if (!user) {
        bot.sendMessage(chatId, "You are not registered. Please use /start to begin.");
        return;
    }

    userStates[chatId] = { step: "waitingForNewUsername" };
    
    bot.sendMessage(chatId, "Please send your new username now. It must be a single word, without spaces.");
});
bot.onText(/\/transferwallet/, async (msg) => {
    const chatId = msg.chat.id;
    const user = await BingoBord.findOne({ telegramId: chatId });
    if (!user) {
        bot.sendMessage(chatId, "You are not registered. Please use /start to begin.");
        return;
    }
    userStates[chatId] = { step: "waitingForRecipientPhone" };
    bot.sendMessage(chatId, "Please us send the phone number of the user you want to transfer to with the following format(e.g., `251912345678`).");
});
// ----------------------
// Handle Commands (like /balance, /play, etc.)
// ----------------------
/* bot.onText(/\/(|balance|play|deposit|history|help|withdraw)/, async (msg, match) => {
  const chatId = msg.chat.id;
  const cmd = match[1]; // the command without '/'

  // Fetch the user
  const user = await BingoBord.findOne({ telegramId: chatId });
  // ----------------------
// /start command
// ----------------------


  // Call the same logic as your callback_query switch
  switch (cmd) {
  
    case "balance":
      bot.sendMessage(chatId, `💰 Your wallet balance: ${user.Wallet} ETB`);
      break;
       case "withdraw":
      bot.sendMessage(chatId, "Choose your withdrawal method:", {
        reply_markup: {
          inline_keyboard: [
            [
              { text: "📲 Telebirr", callback_data: "withdraw_telebirr" },
              { text: "🏦 CBE Birr", callback_data: "withdraw_cbebirr" }
            ]
          ]
        }
      });
      break;
      
  case "history":
  if (!user.gameHistory || user.gameHistory.length === 0) {
    bot.sendMessage(chatId, "You have no game history yet.");
    return;
  }
   
  // Get last 10 items only
  const lastGames = user.gameHistory.slice(-10);

  let historyText = "📜 Your last 10 game history:\n";
  lastGames.forEach((g, i) => {
    historyText += `${i + 1}. Room: ${g.roomId}, Stake: ${g.stake}, Outcome: ${g.outcome}, gameid:${g.gameId},Date: ${g.timestamp?.toLocaleString() || "N/A"}\n`;
  });

  bot.sendMessage(chatId, historyText);
  break;
    
    case "play":
      bot.sendMessage(chatId, "Select a room to play:", {
        reply_markup: {
        inline_keyboard: [
  [
    { text: "Room 5 (Stake 5)", callback_data: "room_5" },
    { text: "Room 10 (Stake 10)", callback_data: "room_10" },]
]

        }
      });
  break;
  
   

    
    case "help":
     bot.sendMessage(chatId, "Use the menu to check balance, play games, or see your history. If you need further assistance, please contact our support team.", {
        reply_markup: {
            inline_keyboard: [
                [
                    { text: "🤝 Contact Support", url: `https://t.me/${process.env.SUPPORT_USERNAME}` }
                ]
            ]
        }
    });
      break;
      
    case "deposit":
      bot.sendMessage(chatId, "💵 How much money do you want to deposit?");
      userStates[chatId] = { step: "depositAmount" };
      break;
  }
}); */

// ----------------------
// Handle Text Messages
// ----------------------
bot.on("message", async (msg) => {
  const chatId = msg.chat.id;
  const text = msg.text;

  if (!userStates[chatId]) return;

  const step = userStates[chatId].step;

  // Ask Name
 

  // Deposit Amount
 // ...
// Deposit Amount
 if (step === "waitingForPromoCode") {
    delete userStates[chatId];
    const code = String(text || "").trim().toUpperCase();
    if (!code) { bot.sendMessage(chatId, "\u274c Please send a valid promo code."); return; }
    const promoUser = await BingoBord.findOne({ telegramId: chatId });
    if (!promoUser) { bot.sendMessage(chatId, "\u274c Please register first by sending /start."); return; }
    // Only deposits made TODAY (Ethiopian time, UTC+3) count toward the promo requirement
    const ET_OFFSET_MS = 3 * 60 * 60 * 1000;
    const etNow = new Date(Date.now() + ET_OFFSET_MS);
    const startOfTodayET = new Date(Date.UTC(etNow.getUTCFullYear(), etNow.getUTCMonth(), etNow.getUTCDate()) - ET_OFFSET_MS);
    const promoDeposits = await Transaction.find({
      phoneNumber: promoUser.phoneNumber,
      method: 'deposit',
      createdAt: { $gte: startOfTodayET },
    });
    const promoTotalDeposits = promoDeposits.reduce((sum, tx) => sum + tx.amount, 0);
    if (promoTotalDeposits < 50) { bot.sendMessage(chatId, `\u274c To use a promo code you must deposit at least 50 Birr today. Your deposit today is ${promoTotalDeposits} Birr.`); return; }
    try {
      const promo = await PromoCode.findOneAndUpdate(
        { code, active: true, redeemedBy: { $ne: chatId }, $expr: { $lt: ["$redeemedCount", "$maxRedemptions"] } },
        { $inc: { redeemedCount: 1 }, $push: { redeemedBy: chatId } },
        { new: true }
      );
      if (!promo) {
        const existing = await PromoCode.findOne({ code });
        let why = "\u274c Invalid promo code.";
        if (existing) {
          if (!existing.active) why = "\u274c This promo code is no longer active.";
          else if (existing.redeemedBy.includes(chatId)) why = "\u26a0\ufe0f You have already used this promo code.";
          else if (existing.redeemedCount >= existing.maxRedemptions) why = "\u23f3 Sorry, this promo code has reached its limit.";
        }
        bot.sendMessage(chatId, why);
        return;
      }
      const updated = await BingoBord.findOneAndUpdate(
        { telegramId: chatId },
        { $inc: { Wallet: promo.bonusAmount } },
        { new: true }
      );
      try {
        await Transaction.create({
          transactionNumber: `PROMO${new mongoose.Types.ObjectId().toString()}`,
          phoneNumber: updated?.phoneNumber,
          method: "promo_bonus",
          type: "bonus",
          amount: promo.bonusAmount,
          rawMessage: `Promo ${promo.code} redeemed by telegramId ${chatId}`,
          status: "completed",
        });
      } catch (e) { console.error("promo tx log:", e.message); }
      bot.sendMessage(chatId, `\ud83c\udf81 Success! ${promo.bonusAmount} birr bonus added.\n\ud83d\udcb0 New balance: ${updated?.Wallet} birr`);
    } catch (err) {
      console.error("Promo redeem error:", err);
      bot.sendMessage(chatId, "\u274c Could not redeem the code. Please try again.");
    }
    return;
  }

  if (step === "waitingForNewUsername") {
  const inputUsername = text.trim();
  delete userStates[chatId];

  if (inputUsername.includes(" ") || inputUsername.length < 3) {
    bot.sendMessage(
      chatId,
      "❌ Username must be a single word and at least 3 characters. Use /changeusername again."
    );
    return;
  }

  try {
    const user = await BingoBord.findOne({ telegramId: chatId });
    if (!user) {
      bot.sendMessage(chatId, "User not found. Please /start again.");
      return;
    }

    const baseName = inputUsername.toLowerCase();
    const finalUsername = await generateUniqueUsername(baseName);

    user.username = finalUsername;
    await user.save();

    if (finalUsername !== inputUsername) {
      bot.sendMessage(
  chatId,
  `⚠️ Username was taken.\nYour new username is <b>${finalUsername}</b>`,
  { parse_mode: "HTML" }
);
    } else {
      bot.sendMessage(
        chatId,
        `✅ Username successfully changed to <b>${finalUsername}</b>`,
        { parse_mode: "HTML" }
      );
    }

  } catch (err) {
    console.error("Username change error:", err);
    bot.sendMessage(chatId, "❌ Failed to change username. Try again later.");
  }
  return;
}

    // NEW: Transfer Phone Number logic
    if (step === "waitingForRecipientPhone") {
        const recipientPhone = text.trim();
        try {
            const recipient = await BingoBord.findOne({ phoneNumber: recipientPhone });
            if (!recipient) {
                bot.sendMessage(chatId, "❌ No user found with that phone number. Please try again or use /transfer to start over.");
                delete userStates[chatId];
                return;
            }
            // Save recipient details to state and move to the next step
            userStates[chatId] = { step: "waitingForTransferAmount", recipientId: recipient.telegramId, recipientPhone: recipient.phoneNumber };
        bot.sendMessage(chatId, `Found user: <b>${recipient.username}</b>. How much do you want to transfer?`, { parse_mode: 'HTML' });
        } catch (error) {
            console.error("Error finding recipient:", error);
            bot.sendMessage(chatId, "An error occurred. Please try again later.");
            delete userStates[chatId];
        }
        return;
    }

    // NEW: Transfer Amount logic
    if (step === "waitingForTransferAmount") {
         const amount = parseFloat(text);
        const recipientId = userStates[chatId].recipientId;
        const recipientPhone = userStates[chatId].recipientPhone;

        delete userStates[chatId]; // Clear state immediately

        if (isNaN(amount) || amount <= 0) {
            bot.sendMessage(chatId, "⚠️ Please enter a valid positive number.");
            return;
        }

        try {
            const sender = await BingoBord.findOne({ telegramId: chatId });
            const recipient = await BingoBord.findOne({ telegramId: recipientId });

            if (!sender || !recipient) {
                bot.sendMessage(chatId, "User not found. Please try again.");
                return;
            }
             if (sender.phoneNumber === recipient.phoneNumber) {
            bot.sendMessage(chatId, "❌ You cannot transfer money to yourself.");
            return;
        }
              const depositTransactions = await Transaction.find({
            phoneNumber: sender.phoneNumber,
            method: 'deposit' // Make sure this matches your model field
        });
            const totalDeposits = depositTransactions.reduce((sum, tx) => sum + tx.amount, 0);
            if (totalDeposits < 50) { bot.sendMessage(chatId, `❌ You must deposit at least 50 Birr before transferring funds. Your total deposit so far is ${totalDeposits} Birr.`); return; }
            if (sender.Wallet < amount) {
                bot.sendMessage(chatId, `❌ You have insufficient funds. Your current balance is ${sender.Wallet} ETB.`);
                return;
            }
            
            // Perform the transfer in safe single steps: take from the sender only if
            // the balance still covers it, then add to the recipient (refund on failure).
            const takenFrom = await BingoBord.findOneAndUpdate(
              { _id: sender._id, Wallet: { $gte: amount } },
              { $inc: { Wallet: -amount } },
              { new: true }
            );
            if (!takenFrom) {
              bot.sendMessage(chatId, "❌ You have insufficient funds.");
              return;
            }
            const addedTo = await BingoBord.findOneAndUpdate(
              { _id: recipient._id },
              { $inc: { Wallet: amount } },
              { new: true }
            );
            if (!addedTo) {
              await BingoBord.updateOne({ _id: sender._id }, { $inc: { Wallet: amount } }); // give it back
              bot.sendMessage(chatId, "❌ Transfer failed. Your balance was not changed.");
              return;
            }
            sender.Wallet = Number(takenFrom.Wallet.toFixed(2));
            recipient.Wallet = Number(addedTo.Wallet.toFixed(2));

           bot.sendMessage(chatId, `✅ Successfully transferred <b>${amount}</b> birr to <b>${recipient.username}</b>! Your new balance is ${sender.Wallet} Birr.`, { parse_mode: 'HTML' });
bot.sendMessage(recipientId, `🎉 You have received <b>${amount}</b> birr from <b>${sender.username}</b>! Your new balance is ${recipient.Wallet} Birr.`, { parse_mode: 'HTML' });
        } catch (error) {
            console.error("Error performing transfer:", error);
            bot.sendMessage(chatId, "An error occurred during the transfer. Please try again later.");
        }
        return;
    }
    
if (step === "depositAmount") {
    const amount = parseFloat(text);
    if (isNaN(amount) || amount <= 0) {
        bot.sendMessage(chatId, "⚠️ Please enter a valid amount.");
        return;
    }
    userStates[chatId].amount = amount;
    
    // ✅ New Logic: Directly present the deposit method options
    bot.sendMessage(chatId, "Choose your deposit method:", {
        reply_markup: {
            inline_keyboard: [
                [
                    { text: "📲 Telebirr", callback_data: "deposit_telebirr" },
                    { text: "🏦 CBE Birr", callback_data: "deposit_cbebirr" }
                ]
            ]
        }
    });
    // Update the state to wait for the method selection
    userStates[chatId].step = "selectDepositMethod"; 
    return;
}
// ...
if (step === "withdrawAmount") {
    const amount = parseFloat(text);
     const MIN_REMAINING_BALANCE = 50; 
    if (isNaN(amount) || amount <= 0) {
      bot.sendMessage(chatId, "⚠️ Please enter a valid withdrawal amount.");
      return;
    }
if (amount < 50) {
        bot.sendMessage(chatId, "❌ The minimum withdrawal amount is 50 Birr.");
        return; // Stop the function here
    }
    const type = userStates[chatId].method;

    try {
      const user = await BingoBord.findOne({ telegramId: chatId });
      if (!user) {
        bot.sendMessage(chatId, "User not found. Please /start first.");
        delete userStates[chatId];
        return;
      }
      const depositTransactions = await Transaction.find({
            phoneNumber: user.phoneNumber,
            method: 'deposit' // Make sure this matches your model field
        });
          const totalDeposits = depositTransactions.reduce((sum, tx) => sum + tx.amount, 0);
 if (totalDeposits < 50) {
            bot.sendMessage(chatId, `❌ Withdrawal requires a total deposit of at least 50 Birr. Your total deposit is only ${totalDeposits} Birr.`);
            delete userStates[chatId]; // Clear state
            return;
        }
          if (user.Wallet < amount) {
            bot.sendMessage(chatId, `❌ You have insufficient funds. Your current balance is ${user.Wallet} ETB.`);
            delete userStates[chatId];
            return;
        }
       const maxWithdrawalAmount = Number((user.Wallet - MIN_REMAINING_BALANCE).toFixed(2));
         if (maxWithdrawalAmount < 0) {
            // User's balance is already below 50 (e.g., balance is 40).
            bot.sendMessage(chatId, `❌ Your current balance (${user.Wallet} Birr) is less than the required minimum play balance of ${MIN_REMAINING_BALANCE} Birr. You cannot withdraw.`);
            delete userStates[chatId];
            return;
        }
        
        if (amount > maxWithdrawalAmount) {
            // User is requesting too much (e.g., balance 230, requesting 181).
            bot.sendMessage(chatId, `❌ You must leave at least ${MIN_REMAINING_BALANCE} Birr in your wallet. The maximum amount you can withdraw is **${maxWithdrawalAmount} Birr**.`);
            delete userStates[chatId];
            return;
        }
const txType = userStates[chatId].method; 
    const res = await axios.post(`${process.env.REACT_APP_BACKEND_URL}/api/transactions/withdraw`, {
  username: user.username,
  phoneNumber: user.phoneNumber,
  amount,
  method: 'withdrawal',
  type: userStates[chatId].method
}, {
  headers: { 'x-api-key': process.env.INTERNAL_API_SECRET }
});
const withdrawalId = res.data.withdrawalId;
      bot.sendMessage(chatId, res.data.message || "✅ Withdrawal successful!");
    const adminAlert = ` 🏦 <b>WITHDRAWAL ALERT</b> 🏦 ━━━━━━━━━━━━━━━━━━ 
👤 <b>User:</b> ${escapeHtml(user.username)} 
📱 <b>Phone:</b> <code>${escapeHtml(user.phoneNumber)}</code>
🆔 <b>Withdrawal ID:</b> <code>WD${escapeHtml(withdrawalId)}</code>
💵 <b>Amount:</b> <code>${escapeHtml(amount)}</code> Birr 
🏛️ <b>Bank:</b> ${escapeHtml((userStates[chatId].method || 'N/A').toUpperCase())} 
🕒 <b>Time:</b> ${new Date().toLocaleString()}
━━━━━━━━━━━━━━━━━━`;
     
     await adminBot.sendMessage(ADMIN_ID, adminAlert, { parse_mode: 'HTML' });
    } catch (err) {
      bot.sendMessage(chatId, err.response?.data?.message || "❌ Withdrawal failed.");
    }

    delete userStates[chatId]; // clear state
    return;
  }
  // Deposit Message
  if (step === "depositMessage") {
    try {
      const user = await BingoBord.findOne({ telegramId: chatId });
      if (!user) {
        bot.sendMessage(chatId, "User not found. Please /start first.");
        return;
      }
     const depositAmount = userStates[chatId].amount;
      const res = await axios.post(`${process.env.REACT_APP_BACKEND_URL}/api/deposit`, {
        transactionNumber: text,
        phoneNumber: user.phoneNumber,
         amount: depositAmount,
         method: 'deposit', // <-- This should be the transaction type
         type: userStates[chatId].depositMethod

      });

      bot.sendMessage(chatId, res.data.message || "Deposit claimed successfully! 🎉");
    } catch (err) {
      bot.sendMessage(chatId, err.response?.data?.error || "Failed to claim deposit.");
    }
    delete userStates[chatId];
    return;
  }
});

// ----------------------
// Handle Contact
// ----------------------
// ----------------------
// Handle Contact
// ----------------------
// ----------------------
// Handle Contact
// ----------------------
// Hides the "Share Contact" keyboard at the bottom of the chat.
const removeKeyboard = { reply_markup: { remove_keyboard: true } };

bot.on("contact", async (msg) => {
  try {
  const chatId = msg.chat.id;
  const contact = msg.contact;
  if (!contact || !contact.phone_number) return;

  // Only accept the player's OWN number (not a forwarded contact card).
  if (contact.user_id && msg.from && contact.user_id !== msg.from.id) {
    bot.sendMessage(chatId, "⚠️ Please share your own number using the 📱 Share Contact button.");
    return;
  }

  // If the bot restarted after /start, the step is gone from memory:
  // still register anyone who isn't registered yet.
  let state = userStates[chatId];
  if (!state || state.step !== "waitingForContact") {
    const already = await BingoBord.findOne({ telegramId: chatId });
    if (already) {
      bot.sendMessage(chatId, "⚠️ You are already registered!", removeKeyboard);
      return;
    }
    state = userStates[chatId] = { step: "waitingForContact" };
  }

  if (state && state.step === "waitingForContact") {
    console.log(`Contact phone raw: "${contact.phone_number}"`);
    const db = mongoose.connection.db;
    let cleanPhone = contact.phone_number.replace(/^\+/, "");

    const blocked = await db.collection("blockednumbers").findOne({ phoneNumber: cleanPhone });
    if (blocked) {
      bot.sendMessage(chatId, "⛔ This phone number is not allowed to register. Contact support if you believe this is an error.", removeKeyboard);
      delete userStates[chatId];
      return;
    }

    let existingUser = await BingoBord.findOne({ telegramId: chatId });
    if (existingUser) {
      bot.sendMessage(chatId, "⚠️ You are already registered!", removeKeyboard);
      delete userStates[chatId];
      return;
    }

    // The same number can arrive as "+2519…" or "2519…": check both forms.
    existingUser = await BingoBord.findOne({ phoneNumber: { $in: [contact.phone_number, cleanPhone, `+${cleanPhone}`] } });
    if (existingUser) {
      bot.sendMessage(chatId, "⚠️ This phone number is already registered by another user.", removeKeyboard);
      delete userStates[chatId];
      return;
    }

    const rawName = contact.first_name + (contact.last_name ? contact.last_name : "");
    const baseName = rawName.replace(/\s+/g, "").toLowerCase();
    const uniqueUsername = await generateUniqueUsername(baseName);

    const referrerId = state?.referrerId || null;

    const newUser = new BingoBord({
      telegramId: chatId,
      username: uniqueUsername,
      phoneNumber: contact.phone_number,
      Wallet: 7,
      gameHistory: [],
      referredBy: referrerId,
      referralBonusPaid: false,
    });

    await newUser.save();

    // ----------------------
    // Referral bonus: +2 Birr to direct referrer, capped at 10 successful invites
    // ----------------------
if (state.referrerId) {
  try {
    const MAX_REFERRALS = 20;

    const referrer = await BingoBord.findOneAndUpdate(
      {
        telegramId: state.referrerId,
        $or: [
          { referralCount: { $lt: MAX_REFERRALS } },
          { referralCount: { $exists: false } },
        ],
      },
      {
        $inc: { Wallet: 5, referralCount: 1 },
      },
      { new: true }
    );

    if (!referrer) {
      console.log(`Referrer ${state.referrerId} is at cap or not found. No bonus paid.`);
    } else {
      try {
        await Transaction.create({
          transactionNumber: `REF${new mongoose.Types.ObjectId().toString()}`,
          phoneNumber: referrer.phoneNumber,
          method: "referral_bonus",
          type: "bonus",
          amount: 2,
          rawMessage: `Referral bonus for inviting telegramId ${chatId} (invite #${referrer.referralCount})`,
          status: "completed",
        });
      } catch (txErr) {
        console.error("Referral tx log failed:", txErr.message);
      }
    }
  } catch (bonusErr) {
    console.error("Referral bonus error:", bonusErr);
  }
}

    delete userStates[chatId];
    // First message removes the Share Contact keyboard, second shows the menu
    // (Telegram can't do both in one message).
    await bot.sendMessage(chatId, "✅ Registration complete! 🎉", removeKeyboard);
    bot.sendMessage(chatId, "Choose an option:", mainMenu);
  }
  } catch (err) {
    console.error("Contact registration error:", err);
    bot.sendMessage(msg.chat.id, "❌ Registration failed. Please try /start again.").catch(() => {});
  }
});
// ----------------------
// Handle Menu Buttons
// ----------------------
bot.on('callback_query', async (callbackQuery) => {
  const chatId = callbackQuery.message.chat.id;
  const data = callbackQuery.data;

  const answerQuery = (text, showAlert) => bot.answerCallbackQuery(callbackQuery.id, { text: text, show_alert: showAlert });
  const user = await ensureUser(chatId);
   if (!user) return;

  switch (data) {
    case "promo":
      userStates[chatId] = { step: "waitingForPromoCode" };
      bot.sendMessage(chatId, "🎁 Please send your promo code:");
      answerQuery("", false);
      break;

    case "balance":
      bot.sendMessage(chatId, `💰 Your wallet balance: ${user.Wallet} Birr`);
      break;

    case "history":
      if (!user.gameHistory || user.gameHistory.length === 0) {
        bot.sendMessage(chatId, "You have no game history yet.");
        return;
      }
      let historyText = "📜 Your game history:\n";
      user.gameHistory.forEach((g, i) => {
        historyText += `${i + 1}. Room: ${g.roomId}, Stake: ${g.stake}, Outcome: ${g.outcome}, gameid:${g.gameId},Date: ${g.timestamp?.toLocaleString() || "N/A"}\n`;
      });
      bot.sendMessage(chatId, historyText);
      break;

  case "play": 
  bot.answerCallbackQuery(callbackQuery.id);
  if (user.Wallet < 7) {
    bot.sendMessage(chatId, `⚠️ Not enough Birr. Your balance: ${user.Wallet} ETB`);
    return;
  }
  bot.sendMessage(
    chatId,
    `🎮 <b>Choose your stake and start playing!</b>\n\n💰 Your balance: <b>${user.Wallet} ETB</b>`,
    {
      parse_mode: "HTML",
      reply_markup: {
        inline_keyboard: [
          [
            {
              text: "▶️ Play 7 ETB",
              web_app: {
                url: `${process.env.FRONTEND_URL}/CartelaSelction?roomId=7`
              }
            },
          
          
            {
              text: "▶️ Play 10 ETB",
              web_app: {
                url: `${process.env.FRONTEND_URL}/CartelaSelction?roomId=10`
              }
            }
          
        ]
        ]
      }
    }
  );
  
  break;
 case "spin_game":
 case "spin_5":
  // These games have been removed.
  answerQuery("This game is no longer available.", true);
  break;
    case "gameHistory":
      if (!user.gameHistory || user.gameHistory.length === 0) {
        bot.sendMessage(chatId, "🎮 You have no game history yet.");
        return;
      }

      let gameText = "🎮 Last 10 Games:\n";
      user.gameHistory
        .slice(-10) // last 10 only
        .reverse() // newest first
        .forEach((g, i) => {
          gameText += `${i + 1}. Room: ${g.roomId}, Stake: ${g.stake}, Outcome: ${g.outcome}, gameid:${g.gameId},Date: ${g.timestamp?.toLocaleString() || "N/A"}\n`;
        });

      bot.sendMessage(chatId, gameText);
      break;
      

    case "deposit":
      bot.sendMessage(chatId, "💵 How much money do you want to deposit?");
      userStates[chatId] = { step: "depositAmount" };
      break;

   case "deposit_telebirr":
case "deposit_cbebirr":
    const depositMethod = data.split("_")[1];
      if (!userStates[chatId]) {
        bot.sendMessage(chatId, "Please start a deposit first by using /deposit.");
        return;
    }
    userStates[chatId].depositMethod = depositMethod;
    const amountDep = userStates[chatId]?.amount || "N/A";

    let instructionsMsg = "";
if (depositMethod === "telebirr") {
  instructionsMsg = `
📲 ማኑዋል ዲፖዚት መመሪያ ቴሌብር ከዚህ ብታች ያሉትን አማራጮች ይጠቀሙ
Account: \`${process.env.TELEBIRR_ACCOUNT}\`

ዲፖዚት መጠን: ${amountDep} ብር

1\\. ከላይ ባለው ቁጥር TeleBirr በመጠቀም  ${amountDep} ብር ያስገቡ
2\\. ብሩን ስትልኩ የከፈላችሁበትን መረጃ የያዘ አጭር የጹሁፍ መልክት\\(sms\\) ከ TeleBirr ይደርሳችኋል
3\\. የደረሳችሁን አጭር የጹሁፍ መለክት\\(sms\\) የደረሳችሁን ሜሲጅ ኮፒ አርጋችሁ ወደዚህ ቦት ላኩ\\(copy\\) 
⚠️ አስፈላጊ ማሳሰቢያ:
•1\\. ከTeleBirr የደረሳችሁን አጭር የጹሁፍ መለክት\\(sms\\) ሙሉዉን መላክ ያረጋግጡ
•2\\. ብር ማስገባት የምችሉት ከታች ባሉት አማራጮች ብቻ ነው
•     ከቴሌብር ወደ ኤጀንት ቴሌብር ብቻ
•     ከሲቢኢ ብር ወደ ኤጀንት ሲቢኢ ብር ብቻ
ከሲቢኢ ብር ወደ ኤጀንት ሲቢኢ ብር ብቻ ለእገዛ በሚከተለው ቴሌግራም ግሩፓቸን ቪደዮ [እዚህ ይጫኑ](${process.env.SUPPORT_GROUP})ይመለከቱ`;
} else if (depositMethod === "cbebirr") {
  instructionsMsg = `
🏦 ማኑዋል ዲፖዚት መመሪያ
Account: \`${process.env.CBE_ACCOUNT}\`
ዲፖዚት መጠን: ${amountDep} ብር

1\\. ከላይ ባለው ቁጥር ሲቢኢ  በመጠቀም  ${amountDep}ብር ያስገቡ
2\\. ብሩን ስትልኩ የከፈላችሁበትን መረጃ የያዘ አጭር የጹሁፍ መልክት\\(sms\\) ከ TeleBirr ይደርሳችኋል
3\\. የደረሳችሁን አጭር የጹሁፍ መለክት\\(sms\\) የደረሳችሁን ትራንዛክሸን ቁጥር  ብቻ ኮፒ አርጋችሁ ወደዚህ ቦት ላኩ\\(copy\\) በማረግ ወደዚህ ቦት ይላኩ
⚠️ አስፈላጊ ማሳሰቢያ:
•1\\. ከcbebirr የደረሳችሁን አጭር የጹሁፍ መለክት\\(sms\\) ሙሉዉን መላክ ያረጋግጡ
•2\\. ብር ማስገባት የምችሉት ከታች ባሉት አማራጮች ብቻ ነው
•     ከቴሌብር ወደ ኤጀንት ቴሌብር ብቻ
•     ከሲቢኢ ብር ወደ ኤጀንት ሲቢኢ ብር ብቻ ለእገዛ በሚከተለው ቴሌግራም ግሩፓቸን ቪደዮ[እዚህ ይጫኑ](${process.env.SUPPORT_GROUP}) ይመለከቱ`;
}
// ...
    
    // ✅ Keep only this single bot.sendMessage call.
    bot.sendMessage(chatId, instructionsMsg, {
        parse_mode: 'MarkdownV2'
    });
    
    userStates[chatId].depositMethod = depositMethod;
    userStates[chatId].step = "depositMessage"; 
    break;
  
  case "withdraw":
    bot.sendMessage(chatId, "Choose your withdrawal method:", {
      reply_markup: {
       inline_keyboard: [
  [
    { text: "📲 Telebirr", callback_data: "withdraw_telebirr" },
    { text: "🏦 CBE Birr", callback_data: "withdraw_cbebirr" }
  ]
]

      }
    });
    break;
     case "withdraw_telebirr":
  case "withdraw_cbebirr":
    const method = data.split("_")[1]; // telebirr / cbebirr
    userStates[chatId] = { step: "withdrawAmount", method };
    bot.sendMessage(chatId, `Enter the amount you want to withdraw via ${method.toUpperCase()}:`);
    break;
      case "transfer_coins_to_wallet":
      // 'user' is the pre-fetched BingoBord document for the user
      const coinsToTransfer = user.coins || 0;
      const minTransfer = 0.01; // Minimum coin amount to initiate transfer

      if (coinsToTransfer < minTransfer) {
        // answerQuery is a helper to respond to the Telegram callback
        answerQuery(`❌ You need at least ${minTransfer} coins to transfer.`, true);
        return;
      }
      
      // Use the actual coins to transfer (rounded to 2 decimal places)
      const roundedCoins = parseFloat(formatBalance(coinsToTransfer)); 

      try {
        answerQuery("Processing coin transfer...", false);

        // ATOMIC OPERATION: Check the coin balance is sufficient AND execute the update
        const updatedUser = await BingoBord.findOneAndUpdate(
          { telegramId: chatId, coins: { $gte: roundedCoins } }, // Atomic check and target
          {
            $inc: { Wallet: roundedCoins, coins: -roundedCoins } // Add to Wallet, Subtract from coins
          },
          { new: true } // Return the updated document
        );
        
        if (!updatedUser) {
          // Failed because the coin balance check in the query failed (race condition or insufficient funds)
          answerQuery("❌ Transfer failed. Your coin balance might have changed or you have insufficient coins.", true);
          return;
        }

        // Get fresh balances from the updated document
        const newWalletBalance = updatedUser.Wallet;
        const newCoinBalance = updatedUser.coins; 
        
        // Send success message
        bot.sendMessage(chatId, 
          `🎉 Success!  <b>${formatBalance(roundedCoins)} Coins</b> converted to Wallet.
          
New balances:
💰 Wallet: <b>${formatBalance(newWalletBalance)} Birr</b>
🪙 Coins: <b>${formatBalance(newCoinBalance)} Coins</b>`, 
         { parse_mode: 'HTML' }
        );

      } catch (error) {
        console.error("Coin Transfer Error:", error);
        answerQuery("❌ Transfer failed due to a database error.", true);
      }
      break;


    // Alternative: If you want to automatically open the web app without a button
  // Note: This requires the user to have interacted with the bot first
  // bot.sendMessage(chatId, `✅ You joined Room ${stake}! ${stake} coins deducted.`, {
  //   reply_markup: {
  //     inline_keyboard: [
  //       [{ text: "Continue", web_app: { url: webAppUrl } }]
  //     ]
  //   }
  // });
  
case "transactions":
try {
 // Fetch last 10 transactions for the user's phone number
 const transactions = await Transaction.find({ phoneNumber: user.phoneNumber })
 .sort({ createdAt: -1 }) // newest first
 .limit(10);

 if (!transactions || transactions.length === 0) {
 bot.sendMessage(chatId, "You have no transaction history yet.");
 return;
 }

 let historyText = "📜 Your last 10 transactions:\n";
 transactions.forEach((t, i) => {
 // Corrected line below: t.method and t.type are the correct keys
 historyText += `${i + 1}. Type: ${t.method.toUpperCase()}, via: ${t.type.toUpperCase()}, Amount: ${t.amount} ብር, Date: ${t.createdAt.toLocaleString()}\n`;
 });

 bot.sendMessage(chatId, historyText);
 } catch (err) {
 console.error(err);
 bot.sendMessage(chatId, "❌ Failed to fetch transaction history.");
 }
 break;
case "referral":
    const botInfo = await bot.getMe();
    const botUsername = botInfo.username;
    const referralLink = `https://t.me/${botUsername}?start=${callbackQuery.from.id}`;

    const captionText = `
<i>Here is your personal referral link!</i>

ከታች ያለውን ሊንክ ለወዳጆቾ በመጋበዝ ጓደኛዎን ሲጋብዙ 5 ብር ያገኛሉ።

🔗 ${referralLink}

እየተዝናን አብረን  እንስራ
`;

    await bot.sendMessage(chatId, captionText, {
        parse_mode: 'HTML',
        disable_web_page_preview: false,   // show the t.me link preview
    });

    // Acknowledge the button tap
    answerQuery("", false);
    
    
    break;
 case "top":
        const topUsersUrl = `${process.env.FRONTEND_URL}/TopUsers`;
        
        bot.sendMessage(chatId, `🏆 <i>View the Leaders Board!</i>`, {
             parse_mode: "HTML",
            reply_markup: {
                inline_keyboard: [
                    [{
                        text: "📊 View Leaderboard",
                        web_app: { url: topUsersUrl }
                    }]
                ]
            }
        });
        break;
        case "keno": {
    const kenoUrl = `${process.env.FRONTEND_URL}/FastKeno`;
    bot.sendMessage(chatId, `🎱 <b>Fast Keno</b>\n\nPick 1–10 numbers from 1–80. A new draw every minute — match numbers to win up to the paytable prize!`, {
        parse_mode: "HTML",
        reply_markup: {
            inline_keyboard: [
                [{ text: "🎱 Play Fast Keno", web_app: { url: kenoUrl } }]
            ]
        }
    });
    answerQuery("", false);
    break;
  }
    
    default:
      bot.sendMessage(chatId, "Unknown action occured.");
  }

// TEMPORARY CODE TO GET PHOTO FILE_ID

});
