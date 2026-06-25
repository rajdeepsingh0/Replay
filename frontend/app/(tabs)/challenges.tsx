import { useCallback, useEffect, useState } from "react";
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Image, ImageBackground, ActivityIndicator,
  Modal, RefreshControl,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { api, COLORS } from "@/src/lib/api";

const CADENCES = ["daily", "weekly", "monthly"];

export default function Challenges() {
  const [cadence, setCadence] = useState("daily");
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState<any | null>(null);
  const [joining, setJoining] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await api.challenges(cadence);
      setItems(r);
    } finally { setLoading(false); setRefreshing(false); }
  }, [cadence]);

  useEffect(() => { load(); }, [load]);

  const open = async (id: string) => {
    try {
      const d = await api.challenge(id);
      setDetail(d);
    } catch {}
  };

  const join = async () => {
    if (!detail) return;
    setJoining(true);
    try {
      await api.joinChallenge(detail.id);
      setDetail({ ...detail, participants_count: detail.participants_count + 1, _joined: true });
    } finally { setJoining(false); }
  };

  return (
    <View style={s.root} testID="challenges-screen">
      <SafeAreaView edges={["top"]} style={s.safeHeader}>
        <View style={s.headerRow}>
          <Text style={s.title}>Challenges</Text>
          <View style={s.streakPill}>
            <Ionicons name="flame" size={14} color={COLORS.accent} />
            <Text style={s.streakText}>12d streak</Text>
          </View>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingVertical: 4 }}
          style={{ height: 56 }}>
          {CADENCES.map((c) => {
            const active = c === cadence;
            return (
              <TouchableOpacity
                key={c}
                testID={`cadence-${c}`}
                onPress={() => setCadence(c)}
                style={[s.chip, active && s.chipActive]}
              >
                <Text style={[s.chipText, active && s.chipTextActive]}>
                  {c.charAt(0).toUpperCase() + c.slice(1)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </SafeAreaView>

      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 120, gap: 14 }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={COLORS.primary} />
        }
      >
        {loading && <ActivityIndicator color={COLORS.primary} style={{ marginTop: 32 }} />}
        {!loading && items.length === 0 && (
          <Text style={s.empty}>No {cadence} challenges yet. Check back soon.</Text>
        )}
        {items.map((c) => (
          <TouchableOpacity
            key={c.id}
            testID={`challenge-${c.id}`}
            activeOpacity={0.85}
            onPress={() => open(c.id)}
            style={s.card}
          >
            <ImageBackground source={{ uri: c.cover }} style={s.cover} imageStyle={{ borderRadius: 18 }}>
              <LinearGradient
                colors={["rgba(0,0,0,0.1)", "rgba(0,0,0,0.95)"]}
                style={[StyleSheet.absoluteFillObject, { borderRadius: 18 }]}
              />
              <View style={s.coverTop}>
                <View style={s.cadencePill}>
                  <Text style={s.cadencePillText}>{c.cadence.toUpperCase()}</Text>
                </View>
                <View style={s.timePill}>
                  <Ionicons name="time-outline" size={11} color={COLORS.warning} />
                  <Text style={s.timeText}>{c.time_left}</Text>
                </View>
              </View>
              <View style={s.coverBody}>
                <Text style={s.cardTitle} numberOfLines={2}>{c.title}</Text>
                <Text style={s.cardDesc} numberOfLines={2}>{c.description}</Text>
                <View style={s.cardFooter}>
                  <View style={s.footerStat}>
                    <Ionicons name="flash" size={13} color={COLORS.primary} />
                    <Text style={s.footerStatText}>{c.xp_reward} XP</Text>
                  </View>
                  <View style={s.footerStat}>
                    <Ionicons name="people" size={13} color={COLORS.textDim} />
                    <Text style={[s.footerStatText, { color: COLORS.textDim }]}>{c.participants_count}</Text>
                  </View>
                  <View style={[s.footerStat, { marginLeft: "auto" }]}>
                    <Text style={s.joinBtnText}>Join →</Text>
                  </View>
                </View>
              </View>
            </ImageBackground>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <ChallengeDetail challenge={detail} onClose={() => setDetail(null)} onJoin={join} joining={joining} />
    </View>
  );
}

function ChallengeDetail({ challenge, onClose, onJoin, joining }: any) {
  if (!challenge) return null;
  return (
    <Modal visible={!!challenge} animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: COLORS.bg }}>
        <SafeAreaView edges={["top"]} style={{ flex: 1 }}>
          <ScrollView contentContainerStyle={{ paddingBottom: 100 }}>
            <ImageBackground source={{ uri: challenge.cover }} style={s.detailCover}>
              <LinearGradient
                colors={["rgba(0,0,0,0.4)", "transparent", "rgba(10,10,10,1)"]}
                style={StyleSheet.absoluteFillObject}
              />
              <TouchableOpacity testID="challenge-close" onPress={onClose} style={s.closeBtn}>
                <Ionicons name="close" size={24} color="#fff" />
              </TouchableOpacity>
              <View style={{ padding: 16, gap: 6 }}>
                <View style={[s.cadencePill, { alignSelf: "flex-start" }]}>
                  <Text style={s.cadencePillText}>{challenge.cadence.toUpperCase()} CHALLENGE</Text>
                </View>
                <Text style={s.detailTitle}>{challenge.title}</Text>
                <Text style={s.detailMeta}>{challenge.sport} • {challenge.time_left}</Text>
              </View>
            </ImageBackground>

            <View style={{ padding: 16, gap: 16 }}>
              <Text style={s.detailDesc}>{challenge.description}</Text>

              <View style={s.statsRow}>
                <View style={s.statBox}>
                  <Ionicons name="flash" size={16} color={COLORS.primary} />
                  <Text style={s.statBoxNum}>{challenge.xp_reward}</Text>
                  <Text style={s.statBoxLabel}>XP REWARD</Text>
                </View>
                <View style={s.statBox}>
                  <Ionicons name="people" size={16} color={COLORS.secondary} />
                  <Text style={s.statBoxNum}>{challenge.participants_count}</Text>
                  <Text style={s.statBoxLabel}>PLAYING</Text>
                </View>
                <View style={s.statBox}>
                  <Ionicons name="trophy" size={16} color={COLORS.warning} />
                  <Text style={s.statBoxNum}>Top 10%</Text>
                  <Text style={s.statBoxLabel}>BADGE</Text>
                </View>
              </View>

              <Text style={s.lbTitle}>Leaderboard</Text>
              <View style={{ gap: 8 }}>
                {(challenge.leaderboard || []).map((e: any) => (
                  <View key={e.user_id} style={s.lbRow} testID={`lb-row-${e.rank}`}>
                    <Text style={s.lbRank}>#{e.rank}</Text>
                    <Image source={{ uri: e.user?.avatar }} style={s.lbAvatar} />
                    <View style={{ flex: 1 }}>
                      <Text style={s.lbName}>{e.user?.full_name}</Text>
                      <Text style={s.lbMeta}>{e.user?.sport} • {e.user?.location}</Text>
                    </View>
                    <Text style={s.lbScore}>{e.score}</Text>
                  </View>
                ))}
              </View>
            </View>
          </ScrollView>

          <View style={s.bottomCta}>
            <TouchableOpacity
              testID="challenge-join-btn"
              style={[s.joinFullBtn, joining && { opacity: 0.6 }]}
              onPress={onJoin}
              disabled={joining || challenge._joined}
              activeOpacity={0.85}
            >
              {joining ? <ActivityIndicator color="#0A0A0A" /> : (
                <Text style={s.joinFullText}>
                  {challenge._joined ? "✓ You are in!" : "Join Challenge"}
                </Text>
              )}
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
  safeHeader: { backgroundColor: COLORS.bg, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  headerRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 16, paddingTop: 8 },
  title: { color: COLORS.text, fontSize: 28, fontWeight: "900", letterSpacing: -0.5 },
  streakPill: {
    flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: "rgba(255,0,85,0.12)",
    paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: "rgba(255,0,85,0.4)",
  },
  streakText: { color: COLORS.accent, fontWeight: "900", fontSize: 11 },
  chip: {
    paddingHorizontal: 18, height: 36, borderRadius: 999, borderWidth: 1,
    borderColor: COLORS.border, backgroundColor: COLORS.surface, justifyContent: "center", flexShrink: 0,
  },
  chipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  chipText: { color: COLORS.textDim, fontWeight: "700", fontSize: 13 },
  chipTextActive: { color: "#0A0A0A" },
  card: { borderRadius: 18, overflow: "hidden" },
  cover: { height: 220, justifyContent: "space-between" },
  coverTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: 12 },
  cadencePill: { backgroundColor: "rgba(204,255,0,0.95)", paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  cadencePillText: { color: "#0A0A0A", fontWeight: "900", fontSize: 9, letterSpacing: 0.8 },
  timePill: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: "rgba(0,0,0,0.6)", paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, borderWidth: 1, borderColor: "rgba(255,184,0,0.4)" },
  timeText: { color: COLORS.warning, fontWeight: "800", fontSize: 11 },
  coverBody: { padding: 14, gap: 6 },
  cardTitle: { color: "#fff", fontSize: 20, fontWeight: "900", lineHeight: 24 },
  cardDesc: { color: "rgba(255,255,255,0.7)", fontSize: 13, lineHeight: 17 },
  cardFooter: { flexDirection: "row", alignItems: "center", gap: 14, marginTop: 8 },
  footerStat: { flexDirection: "row", alignItems: "center", gap: 4 },
  footerStatText: { color: COLORS.primary, fontWeight: "900", fontSize: 13 },
  joinBtnText: { color: COLORS.primary, fontWeight: "900", fontSize: 13 },
  empty: { color: COLORS.textDim, textAlign: "center", marginTop: 60, fontSize: 14 },
  detailCover: { height: 260, justifyContent: "flex-end" },
  closeBtn: { position: "absolute", top: 12, right: 12, width: 40, height: 40, borderRadius: 20, backgroundColor: "rgba(0,0,0,0.6)", alignItems: "center", justifyContent: "center" },
  detailTitle: { color: "#fff", fontSize: 28, fontWeight: "900", letterSpacing: -0.5, lineHeight: 32 },
  detailMeta: { color: COLORS.textDim, fontSize: 13, marginTop: 4 },
  detailDesc: { color: COLORS.text, fontSize: 14, lineHeight: 20 },
  statsRow: { flexDirection: "row", gap: 10 },
  statBox: { flex: 1, backgroundColor: COLORS.bg2, borderRadius: 14, padding: 12, alignItems: "center", gap: 4, borderWidth: 1, borderColor: COLORS.border },
  statBoxNum: { color: COLORS.text, fontWeight: "900", fontSize: 16 },
  statBoxLabel: { color: COLORS.textDim, fontSize: 9, letterSpacing: 1, fontWeight: "700" },
  lbTitle: { color: COLORS.text, fontSize: 16, fontWeight: "900", marginTop: 8 },
  lbRow: { flexDirection: "row", alignItems: "center", gap: 12, padding: 10, backgroundColor: COLORS.bg2, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border },
  lbRank: { color: COLORS.primary, fontWeight: "900", fontSize: 14, width: 28 },
  lbAvatar: { width: 40, height: 40, borderRadius: 20 },
  lbName: { color: COLORS.text, fontWeight: "800", fontSize: 13 },
  lbMeta: { color: COLORS.textDim, fontSize: 11, marginTop: 1 },
  lbScore: { color: COLORS.primary, fontWeight: "900", fontSize: 15 },
  bottomCta: { position: "absolute", bottom: 0, left: 0, right: 0, padding: 16, backgroundColor: COLORS.bg, borderTopWidth: 1, borderTopColor: COLORS.border },
  joinFullBtn: { backgroundColor: COLORS.primary, borderRadius: 999, paddingVertical: 16, alignItems: "center" },
  joinFullText: { color: "#0A0A0A", fontWeight: "900", fontSize: 15, letterSpacing: 0.5, textTransform: "uppercase" },
});
