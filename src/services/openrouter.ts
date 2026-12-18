import { OpenRouter } from "@openrouter/sdk";
import type { ChatMessages } from "@openrouter/sdk/models";
import * as FileSystem from "expo-file-system/legacy";
import { AVAILABLE_MODELS, DEFAULT_MODEL } from "@/constants/models";
import { FeedbackData, RecommendedPhrase, SessionSummary } from "@/types";
import { getApiKey, getSelectedModel } from "./storage";

export const OPENROUTER_HTTP_REFERER = "https://github.com/react-native-lessons/ai-language-coach";
export const OPENROUTER_APP_TITLE = "AI Language Roleplay Coach";

/** Модель OpenAI Whisper для розпізнавання голосових відповідей студента. */
export const TRANSCRIPTION_MODEL = "openai/whisper-large-v3";

export interface ChatHistoryItem {
  role: "user" | "assistant";
  content: string;
}

export interface SendRoleplayOptions {
  systemPrompt: string;
  history: ChatHistoryItem[];
  userMessage?: string;
}

export interface ParsedRoleplayResponse {
  reply: string;
  feedback: FeedbackData;
}

// ==========================================
// Спільні хелпери
// ==========================================

function createClient(apiKey: string): OpenRouter {
  return new OpenRouter({
    apiKey,
    httpReferer: OPENROUTER_HTTP_REFERER,
    appTitle: OPENROUTER_APP_TITLE,
  });
}

async function getActiveModel(): Promise<string> {
  const savedModel = await getSelectedModel();
  const validModelIds = AVAILABLE_MODELS.map((m) => m.id);
  return savedModel && validModelIds.includes(savedModel) ? savedModel : DEFAULT_MODEL;
}

function toSdkMessages(
  systemPrompt: string,
  history: ChatHistoryItem[],
  userMessage?: string
): ChatMessages[] {
  const messages: ChatMessages[] = [{ role: "system", content: systemPrompt }];

  for (const item of history) {
    messages.push({ role: item.role, content: item.content } as ChatMessages);
  }

  if (userMessage) {
    messages.push({ role: "user", content: userMessage } as ChatMessages);
  }

  return messages;
}

/** Перетворює будь-яку помилку SDK/мережі на зрозуміле українське повідомлення. */
function toFriendlyError(error: unknown): Error {
  const err = error as { status?: number; statusCode?: number; message?: string } | null;
  const status = err?.status ?? err?.statusCode;

  if (status === 401) {
    return new Error("Невірний API-ключ OpenRouter. Перевірте його у вкладці Налаштування.");
  }
  if (status === 402) {
    return new Error("Недостатньо кредитів на балансі OpenRouter. Оберіть безкоштовну модель.");
  }
  if (status === 429) {
    return new Error(
      "Перевищено ліміт запитів до моделі. Спробуйте через хвилину або оберіть іншу модель."
    );
  }
  if (status && status >= 500) {
    return new Error("Сервіс OpenRouter тимчасово недоступний. Спробуйте ще раз трохи пізніше.");
  }

  const rawMessage = (err?.message || "").trim();
  if (/network|fetch|timeout|abort/i.test(rawMessage)) {
    return new Error("Немає з'єднання з інтернетом або сервер не відповідає. Перевірте мережу.");
  }

  return new Error(rawMessage || "Помилка зв'язку з AI-сервісом.");
}

function extractMessageText(content: unknown): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (part && typeof part === "object" && "text" in part) {
          const text = (part as { text?: unknown }).text;
          return typeof text === "string" ? text : "";
        }
        return "";
      })
      .join("");
  }
  return "";
}

/** Виконує один chat-запит до OpenRouter і повертає «сирий» текст відповіді моделі. */
async function requestChatCompletion(options: {
  systemPrompt: string;
  history: ChatHistoryItem[];
  userMessage?: string;
  temperature?: number;
  maxTokens?: number;
}): Promise<string> {
  const apiKey = await getApiKey();
  if (!apiKey) {
    throw new Error("API-ключ OpenRouter відсутній. Вкажіть ключ у вкладці Налаштування.");
  }

  const model = await getActiveModel();
  const client = createClient(apiKey);

  try {
    const response = await client.chat.send({
      chatRequest: {
        model,
        messages: toSdkMessages(options.systemPrompt, options.history, options.userMessage),
        temperature: options.temperature ?? 0.7,
        maxTokens: options.maxTokens ?? 1000,
        stream: false,
        // Вимикає генерацію внутрішніх роздумів моделі
        reasoning: { effort: "none" },
      },
    });

    const choices = response && "choices" in response ? response.choices : undefined;
    if (!choices || choices.length === 0) {
      throw new Error("Модель повернула порожню відповідь.");
    }

    return extractMessageText(choices[0].message?.content);
  } catch (error: unknown) {
    throw toFriendlyError(error);
  }
}

