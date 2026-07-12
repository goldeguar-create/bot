require('dotenv').config();
const { Telegraf } = require('telegraf');
const fs = require('fs');
const path = require('path');

const BOT_TOKEN = process.env.BOT_TOKEN;
const ADMIN_USERNAME = process.env.ADMIN_USERNAME || 'Man_adminn'; // @ belgisiz

if (!BOT_TOKEN) {
  console.error('Xato: BOT_TOKEN topilmadi. .env faylini .env.example asosida yarating.');
  process.exit(1);
}

const bot = new Telegraf(BOT_TOKEN);

// ==================== SAQLASH (JSON fayl) ====================
const DB_PATH = path.join(__dirname, 'scores.json');

function loadDB() {
  if (!fs.existsSync(DB_PATH)) return {};
  try {
    return JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
  } catch {
    return {};
  }
}

function saveDB(db) {
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2));
}

function getUser(db, userId, username) {
  if (!db[userId]) {
    db[userId] = {
      username: username || 'Player',
      balance: 0,
      lastBonus: 0,
    };
  } else {
    if (username) db[userId].username = username;
    if (db[userId].balance === undefined) db[userId].balance = 0;
    if (db[userId].lastBonus === undefined) db[userId].lastBonus = 0;
  }
  return db[userId];
}

// ==================== MENYU O'YINLARI (endi hammasi pul tikib o'ynaladi) ====================
const GAMES = {
  basketball: { emoji: '🏀', name: 'Basketbol', win: (v) => v >= 4 },
  darts: { emoji: '🎯', name: 'Darts', win: (v) => v === 6 },
  dice: { emoji: '🎲', name: 'Kub', win: (v) => v === 6 },
  bowling: { emoji: '🎳', name: 'Boulling', win: (v) => v === 6 },
};

function mainMenu() {
  return {
    reply_markup: {
      inline_keyboard: [
        [
          { text: '🏀 Basketbol', callback_data: 'play_basketball' },
          { text: '🎯 Darts', callback_data: 'play_darts' },
        ],
        [
          { text: '🎲 Kub', callback_data: 'play_dice' },
          { text: '🎳 Boulling', callback_data: 'play_bowling' },
        ],
        [
          { text: '🏆 Reyting', callback_data: 'leaderboard' },
          { text: 'ℹ️ Qoidalar', callback_data: 'rules' },
        ],
      ],
    },
  };
}

bot.start((ctx) => {
  const db = loadDB();
  getUser(db, ctx.from.id, ctx.from.username || ctx.from.first_name);
  saveDB(db);
  ctx.reply(
    `👋 Salom, ${ctx.from.first_name}!\n\n` +
      `Bu mini-o'yinlar boti. Tugmani bossangiz, avval "qancha coin tikasiz?" deb so'raydi, ` +
      `siz raqam yozasiz — agar yutsangiz tikkan puling 2x bo'lib qaytadi, yutqazsangiz o'sha summa kuyadi.\n\n` +
      `Coin balansingizni /balance bilan ko'rasiz, /bonus bilan har kuni +100 coin olasiz.\n\n` +
      `O'yin tanlang:`,
    mainMenu()
  );
});

bot.command('menu', (ctx) => ctx.reply("O'yin tanlang:", mainMenu()));

function sendLeaderboard(ctx) {
  const db = loadDB();
  const list = Object.values(db)
    .sort((a, b) => (b.balance || 0) - (a.balance || 0))
    .slice(0, 10);

  if (list.length === 0) {
    return ctx.reply("🏆 Reyting hali bo'sh. Birinchi bo'lib o'ynang! 🎮");
  }

  const medals = ['🥇', '🥈', '🥉'];
  let text = "🏆 TOP 10 (coin bo'yicha)\n\n";
  list.forEach((u, i) => {
    const medal = medals[i] || `${i + 1}.`;
    text += `${medal} ${u.username} — 💰 ${u.balance || 0} coin\n`;
  });
  ctx.reply(text);
}
bot.command('rating', sendLeaderboard);
bot.command('top', sendLeaderboard);

bot.action('leaderboard', async (ctx) => {
  await ctx.answerCbQuery();
  sendLeaderboard(ctx);
});

