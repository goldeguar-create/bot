# Mini-o'yinlar Telegram boti

Pulsiz, faqat ko'ngilochar mini-o'yinlar boti: basketbol 🏀, dartс 🎯, kub 🎲, boulling 🎳.
Har bir o'yin natijasi Telegram'ning o'zi tomonidan tasodifiy generatsiya qilinadi (rigging yo'q).
Ochkolar faqat reyting jadvali uchun, real pul yoki vivod yo'q.

## O'rnatish (terminal buyruqlari)

1. Node.js o'rnatilganini tekshiring (v18+ tavsiya etiladi):
   ```bash
   node -v
   ```
   Agar o'rnatilmagan bo'lsa: https://nodejs.org dan yuklab oling.

2. Loyiha papkasiga kiring va kerakli paketlarni o'rnating:
   ```bash
   cd minigames-bot
   npm install
   ```

3. `.env.example` faylidan `.env` yarating va tokeningizni kiriting:
   ```bash
   cp .env.example .env
   ```
   Keyin `.env` faylini oching va shu qatorni to'ldiring:
   ```
   BOT_TOKEN=SIZNING_TOKENINGIZ
   ```
   ⚠️ **Muhim**: avval @BotFather orqali eski tokenni bekor qilib (`Revoke current token`),
   yangi token oling — chunki eski token ochiq chatda yuborilgan edi.

4. Botni ishga tushiring:
   ```bash
   npm start
   ```
   Konsolda `Бот запущен ✅` chiqsa — bot ishlayapti.

## Buyruqlar

- `/start` — botni boshlash, asosiy menyu
- `/menu` — o'yinlar menyusi
- `/top` yoki `/rating` — reyting jadvali (top-10)

## Fayllar

- `bot.js` — asosiy bot logikasi
- `scores.json` — foydalanuvchilar ochkosi avtomatik saqlanadi (bot ishga tushgach yaratiladi)
- `.env` — tokeningiz (hech qachon GitHub'ga yubormang, `.gitignore`ga qo'shing)

## Doimiy ishlashi uchun (server/VPS)

Botni doim onlayn ushlab turish uchun `pm2` dan foydalaning:
```bash
npm install -g pm2
pm2 start bot.js --name minigames-bot
pm2 save
```
