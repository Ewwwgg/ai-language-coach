# AI Language Roleplay Coach 🗣️🇬🇧

Мобільний застосунок на **React Native + Expo Router + NativeWind v4 + OpenRouter API**, який
виступає персональним англомовним коучем для IT-спеціалістів: симулює реальні робочі та життєві
ситуації (Roleplay), веде діалог англійською та після кожної репліки студента показує **Feedback
Card** з аналізом помилок українською мовою.

## ✨ Можливості

- 🎭 **4 рольові сценарії**: Coffee Break Small Talk, Daily Scrum Standup, Client Demo & Feedback, Airport Customs & Border.
- 🎚️ **Рівні CEFR**: A2 / B1 / B2 (з індивідуальними порадами для кожного сценарію).
- 🧠 **Розумний Prompt Engineering**: AI повертає структурований JSON (`reply`, `hasCorrection`, `correction`, `betterPhrasing`), який надійно парситься навіть із «брудними» відповідями (теги `<think>`, markdown-фенси, обірваний JSON).
- 🟢/🟡 **Feedback Card**: статус граматики, виправлення з поясненням українською, «як каже Native Speaker».
- 🏆 **Підсумковий сертифікат сесії**: Fluency Score (1–10), найчастіші помилки, 3 нові вирази для вивчення.
- 🔊 **Озвучення реплік** (`expo-speech`) — кнопка 🔊 біля кожної репліки AI та виразів у словничку.
- 🎙️ **Голосова відповідь** (`expo-audio` + Whisper AI через OpenRouter `/api/v1/audio/transcriptions`).
- 📖 **Вкладка «Мій словничок»**: збереження виразів із Feedback Card у SecureStore.
- 🔐 **Безпека ключів**: `expo-secure-store` (пріоритет) + fallback на `EXPO_PUBLIC_OPENROUTER_API_KEY` із `.env`.
- ⚙️ **Вибір моделі**: категорії Free / Budget / Mid-Tier / Flagship.

## 🚀 Швидкий старт

```bash
npm install
cp .env.example .env      # або заповніть ключ у вкладці «Налаштування»
npm start                 # потім 'a' для Android / 'i' для iOS / QR для Expo Go
npx tsc --noEmit          # перевірка типів
```

Ключ OpenRouter можна отримати безкоштовно: https://openrouter.ai/keys

## 📁 Структура

```text
ai-language-coach/
├── src/
│   ├── app/
│   │   ├── (tabs)/
│   │   │   ├── _layout.tsx        # Bottom Tabs (Сценарії, Словничок, Налаштування)
│   │   │   ├── index.tsx          # Каталог сценаріїв + вибір рівня (A2/B1/B2)
│   │   │   ├── vocabulary.tsx     # Збережені фрази та вирази
│   │   │   └── settings.tsx       # API-ключ OpenRouter + вибір моделі
│   │   ├── _layout.tsx            # Кореневий стек
│   │   └── roleplay.tsx           # Повноекранний чат рольової гри
│   ├── components/
│   │   ├── ScenarioCard.tsx
│   │   ├── RoleplayMessageBubble.tsx
│   │   ├── FeedbackCard.tsx
│   │   ├── FeedbackBadge.tsx
│   │   └── SessionSummaryCard.tsx
│   ├── constants/
│   │   ├── models.ts
│   │   └── scenarios.ts
│   ├── services/
│   │   ├── openrouter.ts          # SDK-запити, парсинг, Whisper-транскрипція
│   │   ├── prompts.ts             # Системні промпти (roleplay + підсумок)
│   │   └── storage.ts             # SecureStore: ключ, модель, словничок
│   ├── types/index.ts
│   └── global.css
├── .env.example
├── app.json
├── babel.config.js
├── metro.config.js
├── tailwind.config.js
└── tsconfig.json
```
