require('dotenv').config();
const { Telegraf } = require('telegraf');
const fs = require('fs');
const path = require('path');

const BOT_TOKEN = process.env.BOT_TOKEN;
if (!BOT_TOKEN) {
  console.error('Ошибка: BOT_TOKEN не найден. Создайте файл .env на основе .env.example');
  process.exit(1);
}

const bot = new Telegraf(BOT_TOKEN);

// ---------- Простое хранилище (JSON-файл, без внешней БД) ----------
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
    db[userId] = { username: username || 'Игрок', points: 0, games: 0 };
  } else if (username) {
    db[userId].username = username;
  }
  return db[userId];
}

// ---------- Игры: emoji -> Telegram dice animation ----------
// Telegram сам генерирует случайное число и красивую анимацию.
// emoji: 🎲 (кубик 1-6), 🎯 (дартс 1-6, 6 = яблочко), 🏀 (баскетбол 1-5, 4-5 = попадание),
// ⚽ (футбол 1-5, 3-5 = гол), 🎳 (боулинг 1-6, 6 = страйк), 🎰 (слот 1-64)
const GAMES = {
  basketball: { emoji: '🏀', name: 'Баскетбол', win: (v) => v >= 4, points: 10 },
  darts: { emoji: '🎯', name: 'Дартс', win: (v) => v === 6, points: 15 },
  dice: { emoji: '🎲', name: 'Кубик', win: (v) => v === 6, points: 10 },
  bowling: { emoji: '🎳', name: 'Боулинг', win: (v) => v === 6, points: 12 },
};

function mainMenu() {
  return {
    reply_markup: {
      inline_keyboard: [
        [{ text: '🏀 Баскетбол', callback_data: 'play_basketball' }, { text: '🎯 Дартс', callback_data: 'play_darts' }],
        [{ text: '🎲 Кубик', callback_data: 'play_dice' }, { text: '🎳 Боулинг', callback_data: 'play_bowling' }],
        [{ text: '🏆 Рейтинг', callback_data: 'leaderboard' }, { text: 'ℹ️ Правила', callback_data: 'rules' }],
      ],
    },
  };
}

bot.start((ctx) => {
  const db = loadDB();
  getUser(db, ctx.from.id, ctx.from.username || ctx.from.first_name);
  saveDB(db);
  ctx.reply(
    `👋 Привет, ${ctx.from.first_name}!\n\n` +
      `Это бот с мини-играми: баскетбол, дартс, кубик и боулинг.\n` +
      `Игра полностью бесплатная — очки нужны только для рейтинга, без денег и вывода.\n\n` +
      `Выбери игру:`,
    mainMenu()
  );
});

bot.command('menu', (ctx) => ctx.reply('Выбери игру:', mainMenu()));

bot.command('top', (ctx) => sendLeaderboard(ctx));
bot.command('rating', (ctx) => sendLeaderboard(ctx));

function sendLeaderboard(ctx) {
  const db = loadDB();
  const list = Object.values(db)
    .sort((a, b) => b.points - a.points)
    .slice(0, 10);

  if (list.length === 0) {
    return ctx.reply('Рейтинг пока пуст. Сыграй первым! 🎮');
  }

  const medals = ['🥇', '🥈', '🥉'];
  let text = '🏆 Топ-10 игроков:\n\n';
  list.forEach((u, i) => {
    const medal = medals[i] || `${i + 1}.`;
    text += `${medal} ${u.username} — ${u.points} очков (${u.games} игр)\n`;
  });
  ctx.reply(text);
}

async function playGame(ctx, gameKey) {
  const game = GAMES[gameKey];
  if (!game) return;

  const dice = await ctx.replyWithDice({ emoji: game.emoji });
  const value = dice.dice.value;

  // Ждём, пока проиграется анимация Telegram
  await new Promise((r) => setTimeout(r, 3000));

  const db = loadDB();
  const user = getUser(db, ctx.from.id, ctx.from.username || ctx.from.first_name);
  user.games += 1;

  const win = game.win(value);
  if (win) {
    user.points += game.points;
    saveDB(db);
    await ctx.reply(
      `🎉 Победа в игре «${game.name}»! +${game.points} очков.\nВсего очков: ${user.points}`,
      mainMenu()
    );
  } else {
    saveDB(db);
    await ctx.reply(
      `😔 Не в этот раз в игре «${game.name}». Попробуй ещё раз!\nВсего очков: ${user.points}`,
      mainMenu()
    );
  }
}