bot.action('rules', async (ctx) => {
  await ctx.answerCbQuery();
  ctx.reply(
    "📜 Qoidalar:\n\n" +
      "🏀 Basketbol — halqaga tushsa g'alaba\n" +
      "🎯 Darts — markazga (6) tushsa g'alaba\n" +
      "🎲 Kub — 6 chiqsa g'alaba\n" +
      "🎳 Boulling — strayk (6) g'alaba\n\n" +
      "Tugmani bossangiz — necha coin tikishni so'raydi.\n" +
      "Yutsangiz — tikkan pulingiz 2x bo'lib qaytadi.\n" +
      "Yutqazsangiz — tikkan pulingiz kuyadi.\n\n" +
      "Balans: /balance — Kunlik bonus: /bonus\n" +
      "To'g'ridan-to'g'ri komanda bilan ham o'ynash mumkin: /dice, /basket, /bowling, /football, /slots, /piramida (summa bilan, masalan /dice 100)"
  );
});

// ==================== COIN TIZIMI ====================
bot.command('balance', (ctx) => {
  const db = loadDB();
  const user = getUser(db, ctx.from.id, ctx.from.username || ctx.from.first_name);
  saveDB(db);
  ctx.reply(`💰 Balans\n\n👤 ${user.username}\n🪙 Coin: ${user.balance}`);
});

bot.command('bonus', (ctx) => {
  const db = loadDB();
  const user = getUser(db, ctx.from.id, ctx.from.username || ctx.from.first_name);

  const now = Date.now();
  if (now - user.lastBonus < 24 * 60 * 60 * 1000) {
    const qoldi = 24 * 60 * 60 * 1000 - (now - user.lastBonus);
    const soat = Math.ceil(qoldi / (60 * 60 * 1000));
    return ctx.reply(`⏰ Keyingi bonusgacha ${soat} soat qoldi.`);
  }

  user.balance += 100;
  user.lastBonus = now;
  saveDB(db);

  ctx.reply(`🎁 Bonus olindi!\n\n+100 🪙 coin\n\n💰 Balans: ${user.balance}`);
});

// Admin: coin berish — faqat ADMIN_USERNAME uchun
bot.command('give', (ctx) => {
  if (!ctx.from.username || ctx.from.username.toLowerCase() !== ADMIN_USERNAME.toLowerCase()) {
    return ctx.reply('⛔ Bu komanda faqat admin uchun.');
  }

  const args = ctx.message.text.trim().split(/\s+/);
  if (args.length < 3) {
    return ctx.reply('Foydalanish:\n/give @username 1000');
  }

  const targetUsername = args[1].replace('@', '').toLowerCase();
  const amount = Number(args[2]);
  if (isNaN(amount) || amount <= 0) {
    return ctx.reply("❌ Noto'g'ri summa.");
  }

  const db = loadDB();
  let found = false;
  for (const id in db) {
    if (db[id].username && db[id].username.toLowerCase() === targetUsername) {
      db[id].balance = (db[id].balance || 0) + amount;
      found = true;
      break;
    }
  }

  if (!found) {
    return ctx.reply("❌ Foydalanuvchi topilmadi (u botga kamida bitta marta /start yozgan bo'lishi kerak).");
  }

  saveDB(db);
  ctx.reply(`✅ @${targetUsername} ga ${amount} 🪙 coin berildi.`);
});

// ==================== YORDAMCHI FUNKSIYALAR (tikish) ====================
function parseBet(ctx, usageText) {
  const args = ctx.message.text.trim().split(/\s+/);
  if (!args[1]) {
    ctx.reply(`❌ Foydalanish:\n${usageText}`);
    return null;
  }
  const bet = Number(args[1]);
  if (isNaN(bet) || bet <= 0 || !Number.isInteger(bet)) {
    ctx.reply("❌ Noto'g'ri summa. Butun musbat son kiriting.");
    return null;
  }
  return bet;
}

function getBettingUser(ctx, bet) {
  const db = loadDB();
  const user = getUser(db, ctx.from.id, ctx.from.username || ctx.from.first_name);
  if (user.balance < bet) {
    ctx.reply(`❌ Balansingiz yetarli emas. Joriy balans: ${user.balance} 🪙`);
    return null;
  }
  return { db, user };
}

