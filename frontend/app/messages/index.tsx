import { useCallback, useEffect, useState } from "react";
import {
  View, Text, StyleSheet, TouchableOpacity, Image, FlatList, ActivityIndicator, RefreshControl,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { api, COLORS } from "@/src/lib/api";

export default function MessagesIndex() {
  const router = useRouter();
  const [convs, setConvs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const c = await api.conversations();
      setConvs(c);
    } finally { setLoading(false); setRefreshing(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  return (
    <View style={s.root} testID="messages-screen">
      <SafeAreaView edges={["top"]} style={s.header}>
        <View style={s.headerRow}>
          <TouchableOpacity testID="messages-back-btn" onPress={() => router.back()} style={s.backBtn}>
            <Ionicons name="chevron-back" size={26} color={COLORS.text} />
          </TouchableOpacity>
          <Text style={s.title}>Messages</Text>
          <View style={{ width: 40 }} />
        </View>
      </SafeAreaView>

      <FlatList
        data={convs}
        keyExtractor={(c) => c.id}
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 120 }}
        ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={COLORS.primary} />
        }
        ListEmptyComponent={
          loading ? <ActivityIndicator color={COLORS.primary} style={{ marginTop: 40 }} /> : (
            <View style={s.empty}>
              <Ionicons name="chatbubbles-outline" size={48} color={COLORS.textDim} />
              <Text style={s.emptyTitle}>No conversations yet</Text>
              <Text style={s.emptySub}>Tap "Message" on any athlete profile to start chatting.</Text>
            </View>
          )
        }
        renderItem={({ item }) => {
          const isTeam = item.kind === "team";
          const title = isTeam ? item.title : (item.other_user?.full_name || "Athlete");
          const avatar = isTeam ? item.cover : item.other_user?.avatar;
          return (
            <TouchableOpacity
              testID={`conv-${item.id}`}
              style={s.row}
              activeOpacity={0.85}
              onPress={() => router.push({ pathname: "/messages/[id]", params: { id: item.id, title, avatar: avatar || "", kind: item.kind } })}
            >
              <Image source={{ uri: avatar }} style={s.avatar} />
              <View style={{ flex: 1 }}>
                <View style={s.rowTop}>
                  <Text style={s.name} numberOfLines={1}>
                    {isTeam ? "🏟  " : ""}{title}
                  </Text>
                  {!!item.last_message_at && (
                    <Text style={s.time}>{formatTime(item.last_message_at)}</Text>
                  )}
                </View>
                <Text style={s.preview} numberOfLines={1}>
                  {item.last_message || (isTeam ? "Team chat — say hi!" : "Start the conversation")}
                </Text>
              </View>
            </TouchableOpacity>
          );
        }}
      />
    </View>
  );
}

function formatTime(iso: string): string {
  try {
    const d = new Date(iso);
    const diff = (Date.now() - d.getTime()) / 60000;
    if (diff < 1) return "now";
    if (diff < 60) return `${Math.floor(diff)}m`;
    if (diff < 1440) return `${Math.floor(diff / 60)}h`;
    return `${Math.floor(diff / 1440)}d`;
  } catch { return ""; }
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
  header: { backgroundColor: COLORS.bg, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  headerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 8, paddingVertical: 8 },
  backBtn: { width: 40, height: 40, justifyContent: "center", alignItems: "flex-start", paddingLeft: 8 },
  title: { color: COLORS.text, fontSize: 22, fontWeight: "900", letterSpacing: -0.3 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, padding: 12, backgroundColor: COLORS.bg2, borderRadius: 14, borderWidth: 1, borderColor: COLORS.border },
  avatar: { width: 52, height: 52, borderRadius: 26, backgroundColor: COLORS.surface },
  rowTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  name: { color: COLORS.text, fontWeight: "800", fontSize: 14, flex: 1, marginRight: 8 },
  time: { color: COLORS.textDim, fontSize: 11, fontWeight: "700" },
  preview: { color: COLORS.textDim, fontSize: 13, marginTop: 4 },
  empty: { alignItems: "center", marginTop: 60, padding: 24, gap: 8 },
  emptyTitle: { color: COLORS.text, fontSize: 16, fontWeight: "800" },
  emptySub: { color: COLORS.textDim, fontSize: 13, textAlign: "center" },
});
