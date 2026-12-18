import React from "react";
import { View, Text, TouchableOpacity } from "react-native";
import { RoleplayMessage } from "@/types";
import { FeedbackCard } from "./FeedbackCard";

interface RoleplayMessageBubbleProps {
  message: RoleplayMessage;
  partnerRole: string;
  onSpeak?: (text: string) => void;
  onSavePhrase?: (phrase: string) => void;
  isSpeaking?: boolean;
}

export const RoleplayMessageBubble: React.FC<RoleplayMessageBubbleProps> = ({
  message,
  partnerRole,
  onSpeak,
  onSavePhrase,
  isSpeaking = false,
}) => {
  const isUser = message.role === "user";

  return (
    <View className={`mb-4 max-w-[88%] ${isUser ? "self-end" : "self-start"}`}>
      <View
        className={`rounded-2xl p-4 ${
          isUser
            ? "bg-primary border border-primary-light/40"
            : "bg-background-card border border-slate-700"
        }`}
      >
        <View className="flex-row items-center justify-between mb-1">
          <Text className="text-[10px] font-semibold text-slate-300">
            {isUser ? "Ви (Student)" : partnerRole}
          </Text>
          {!isUser && onSpeak ? (
            <TouchableOpacity
              onPress={() => onSpeak(message.content)}
              activeOpacity={0.7}
              className="pl-2"
            >
              <Text className="text-xs">{isSpeaking ? "🔈" : "🔊"}</Text>
            </TouchableOpacity>
          ) : null}
        </View>
        <Text className="text-sm text-white leading-relaxed">{message.content}</Text>
      </View>

      {/* Картка зворотного зв'язку під повідомленням користувача */}
      {isUser && message.feedback ? (
        <FeedbackCard feedback={message.feedback} onSavePhrase={onSavePhrase} />
      ) : null}
    </View>
  );
};
