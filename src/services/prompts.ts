import { LanguageLevel, RoleplayScenario } from "@/types";

/**
 * Системний промпт для рольового діалогу.
 * AI мусить повернути СУВОРО валідний JSON-об'єкт, який застосунок парсить
 * у картку зворотного зв'язку (Feedback Card).
 */
export function buildRoleplaySystemPrompt(scenario: RoleplayScenario, level: LanguageLevel): string {
  const levelTip = scenario.levelRecommendations[level];

  return `You are an expert English Language Coach roleplaying as "${scenario.partnerRole}" in the scenario: "${scenario.title}".
The user's English level is: ${level}.

SCENARIO CONTEXT:
${scenario.description}
Suggested progression for level ${level}: ${levelTip}

GOALS:
1. Stay in character! Respond naturally in English appropriate for level ${level}. Keep your conversational reply between 1 and 3 sentences.
2. Analyze the user's latest English message for grammar mistakes, incorrect prepositions, unnatural vocabulary, and typos.
3. If the user made ANY mistake, provide an explanation in Ukrainian.
4. Suggest a "betterPhrasing" in English (how a confident Native Speaker would say it).

OUTPUT FORMAT:
You MUST respond ONLY with a raw JSON object (without markdown code blocks, without \`\`\`json):
{
  "reply": "Your in-character dialogue response in English.",
  "hasCorrection": true,
  "correction": "Коротке та дружнє пояснення українською мовою, у чому помилка і як правильно.",
  "betterPhrasing": "A natural, native phrasing of what the user wanted to say in English."
}

If the user's message has NO errors:
{
  "reply": "Your in-character dialogue response in English.",
  "hasCorrection": false,
  "correction": "",
  "betterPhrasing": "Alternative natural way to say this in English."
}

CRITICAL FORMAT RULES:
- Output ONLY the raw JSON object starting with "{" and ending with "}".
- Do NOT output any chain-of-thought, internal reasoning, or thinking process.
- Do NOT output <think>, <thought>, or <reasoning> tags.
- Do NOT wrap in markdown code blocks.
- The "reply" field must contain ONLY your natural spoken dialogue (1-3 sentences) as ${scenario.partnerRole}. Never include your analysis in "reply".
- Speak in Ukrainian ONLY in the "correction" field.
- The "reply" and "betterPhrasing" must always be in natural English.
- Return valid JSON only!`;
}

/**
 * Службова репліка-«підштовхування», щоб AI-співрозмовник відкрив діалог першим.
 * Вона не показується користувачу і не зберігається в історії чату.
 */
export function buildRoleplayKickoffMessage(scenario: RoleplayScenario, level: LanguageLevel): string {
  return `(System directive, do not repeat it verbatim: the conversation is just starting. Open the roleplay in character as "${scenario.partnerRole}". ${scenario.initialPromptHint} Greet the user in English in 1-3 short sentences appropriate for level ${level}, then return ONLY the JSON object with "hasCorrection": false, "correction": "", and "betterPhrasing": "".)`;
}

/**
 * Системний промпт для підсумкового «сертифіката» після завершення сесії.
 */
export function buildSummarySystemPrompt(scenario: RoleplayScenario, level: LanguageLevel): string {
  return `You are an expert English Language Coach reviewing a finished roleplay session.
Scenario: "${scenario.title}" — ${scenario.description}
Dialogue partner role: ${scenario.partnerRole}
Student's English level: ${level}.

You will receive the full transcript of the session. Analyze ONLY the student's messages
(correctness, vocabulary, naturalness, fluency).

You MUST respond ONLY with a raw JSON object (without markdown code blocks) in this exact shape:

{
  "fluencyScore": 7,
  "strengths": ["Що студент зробив добре (українською, 1-3 пункти)"],
  "commonMistakes": ["Найчастіші помилки сесії з прикладами (українською, 1-4 пункти)"],
  "recommendedPhrases": [
    { "phrase": "Useful English phrase #1", "translation": "Переклад / коли доречно вживати (українською)" },
    { "phrase": "Useful English phrase #2", "translation": "Переклад / коли доречно вживати (українською)" },
    { "phrase": "Useful English phrase #3", "translation": "Переклад / коли доречно вживати (українською)" }
  ],
  "encouragingNote": "Коротке мотиваційне нагадування українською (1-2 речення)."
}

CRITICAL FORMAT RULES:
- "fluencyScore" must be an integer from 1 to 10.
- "recommendedPhrases" must contain exactly 3 items, phrases in natural English, translations in Ukrainian.
- All the other arrays/strings must be in Ukrainian.
- Output ONLY the raw JSON object, no chain-of-thought, no <think> tags, no markdown fences.`;
}

/**
 * Текст запиту для генерації підсумку сесії (Transcript).
 */
export function buildSummaryUserMessage(
  history: Array<{ role: "user" | "assistant"; content: string }>,
  scenario: RoleplayScenario
): string {
  const studentLines = history.filter((m) => m.role === "user");
  const transcript = history
    .map((m) => `${m.role === "user" ? "STUDENT" : scenario.partnerRole.toUpperCase()}: ${m.content}`)
    .join("\n");

  return `The student sent ${studentLines.length} message(s) during this session.

TRANSCRIPT:
${transcript || "(the student did not send any messages)"}

Analyze the session and return ONLY the JSON summary object.`;
}
