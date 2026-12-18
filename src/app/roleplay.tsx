import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Alert,
  Modal,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import * as Speech from "expo-speech";
import {
  useAudioRecorder,
  RecordingPresets,
  requestRecordingPermissionsAsync,
} from "expo-audio";
import { getScenarioById } from "@/constants/scenarios";
import {
  buildRoleplaySystemPrompt,
  buildRoleplayKickoffMessage,
  buildSummarySystemPrompt,
  buildSummaryUserMessage,
} from "@/services/prompts";
import {
  sendRoleplayMessage,
  generateSessionSummary,
  transcribeAudio,
} from "@/services/openrouter";
import { saveVocabularyItem } from "@/services/storage";
import { RoleplayMessageBubble } from "@/components/RoleplayMessageBubble";
import { SessionSummaryCard } from "@/components/SessionSummaryCard";
import {
  LanguageLevel,
  RecommendedPhrase,
  RoleplayMessage,
  SessionSummary,
} from "@/types";

export default function RoleplayScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ scenarioId?: string; level?: string }>();

  const scenario = getScenarioById(params.scenarioId);
  const level: LanguageLevel =
    params.level === "A2" || params.level === "B1" || params.level === "B2" ? params.level : "B1";

  const [messages, setMessages] = useState<RoleplayMessage[]>([]);
  const [inputText, setInputText] = useState("");
  const [loading, setLoading] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);

  // Новий офіційний Audio Recorder з expo-audio
  const audioRecorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);

  // Підсумок сесії (сертифікат)
  const [summary, setSummary] = useState<SessionSummary | null>(null);
  const [isSummaryVisible, setIsSummaryVisible] = useState(false);
  const [isSummaryLoading, setIsSummaryLoading] = useState(false);

  const flatListRef = useRef<FlatList<RoleplayMessage>>(null);

  // ==========================================
  // Озвучення реплік (expo-speech)
  // ==========================================

  const handleSpeak = useCallback((text: string, messageId?: string) => {
    Speech.stop();
    setSpeakingId(messageId ?? null);
    Speech.speak(text, {
      language: "en-US",
      rate: 0.9,
      onDone: () => setSpeakingId(null),
      onStopped: () => setSpeakingId(null),
      onError: () => setSpeakingId(null),
    });
  }, []);

  // ==========================================
  // Старт рольової гри
  // ==========================================

  const startRoleplay = useCallback(async () => {
    setLoading(true);
    setMessages([]);

    try {
      const systemPrompt = buildRoleplaySystemPrompt(scenario, level);

      // Перша репліка AI — вітання в образі (kickoff-інструкція не показується студенту)
      const result = await sendRoleplayMessage({
        systemPrompt,
        history: [],
        userMessage: buildRoleplayKickoffMessage(scenario, level),
      });

      const greetingId = Date.now().toString();

      setMessages([
        {
          id: greetingId,
          role: "assistant",
          content: result.reply,
          timestamp: Date.now(),
        },
      ]);

      // Озвучуємо першу репліку AI
      handleSpeak(result.reply, greetingId);
    } catch (err) {
      Alert.alert("Помилка", (err as Error).message, [
        { text: "Назад", onPress: () => router.back() },
      ]);
    } finally {
      setLoading(false);
    }
  }, [scenario, level, router, handleSpeak]);

  useEffect(() => {
    startRoleplay();

    return () => {
      Speech.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ==========================================
  // Надсилання репліки студента
  // ==========================================

  const handleSend = async () => {
    if (!inputText.trim() || loading || isTranscribing) return;

    const userText = inputText.trim();
    setInputText("");

    const userMsgId = `${Date.now()}-user`;
    const newUserMsg: RoleplayMessage = {
      id: userMsgId,
      role: "user",
      content: userText,
      timestamp: Date.now(),
    };

    setMessages((prev) => [...prev, newUserMsg]);
    setLoading(true);

    const systemPrompt = buildRoleplaySystemPrompt(scenario, level);
    const history = messages.map((m) => ({ role: m.role, content: m.content }));

    try {
      const result = await sendRoleplayMessage({
        systemPrompt,
        history,
        userMessage: userText,
      });

      // Оновлюємо репліку користувача зворотним зв'язком
      setMessages((prev) =>
        prev.map((msg) => (msg.id === userMsgId ? { ...msg, feedback: result.feedback } : msg))
      );

      // Додаємо нову відповідь AI
      const assistantId = `${Date.now()}-ai`;
      const assistantMsg: RoleplayMessage = {
        id: assistantId,
        role: "assistant",
        content: result.reply,
        timestamp: Date.now(),
      };

      setMessages((prev) => [...prev, assistantMsg]);

      // Озвучуємо відповідь співрозмовника
      handleSpeak(result.reply, assistantId);
    } catch (err) {
      Alert.alert("Помилка зв'язку", (err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  // ==========================================
  // Словничок
  // ==========================================

  const handleSavePhrase = async (phrase: string, original?: string, tip?: string) => {
    await saveVocabularyItem({ original: original || "", better: phrase, tip });
    Alert.alert("Збережено", `Фразу "${phrase}" додано у ваш словничок!`);
  };

  const handleSaveRecommendedPhrase = async (item: RecommendedPhrase) => {
    await saveVocabularyItem({ original: "", better: item.phrase, tip: item.translation });
    Alert.alert("Збережено", `Вираз "${item.phrase}" додано у ваш словничок!`);
  };

  // ==========================================
  // Завершення сесії та підсумковий сертифікат
  // ==========================================

  const handleEndRoleplay = async () => {
    if (isSummaryLoading) return;

    Speech.stop();
    setIsSummaryVisible(true);
    setIsSummaryLoading(true);
    setSummary(null);

    try {
      const systemPrompt = buildSummarySystemPrompt(scenario, level);
      const history = messages.map((m) => ({ role: m.role, content: m.content }));

      const result = await generateSessionSummary({
        systemPrompt,
        history,
        userMessage: buildSummaryUserMessage(history, scenario),
      });

      setSummary(result);
    } catch (err) {
      setIsSummaryVisible(false);
      Alert.alert("Не вдалося сформувати підсумок", (err as Error).message);
    } finally {
      setIsSummaryLoading(false);
    }
  };

  const handleCloseSummary = () => {
    setIsSummaryVisible(false);
  };

  const handleRestartSession = () => {
    setIsSummaryVisible(false);
    setSummary(null);
    startRoleplay();
  };

  // ==========================================
  // Голосове введення з expo-audio + Whisper AI
  // ==========================================

  const startVoiceRecording = async () => {
    try {
      Speech.stop(); // Зупиняємо відтворення AI, якщо триває
      setSpeakingId(null);

      const perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(
          "Дозвіл на мікрофон",
          "Для голосової відповіді надайте застосунку дозвіл на використання мікрофона."
        );
        return;
      }

      await audioRecorder.prepareToRecordAsync();
      audioRecorder.record();
      setIsRecording(true);
    } catch (err) {
      Alert.alert(
        "Помилка мікрофона",
        (err as Error).message || "Не вдалося розпочати запис аудіо."
      );
    }
  };

  const stopVoiceRecording = async () => {
    try {
      setIsRecording(false);
      setIsTranscribing(true);

      await audioRecorder.stop();
      const uri = audioRecorder.uri;

      if (uri) {
        const text = await transcribeAudio(uri);
        if (text && text.trim().length > 0) {
          setInputText((prev) => (prev.trim() ? `${prev.trim()} ${text.trim()}` : text.trim()));
        } else {
          Alert.alert(
            "Голос не розпізнано",
            "Спробуйте сказати фразу чіткіше або ближче до мікрофона англійською мовою."
          );
        }
      }
    } catch (err) {
      Alert.alert("Помилка розпізнавання Whisper", (err as Error).message);
    } finally {
      setIsTranscribing(false);
    }
  };

  const cancelVoiceRecording = async () => {
    try {
      await audioRecorder.stop();
    } catch {}
    setIsRecording(false);
  };

  return (
    <SafeAreaView className="flex-1 bg-background-dark">
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        className="flex-1"
      >
        {/* Хедер */}
        <View className="flex-row items-center justify-between px-5 py-3.5 border-b border-slate-800 bg-background-card">
          <TouchableOpacity onPress={() => router.back()} className="py-1 pr-3">
            <Text className="text-primary-light font-bold text-sm">✕ Вийти</Text>
          </TouchableOpacity>
          <View className="items-center flex-1">
            <Text className="text-sm font-bold text-white" numberOfLines={1}>
              {scenario.title}
            </Text>
            <Text className="text-[10px] text-teal-400 font-medium" numberOfLines={1}>
              {scenario.partnerRole} • Рівень {level}
            </Text>
          </View>
          <TouchableOpacity
            onPress={handleEndRoleplay}
            disabled={loading || isSummaryLoading || messages.length === 0}
            activeOpacity={0.8}
            className={`py-1 pl-3 ${messages.length === 0 ? "opacity-40" : ""}`}
          >
            <Text className="text-accent-emerald font-bold text-xs">🏁 Підсумок</Text>
          </TouchableOpacity>
        </View>

        {/* Чат */}
        <FlatList
          ref={flatListRef}
          data={messages}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ padding: 16, paddingBottom: 24 }}
          onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: true })}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            loading ? (
              <View className="items-center justify-center py-16">
                <ActivityIndicator size="large" color="#818CF8" />
                <Text className="text-xs text-slate-400 mt-3">
                  {scenario.partnerRole} готує першу репліку...
                </Text>
              </View>
            ) : null
          }
          renderItem={({ item }) => (
            <RoleplayMessageBubble
              message={item}
              partnerRole={scenario.partnerRole}
              isSpeaking={speakingId === item.id}
              onSpeak={(text) => handleSpeak(text, item.id)}
              onSavePhrase={(phrase) => handleSavePhrase(phrase, item.content)}
            />
          )}
        />

        {/* Індикатор друку або розпізнавання */}
        {loading && messages.length > 0 && (
          <View className="flex-row items-center gap-2 px-5 py-2">
            <ActivityIndicator size="small" color="#818CF8" />
            <Text className="text-xs text-slate-400">{scenario.partnerRole} відповідає...</Text>
          </View>
        )}

        {isTranscribing && (
          <View className="flex-row items-center gap-2 px-5 py-2 bg-slate-900/90 border-t border-slate-800">
            <ActivityIndicator size="small" color="#14B8A6" />
            <Text className="text-xs text-teal-300 font-medium">
              Whisper AI розпізнає вашу вимову... 🎙️
            </Text>
          </View>
        )}

        {/* Панель введення (Текстова або Голосова) */}
        {isRecording ? (
          <View className="flex-row items-center justify-between p-3 border-t border-rose-500/40 bg-slate-900">
            <View className="flex-row items-center gap-2 flex-1 pl-2">
              <View className="h-3 w-3 rounded-full bg-rose-500" />
              <Text className="text-xs font-semibold text-rose-300">
                Запис... Говоріть англійською
              </Text>
            </View>
            <View className="flex-row items-center gap-2">
              <TouchableOpacity
                onPress={cancelVoiceRecording}
                activeOpacity={0.8}
                className="px-3 py-2 rounded-xl bg-slate-800 border border-slate-700"
              >
                <Text className="text-xs text-slate-300 font-semibold">✕</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={stopVoiceRecording}
                activeOpacity={0.8}
                className="px-4 py-2.5 rounded-xl bg-accent-emerald flex-row items-center gap-1.5"
              >
                <Text className="text-xs font-bold text-slate-900">✓ Готово</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <View className="flex-row items-center gap-2 p-3 border-t border-slate-800 bg-background-card">
            {/* Кнопка мікрофона для голосової відповіді */}
            <TouchableOpacity
              onPress={startVoiceRecording}
              disabled={loading || isTranscribing}
              activeOpacity={0.8}
              className={`h-11 w-11 rounded-xl items-center justify-center border ${
                loading || isTranscribing
                  ? "bg-slate-800/40 border-slate-800 opacity-40"
                  : "bg-slate-900 border-teal-500/40 active:border-teal-400"
              }`}
            >
              <Text className="text-lg">🎙️</Text>
            </TouchableOpacity>

            <TextInput
              value={inputText}
              onChangeText={setInputText}
              placeholder="Напишіть або натисніть 🎙️ для голосу..."
              placeholderTextColor="#64748B"
              multiline
              autoCapitalize="sentences"
              className="flex-1 rounded-xl bg-slate-900 px-4 py-3 text-white text-xs max-h-24 border border-slate-700"
            />

            <TouchableOpacity
              onPress={handleSend}
              disabled={!inputText.trim() || loading || isTranscribing}
              activeOpacity={0.8}
              className={`h-11 w-11 rounded-xl items-center justify-center ${
                !inputText.trim() || loading || isTranscribing
                  ? "bg-slate-800 opacity-50"
                  : "bg-primary active:bg-primary-dark"
              }`}
            >
              <Text className="text-white font-bold text-sm">➤</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Підсумковий сертифікат сесії */}
        <Modal
          visible={isSummaryVisible}
          animationType="slide"
          presentationStyle="fullScreen"
          onRequestClose={handleCloseSummary}
        >
          <SafeAreaView className="flex-1 bg-background-dark">
            {isSummaryLoading || !summary ? (
              <View className="flex-1 items-center justify-center px-8">
                <ActivityIndicator size="large" color="#818CF8" />
                <Text className="text-sm font-semibold text-white mt-4 text-center">
                  AI-коуч аналізує вашу сесію...
                </Text>
                <Text className="text-xs text-slate-400 mt-1 text-center">
                  Рахуємо Fluency Score, помилки та підбираємо корисні вирази 🧠
                </Text>
                <TouchableOpacity
                  onPress={handleCloseSummary}
                  activeOpacity={0.8}
                  className="mt-6 px-4 py-2 rounded-xl bg-slate-900 border border-slate-700"
                >
                  <Text className="text-xs text-slate-300 font-semibold">Скасувати</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <SessionSummaryCard
                summary={summary}
                scenarioTitle={scenario.title}
                onSpeak={(text) => handleSpeak(text)}
                onSavePhrase={handleSaveRecommendedPhrase}
                onClose={handleCloseSummary}
                onRestart={handleRestartSession}
              />
            )}
          </SafeAreaView>
        </Modal>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
