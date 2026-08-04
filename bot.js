require('dotenv').config();
const { Telegraf } = require('telegraf');
const fs = require('fs');
const path = require('path');

const BOT_TOKEN = process.env.BOT_TOKEN;
const ADMIN_USERNAMES = (process.env.ADMIN_USERNAMES || 'Man_adminn,svv4v')
  .split(',')
  .map((u) => u.trim().toLowerCase())
  .filter(Boolean);

if (!BOT_TOKEN) {
  console.error('Ошибка: BOT_TOKEN не найден. Создайте файл .env на основе .env.example');
  process.exit(1);
}

const bot = new Telegraf(BOT_TOKEN);

// ==================== ХРАНИЛИЩЕ (JSON-файл) ====================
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
      username: username || 'Игрок',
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

// ==================== ИГРЫ В МЕНЮ (все играются на муси) ====================
const GAMES = {
  basketball: { emoji: '🏀', name: 'Баскетбол', win: (v) => v >= 4 },
  darts: { emoji: '🎯', name: 'Дартс', win: (v) => v === 6 },
  dice: { emoji: '🎲', name: 'Кубик', win: (v) => v === 6 },
  bowling: { emoji: '🎳', name: 'Боулинг', win: (v) => v === 6 },
};

function mainMenu() {
  return {
    reply_markup: {
      inline_keyboard: [
        [
          { text: '🏀 Баскетбол', callback_data: 'play_basketball' },
          { text: '🎯 Дартс', callback_data: 'play_darts' },
        ],
        [
          { text: '🎲 Кубик', callback_data: 'play_dice' },
          { text: '🎳 Боулинг', callback_data: 'play_bowling' },
        ],
        [
          { text: '🏆 Рейтинг', callback_data: 'leaderboard' },
          { text: 'ℹ️ Правила', callback_data: 'rules' },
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
    `👋 Привет, ${ctx.from.first_name}!\n\n` +
      `Это бот с мини-играми. Нажми на кнопку игры — бот спросит "сколько муси ставишь?", ` +
      `ты пишешь число — если выигрываешь, ставка удваивается, если проигрываешь — муси сгорают.\n\n` +
      `Баланс муси: /balance. Ежедневный бонус: /bonus.\n\n` +
      `Выбери игру:`,
    mainMenu()
  );
});

bot.command('menu', (ctx) => ctx.reply('Выбери игру:', mainMenu()));

function sendLeaderboard(ctx) {
  const db = loadDB();
  const list = Object.values(db)
    .sort((a, b) => (b.balance || 0) - (a.balance || 0))
    .slice(0, 10);

  if (list.length === 0) {
    return ctx.reply('🏆 Рейтинг пока пуст. Сыграй первым! 🎮');
  }

  const medals = ['🥇', '🥈', '🥉'];
  let text = '🏆 ТОП-10 (по муси)\n\n';
  list.forEach((u, i) => {
    const medal = medals[i] || `${i + 1}.`;
    text += `${medal} ${u.username} — 💰 ${u.balance || 0} муси\n`;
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
    '📜 Правила:\n\n' +
      '🏀 Баскетбол — попадание в кольцо = победа\n' +
      '🎯 Дартс — попадание в центр (6) = победа\n' +
      '🎲 Кубик — выпадение 6 = победа\n' +
      '🎳 Боулинг — страйк (6) = победа\n\n' +
      'При нажатии на кнопку игры бот спросит, сколько муси ты ставишь.\n' +
      'Выиграл — ставка удваивается.\n' +
      'Проиграл — ставка сгорает.\n\n' +
      'Баланс: /balance — Ежедневный бонус: /bonus\n' +
      'Можно играть и через команды с числом: /dice, /basket, /bowling, /football, /slots, /piramida (например /dice 100)'
  );
});

// ==================== СИСТЕМА МУСИ ====================
bot.command('balance', (ctx) => {
  const db = loadDB();
  const user = getUser(db, ctx.from.id, ctx.from.username || ctx.from.first_name);
  saveDB(db);
  ctx.reply(`💰 Баланс\n\n👤 ${user.username}\n🪙 Муси: ${user.balance}`);
});

bot.command('bonus', (ctx) => {
  const db = loadDB();
  const user = getUser(db, ctx.from.id, ctx.from.username || ctx.from.first_name);

  const now = Date.now();
  if (now - user.lastBonus < 24 * 60 * 60 * 1000) {
    const left = 24 * 60 * 60 * 1000 - (now - user.lastBonus);
    const hours = Math.ceil(left / (60 * 60 * 1000));
    return ctx.reply(`⏰ Следующий бонус будет доступен через ${hours} ч.`);
  }

  user.balance += 100;
  user.lastBonus = now;
  saveDB(db);

  ctx.reply(`🎁 Бонус получен!\n\n+100 🪙 муси\n\n💰 Баланс: ${user.balance}`);
});

// Админ: выдача муси — для всех username из ADMIN_USERNAMES
bot.command('give', (ctx) => {
  if (!ctx.from.username || !ADMIN_USERNAMES.includes(ctx.from.username.toLowerCase())) {
    return ctx.reply('⛔ Эта команда только для администратора.');
  }

  const args = ctx.message.text.trim().split(/\s+/);
  if (args.length < 3) {
    return ctx.reply('Использование:\n/give @username 1000');
  }

  const targetUsername = args[1].replace('@', '').toLowerCase();
  const amount = Number(args[2]);
  if (isNaN(amount) || amount <= 0) {
    return ctx.reply('❌ Неверная сумма.');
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
    return ctx.reply('❌ Пользователь не найден (он должен хотя бы раз написать боту /start).');
  }

  saveDB(db);
  ctx.reply(`✅ @${targetUsername} получил ${amount} 🪙 муси.`);
});

// ==================== ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ (ставки) ====================
function parseBet(ctx, usageText) {
  const args = ctx.message.text.trim().split(/\s+/);
  if (!args[1]) {
    ctx.reply(`❌ Использование:\n${usageText}`);
    return null;
  }
  const bet = Number(args[1]);
  if (isNaN(bet) || bet <= 0 || !Number.isInteger(bet)) {
    ctx.reply('❌ Неверная сумма. Введите целое положительное число.');
    return null;
  }
  return bet;
}

function getBettingUser(ctx, bet) {
  const db = loadDB();
  const user = getUser(db, ctx.from.id, ctx.from.username || ctx.from.first_name);
  if (user.balance < bet) {
    ctx.reply(`❌ Недостаточно муси. Текущий баланс: ${user.balance} 🪙`);
    return null;
  }
  return { db, user };
}

// общая функция: играет в игру с кубиком, выигрыш = ставка х2 (т.е. +bet), проигрыш = -bet
async function runDiceGame(ctx, emoji, isWin, bet, db, user, winText, loseText) {
  const dice = await ctx.replyWithDice({ emoji });
  setTimeout(() => {
    if (isWin(dice.dice.value)) {
      user.balance += bet;
      ctx.reply(`${winText}\n\n✅ +${bet} муси (ставка удвоилась)\n\n💰 Баланс: ${user.balance}`);
    } else {
      user.balance -= bet;
      ctx.reply(`${loseText}\n\n➖ ${bet} муси\n\n💰 Баланс: ${user.balance}`);
    }
    saveDB(db);
  }, 3500);
}

// ==================== КНОПКИ МЕНЮ: СНАЧАЛА СПРАШИВАЮТ СТАВКУ ====================
const pendingBet = {}; // userId -> gameKey ('basketball' | 'darts' | 'dice' | 'bowling')

bot.action(/play_(.+)/, async (ctx) => {
  await ctx.answerCbQuery();
  const gameKey = ctx.match[1];
  const game = GAMES[gameKey];
  if (!game) return;

  pendingBet[ctx.from.id] = gameKey;
  await ctx.reply(
    `${game.emoji} Сколько муси ставишь на «${game.name}»?\n\nНапример: 100\n\n(Чтобы отменить — напиши /menu)`
  );
});

bot.on('text', async (ctx, next) => {
  const gameKey = pendingBet[ctx.from.id];
  if (!gameKey) return next(); // нет ожидающей ставки — передаём дальше

  const game = GAMES[gameKey];
  const bet = Number(ctx.message.text.trim());

  if (isNaN(bet) || bet <= 0 || !Number.isInteger(bet)) {
    return ctx.reply('❌ Неверная сумма. Введите целое положительное число (например: 100), или отмените через /menu.');
  }

  const db = loadDB();
  const user = getUser(db, ctx.from.id, ctx.from.username || ctx.from.first_name);
  if (user.balance < bet) {
    delete pendingBet[ctx.from.id];
    return ctx.reply(`❌ Недостаточно муси. Текущий баланс: ${user.balance} 🪙`);
  }

  delete pendingBet[ctx.from.id];

  await runDiceGame(
    ctx,
    game.emoji,
    game.win,
    bet,
    db,
    user,
    `${game.emoji} Победа! 🎉 (${game.name})`,
    `${game.emoji} Проигрыш 😢 (${game.name})`
  );
});

// ==================== КОМАНДЫ НАПРЯМУЮ (со ставкой, например /dice 100) ====================
bot.command('dice', async (ctx) => {
  const bet = parseBet(ctx, '/dice 100');
  if (bet === null) return;
  const res = getBettingUser(ctx, bet);
  if (!res) return;
  await runDiceGame(ctx, '🎲', (v) => v === 6, bet, res.db, res.user, '🎲 Победа! 🎉', '🎲 Проигрыш 😢');
});

bot.command('football', async (ctx) => {
  const bet = parseBet(ctx, '/football 100');
  if (bet === null) return;
  const res = getBettingUser(ctx, bet);
  if (!res) return;
  await runDiceGame(ctx, '⚽', (v) => v >= 3, bet, res.db, res.user, '⚽ ГОООЛ!', '❌ Поражение!');
});

bot.command('basket', async (ctx) => {
  const bet = parseBet(ctx, '/basket 50');
  if (bet === null) return;
  const res = getBettingUser(ctx, bet);
  if (!res) return;
  await runDiceGame(ctx, '🏀', (v) => v >= 4, bet, res.db, res.user, '🏀 ГОЛ!', '❌ Проигрыш!');
});

bot.command('bowling', async (ctx) => {
  const bet = parseBet(ctx, '/bowling 50');
  if (bet === null) return;
  const res = getBettingUser(ctx, bet);
  if (!res) return;
  await runDiceGame(ctx, '🎳', (v) => v === 6, bet, res.db, res.user, '🎳 СТРАЙК! 🔥', '🎳 Мимо 😢');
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
      ctx.reply(`🎰 ДЖЕКПОТ! 🔥🔥🔥\n💎 +${bet * 10} муси\n💰 Баланс: ${user.balance}`);
    } else if (value >= 50) {
      user.balance += bet * 3;
      ctx.reply(`🎰 Крупный выигрыш! 🎉\n✅ +${bet * 3} муси\n💰 Баланс: ${user.balance}`);
    } else {
      user.balance -= bet;
      ctx.reply(`🎰 Не повезло 😢\n➖ ${bet} муси\n💰 Баланс: ${user.balance}`);
    }
    saveDB(db);
  }, 3500);
});