bot.action(/play_(.+)/, async (ctx) => {
  await ctx.answerCbQuery();
  const gameKey = ctx.match[1];
  await playGame(ctx, gameKey);
});

bot.action('leaderboard', async (ctx) => {
  await ctx.answerCbQuery();
  sendLeaderboard(ctx);
});

bot.action('rules', async (ctx) => {
  await ctx.answerCbQuery();
  ctx.reply(
    '📜 Правила:\n\n' +
      '🏀 Баскетбол — попадание в кольцо засчитывается как победа\n' +
      '🎯 Дартс — попадание точно в центр (6) — победа\n' +
      '🎲 Кубик — выпадение 6 — победа\n' +
      '🎳 Боулинг — страйк (6) — победа\n\n' +
      'Игра бесплатна, очки только для рейтинга. Никаких денег и вывода средств.'
  );
});

bot.launch().then(() => console.log('Бот запущен ✅'));

process.once('SIGINT', () => bot.stop('SIGINT'));
process.once('SIGTERM', () => bot.stop('SIGTERM'));


bot.command("bonus", (ctx) => {
  const db = loadDB();
  const user = getUser(
    db,
    ctx.from.id,
    ctx.from.username || ctx.from.first_name
  );

  const now = Date.now();

  if (now - user.lastBonus < 24 * 60 * 60 * 1000) {
    return ctx.reply("⏰ Bonusni 24 soatdan keyin olishingiz mumkin.");
  }

  user.balance += 20;
  user.lastBonus = now;
  saveDB(db);

  ctx.reply(`🎁 Bonus olindi!\n\n+20 coin\n\n💰 Balans: ${user.balance}`);
});


bot.command("balance", (ctx) => {
  const db = loadDB();
  const user = getUser(
    db,
    ctx.from.id,
    ctx.from.username || ctx.from.first_name
  );

  if (!user.balance) user.balance = 0;
  saveDB(db);

  ctx.reply(
`💰 Balans

👤 ${user.username}
💵 ${user.balance} coin
🏆 ${user.points} ochko`
  );
});

bot.command("bonus", (ctx) => {
  const db = loadDB();
  const user = getUser(
    db,
    ctx.from.id,
    ctx.from.username || ctx.from.first_name
  );

  if (!user.balance) user.balance = 0;
  if (!user.lastBonus) user.lastBonus = 0;

  const now = Date.now();

  if (now - user.lastBonus < 24 * 60 * 60 * 1000) {
    return ctx.reply("⏰ Bonusni 24 soatdan keyin olishingiz mumkin.");
  }

  user.balance += 20;
  user.lastBonus = now;

  saveDB(db);

  ctx.reply(
`🎁 Bonus olindi!

+20 coin

💰 Balans: ${user.balance}`
  );
});


bot.command("football", async (ctx) => {
  const args = ctx.message.text.split(" ");

  if (!args[1]) {
    return ctx.reply("❌ Foydalanish:\n/football 100");
  }

  const bet = Number(args[1]);

  if (isNaN(bet) || bet <= 0) {
    return ctx.reply("❌ Noto'g'ri summa.");
  }

  const db = loadDB();
  const user = getUser(
    db,
    ctx.from.id,
    ctx.from.username || ctx.from.first_name
  );

  if (!user.balance) user.balance = 0;

  if (user.balance < bet) {
    return ctx.reply("❌ Balansingiz yetarli emas.");
  }

  const msg = await ctx.replyWithDice({ emoji: "⚽" });
  const value = msg.dice.value;

  setTimeout(() => {
    if (value >= 3) {
      user.balance += bet;
      ctx.reply(`⚽ GOOOL!\n\n+${bet} coin\n\n💰 Balans: ${user.balance}`);
    } else {
      user.balance -= bet;
      ctx.reply(`❌ Mag'lubiyat!\n\n-${bet} coin\n\n💰 Balans: ${user.balance}`);
    }

    saveDB(db);
  }, 3500);
});


bot.command("basket", async (ctx) => {
  const args = ctx.message.text.split(" ");

  if (!args[1]) {
    return ctx.reply("❌ Foydalanish:\n/basket 50");
  }

  const bet = parseInt(args[1]);

  if (isNaN(bet) || bet <= 0) {
    return ctx.reply("❌ Tikish summasi noto'g'ri.");
  }

  const db = loadDB();
  const user = getUser(
    db,
    ctx.from.id,
    ctx.from.username || ctx.from.first_name
  );

  if (!user.balance) user.balance = 0;

  if (user.balance < bet) {
    return ctx.reply("❌ Balansingiz yetarli emas.");
  }

  const dice = await ctx.replyWithDice({ emoji: "🏀" });

  setTimeout(() => {
    if (dice.dice.value >= 4) {
      user.balance += bet;
      ctx.reply(`🏀 GOL!\n✅ +${bet} coin\n💰 Balans: ${user.balance}`);
    } else {
      user.balance -= bet;
      ctx.reply(`❌ Yutqazdingiz!\n➖ ${bet} coin\n💰 Balans: ${user.balance}`);
    }

    saveDB(db);
  }, 3500);
});