// umumiy: dice-o'yinini o'ynatib, yutsa 2x (ya'ni +bet), yutqazsa -bet qiladi
async function runDiceGame(ctx, emoji, isWin, bet, db, user, winText, loseText) {
  const dice = await ctx.replyWithDice({ emoji });
  setTimeout(() => {
    if (isWin(dice.dice.value)) {
      user.balance += bet;
      ctx.reply(`${winText}\n\n✅ +${bet} coin (2x qaytdi)\n\n💰 Balans: ${user.balance}`);
    } else {
      user.balance -= bet;
      ctx.reply(`${loseText}\n\n➖ ${bet} coin\n\n💰 Balans: ${user.balance}`);
    }
    saveDB(db);
  }, 3500);
}

// ==================== MENYU TUGMALARI: AVVAL SUMMA SO'RAYDI ====================
const pendingBet = {}; // userId -> gameKey ('basketball' | 'darts' | 'dice' | 'bowling')

bot.action(/play_(.+)/, async (ctx) => {
  await ctx.answerCbQuery();
  const gameKey = ctx.match[1];
  const game = GAMES[gameKey];
  if (!game) return;

  pendingBet[ctx.from.id] = gameKey;
  await ctx.reply(
    `${game.emoji} ${game.name} o'ynash uchun necha coin tikasiz?\n\nMasalan: 100\n\n(Bekor qilish uchun /menu yozing)`
  );
});

bot.on('text', async (ctx, next) => {
  const gameKey = pendingBet[ctx.from.id];
  if (!gameKey) return next(); // pending tikish yo'q — boshqa handlerlarga o'tkazamiz

  const game = GAMES[gameKey];
  const bet = Number(ctx.message.text.trim());

  if (isNaN(bet) || bet <= 0 || !Number.isInteger(bet)) {
    return ctx.reply("❌ Noto'g'ri summa. Butun musbat son yozing (masalan: 100), yoki /menu bilan bekor qiling.");
  }

  const db = loadDB();
  const user = getUser(db, ctx.from.id, ctx.from.username || ctx.from.first_name);
  if (user.balance < bet) {
    delete pendingBet[ctx.from.id];
    return ctx.reply(`❌ Balansingiz yetarli emas. Joriy balans: ${user.balance} 🪙`);
  }

  delete pendingBet[ctx.from.id];

  await runDiceGame(
    ctx,
    game.emoji,
    game.win,
    bet,
    db,
    user,
    `${game.emoji} Yutdingiz! 🎉 (${game.name})`,
    `${game.emoji} Yutqazdingiz 😢 (${game.name})`
  );
});

// ==================== TO'G'RIDAN-TO'G'RI KOMANDALAR (summa bilan, masalan /dice 100) ====================
bot.command('dice', async (ctx) => {
  const bet = parseBet(ctx, '/dice 100');
  if (bet === null) return;
  const res = getBettingUser(ctx, bet);
  if (!res) return;
  await runDiceGame(ctx, '🎲', (v) => v === 6, bet, res.db, res.user, '🎲 Yutdingiz! 🎉', '🎲 Yutqazdingiz 😢');
});

bot.command('football', async (ctx) => {
  const bet = parseBet(ctx, '/football 100');
  if (bet === null) return;
  const res = getBettingUser(ctx, bet);
  if (!res) return;
  await runDiceGame(ctx, '⚽', (v) => v >= 3, bet, res.db, res.user, '⚽ GOOOL!', "❌ Mag'lubiyat!");
});

bot.command('basket', async (ctx) => {
  const bet = parseBet(ctx, '/basket 50');
  if (bet === null) return;
  const res = getBettingUser(ctx, bet);
  if (!res) return;
  await runDiceGame(ctx, '🏀', (v) => v >= 4, bet, res.db, res.user, '🏀 GOL!', '❌ Yutqazdingiz!');
});

bot.command('bowling', async (ctx) => {
  const bet = parseBet(ctx, '/bowling 50');
  if (bet === null) return;
  const res = getBettingUser(ctx, bet);
  if (!res) return;
  await runDiceGame(ctx, '🎳', (v) => v === 6, bet, res.db, res.user, '🎳 STRIKE! 🔥', '🎳 Miss 😢');
});

