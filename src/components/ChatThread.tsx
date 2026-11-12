import React, { useState, useEffect, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Image,
  SafeAreaView,
  FlatList,
} from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { useTranslation } from "react-i18next";
import { supabase } from "../lib/supabase";
import type { Message, Profile } from "../types/database";
import { ChatBubble } from "./ChatBubble";
import { COLORS, SPACING, TYPE, RADII } from "../theme/theme";
import { formatTime } from "../utils/format";
import { ChevronLeft, Send } from "lucide-react-native";
import { Input, Button, ScreenContainer } from "../ui";

interface ChatThreadProps {
  leadId: string;
  currentUserId: string;
  onClose: () => void;
}

interface MessageWithProfile extends Message {
  sender?: Profile;
}

export default function ChatThread({
  leadId,
  currentUserId,
  onClose,
}: ChatThreadProps) {
  const { t } = useTranslation();
  const [messages, setMessages] = useState<MessageWithProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [inputText, setInputText] = useState("");
  const [sending, setSending] = useState(false);
  const [profiles, setProfiles] = useState<{
    renter?: Profile;
    landlord?: Profile;
  }>({});
  const flashListRef = useRef<any>(null);

  useEffect(() => {
    fetchChatDetails();
    subscribeToMessages();

    return () => {
      supabase.channel(`chat:${leadId}`).unsubscribe();
    };
  }, [leadId]);

  const fetchChatDetails = async () => {
    try {
      setLoading(true);

      // 1. Fetch Lead and Profiles
      const { data: leadData, error: leadError } = await supabase
        .from("leads")
        .select(
          `
          *,
          properties (landlord_id)
        `,
        )
        .eq("id", leadId)
        .single();

      if (leadError) throw leadError;
      if (!leadData?.properties) throw new Error("Lead property unavailable");
      const lead = leadData;

      const renterId = lead.renter_id;
      const landlordId = lead.properties.landlord_id;

      const { data: profileData, error: profileError } = await supabase
        .from("profiles")
        .select("id,full_name,bio,avatar_url")
        .in("id", [renterId, landlordId]);

      if (profileError) throw profileError;

      const renterProfile = profileData.find((p) => p.id === renterId);
      const landlordProfile = profileData.find((p) => p.id === landlordId);

      setProfiles({ renter: renterProfile, landlord: landlordProfile });

      // 2. Fetch Messages
      const { data: messageData, error: messageError } = await supabase
        .from("messages")
        .select("*")
        .eq("lead_id", leadId)
        .order("created_at", { ascending: true });

      if (messageError) throw messageError;

      setMessages(messageData || []);
    } catch (error) {
      console.error("Error fetching chat details:", error);
    } finally {
      setLoading(false);
    }
  };

  const subscribeToMessages = () => {
    const channel = supabase
      .channel(`chat:${leadId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: `lead_id=eq.${leadId}`,
        },
        (payload) => {
          const newMessage = payload.new as Message;
          setMessages((prev) => [...prev, newMessage]);
          // Scroll to bottom
          setTimeout(() => {
            flashListRef.current?.scrollToEnd({ animated: true });
          }, 100);
        },
      )
      .subscribe();
  };

  const sendMessage = async () => {
    if (!inputText.trim() || sending) return;

    try {
      setSending(true);
      const { error } = await supabase.from("messages").insert({
        lead_id: leadId,
        sender_id: currentUserId,
        content: inputText.trim(),
      });

      if (error) throw error;
      setInputText("");
    } catch (error) {
      console.error("Error sending message:", error);
    } finally {
      setSending(false);
    }
  };

  const renderMessage = ({ item }: { item: MessageWithProfile }) => {
    const isMe = item.sender_id === currentUserId;
    const timestamp = formatTime(item.created_at, {
      hour: "2-digit",
      minute: "2-digit",
    });

    return (
      <Animated.View
        entering={FadeIn.duration(200)}
        style={styles.messageWrapper}
      >
        <ChatBubble
          message={item.content}
          isSender={isMe}
          timestamp={timestamp}
        />
      </Animated.View>
    );
  };

  const otherParticipant =
    currentUserId === profiles.renter?.id ? profiles.landlord : profiles.renter;

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <ScreenContainer fill width="content">
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity
            onPress={onClose}
            style={styles.backButton}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <ChevronLeft size={26} color={COLORS.primary} strokeWidth={2} />
          </TouchableOpacity>

          <View style={styles.profileInfo}>
            {otherParticipant?.avatar_url ? (
              <Image
                source={{ uri: otherParticipant.avatar_url }}
                style={styles.avatar}
              />
            ) : (
              <View style={styles.avatarPlaceholder}>
                <Text style={styles.avatarInitial}>
                  {otherParticipant?.full_name?.[0] || "?"}
                </Text>
              </View>
            )}
            <View style={styles.profileText}>
              <Text style={styles.profileName} numberOfLines={1}>
                {otherParticipant?.full_name || t("chat.userFallback")}
              </Text>
              <Text style={styles.profileStatus}>{t("chat.online")}</Text>
            </View>
          </View>
        </View>

        {/* Message List */}
        <View style={{ flex: 1 }}>
          <FlatList
            ref={flashListRef}
            data={messages}
            renderItem={renderMessage}
            contentContainerStyle={styles.listContent}
            onContentSizeChange={() =>
              flashListRef.current?.scrollToEnd({ animated: false })
            }
            keyExtractor={(item) => item.id}
          />
        </View>

        {/* Input Area */}
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          keyboardVerticalOffset={Platform.OS === "ios" ? 90 : 0}
        >
          <View style={styles.inputContainer}>
            <Input
              containerStyle={styles.composerInput}
              style={styles.composerField}
              placeholder={t("chat.inputPlaceholder")}
              value={inputText}
              onChangeText={setInputText}
              multiline
            />
            <Button
              size="sm"
              fullWidth={false}
              label={t("chat.sendButton")}
              icon={<Send size={16} color={COLORS.white} strokeWidth={2} />}
              onPress={sendMessage}
              loading={sending}
              disabled={!inputText.trim()}
            />
          </View>
        </KeyboardAvoidingView>
      </ScreenContainer>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.surface,
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    zIndex: 100,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: COLORS.surface,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  backButton: {
    padding: 4,
    marginRight: 8,
  },
  profileInfo: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    marginRight: 12,
  },
  avatarPlaceholder: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.surfaceAlt,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  avatarInitial: {
    ...TYPE.h3,
    color: COLORS.inkMuted,
  },
  profileText: {
    flex: 1,
  },
  profileName: {
    ...TYPE.h3,
    color: COLORS.inkStrong,
  },
  profileStatus: {
    ...TYPE.caption,
    color: COLORS.success,
  },
  listContent: {
    padding: 16,
  },
  messageWrapper: {
    marginBottom: 8,
    width: "100%",
  },
  inputContainer: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: SPACING.sm,
    padding: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  composerInput: {
    flex: 1,
    marginBottom: 0,
  },
  composerField: {
    minHeight: 44,
    maxHeight: 100,
  },
  sendButton: {
    alignSelf: "flex-end",
  },
});