bot.command("bowling", async (ctx) => {
  const args = ctx.message.text.split(" ");

  if (!args[1]) {
    return ctx.reply("❌ Foydalanish:\n/bowling 50");
  }

  const bet = parseInt(args[1]);

  if (isNaN(bet) || bet <= 0) {
    return ctx.reply("❌ Tikish summasi noto'g'ri.");
  }

  const db = loadDB();
  const user = getUser(
    db,
    ctx.from.id,
    ctx.from.username || ctx.from.first_name
  );

  if (!user.balance) user.balance = 0;

  if (user.balance < bet) {
    return ctx.reply("❌ Balansingiz yetarli emas.");
  }

  const dice = await ctx.replyWithDice({ emoji: "🎳" });

  setTimeout(() => {
    if (dice.dice.value === 6) {
      user.balance += bet;
      ctx.reply(`🎳 STRIKE!\n✅ +${bet} coin\n💰 Balans: ${user.balance}`);
    } else {
      user.balance -= bet;
      ctx.reply(`❌ Yutqazdingiz!\n➖ ${bet} coin\n💰 Balans: ${user.balance}`);
    }

    saveDB(db);
  }, 3500);
});










bot.command("give", (ctx) => {
  if (ctx.from.username !== "Man_adminn") {
    return ctx.reply("⛔ Bu komanda faqat admin uchun.");
  }

  const args = ctx.message.text.split(" ");

  if (args.length < 3) {
    return ctx.reply("Foydalanish:\n/give @username 1000");
  }

  const username = args[1].replace("@", "").toLowerCase();
  const amount = Number(args[2]);

  if (isNaN(amount) || amount <= 0) {
    return ctx.reply("❌ Noto'g'ri summa.");
  }

  const db = loadDB();
  let found = false;

  for (const id in db) {
    if (
      db[id].username &&
      db[id].username.toLowerCase() === username
    ) {
      if (!db[id].balance) db[id].balance = 0;

      db[id].balance += amount;
      saveDB(db);

      found = true;
      break;
    }
  }

  if (!found) {
    return ctx.reply("❌ Foydalanuvchi topilmadi.");
  }

  ctx.reply(`✅ @${username} ga ${amount} coin berildi.`);
});


bot.command("dice", async (ctx) => {
  const args = ctx.message.text.split(" ");

  if (!args[1]) {
    return ctx.reply("❌ Foydalanish:\n/dice 100");
  }

  const bet = Number(args[1]);

  if (isNaN(bet) || bet <= 0) {
    return ctx.reply("❌ Noto'g'ri summa.");
  }

  const db = loadDB();

  const user = getUser(
    db,
    ctx.from.id,
    ctx.from.username || ctx.from.first_name
  );

  if (!user.balance) user.balance = 0;

  if (user.balance < bet) {
    return ctx.reply("❌ Balansingiz yetarli emas.");
  }

  const dice = await ctx.replyWithDice({ emoji: "🎲" });

  setTimeout(() => {

    if (dice.dice.value === 6) {
      user.balance += bet;

      ctx.reply(
`🎲 DICE YUTDI! 🎉

✅ +${bet} coin

💰 Balans: ${user.balance}`
      );

    } else {

      user.balance -= bet;

      ctx.reply(
`🎲 Yutqazdingiz 😢

❌ -${bet} coin

💰 Balans: ${user.balance}`
      );

    }

    saveDB(db);

  }, 3500);
});


