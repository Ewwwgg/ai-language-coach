import React from "react";
import { View, Text } from "react-native";

interface FeedbackBadgeProps {
  hasCorrection: boolean;
}

/**
 * Кольоровий статус граматики під реплікою студента:
 * 🟢 «Чудова граматика! 👍» — якщо помилок немає,
 * 🟡 «Граматична порада:» — якщо AI знайшов помилку.
 */
export const FeedbackBadge: React.FC<FeedbackBadgeProps> = ({ hasCorrection }) => {
  return (
    <View className="flex-row items-center gap-1.5">
      <Text className="text-xs">{hasCorrection ? "🟡" : "🟢"}</Text>
      <Text
        className={`text-[11px] font-bold ${
          hasCorrection ? "text-accent-amber" : "text-accent-emerald"
        }`}
      >
        {hasCorrection ? "Граматична порада:" : "Чудова граматика! 👍"}
      </Text>
    </View>
  );
};
