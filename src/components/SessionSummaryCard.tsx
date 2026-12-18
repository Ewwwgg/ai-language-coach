import React from "react";
import { View, Text, TouchableOpacity, ScrollView } from "react-native";
import { RecommendedPhrase, SessionSummary } from "@/types";

interface SessionSummaryCardProps {
  summary: SessionSummary;
  scenarioTitle: string;
  onSpeak?: (text: string) => void;
  onSavePhrase?: (phrase: RecommendedPhrase) => void;
  onClose: () => void;
  onRestart?: () => void;
}

/**
 * Підсумковий «сертифікат» сесії: оцінка розмовної мови, найчастіші помилки
 * та 3 нових корисних вирази для вивчення.
 */
export const SessionSummaryCard: React.FC<SessionSummaryCardProps> = ({
  summary,
  scenarioTitle,
  onSpeak,
  onSavePhrase,
  onClose,
  onRestart,
}) => {
  const scoreColor =
    summary.fluencyScore >= 8
      ? "text-accent-emerald"
      : summary.fluencyScore >= 5
      ? "text-accent-amber"
      : "text-accent-rose";

  return (
    <View className="flex-1 bg-background-dark px-5 pt-6 pb-4">
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 24 }}>
        <View className="items-center mb-5">
          <Text className="text-3xl mb-1">🏆</Text>
          <Text className="text-lg font-bold text-white text-center">Підсумок рольової гри</Text>
          <Text className="text-xs text-slate-400 text-center mt-0.5">{scenarioTitle}</Text>
        </View>

        {/* Оцінка розмовної мови (Fluency Score) */}
        <View className="rounded-2xl bg-background-card border border-slate-700 p-5 items-center mb-4">
          <Text className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-1">
            Fluency Score
          </Text>
          <Text className={`text-4xl font-extrabold ${scoreColor}`}>
            {summary.fluencyScore}
            <Text className="text-base text-slate-400 font-semibold"> / 10</Text>
          </Text>
          <Text className="text-xs text-slate-300 text-center mt-2 leading-relaxed">
            {summary.encouragingNote}
          </Text>
        </View>

        {/* Що вийшло добре */}
        {summary.strengths.length > 0 ? (
          <View className="rounded-2xl bg-emerald-500/10 border border-emerald-500/30 p-4 mb-4">
            <Text className="text-xs font-bold text-accent-emerald mb-2">✅ Що вийшло добре:</Text>
            {summary.strengths.map((item, idx) => (
              <Text key={`strength-${idx}`} className="text-xs text-slate-200 leading-relaxed mb-1">
                • {item}
              </Text>
            ))}
          </View>
        ) : null}

        {/* Найчастіші помилки сесії */}
        {summary.commonMistakes.length > 0 ? (
          <View className="rounded-2xl bg-amber-500/10 border border-amber-500/30 p-4 mb-4">
            <Text className="text-xs font-bold text-accent-amber mb-2">
              🔍 Найчастіші помилки сесії:
            </Text>
            {summary.commonMistakes.map((item, idx) => (
              <Text key={`mistake-${idx}`} className="text-xs text-slate-200 leading-relaxed mb-1">
                • {item}
              </Text>
            ))}
          </View>
        ) : null}

        {/* 3 нових корисних вирази */}
        {summary.recommendedPhrases.length > 0 ? (
          <View className="rounded-2xl bg-primary/10 border border-primary/30 p-4 mb-4">
            <Text className="text-xs font-bold text-primary-light mb-2">
              💡 Вирази для вивчення:
            </Text>
            {summary.recommendedPhrases.map((item, idx) => (
              <View
                key={`phrase-${idx}`}
                className="rounded-xl bg-slate-900/70 border border-slate-800 p-3 mb-2"
              >
                <View className="flex-row items-center justify-between">
                  <Text className="text-xs font-semibold text-accent-teal italic flex-1 pr-2">
                    &quot;{item.phrase}&quot;
                  </Text>
                  <View className="flex-row items-center gap-1.5">
                    {onSpeak ? (
                      <TouchableOpacity
                        onPress={() => onSpeak(item.phrase)}
                        activeOpacity={0.8}
                        className="h-7 w-7 rounded-lg bg-primary/20 items-center justify-center border border-primary/30"
                      >
                        <Text className="text-[11px]">🔊</Text>
                      </TouchableOpacity>
                    ) : null}
                    {onSavePhrase ? (
                      <TouchableOpacity
                        onPress={() => onSavePhrase(item)}
                        activeOpacity={0.8}
                        className="px-2 py-1 rounded-lg bg-primary/20 border border-primary/40"
                      >
                        <Text className="text-[10px] font-semibold text-primary-light">
                          + У словник
                        </Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                </View>
                {item.translation ? (
                  <Text className="text-[11px] text-slate-400 mt-1 leading-snug">
                    {item.translation}
                  </Text>
                ) : null}
              </View>
            ))}
          </View>
        ) : null}

        {/* Дії */}
        <TouchableOpacity
          onPress={onClose}
          activeOpacity={0.8}
          className="rounded-xl bg-primary py-3.5 items-center active:bg-primary-dark mb-3"
        >
          <Text className="font-bold text-white text-sm">Продовжити розмову</Text>
        </TouchableOpacity>

        {onRestart ? (
          <TouchableOpacity
            onPress={onRestart}
            activeOpacity={0.8}
            className="rounded-xl bg-slate-900 border border-slate-700 py-3 items-center"
          >
            <Text className="text-slate-300 text-xs font-semibold">🔄 Почати сесію заново</Text>
          </TouchableOpacity>
        ) : null}
      </ScrollView>
    </View>
  );
};
