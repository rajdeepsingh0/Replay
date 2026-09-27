import { useCallback, useEffect, useState } from "react";
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Image, ImageBackground, ActivityIndicator, RefreshControl,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { api, COLORS } from "@/src/lib/api";

export default function LiveIndex() {
  const router = useRouter();
  const [streams, setStreams] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await api.liveList();
      setStreams(r);
    } finally { setLoading(false); setRefreshing(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const liveNow = streams.filter((s) => s.status === "live");
  const scheduled = streams.filter((s) => s.status === "scheduled");

  return (
    <View style={s.root} testID="live-screen">
      <SafeAreaView edges={["top"]} style={s.header}>
        <View style={s.headerRow}>
          <TouchableOpacity testID="live-back-btn" onPress={() => router.back()} style={s.backBtn}>
            <Ionicons name="chevron-back" size={26} color={COLORS.text} />
          </TouchableOpacity>
          <Text style={s.title}>Live</Text>
          <TouchableOpacity testID="live-golive-btn" onPress={() => router.push("/live/go-live")} style={s.goLiveBtn} activeOpacity={0.85}>
            <View style={s.livePulse} />
            <Text style={s.goLiveText}>GO LIVE</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>

      <ScrollView
        contentContainerStyle={{ paddingBottom: 80 }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={COLORS.primary} />
        }
      >
        {loading ? (
          <ActivityIndicator color={COLORS.primary} style={{ marginTop: 40 }} />
        ) : (
          <>
            <View style={s.section}>
              <View style={s.sectionHeader}>
                <View style={s.liveDot} />
                <Text style={s.sectionTitle}>Live Now</Text>
                <Text style={s.sectionMeta}>{liveNow.length}</Text>
              </View>
              {liveNow.length === 0 ? (
                <Text style={s.emptyText}>No live streams right now. Be the first — tap GO LIVE.</Text>
              ) : (
                <View style={{ paddingHorizontal: 16, gap: 12 }}>
                  {liveNow.map((st) => (
                    <TouchableOpacity
                      key={st.id}
                      testID={`live-${st.id}`}
                      style={s.card}
                      activeOpacity={0.85}
                      onPress={() => router.push({ pathname: "/live/[id]", params: { id: st.id } })}
                    >
                      <ImageBackground source={{ uri: st.cover }} style={s.cover} imageStyle={{ borderRadius: 16 }}>
                        <LinearGradient
                          colors={["rgba(0,0,0,0.2)", "rgba(0,0,0,0.9)"]}
                          style={[StyleSheet.absoluteFillObject, { borderRadius: 16 }]}
                        />
                        <View style={s.liveBadge}>
                          <View style={s.livePulseSm} />
                          <Text style={s.liveBadgeText}>LIVE</Text>
                        </View>
                        <View style={s.viewerPill}>
                          <Ionicons name="eye" size={11} color="#fff" />
                          <Text style={s.viewerText}>{fmt(st.viewer_count)}</Text>
                        </View>
                        <View style={s.cardBody}>
                          <Text style={s.cardTitle} numberOfLines={2}>{st.title}</Text>
                          <View style={s.hostRow}>
                            <Image source={{ uri: st.host?.avatar }} style={s.hostAvatar} />
                            <Text style={s.hostName} numberOfLines={1}>
                              @{st.host?.username}
                            </Text>
                            <View style={s.sportPill}>
                              <Text style={s.sportPillText}>{st.sport}</Text>
                            </View>
                          </View>
                        </View>
                      </ImageBackground>
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            </View>

            {scheduled.length > 0 && (
              <View style={s.section}>
                <View style={s.sectionHeader}>
                  <Ionicons name="calendar-outline" size={16} color={COLORS.text} />
                  <Text style={s.sectionTitle}>Upcoming</Text>
                  <Text style={s.sectionMeta}>{scheduled.length}</Text>
                </View>
                <View style={{ paddingHorizontal: 16, gap: 10 }}>
                  {scheduled.map((st) => (
                    <View key={st.id} style={s.scheduledRow} testID={`scheduled-${st.id}`}>
                      <Image source={{ uri: st.cover }} style={s.schedThumb} />
                      <View style={{ flex: 1 }}>
                        <Text style={s.schedTitle} numberOfLines={1}>{st.title}</Text>
                        <Text style={s.schedMeta}>@{st.host?.username} • {st.sport}</Text>
                        {!!st.scheduled_at && (
                          <Text style={s.schedTime}>
                            {new Date(st.scheduled_at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}
                          </Text>
                        )}
                      </View>
                      <TouchableOpacity testID={`remind-${st.id}`} style={s.remindBtn}>
                        <Ionicons name="notifications-outline" size={16} color={COLORS.primary} />
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              </View>
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}

function fmt(n: number): string {
  if (n >= 1000000) return (n / 1000000).toFixed(1) + "M";
  if (n >= 1000) return (n / 1000).toFixed(1) + "K";
  return String(n);
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
  header: { backgroundColor: COLORS.bg, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  headerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 8, paddingVertical: 8 },
  backBtn: { width: 40, height: 40, justifyContent: "center", alignItems: "flex-start", paddingLeft: 8 },
  title: { color: COLORS.text, fontSize: 22, fontWeight: "900", letterSpacing: -0.3 },
  goLiveBtn: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: COLORS.accent, paddingHorizontal: 12, height: 32, borderRadius: 999 },
  livePulse: { width: 8, height: 8, borderRadius: 4, backgroundColor: "#fff" },
  livePulseSm: { width: 6, height: 6, borderRadius: 3, backgroundColor: "#fff" },
  goLiveText: { color: "#fff", fontWeight: "900", fontSize: 11, letterSpacing: 0.8 },
  section: { marginTop: 16 },
  sectionHeader: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16, marginBottom: 12 },
  sectionTitle: { color: COLORS.text, fontSize: 17, fontWeight: "900", flex: 1 },
  sectionMeta: { color: COLORS.textDim, fontSize: 11, letterSpacing: 1, fontWeight: "700" },
  liveDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: COLORS.accent },
  emptyText: { color: COLORS.textDim, textAlign: "center", padding: 24, fontSize: 13 },
  card: { borderRadius: 16, overflow: "hidden" },
  cover: { height: 200, justifyContent: "space-between" },
  liveBadge: { position: "absolute", top: 12, left: 12, flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: COLORS.accent, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  liveBadgeText: { color: "#fff", fontWeight: "900", fontSize: 10, letterSpacing: 0.8 },
  viewerPill: { position: "absolute", top: 12, right: 12, flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: "rgba(0,0,0,0.55)", paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999 },
  viewerText: { color: "#fff", fontWeight: "800", fontSize: 11 },
  cardBody: { padding: 14, gap: 8 },
  cardTitle: { color: "#fff", fontSize: 17, fontWeight: "900", lineHeight: 21 },
  hostRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  hostAvatar: { width: 26, height: 26, borderRadius: 13 },
  hostName: { color: "#fff", fontWeight: "800", fontSize: 12, flex: 1 },
  sportPill: { backgroundColor: "rgba(204,255,0,0.9)", paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  sportPillText: { color: "#0A0A0A", fontWeight: "900", fontSize: 9, letterSpacing: 0.6 },
  scheduledRow: { flexDirection: "row", alignItems: "center", gap: 10, padding: 10, backgroundColor: COLORS.bg2, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border },
  schedThumb: { width: 56, height: 56, borderRadius: 10 },
  schedTitle: { color: COLORS.text, fontWeight: "800", fontSize: 13 },
  schedMeta: { color: COLORS.textDim, fontSize: 11, marginTop: 2 },
  schedTime: { color: COLORS.primary, fontSize: 11, fontWeight: "800", marginTop: 3 },
  remindBtn: { width: 36, height: 36, borderRadius: 10, backgroundColor: "rgba(204,255,0,0.12)", alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "rgba(204,255,0,0.3)" },
});