bot.command("bowling", async (ctx) => {
  const args = ctx.message.text.split(" ");

  if (!args[1]) {
    return ctx.reply("❌ Foydalanish:\n/bowling 100");
  }

  const bet = Number(args[1]);

  if (isNaN(bet) || bet <= 0) {
    return ctx.reply("❌ Noto'g'ri summa.");
  }

  const db = loadDB();

  const user = getUser(
    db,
    ctx.from.id,
    ctx.from.username || ctx.from.first_name
  );

  if (!user.balance) user.balance = 0;

  if (user.balance < bet) {
    return ctx.reply("❌ Balansingiz yetarli emas.");
  }

  const dice = await ctx.replyWithDice({ emoji: "🎳" });

  setTimeout(() => {

    if (dice.dice.value === 6) {
      user.balance += bet;

      ctx.reply(
`🎳 STRIKE! 🔥

✅ +${bet} coin

💰 Balans: ${user.balance}`
      );

    } else {

      user.balance -= bet;

      ctx.reply(
`🎳 Miss 😢

❌ -${bet} coin

💰 Balans: ${user.balance}`
      );
    }

    saveDB(db);

  }, 3500);
});


bot.command("slots", async (ctx) => {
  const args = ctx.message.text.split(" ");

  if (!args[1]) {
    return ctx.reply("❌ Foydalanish:\n/slots 100");
  }

  const bet = Number(args[1]);

  if (isNaN(bet) || bet <= 0) {
    return ctx.reply("❌ Noto'g'ri summa.");
  }

  const db = loadDB();

  const user = getUser(
    db,
    ctx.from.id,
    ctx.from.username || ctx.from.first_name
  );

  if (!user.balance) user.balance = 0;

  if (user.balance < bet) {
    return ctx.reply("❌ Balansingiz yetarli emas.");
  }

  const dice = await ctx.replyWithDice({ emoji: "🎰" });

  setTimeout(() => {

    const value = dice.dice.value;

    if (value === 64) {
      user.balance += bet * 10;

      ctx.reply(
`🎰 JACKPOT! 🔥🔥🔥

💎 +${bet * 10} coin

💰 Balans: ${user.balance}`
      );

    } else if (value >= 50) {
      user.balance += bet * 3;

      ctx.reply(
`🎰 Katta yutuq! 🎉

✅ +${bet * 3} coin

💰 Balans: ${user.balance}`
      );

    } else {
      user.balance -= bet;

      ctx.reply(
`🎰 Omad kelmadi 😢

❌ -${bet} coin

💰 Balans: ${user.balance}`
      );
    }

    saveDB(db);

  }, 3500);
});


/* ===== COIN SYSTEM ===== */

// balans ko'rish
bot.command("balance", (ctx) => {
  const db = loadDB();

  const user = getUser(
    db,
    ctx.from.id,
    ctx.from.username || ctx.from.first_name
  );

  if (!user.balance) user.balance = 0;

  saveDB(db);

  ctx.reply(
`💰 Balans

👤 ${user.username}
🪙 Coin: ${user.balance}`
  );
});


// kunlik bonus
bot.command("bonus", (ctx) => {
  const db = loadDB();

  const user = getUser(
    db,
    ctx.from.id,
    ctx.from.username || ctx.from.first_name
  );

  if (!user.balance) user.balance = 0;
  if (!user.lastBonus) user.lastBonus = 0;

  const time = Date.now();

  if (time - user.lastBonus < 86400000) {
    return ctx.reply("⏰ Bonusni 24 soatdan keyin olasiz.");
  }

  user.balance += 100;
  user.lastBonus = time;

  saveDB(db);

  ctx.reply(
`🎁 Bonus olindi!

+100 🪙 coin

💰 Balans: ${user.balance}`
  );
});


// admin coin berish
bot.command("give", (ctx) => {

  if (ctx.from.username !== "Man_adminn") {
    return ctx.reply("⛔ Admin emasiz.");
  }

  const args = ctx.message.text.split(" ");

  if (!args[1] || !args[2]) {
    return ctx.reply(
      "Foydalanish:\n/give @username 1000"
    );
  }

  const name = args[1].replace("@","").toLowerCase();
  const amount = Number(args[2]);

  const db = loadDB();

  for (const id in db) {

    if (
      db[id].username &&
      db[id].username.toLowerCase() === name
    ){

      if (!db[id].balance)
        db[id].balance = 0;

      db[id].balance += amount;

      saveDB(db);

      return ctx.reply(
        `✅ @${name} ga ${amount} 🪙 coin berildi`
      );
    }
  }

  ctx.reply("❌ Foydalanuvchi topilmadi.");
});


bot.command("rating", (ctx) => {
  const db = loadDB();

  const users = Object.values(db)
    .sort((a, b) => (b.balance || 0) - (a.balance || 0))
    .slice(0, 10);

  if (users.length === 0) {
    return ctx.reply("🏆 Reyting bo'sh.");
  }

  let text = "🏆 TOP 10 O'YINCHILAR\n\n";

  users.forEach((user, index) => {

    let medal;

    if (index === 0) medal = "🥇";
    else if (index === 1) medal = "🥈";
    else if (index === 2) medal = "🥉";
    else medal = `${index + 1}.`;

    text += `${medal} ${user.username || "Player"} — 🪙 ${user.balance || 0}\n`;
  });

  ctx.reply(text);
});