// ==================== ИГРА ПИРАМИДА ====================
const pyramidGames = {}; // userId -> { bet, step, reward, correctIndex }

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
    return ctx.reply(`❌ Недостаточно муси. Текущий баланс: ${user.balance} 🪙`);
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
    `🏛 ИГРА ПИРАМИДА НАЧАЛАСЬ!\n\n` +
      `Ставка: ${bet} 🪙\n` +
      `1-й уровень (из 4)\n` +
      `Выбери правильное число. Приз: ${bet * 2} муси`,
    pyramidKeyboard(1)
  );
});

bot.action(/pyr_(\d+)_(\d+)/, async (ctx) => {
  await ctx.answerCbQuery();

  const userId = ctx.from.id;
  const game = pyramidGames[userId];
  if (!game) {
    return ctx.reply('⚠️ Активная игра не найдена. Для новой игры: /piramida 100');
  }

  const step = Number(ctx.match[1]);
  const choice = Number(ctx.match[2]);
  if (step !== game.step) return;

  if (choice !== game.correctIndex) {
    delete pyramidGames[userId];
    return ctx.editMessageText(
      `💥 Неверно!\n\nВы проиграли. Ставка ${game.bet} муси сгорела.\n\nПопробовать снова: /piramida ${game.bet}`
    );
  }

  if (game.step === 4) {
    const db = loadDB();
    const user = getUser(db, userId, ctx.from.username || ctx.from.first_name);
    user.balance += game.reward;
    saveDB(db);
    delete pyramidGames[userId];

    return ctx.editMessageText(
      `🎉 ПОЗДРАВЛЯЕМ!\n\nВы выиграли ${game.reward} 🪙 муси!\n💰 Новый баланс: ${user.balance}`
    );
  }

  game.step += 1;
  game.reward *= 2;
  game.correctIndex = Math.floor(Math.random() * 4) + 1;

  await ctx.editMessageText(
    `✅ Верно!\n\n${game.step}-й уровень (из 4)\nПриз: ${game.reward} муси`,
    pyramidKeyboard(game.step)
  );
});

// ==================== ЗАПУСК ====================
bot.launch().then(() => console.log('Бот запущен ✅'));

process.once('SIGINT', () => bot.stop('SIGINT'));
process.once('SIGTERM', () => bot.stop('SIGTERM'));
