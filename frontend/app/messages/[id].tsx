import { useCallback, useEffect, useRef, useState } from "react";
import {
  View, Text, StyleSheet, TouchableOpacity, FlatList, TextInput, KeyboardAvoidingView,
  Platform, Image, ActivityIndicator,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { api, COLORS } from "@/src/lib/api";
import { useAuth } from "@/src/lib/auth-context";

export default function MessageThread() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id: string; title?: string; avatar?: string; kind?: string }>();
  const convId = String(params.id);
  const { user } = useAuth();
  const [messages, setMessages] = useState<any[]>([]);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const listRef = useRef<FlatList<any>>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const load = useCallback(async () => {
    try {
      const m = await api.messages(convId);
      setMessages(m);
    } catch (e: any) {
      setError(e?.message || "Could not load messages");
    } finally { setLoading(false); }
  }, [convId]);

  useEffect(() => {
    load();
    pollRef.current = setInterval(load, 4000);
    return () => { if (pollRef.current) clearInterval(pollRef.current); };
  }, [load]);

  useEffect(() => {
    if (messages.length > 0) {
      setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 50);
    }
  }, [messages.length]);

  const send = async () => {
    const t = text.trim();
    if (!t) return;
    setText("");
    setSending(true);
    setError(null);
    try {
      const m = await api.sendMessage(convId, t);
      setMessages((prev) => [...prev, m]);
    } catch (e: any) {
      setError(e?.message || "Send failed");
      setText(t);
    } finally { setSending(false); }
  };

  const isMine = (m: any) => m.user_id === user?.id;

  return (
    <View style={s.root} testID="message-thread">
      <SafeAreaView edges={["top"]} style={s.header}>
        <TouchableOpacity testID="thread-back-btn" onPress={() => router.back()} style={s.backBtn}>
          <Ionicons name="chevron-back" size={26} color={COLORS.text} />
        </TouchableOpacity>
        {!!params.avatar && <Image source={{ uri: String(params.avatar) }} style={s.headerAvatar} />}
        <Text style={s.headerTitle} numberOfLines={1}>
          {params.kind === "team" ? "🏟  " : ""}{params.title || "Chat"}
        </Text>
        <View style={{ width: 40 }} />
      </SafeAreaView>

      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{ flex: 1 }}
        keyboardVerticalOffset={Platform.OS === "ios" ? 0 : 0}
      >
        {loading ? (
          <ActivityIndicator color={COLORS.primary} style={{ marginTop: 60 }} />
        ) : (
          <FlatList
            ref={listRef}
            data={messages}
            keyExtractor={(m) => m.id}
            contentContainerStyle={{ padding: 12, paddingBottom: 12 }}
            ListEmptyComponent={
              <Text style={s.emptyText}>No messages yet. Say something 👋</Text>
            }
            renderItem={({ item }) => {
              const mine = isMine(item);
              return (
                <View style={[s.msgRow, mine ? s.msgMine : s.msgTheirs]}>
                  {!mine && (
                    <Image source={{ uri: item.author?.avatar }} style={s.msgAvatar} />
                  )}
                  <View style={[s.bubble, mine ? s.bubbleMine : s.bubbleTheirs]}>
                    {!mine && params.kind === "team" && (
                      <Text style={s.bubbleAuthor}>{item.author?.full_name}</Text>
                    )}
                    <Text style={[s.bubbleText, mine && { color: "#0A0A0A" }]}>{item.text}</Text>
                  </View>
                </View>
              );
            }}
          />
        )}

        {error && <Text style={s.errorText}>{error}</Text>}

        <View style={[s.composer, { paddingBottom: insets.bottom + 8 }]}>
          <TextInput
            testID="thread-input"
            value={text}
            onChangeText={setText}
            placeholder="Type a message..."
            placeholderTextColor={COLORS.textDim}
            style={s.input}
            multiline
            maxLength={500}
          />
          <TouchableOpacity
            testID="thread-send-btn"
            onPress={send}
            disabled={!text.trim() || sending}
            style={[s.sendBtn, (!text.trim() || sending) && { opacity: 0.5 }]}
          >
            <Ionicons name="send" size={18} color="#0A0A0A" />
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
  header: { backgroundColor: COLORS.bg, borderBottomWidth: 1, borderBottomColor: COLORS.border, flexDirection: "row", alignItems: "center", paddingVertical: 8, paddingHorizontal: 8, gap: 10 },
  backBtn: { width: 40, height: 40, justifyContent: "center", alignItems: "flex-start", paddingLeft: 8 },
  headerAvatar: { width: 36, height: 36, borderRadius: 18 },
  headerTitle: { color: COLORS.text, fontSize: 16, fontWeight: "800", flex: 1 },
  msgRow: { flexDirection: "row", marginVertical: 4, alignItems: "flex-end", gap: 6, maxWidth: "85%" },
  msgMine: { alignSelf: "flex-end" },
  msgTheirs: { alignSelf: "flex-start" },
  msgAvatar: { width: 28, height: 28, borderRadius: 14 },
  bubble: { borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8 },
  bubbleMine: { backgroundColor: COLORS.primary, borderTopRightRadius: 4 },
  bubbleTheirs: { backgroundColor: COLORS.surface, borderTopLeftRadius: 4, borderWidth: 1, borderColor: COLORS.border },
  bubbleAuthor: { color: COLORS.primary, fontSize: 11, fontWeight: "800", marginBottom: 2 },
  bubbleText: { color: COLORS.text, fontSize: 14, lineHeight: 19 },
  emptyText: { color: COLORS.textDim, textAlign: "center", marginTop: 40, fontSize: 13 },
  errorText: { color: COLORS.accent, fontSize: 12, padding: 8, textAlign: "center" },
  composer: { flexDirection: "row", gap: 8, alignItems: "flex-end", paddingHorizontal: 12, paddingTop: 8, borderTopWidth: 1, borderTopColor: COLORS.border, backgroundColor: COLORS.bg },
  input: { flex: 1, backgroundColor: COLORS.surface, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10, color: COLORS.text, fontSize: 14, maxHeight: 100, borderWidth: 1, borderColor: COLORS.border },
  sendBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: COLORS.primary, alignItems: "center", justifyContent: "center" },
});