bot.command('slots', async (ctx) => {
  const bet = parseBet(ctx, '/slots 100');
  if (bet === null) return;
  const res = getBettingUser(ctx, bet);
  if (!res) return;
  const { db, user } = res;

  const dice = await ctx.replyWithDice({ emoji: '🎰' });
  setTimeout(() => {
    const value = dice.dice.value;
    if (value === 64) {
      user.balance += bet * 10;
      ctx.reply(`🎰 JACKPOT! 🔥🔥🔥\n💎 +${bet * 10} coin\n💰 Balans: ${user.balance}`);
    } else if (value >= 50) {
      user.balance += bet * 3;
      ctx.reply(`🎰 Katta yutuq! 🎉\n✅ +${bet * 3} coin\n💰 Balans: ${user.balance}`);
    } else {
      user.balance -= bet;
      ctx.reply(`🎰 Omad kelmadi 😢\n➖ ${bet} coin\n💰 Balans: ${user.balance}`);
    }
    saveDB(db);
  }, 3500);
});

// ==================== PIRAMIDA O'YINI ====================
const pyramidGames = {}; // key: userId -> { bet, step, reward, correctIndex }

function pyramidKeyboard(step) {
  return {
    reply_markup: {
      inline_keyboard: [
        [
          { text: '1️⃣', callback_data: `pyr_${step}_1` },
          { text: '2️⃣', callback_data: `pyr_${step}_2` },
        ],
        [
          { text: '3️⃣', callback_data: `pyr_${step}_3` },
          { text: '4️⃣', callback_data: `pyr_${step}_4` },
        ],
      ],
    },
  };
}

bot.command('piramida', (ctx) => {
  const bet = parseBet(ctx, '/piramida 100');
  if (bet === null) return;

  const db = loadDB();
  const user = getUser(db, ctx.from.id, ctx.from.username || ctx.from.first_name);
  if (user.balance < bet) {
    return ctx.reply(`❌ Balansingiz yetarli emas. Joriy balans: ${user.balance} 🪙`);
  }

  user.balance -= bet;
  saveDB(db);

  pyramidGames[ctx.from.id] = {
    bet,
    step: 1,
    reward: bet * 2,
    correctIndex: Math.floor(Math.random() * 4) + 1,
  };

  ctx.reply(
    `🏛 PIRAMIDA O'YINI BOSHLANDI!\n\n` +
      `Tikilgan summa: ${bet} 🪙\n` +
      `1-bosqich (4 bosqichdan)\n` +
      `To'g'ri raqamni tanlang. Mukofot: ${bet * 2} coin`,
    pyramidKeyboard(1)
  );
});

bot.action(/pyr_(\d+)_(\d+)/, async (ctx) => {
  await ctx.answerCbQuery();

  const userId = ctx.from.id;
  const game = pyramidGames[userId];
  if (!game) {
    return ctx.reply("⚠️ Faol o'yin topilmadi. Yangi o'yin uchun: /piramida 100");
  }

  const step = Number(ctx.match[1]);
  const choice = Number(ctx.match[2]);
  if (step !== game.step) return;

  if (choice !== game.correctIndex) {
    delete pyramidGames[userId];
    return ctx.editMessageText(
      `💥 Noto'g'ri!\n\nYutqazdingiz. Tikilgan ${game.bet} coin kuyib ketdi.\n\nYana urinish: /piramida ${game.bet}`
    );
  }

  if (game.step === 4) {
    const db = loadDB();
    const user = getUser(db, userId, ctx.from.username || ctx.from.first_name);
    user.balance += game.reward;
    saveDB(db);
    delete pyramidGames[userId];

    return ctx.editMessageText(
      `🎉 TABRIKLAYMIZ!\n\nSiz ${game.reward} 🪙 coin yutdingiz!\n💰 Yangi balans: ${user.balance}`
    );
  }

  game.step += 1;
  game.reward *= 2;
  game.correctIndex = Math.floor(Math.random() * 4) + 1;

  await ctx.editMessageText(
    `✅ To'g'ri!\n\n${game.step}-bosqich (4 bosqichdan)\nMukofot: ${game.reward} coin`,
    pyramidKeyboard(game.step)
  );
});

// ==================== ISHGA TUSHIRISH ====================
bot.launch().then(() => console.log('Bot ishga tushdi ✅'));

process.once('SIGINT', () => bot.stop('SIGINT'));
process.once('SIGTERM', () => bot.stop('SIGTERM'));