// ==========================================
// Рольовий діалог
// ==========================================

export async function sendRoleplayMessage({
  systemPrompt,
  history,
  userMessage,
}: SendRoleplayOptions): Promise<ParsedRoleplayResponse> {
  const rawContent = await requestChatCompletion({
    systemPrompt,
    history,
    userMessage,
    temperature: 0.7,
    maxTokens: 1000,
  });

  return cleanAndParseRoleplayResponse(rawContent);
}

/**
 * Очищає відповідь AI від тегів роздумів (<think>, <thought>, Thinking Process: ...)
 * та надійно витягує репліку й аналіз помилок
 */
export function cleanAndParseRoleplayResponse(rawContent: string): ParsedRoleplayResponse {
  const text = stripThinking(rawContent);

  // 1. Спроба прямого парсингу JSON
  const parsed = tryParseJsonObject(text);
  if (parsed && typeof parsed.reply === "string" && parsed.reply.trim().length > 0) {
    return {
      reply: sanitizeReply(parsed.reply),
      feedback: {
        hasCorrection: Boolean(parsed.hasCorrection),
        correction: typeof parsed.correction === "string" ? parsed.correction.trim() : "",
        betterPhrasing: typeof parsed.betterPhrasing === "string" ? parsed.betterPhrasing.trim() : "",
      },
    };
  }

  // 2. Резервний витяг полів через регулярні вирази
  const reply = extractField(text, "reply");
  const correction = extractField(text, "correction") || "";
  const betterPhrasing = extractField(text, "betterPhrasing") || "";
  const hasCorrectionMatch = text.match(/"hasCorrection"\s*:\s*(true|false)/i);
  const hasCorrection = hasCorrectionMatch
    ? hasCorrectionMatch[1].toLowerCase() === "true"
    : Boolean(correction.trim());

  if (reply && reply.trim().length > 0) {
    return {
      reply: sanitizeReply(reply),
      feedback: {
        hasCorrection,
        correction: correction.trim(),
        betterPhrasing: betterPhrasing.trim(),
      },
    };
  }

  // 3. Резервний варіант: чистий текст
  const plainReply = text
    .replace(/\{[\s\S]*?"reply"\s*:\s*"?/i, "")
    .replace(/"?\s*,?\s*"hasCorrection"[\s\S]*/i, "")
    .replace(/[{}\"]/g, "")
    .trim();

  return {
    reply: sanitizeReply(plainReply) || "I understand. Let's continue our conversation!",
    feedback: {
      hasCorrection: false,
      correction: "",
      betterPhrasing: "",
    },
  };
}

// ==========================================
// Підсумок сесії (сертифікат)
// ==========================================

export async function generateSessionSummary(options: {
  systemPrompt: string;
  history: ChatHistoryItem[];
  userMessage: string;
}): Promise<SessionSummary> {
  const rawContent = await requestChatCompletion({
    systemPrompt: options.systemPrompt,
    history: options.history,
    userMessage: options.userMessage,
    temperature: 0.4,
    maxTokens: 1200,
  });

  return parseSessionSummary(rawContent);
}

export function parseSessionSummary(rawContent: string): SessionSummary {
  const text = stripThinking(rawContent);
  const parsed = tryParseJsonObject(text);

  const fallback: SessionSummary = {
    fluencyScore: 5,
    strengths: ["Ви підтримали діалог англійською мовою — це головне!"],
    commonMistakes: ["Недостатньо даних для детального аналізу цієї сесії."],
    recommendedPhrases: [],
    encouragingNote: "Продовжуйте практикуватися щодня — і мовний бар'єр зникне!",
  };

  if (!parsed) {
    return fallback;
  }

  const strengths = toStringArray(parsed.strengths);
  const commonMistakes = toStringArray(parsed.commonMistakes);
  const recommendedPhrases = toRecommendedPhrases(parsed.recommendedPhrases);

  return {
    fluencyScore: clampFluencyScore(parsed.fluencyScore),
    strengths: strengths.length > 0 ? strengths : fallback.strengths,
    commonMistakes: commonMistakes.length > 0 ? commonMistakes : fallback.commonMistakes,
    recommendedPhrases,
    encouragingNote:
      typeof parsed.encouragingNote === "string" && parsed.encouragingNote.trim().length > 0
        ? parsed.encouragingNote.trim()
        : fallback.encouragingNote,
  };
}

function toStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => (typeof item === "string" ? item.trim() : ""))
    .filter((item) => item.length > 0);
}

function toRecommendedPhrases(value: unknown): RecommendedPhrase[] {
  if (!Array.isArray(value)) return [];

  const result: RecommendedPhrase[] = [];
  for (const item of value) {
    if (typeof item === "string" && item.trim().length > 0) {
      result.push({ phrase: item.trim(), translation: "" });
    } else if (item && typeof item === "object") {
      const record = item as { phrase?: unknown; translation?: unknown; translation_uk?: unknown };
      const phrase = typeof record.phrase === "string" ? record.phrase.trim() : "";
      const translation =
        typeof record.translation === "string"
          ? record.translation.trim()
          : typeof record.translation_uk === "string"
          ? record.translation_uk.trim()
          : "";
      if (phrase.length > 0) {
        result.push({ phrase, translation });
      }
    }
  }

  return result.slice(0, 3);
}

function clampFluencyScore(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return 5;
  return Math.min(10, Math.max(1, Math.round(num)));
}

// ==========================================
// Голосова відповідь (Speech-to-Text через Whisper AI)
// ==========================================

export async function transcribeAudio(audioUri: string): Promise<string> {
  const apiKey = await getApiKey();
  if (!apiKey) throw new Error("API-ключ OpenRouter відсутній.");

  const base64Audio = await FileSystem.readAsStringAsync(audioUri, {
    encoding: FileSystem.EncodingType.Base64,
  });

  const format = audioUri.endsWith(".wav") ? "wav" : "m4a";

  const response = await fetch("https://openrouter.ai/api/v1/audio/transcriptions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "HTTP-Referer": OPENROUTER_HTTP_REFERER,
      "X-Title": OPENROUTER_APP_TITLE,
    },
    body: JSON.stringify({
      model: TRANSCRIPTION_MODEL,
      input_audio: {
        data: base64Audio,
        format,
      },
      language: "en",
    }),
  });

  if (!response.ok) {
    throw new Error("Помилка розпізнавання голосу через Whisper AI.");
  }

  const data = (await response.json()) as { text?: string };
  return (data.text || "").trim();
}

// ==========================================
// Утиліти парсингу
// ==========================================

/** Прибирає теги роздумів та markdown-обгортки, повертає «чистий» текст. */
function stripThinking(rawContent: string): string {
  let text = (rawContent || "").trim();

  text = text.replace(
    /<(?:think|thought|reasoning|reflection|thought-process)>[\s\S]*?<\/(?:think|thought|reasoning|reflection|thought-process)>/gi,
    ""
  );
  text = text.replace(/<(?:think|thought|reasoning|reflection|thought-process)>[\s\S]*$/gi, "");
  text = text.replace(
    /(?:^|\n)(?:\*{0,2}Thinking Process:?\*{0,2}|\*{0,2}Thought:?\*{0,2}|\*{0,2}Reasoning:?\*{0,2})[\s\S]*?(?=\n\{|\n\n\{|\n```|$)/gi,
    ""
  );
  text = text.trim();

  if (text.includes("```")) {
    const mdMatch = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
    if (mdMatch && mdMatch[1]) text = mdMatch[1].trim();
  }

  return text;
}

function tryParseJsonObject(text: string): Record<string, unknown> | null {
  const firstBrace = text.indexOf("{");
  const lastBrace = text.lastIndexOf("}");
  const jsonCandidate =
    firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace
      ? text.substring(firstBrace, lastBrace + 1)
      : text;

  try {
    const parsed: unknown = JSON.parse(jsonCandidate);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {}

  return null;
}

function extractField(src: string, key: string): string | null {
  const r = new RegExp('"' + key + '"\\s*:\\s*"((?:\\\\.|[^"\\\\])*)"', "i");
  const m = src.match(r);
  if (m && m[1] !== undefined) {
    try {
      const decoded: unknown = JSON.parse('"' + m[1] + '"');
      return typeof decoded === "string" ? decoded : m[1];
    } catch {
      return m[1].replace(/\\"/g, '"').replace(/\\n/g, "\n");
    }
  }
  return null;
}

function sanitizeReply(text: string): string {
  return String(text || "")
    .replace(
      /<(?:think|thought|reasoning|reflection|thought-process)>[\s\S]*?<\/(?:think|thought|reasoning|reflection|thought-process)>/gi,
      ""
    )
    .replace(/<(?:think|thought|reasoning|reflection|thought-process)>[\s\S]*$/gi, "")
    .replace(
      /(?:^|\n)(?:\*{0,2}Thinking Process:?\*{0,2}|\*{0,2}Thought:?\*{0,2}|\*{0,2}Reasoning:?\*{0,2})[\s\S]*?(?=\n|$)/gi,
      ""
    )
    .trim();
}

