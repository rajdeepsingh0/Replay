import { useCallback, useEffect, useRef, useState } from "react";
import {
  View, Text, StyleSheet, TouchableOpacity, Image, ActivityIndicator, TextInput,
  KeyboardAvoidingView, Platform, FlatList,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useVideoPlayer, VideoView } from "expo-video";
import { LinearGradient } from "expo-linear-gradient";
import { api, COLORS } from "@/src/lib/api";
import { useAuth } from "@/src/lib/auth-context";

export default function LiveViewer() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const [st, setSt] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [chatText, setChatText] = useState("");
  const [chatMsgs, setChatMsgs] = useState<any[]>([]);
  const chatRef = useRef<FlatList<any>>(null);

  const player = useVideoPlayer(st?.hls_url || null, (p) => {
    p.loop = false;
    p.muted = false;
    p.play();
  });

  const load = useCallback(async () => {
    try {
      const r = await api.liveGet(String(id));
      setSt(r);
      await api.liveJoin(String(id)).catch(() => {});
    } finally { setLoading(false); }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  const sendChat = () => {
    const t = chatText.trim();
    if (!t) return;
    const msg = { id: Math.random().toString(), user: user?.username || "you", avatar: user?.avatar, text: t };
    setChatMsgs((prev) => [...prev, msg]);
    setChatText("");
    setTimeout(() => chatRef.current?.scrollToEnd({ animated: true }), 60);
  };

  if (loading || !st) {
    return <View style={[s.root, { justifyContent: "center", alignItems: "center" }]}><ActivityIndicator color={COLORS.primary} /></View>;
  }

  return (
    <View style={s.root} testID="live-viewer">
      {/* Video */}
      {st.hls_url ? (
        <VideoView
          player={player}
          style={StyleSheet.absoluteFillObject}
          contentFit="cover"
          nativeControls={false}
        />
      ) : (
        <Image source={{ uri: st.cover }} style={StyleSheet.absoluteFillObject} resizeMode="cover" />
      )}
      <LinearGradient
        colors={["rgba(0,0,0,0.7)", "transparent", "rgba(0,0,0,0.9)"]}
        locations={[0, 0.3, 1]}
        style={StyleSheet.absoluteFillObject}
      />

      {/* Top bar */}
      <SafeAreaView edges={["top"]} style={s.top}>
        <View style={s.topRow}>
          <TouchableOpacity testID="live-close-btn" onPress={() => router.back()} style={s.iconBtn}>
            <Ionicons name="close" size={22} color="#fff" />
          </TouchableOpacity>
          <View style={s.liveBadge}>
            <View style={s.liveDot} />
            <Text style={s.liveBadgeText}>LIVE</Text>
          </View>
          <View style={s.viewerPill}>
            <Ionicons name="eye" size={12} color="#fff" />
            <Text style={s.viewerText}>{fmt(st.viewer_count)}</Text>
          </View>
        </View>
        <View style={s.hostCard}>
          <Image source={{ uri: st.host?.avatar }} style={s.hostAvatar} />
          <View style={{ flex: 1 }}>
            <Text style={s.hostName} numberOfLines={1}>@{st.host?.username}</Text>
            <Text style={s.streamTitle} numberOfLines={1}>{st.title}</Text>
          </View>
          <TouchableOpacity testID="live-follow-btn" style={s.followBtn}>
            <Text style={s.followText}>Follow</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>

      {/* Chat + composer */}
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={s.chatWrap}
      >
        <FlatList
          ref={chatRef}
          data={chatMsgs}
          keyExtractor={(m) => m.id}
          style={{ maxHeight: 220 }}
          contentContainerStyle={{ padding: 12, gap: 8 }}
          renderItem={({ item }) => (
            <View style={s.chatMsg}>
              <Image source={{ uri: item.avatar }} style={s.chatAvatar} />
              <View style={{ flex: 1 }}>
                <Text style={s.chatUser}>@{item.user}</Text>
                <Text style={s.chatText}>{item.text}</Text>
              </View>
            </View>
          )}
          ListEmptyComponent={<Text style={s.chatEmpty}>Chat with viewers 👋</Text>}
        />
        <View style={[s.composer, { paddingBottom: insets.bottom + 8 }]}>
          <TextInput
            testID="live-chat-input"
            value={chatText}
            onChangeText={setChatText}
            placeholder="Say something..."
            placeholderTextColor="rgba(255,255,255,0.6)"
            style={s.chatInput}
            maxLength={140}
          />
          <TouchableOpacity testID="live-chat-send" onPress={sendChat} style={s.sendBtn}>
            <Ionicons name="send" size={16} color="#0A0A0A" />
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

function fmt(n: number): string {
  if (n >= 1000000) return (n / 1000000).toFixed(1) + "M";
  if (n >= 1000) return (n / 1000).toFixed(1) + "K";
  return String(n);
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#000" },
  top: { position: "absolute", top: 0, left: 0, right: 0, padding: 12, gap: 10 },
  topRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  iconBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: "rgba(0,0,0,0.5)", alignItems: "center", justifyContent: "center" },
  liveBadge: { flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: COLORS.accent, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "#fff" },
  liveBadgeText: { color: "#fff", fontWeight: "900", fontSize: 11, letterSpacing: 0.8 },
  viewerPill: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: "rgba(0,0,0,0.55)", paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999, marginLeft: "auto" },
  viewerText: { color: "#fff", fontWeight: "800", fontSize: 12 },
  hostCard: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: "rgba(0,0,0,0.45)", padding: 10, borderRadius: 14 },
  hostAvatar: { width: 40, height: 40, borderRadius: 20, borderWidth: 2, borderColor: COLORS.primary },
  hostName: { color: "#fff", fontWeight: "900", fontSize: 13 },
  streamTitle: { color: "rgba(255,255,255,0.75)", fontSize: 12, marginTop: 2 },
  followBtn: { backgroundColor: COLORS.primary, paddingHorizontal: 12, height: 30, borderRadius: 999, alignItems: "center", justifyContent: "center" },
  followText: { color: "#0A0A0A", fontWeight: "900", fontSize: 11, letterSpacing: 0.4 },
  chatWrap: { position: "absolute", bottom: 0, left: 0, right: 0 },
  chatMsg: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  chatAvatar: { width: 24, height: 24, borderRadius: 12 },
  chatUser: { color: COLORS.primary, fontSize: 11, fontWeight: "900" },
  chatText: { color: "#fff", fontSize: 12, lineHeight: 16, textShadowColor: "rgba(0,0,0,0.8)", textShadowRadius: 3 },
  chatEmpty: { color: "rgba(255,255,255,0.7)", fontSize: 12, textAlign: "center", padding: 24 },
  composer: { flexDirection: "row", gap: 8, alignItems: "center", paddingHorizontal: 12, paddingTop: 8 },
  chatInput: { flex: 1, backgroundColor: "rgba(0,0,0,0.55)", borderRadius: 999, paddingHorizontal: 14, paddingVertical: 10, color: "#fff", fontSize: 13, borderWidth: 1, borderColor: "rgba(255,255,255,0.2)" },
  sendBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: COLORS.primary, alignItems: "center", justifyContent: "center" },
});