bot.command("rating", (ctx) => {
  const db = loadDB();

  const users = Object.values(db)
    .sort((a, b) => (b.balance || 0) - (a.balance || 0))
    .slice(0, 10);

  if (users.length === 0) {
    return ctx.reply("🏆 Reyting bo'sh.");
  }

  let text = "💰 COIN BO'YICHA TOP 10\n\n";

  users.forEach((user, i) => {
    let place;

    if (i === 0) place = "🥇";
    else if (i === 1) place = "🥈";
    else if (i === 2) place = "🥉";
    else place = `${i + 1}.`;

    text += `${place} ${user.username || "Player"} — 💰 ${user.balance || 0} coin\n`;
  });

  ctx.reply(text);
});


const pyramidGames = {};

bot.command("piramida", (ctx) => {
  const id = ctx.from.id;

  pyramidGames[id] = {
    safe: Math.floor(Math.random() * 3) + 1
  };

  ctx.reply(
`🔺 PIRAMIDA

1️⃣
2️⃣
3️⃣

To'g'ri raqamni yuboring (1, 2 yoki 3).`);
});

bot.on("text", (ctx) => {
  const id = ctx.from.id;

  if (!pyramidGames[id]) return;

  const choose = Number(ctx.message.text);

  if (![1,2,3].includes(choose)) return;

  if (choose === pyramidGames[id].safe) {
    ctx.reply("🎉 To'g'ri! Siz 100 coin yutdingiz.");
  } else {
    ctx.reply(`❌ Yutqazdingiz!\nTo'g'ri javob: ${pyramidGames[id].safe}`);
  }

  delete pyramidGames[id];
});


// ================== PIRAMIDA O'YINI ==================

const pyramidGames = {};

bot.onText(/\/piramida/, (msg) => {
  const chatId = msg.chat.id;

  pyramidGames[chatId] = {
    step: 1,
    reward: 100
  };

  bot.sendMessage(chatId,
    "🏛 PIRAMIDA O'YINI\n\n1-bosqich\n4 ta tugmadan bittasini tanlang.",
    {
      reply_markup: {
        inline_keyboard: [
          [
            { text: "1️⃣", callback_data: "pyr_1_1" },
            { text: "2️⃣", callback_data: "pyr_1_2" }
          ],
          [
            { text: "3️⃣", callback_data: "pyr_1_3" },
            { text: "4️⃣", callback_data: "pyr_1_4" }
          ]
        ]
      }
    }
  );
});

bot.on("callback_query", (query) => {

  if (!query.data.startsWith("pyr_")) return;

  const chatId = query.message.chat.id;

  if (!pyramidGames[chatId]) return;

  const game = pyramidGames[chatId];

  const correct = Math.floor(Math.random()*4)+1;
  const choose = Number(query.data.split("_")[2]);

  if (choose !== correct) {

    delete pyramidGames[chatId];

    bot.editMessageText(
      "💥 Noto'g'ri!\n\nSiz yutqazdingiz.",
      {
        chat_id: chatId,
        message_id: query.message.message_id
      }
    );

    return bot.answerCallbackQuery(query.id);

  }

  game.reward *= 2;

  if (game.step === 4) {

    bot.editMessageText(
      `🎉 TABRIKLAYMIZ!\n\nSiz ${game.reward} coin yutdingiz!`,
      {
        chat_id: chatId,
        message_id: query.message.message_id
      }
    );

    delete pyramidGames[chatId];

    return bot.answerCallbackQuery(query.id);

  }

  game.step++;

  bot.editMessageText(
    `✅ To'g'ri!\n\n${game.step}-bosqich\nMukofot: ${game.reward} coin`,
    {
      chat_id: chatId,
      message_id: query.message.message_id,
      reply_markup: {
        inline_keyboard: [
          [
            { text: "1️⃣", callback_data: `pyr_${game.step}_1` },
            { text: "2️⃣", callback_data: `pyr_${game.step}_2` }
          ],
          [
            { text: "3️⃣", callback_data: `pyr_${game.step}_3` },
            { text: "4️⃣", callback_data: `pyr_${game.step}_4` }
          ]
        ]
      }
    }
  );

  bot.answerCallbackQuery(query.id);

});

// ================== END PIRAMIDA ==================

