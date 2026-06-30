import { useCallback, useEffect, useState } from "react";
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Image, ImageBackground, ActivityIndicator, RefreshControl,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { api, COLORS, VideoT } from "@/src/lib/api";
import { useAuth } from "@/src/lib/auth-context";

export default function Profile() {
  const router = useRouter();
  const { user, refresh, logout } = useAuth();
  const [videos, setVideos] = useState<VideoT[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"videos" | "achievements">("videos");
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!user) return;
    try {
      const [v] = await Promise.all([api.userVideos(user.id), refresh()]);
      setVideos(v);
    } finally { setLoading(false); setRefreshing(false); }
  }, [user, refresh]);

  useEffect(() => { load(); }, [load]);

  if (!user) {
    return <View style={s.root}><ActivityIndicator color={COLORS.primary} style={{ marginTop: 80 }} /></View>;
  }

  const xpNeeded = (user.level || 1) * 1000;
  const xpProgress = Math.min(1, (user.xp || 0) / xpNeeded);

  return (
    <View style={s.root} testID="profile-screen">
      <ScrollView
        contentContainerStyle={{ paddingBottom: 120 }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={COLORS.primary} />
        }
      >
        <ImageBackground source={{ uri: user.cover }} style={s.cover}>
          <LinearGradient
            colors={["rgba(0,0,0,0.2)", "rgba(10,10,10,1)"]}
            style={StyleSheet.absoluteFillObject}
          />
          <SafeAreaView edges={["top"]} style={{ paddingHorizontal: 16, flex: 1 }}>
            <View style={s.coverTop}>
              <Text style={s.brand}>@{user.username}</Text>
              <View style={{ flexDirection: "row", gap: 8 }}>
                <TouchableOpacity testID="profile-share-btn" style={s.iconBtn}>
                  <Ionicons name="share-social-outline" size={20} color={COLORS.text} />
                </TouchableOpacity>
                <TouchableOpacity testID="profile-logout-btn" style={s.iconBtn} onPress={logout}>
                  <Ionicons name="log-out-outline" size={20} color={COLORS.text} />
                </TouchableOpacity>
              </View>
            </View>
          </SafeAreaView>
        </ImageBackground>

        <View style={s.profileBody}>
          <View style={s.avatarWrap}>
            <Image source={{ uri: user.avatar }} style={s.avatar} />
            {user.verified && (
              <View style={s.verifyBadge}>
                <Ionicons name="checkmark" size={14} color="#0A0A0A" />
              </View>
            )}
          </View>

          <Text style={s.name}>{user.full_name}</Text>
          <Text style={s.meta}>
            {user.sport} • {user.position || "Athlete"} • {user.age_group}
          </Text>
          <Text style={s.location}>
            <Ionicons name="location-outline" size={12} color={COLORS.textDim} /> {user.location}
          </Text>
          {user.club && <Text style={s.club}>{user.club}</Text>}
          {user.bio && <Text style={s.bio}>{user.bio}</Text>}

          {/* XP bar */}
          <View style={s.xpCard}>
            <View style={s.xpHeader}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <View style={s.levelBadge}>
                  <Text style={s.levelText}>LV {user.level}</Text>
                </View>
                <Text style={s.xpLabel}>{user.xp} / {xpNeeded} XP</Text>
              </View>
              <View style={s.streakChip}>
                <Ionicons name="flame" size={12} color={COLORS.accent} />
                <Text style={s.streakChipText}>{user.streak_days}d</Text>
              </View>
            </View>
            <View style={s.xpTrack}>
              <View style={[s.xpFill, { width: `${xpProgress * 100}%` }]} />
            </View>
          </View>

          {/* Stats row */}
          <View style={s.statsRow}>
            <Stat label="FOLLOWERS" value={fmt(user.followers || 0)} />
            <Stat label="FOLLOWING" value={fmt(user.following || 0)} />
            <Stat label="OPP. SCORE" value={String(user.opportunity_score || 0)} color={COLORS.primary} />
          </View>

          {/* Rankings */}
          <View style={s.rankingRow}>
            <RankBox label="DISTRICT" value={user.district_rank} />
            <RankBox label="STATE" value={user.state_rank} />
            <RankBox label="COUNTRY" value={user.country_rank} />
          </View>

          {/* Badges */}
          {(user.badges || []).length > 0 && (
            <View style={s.badgeSection}>
              <Text style={s.sectionLabel}>BADGES</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {user.badges?.map((b) => (
                  <View key={b} style={s.badgePill}>
                    <Ionicons name="medal" size={11} color={COLORS.primary} />
                    <Text style={s.badgeText}>{b}</Text>
                  </View>
                ))}
              </ScrollView>
            </View>
          )}

          {/* Premium CTA */}
          <TouchableOpacity
            testID="profile-premium-btn"
            style={[s.premiumCta, user.premium && { backgroundColor: COLORS.bg2, borderColor: COLORS.primary }]}
            onPress={() => router.push("/premium")}
            activeOpacity={0.85}
          >
            <LinearGradient
              colors={user.premium ? ["transparent", "transparent"] : [COLORS.primary, COLORS.secondary]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={StyleSheet.absoluteFillObject}
            />
            <Ionicons name="diamond" size={18} color={user.premium ? COLORS.primary : "#0A0A0A"} />
            <Text style={[s.premiumCtaText, user.premium && { color: COLORS.primary }]}>
              {user.premium ? "You're Premium ✨ Manage" : "Upgrade to RePlay Premium"}
            </Text>
          </TouchableOpacity>

          {/* Tabs */}
          <View style={s.tabRow}>
            <TouchableOpacity testID="profile-tab-videos" onPress={() => setTab("videos")}
              style={[s.tabBtn, tab === "videos" && s.tabBtnActive]}>
              <Ionicons name="grid" size={16} color={tab === "videos" ? COLORS.primary : COLORS.textDim} />
              <Text style={[s.tabText, tab === "videos" && s.tabTextActive]}>Videos ({videos.length})</Text>
            </TouchableOpacity>
            <TouchableOpacity testID="profile-tab-achievements" onPress={() => setTab("achievements")}
              style={[s.tabBtn, tab === "achievements" && s.tabBtnActive]}>
              <Ionicons name="trophy" size={16} color={tab === "achievements" ? COLORS.primary : COLORS.textDim} />
              <Text style={[s.tabText, tab === "achievements" && s.tabTextActive]}>Achievements</Text>
            </TouchableOpacity>
          </View>

          {tab === "videos" && (
            <View style={{ paddingHorizontal: 16, marginTop: 12 }}>
              {loading ? <ActivityIndicator color={COLORS.primary} /> : (
                videos.length === 0 ? (
                  <View style={s.emptyBlock}>
                    <Ionicons name="videocam-outline" size={48} color={COLORS.textDim} />
                    <Text style={s.emptyText}>No videos yet</Text>
                    <Text style={s.emptySub}>Tap the + button to upload your first clip</Text>
                  </View>
                ) : (
                  <View style={s.videoGrid}>
                    {videos.map((v) => (
                      <View key={v.id} style={s.videoTile}>
                        <Image source={{ uri: v.thumbnail_url }} style={s.videoThumb} />
                        <LinearGradient
                          colors={["transparent", "rgba(0,0,0,0.85)"]}
                          style={[StyleSheet.absoluteFillObject]}
                        />
                        <View style={s.videoStat}>
                          <Ionicons name="heart" size={11} color="#fff" />
                          <Text style={s.videoStatText}>{fmt(v.likes_count)}</Text>
                        </View>
                      </View>
                    ))}
                  </View>
                )
              )}
            </View>
          )}

          {tab === "achievements" && (
            <View style={{ paddingHorizontal: 16, marginTop: 12, gap: 10 }}>
              {(user.achievements || []).length === 0 ? (
                <View style={s.emptyBlock}>
                  <Ionicons name="trophy-outline" size={48} color={COLORS.textDim} />
                  <Text style={s.emptyText}>No achievements yet</Text>
                  <Text style={s.emptySub}>Win challenges and tournaments to earn them</Text>
                </View>
              ) : (
                user.achievements?.map((a, i) => (
                  <View key={i} style={s.achRow}>
                    <View style={s.achIcon}>
                      <Ionicons name="trophy" size={20} color={COLORS.warning} />
                    </View>
                    <Text style={s.achText}>{a}</Text>
                  </View>
                ))
              )}
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

function Stat({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <View style={s.statBox}>
      <Text style={[s.statValue, color && { color }]}>{value}</Text>
      <Text style={s.statLabel}>{label}</Text>
    </View>
  );
}

function RankBox({ label, value }: { label: string; value?: number | null }) {
  return (
    <View style={s.rankBox}>
      <Text style={s.rankLabel}>{label}</Text>
      <Text style={s.rankValue}>{value ? `#${value}` : "—"}</Text>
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
  cover: { height: 180, justifyContent: "flex-start" },
  coverTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingTop: 8 },
  brand: { color: "#fff", fontWeight: "900", fontSize: 16 },
  iconBtn: { width: 36, height: 36, borderRadius: 10, backgroundColor: "rgba(0,0,0,0.5)", alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "rgba(255,255,255,0.15)" },
  profileBody: { paddingHorizontal: 16, marginTop: -56, alignItems: "center" },
  avatarWrap: { position: "relative" },
  avatar: { width: 110, height: 110, borderRadius: 55, borderWidth: 4, borderColor: COLORS.bg },
  verifyBadge: {
    position: "absolute", bottom: 4, right: 4, width: 26, height: 26, borderRadius: 13,
    backgroundColor: COLORS.primary, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: COLORS.bg,
  },
  name: { color: COLORS.text, fontSize: 24, fontWeight: "900", marginTop: 8, letterSpacing: -0.3 },
  meta: { color: COLORS.text, fontSize: 13, marginTop: 4, fontWeight: "600" },
  location: { color: COLORS.textDim, fontSize: 12, marginTop: 2 },
  club: { color: COLORS.primary, fontSize: 12, marginTop: 4, fontWeight: "800" },
  bio: { color: COLORS.text, fontSize: 13, marginTop: 10, textAlign: "center", lineHeight: 18 },
  xpCard: { width: "100%", marginTop: 16, padding: 12, backgroundColor: COLORS.bg2, borderRadius: 14, borderWidth: 1, borderColor: COLORS.border },
  xpHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8 },
  levelBadge: { backgroundColor: COLORS.primary, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  levelText: { color: "#0A0A0A", fontWeight: "900", fontSize: 10, letterSpacing: 0.5 },
  xpLabel: { color: COLORS.text, fontWeight: "800", fontSize: 12 },
  streakChip: { flexDirection: "row", alignItems: "center", gap: 3, backgroundColor: "rgba(255,0,85,0.15)", paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  streakChipText: { color: COLORS.accent, fontWeight: "900", fontSize: 11 },
  xpTrack: { height: 6, backgroundColor: COLORS.surface, borderRadius: 3, overflow: "hidden" },
  xpFill: { height: "100%", backgroundColor: COLORS.primary, borderRadius: 3 },
  statsRow: { flexDirection: "row", width: "100%", marginTop: 14, gap: 8 },
  statBox: { flex: 1, padding: 12, backgroundColor: COLORS.bg2, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border, alignItems: "center" },
  statValue: { color: COLORS.text, fontSize: 18, fontWeight: "900" },
  statLabel: { color: COLORS.textDim, fontSize: 9, letterSpacing: 1, fontWeight: "700", marginTop: 2 },
  rankingRow: { flexDirection: "row", gap: 8, width: "100%", marginTop: 10 },
  rankBox: { flex: 1, padding: 10, backgroundColor: COLORS.bg2, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border, alignItems: "center" },
  rankLabel: { color: COLORS.textDim, fontSize: 9, letterSpacing: 1, fontWeight: "700" },
  rankValue: { color: COLORS.secondary, fontWeight: "900", fontSize: 16, marginTop: 2 },
  badgeSection: { width: "100%", marginTop: 16, alignItems: "flex-start" },
  sectionLabel: { color: COLORS.textDim, fontSize: 10, letterSpacing: 1.5, fontWeight: "700", marginBottom: 10 },
  badgePill: { flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: COLORS.bg2, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: "rgba(204,255,0,0.25)" },
  badgeText: { color: COLORS.primary, fontWeight: "800", fontSize: 11 },
  tabRow: { flexDirection: "row", width: "100%", marginTop: 20, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  tabBtn: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", paddingVertical: 12, gap: 6, borderBottomWidth: 2, borderBottomColor: "transparent" },
  tabBtnActive: { borderBottomColor: COLORS.primary },
  tabText: { color: COLORS.textDim, fontWeight: "700", fontSize: 13 },
  tabTextActive: { color: COLORS.primary },
  videoGrid: { flexDirection: "row", flexWrap: "wrap", gap: 4 },
  videoTile: { width: "32.6%", aspectRatio: 9 / 14, borderRadius: 8, overflow: "hidden", backgroundColor: COLORS.surface, position: "relative" },
  videoThumb: { width: "100%", height: "100%" },
  videoStat: { position: "absolute", bottom: 6, left: 6, flexDirection: "row", alignItems: "center", gap: 3 },
  videoStatText: { color: "#fff", fontSize: 11, fontWeight: "800" },
  emptyBlock: { alignItems: "center", padding: 32, gap: 6 },
  emptyText: { color: COLORS.text, fontWeight: "800", fontSize: 15 },
  emptySub: { color: COLORS.textDim, fontSize: 12, textAlign: "center" },
  achRow: { flexDirection: "row", alignItems: "center", gap: 12, padding: 12, backgroundColor: COLORS.bg2, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border },
  achIcon: { width: 40, height: 40, borderRadius: 10, backgroundColor: "rgba(255,184,0,0.15)", alignItems: "center", justifyContent: "center" },
  achText: { color: COLORS.text, fontWeight: "700", fontSize: 13, flex: 1 },
  premiumCta: { width: "100%", marginTop: 16, padding: 14, borderRadius: 14, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, overflow: "hidden", borderWidth: 1, borderColor: "transparent" },
  premiumCtaText: { color: "#0A0A0A", fontWeight: "900", fontSize: 13, letterSpacing: 0.5, textTransform: "uppercase" },
});
