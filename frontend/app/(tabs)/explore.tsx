import { useCallback, useEffect, useState } from "react";
import {
  View, Text, StyleSheet, ScrollView, TextInput, TouchableOpacity, Image,
  ImageBackground, ActivityIndicator, RefreshControl,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { api, COLORS, SPORTS, UserT } from "@/src/lib/api";

const OPP_KINDS = ["All", "trial", "scholarship", "camp", "academy", "sponsor", "tournament"];

export default function Explore() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [sport, setSport] = useState("All");
  const [oppKind, setOppKind] = useState("All");
  const [users, setUsers] = useState<UserT[]>([]);
  const [opps, setOpps] = useState<any[]>([]);
  const [tournaments, setTournaments] = useState<any[]>([]);
  const [leaders, setLeaders] = useState<UserT[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const [u, o, t, lb] = await Promise.all([
        api.search("", sport),
        api.opportunities(oppKind),
        api.tournaments(),
        api.leaderboard(),
      ]);
      setUsers(u.users);
      setOpps(o);
      setTournaments(t);
      setLeaders(lb);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [sport, oppKind]);

  useEffect(() => { load(); }, [load]);

  const onSearch = async () => {
    setLoading(true);
    try {
      const r = await api.search(q, sport);
      setUsers(r.users);
    } finally { setLoading(false); }
  };

  return (
    <View style={s.root} testID="explore-screen">
      <SafeAreaView edges={["top"]} style={s.safeHeader}>
        <View style={s.headerRow}>
          <Text style={s.title}>Explore</Text>
          <TouchableOpacity testID="notifications-btn" style={s.iconBtn}>
            <Ionicons name="notifications-outline" size={22} color={COLORS.text} />
          </TouchableOpacity>
        </View>

        <View style={s.searchRow}>
          <Ionicons name="search" size={18} color={COLORS.textDim} />
          <TextInput
            testID="explore-search-input"
            value={q}
            onChangeText={setQ}
            onSubmitEditing={onSearch}
            placeholder="Search athletes, sports, locations"
            placeholderTextColor={COLORS.textDim}
            style={s.searchInput}
            returnKeyType="search"
          />
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingVertical: 4 }}
          style={{ height: 56 }}>
          {SPORTS.map((sp) => {
            const active = sp === sport;
            return (
              <TouchableOpacity
                key={sp}
                testID={`explore-sport-${sp.toLowerCase().replace(/\s/g, "-")}`}
                onPress={() => setSport(sp)}
                style={[s.chip, active && s.chipActive]}
                activeOpacity={0.85}
              >
                <Text style={[s.chipText, active && s.chipTextActive]}>{sp}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </SafeAreaView>

      <ScrollView
        contentContainerStyle={{ paddingBottom: 120 }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={COLORS.primary} />
        }
      >
        {/* Hubs (Teams + Sponsors + Messages) */}
        <View style={[s.section, { marginTop: 16 }]}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 10, paddingHorizontal: 16 }}>
            <TouchableOpacity testID="hub-teams" style={[s.hub, { backgroundColor: "rgba(0,243,255,0.08)", borderColor: "rgba(0,243,255,0.3)" }]} activeOpacity={0.85} onPress={() => router.push("/teams")}>
              <Ionicons name="people" size={22} color={COLORS.secondary} />
              <Text style={s.hubText}>Teams</Text>
            </TouchableOpacity>
            <TouchableOpacity testID="hub-sponsors" style={[s.hub, { backgroundColor: "rgba(204,255,0,0.08)", borderColor: "rgba(204,255,0,0.3)" }]} activeOpacity={0.85} onPress={() => router.push("/sponsors")}>
              <Ionicons name="business" size={22} color={COLORS.primary} />
              <Text style={s.hubText}>Sponsors</Text>
            </TouchableOpacity>
            <TouchableOpacity testID="hub-messages" style={[s.hub, { backgroundColor: "rgba(255,0,85,0.08)", borderColor: "rgba(255,0,85,0.3)" }]} activeOpacity={0.85} onPress={() => router.push("/messages")}>
              <Ionicons name="chatbubbles" size={22} color={COLORS.accent} />
              <Text style={s.hubText}>Messages</Text>
            </TouchableOpacity>
            <TouchableOpacity testID="hub-premium" style={[s.hub, { backgroundColor: "rgba(255,184,0,0.08)", borderColor: "rgba(255,184,0,0.4)" }]} activeOpacity={0.85} onPress={() => router.push("/premium")}>
              <Ionicons name="diamond" size={22} color={COLORS.warning} />
              <Text style={s.hubText}>Premium</Text>
            </TouchableOpacity>
            <TouchableOpacity testID="hub-live" style={[s.hub, { backgroundColor: "rgba(255,0,85,0.08)", borderColor: "rgba(255,0,85,0.5)" }]} activeOpacity={0.85} onPress={() => router.push("/live")}>
              <Ionicons name="radio" size={22} color={COLORS.accent} />
              <Text style={s.hubText}>Live</Text>
            </TouchableOpacity>
          </ScrollView>
        </View>

        {/* Trending Athletes (leaderboard) */}
        <View style={s.section}>
          <View style={s.sectionHeader}>
            <Text style={s.sectionTitle}>Trending Athletes</Text>
            <Text style={s.sectionMeta}>Top XP</Text>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 12, paddingHorizontal: 16, paddingVertical: 4 }}>
            {leaders.slice(0, 8).map((u, i) => (
              <View key={u.id} style={s.athleteCard}>
                <View style={s.rankBadge}><Text style={s.rankText}>#{i + 1}</Text></View>
                <Image source={{ uri: u.avatar }} style={s.athleteAvatar} />
                <Text style={s.athleteName} numberOfLines={1}>{u.full_name}</Text>
                <Text style={s.athleteSport} numberOfLines={1}>{u.sport} • {u.position}</Text>
                <View style={s.xpRow}>
                  <Ionicons name="flash" size={12} color={COLORS.primary} />
                  <Text style={s.xpText}>{u.xp} XP</Text>
                </View>
              </View>
            ))}
          </ScrollView>
        </View>

        {/* Opportunities */}
        <View style={s.section}>
          <View style={s.sectionHeader}>
            <Text style={s.sectionTitle}>Opportunity Engine</Text>
            <Text style={s.sectionMeta}>For you</Text>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }} style={{ height: 48 }}>
            {OPP_KINDS.map((k) => {
              const active = k === oppKind;
              return (
                <TouchableOpacity
                  key={k}
                  testID={`opp-kind-${k}`}
                  onPress={() => setOppKind(k)}
                  style={[s.chip, active && s.chipActive, { height: 32 }]}
                >
                  <Text style={[s.chipText, active && s.chipTextActive, { fontSize: 11 }]}>
                    {k === "All" ? "All" : k.charAt(0).toUpperCase() + k.slice(1)}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
          <View style={{ paddingHorizontal: 16, gap: 12, marginTop: 8 }}>
            {opps.slice(0, 5).map((o) => (
              <TouchableOpacity key={o.id} testID={`opp-${o.id}`} activeOpacity={0.85} style={s.oppCard}>
                <ImageBackground source={{ uri: o.cover }} style={s.oppCover} imageStyle={{ borderRadius: 16 }}>
                  <LinearGradient
                    colors={["transparent", "rgba(0,0,0,0.9)"]}
                    style={[StyleSheet.absoluteFillObject, { borderRadius: 16 }]}
                  />
                  <View style={s.oppKindPill}>
                    <Text style={s.oppKindText}>{o.kind.toUpperCase()}</Text>
                  </View>
                  <View style={s.oppCardBody}>
                    <Text style={s.oppTitle} numberOfLines={2}>{o.title}</Text>
                    <View style={s.oppMetaRow}>
                      <View style={s.oppMetaItem}>
                        <Ionicons name="location-outline" size={11} color={COLORS.textDim} />
                        <Text style={s.oppMetaText}>{o.location}</Text>
                      </View>
                      <View style={s.oppMetaItem}>
                        <Ionicons name="time-outline" size={11} color={COLORS.warning} />
                        <Text style={[s.oppMetaText, { color: COLORS.warning }]}>{o.deadline}</Text>
                      </View>
                    </View>
                  </View>
                </ImageBackground>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Tournaments */}
        <View style={s.section}>
          <View style={s.sectionHeader}>
            <Text style={s.sectionTitle}>Tournaments Near You</Text>
            <Text style={s.sectionMeta}>{tournaments.length} live</Text>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 12, paddingHorizontal: 16 }}>
            {tournaments.map((t) => (
              <TouchableOpacity key={t.id} testID={`tournament-${t.id}`} activeOpacity={0.85} style={s.tournamentCard}>
                <ImageBackground source={{ uri: t.cover }} style={s.tournamentCover} imageStyle={{ borderRadius: 14 }}>
                  <LinearGradient
                    colors={["transparent", "rgba(0,0,0,0.92)"]}
                    style={[StyleSheet.absoluteFillObject, { borderRadius: 14 }]}
                  />
                  <View style={s.tournamentBody}>
                    <View style={[s.statusPill, { backgroundColor: t.status === "Open Registration" ? COLORS.primary : COLORS.surface }]}>
                      <Text style={[s.statusPillText, { color: t.status === "Open Registration" ? "#0A0A0A" : COLORS.text }]}>
                        {t.status}
                      </Text>
                    </View>
                    <Text style={s.tournamentName} numberOfLines={2}>{t.name}</Text>
                    <Text style={s.tournamentMeta}>{t.sport} • {t.location}</Text>
                    <View style={s.tournamentFooter}>
                      <Text style={s.tournamentPrize}>{t.prize_pool}</Text>
                      <Text style={s.tournamentDate}>{t.starts_at}</Text>
                    </View>
                  </View>
                </ImageBackground>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>

        {/* Athletes search results */}
        <View style={s.section}>
          <View style={s.sectionHeader}>
            <Text style={s.sectionTitle}>Athletes {sport !== "All" ? `• ${sport}` : ""}</Text>
            <Text style={s.sectionMeta}>{users.length}</Text>
          </View>
          {loading && <ActivityIndicator color={COLORS.primary} style={{ marginVertical: 16 }} />}
          <View style={{ paddingHorizontal: 16, gap: 10 }}>
            {users.slice(0, 12).map((u) => (
              <View key={u.id} style={s.userRow} testID={`athlete-${u.id}`}>
                <Image source={{ uri: u.avatar }} style={s.userAvatar} />
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                    <Text style={s.userName}>{u.full_name}</Text>
                    {u.verified && <Ionicons name="checkmark-circle" size={14} color={COLORS.secondary} />}
                  </View>
                  <Text style={s.userMeta}>{u.sport} • {u.position} • {u.location}</Text>
                  <View style={s.userStats}>
                    <View style={s.userStat}>
                      <Ionicons name="flash" size={11} color={COLORS.primary} />
                      <Text style={s.userStatText}>{u.xp} XP</Text>
                    </View>
                    <View style={s.userStat}>
                      <Ionicons name="people-outline" size={11} color={COLORS.textDim} />
                      <Text style={s.userStatText}>{u.followers}</Text>
                    </View>
                  </View>
                </View>
                <TouchableOpacity testID={`follow-${u.id}`} style={s.followSmall} activeOpacity={0.85}>
                  <Text style={s.followSmallText}>Follow</Text>
                </TouchableOpacity>
              </View>
            ))}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
  safeHeader: { backgroundColor: COLORS.bg, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  headerRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 16, paddingTop: 8 },
  title: { color: COLORS.text, fontSize: 28, fontWeight: "900", letterSpacing: -0.5 },
  iconBtn: { width: 40, height: 40, borderRadius: 12, backgroundColor: COLORS.surface, alignItems: "center", justifyContent: "center" },
  searchRow: {
    marginHorizontal: 16, marginTop: 12, marginBottom: 8, paddingHorizontal: 14, paddingVertical: 10,
    backgroundColor: COLORS.surface, borderRadius: 14, borderWidth: 1, borderColor: COLORS.border,
    flexDirection: "row", alignItems: "center", gap: 8,
  },
  searchInput: { flex: 1, color: COLORS.text, fontSize: 14 },
  chip: {
    paddingHorizontal: 16, height: 36, borderRadius: 999, borderWidth: 1,
    borderColor: COLORS.border, backgroundColor: COLORS.surface, justifyContent: "center", flexShrink: 0,
  },
  chipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  chipText: { color: COLORS.textDim, fontWeight: "700", fontSize: 12 },
  chipTextActive: { color: "#0A0A0A" },
  section: { marginTop: 20 },
  sectionHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", paddingHorizontal: 16, marginBottom: 12 },
  sectionTitle: { color: COLORS.text, fontSize: 18, fontWeight: "900" },
  sectionMeta: { color: COLORS.textDim, fontSize: 11, textTransform: "uppercase", letterSpacing: 1, fontWeight: "700" },
  athleteCard: {
    width: 140, backgroundColor: COLORS.bg2, borderRadius: 16, borderWidth: 1, borderColor: COLORS.border,
    padding: 12, alignItems: "center", gap: 6, position: "relative",
  },
  rankBadge: {
    position: "absolute", top: 8, left: 8, backgroundColor: COLORS.primary,
    width: 28, height: 20, borderRadius: 6, alignItems: "center", justifyContent: "center",
  },
  rankText: { color: "#0A0A0A", fontWeight: "900", fontSize: 11 },
  athleteAvatar: { width: 56, height: 56, borderRadius: 28, borderWidth: 2, borderColor: COLORS.primary, marginTop: 4 },
  athleteName: { color: COLORS.text, fontWeight: "800", fontSize: 13, marginTop: 4 },
  athleteSport: { color: COLORS.textDim, fontSize: 11 },
  xpRow: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 2 },
  xpText: { color: COLORS.primary, fontWeight: "800", fontSize: 11 },
  oppCard: { borderRadius: 16, overflow: "hidden" },
  oppCover: { height: 140, justifyContent: "space-between", padding: 12 },
  oppKindPill: { alignSelf: "flex-start", backgroundColor: "rgba(204,255,0,0.95)", paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  oppKindText: { color: "#0A0A0A", fontWeight: "900", fontSize: 9, letterSpacing: 0.8 },
  oppCardBody: { gap: 6 },
  oppTitle: { color: "#fff", fontSize: 17, fontWeight: "900", lineHeight: 21 },
  oppMetaRow: { flexDirection: "row", gap: 14 },
  oppMetaItem: { flexDirection: "row", alignItems: "center", gap: 4 },
  oppMetaText: { color: COLORS.textDim, fontSize: 11, fontWeight: "600" },
  tournamentCard: { width: 240, borderRadius: 14, overflow: "hidden" },
  tournamentCover: { height: 170, justifyContent: "flex-end", padding: 12 },
  tournamentBody: { gap: 6 },
  statusPill: { alignSelf: "flex-start", paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  statusPillText: { fontWeight: "900", fontSize: 9, letterSpacing: 0.8 },
  tournamentName: { color: "#fff", fontWeight: "900", fontSize: 15, lineHeight: 18 },
  tournamentMeta: { color: COLORS.textDim, fontSize: 11 },
  tournamentFooter: { flexDirection: "row", justifyContent: "space-between", marginTop: 4 },
  tournamentPrize: { color: COLORS.primary, fontWeight: "900", fontSize: 13 },
  tournamentDate: { color: COLORS.text, fontSize: 11, fontWeight: "700" },
  userRow: {
    flexDirection: "row", alignItems: "center", gap: 12, padding: 12,
    backgroundColor: COLORS.bg2, borderRadius: 14, borderWidth: 1, borderColor: COLORS.border,
  },
  userAvatar: { width: 48, height: 48, borderRadius: 24 },
  userName: { color: COLORS.text, fontWeight: "800", fontSize: 14 },
  userMeta: { color: COLORS.textDim, fontSize: 11, marginTop: 2 },
  userStats: { flexDirection: "row", gap: 12, marginTop: 6 },
  userStat: { flexDirection: "row", alignItems: "center", gap: 3 },
  userStatText: { color: COLORS.textDim, fontSize: 11, fontWeight: "700" },
  followSmall: { backgroundColor: COLORS.primary, paddingHorizontal: 14, height: 32, borderRadius: 999, alignItems: "center", justifyContent: "center" },
  followSmallText: { color: "#0A0A0A", fontWeight: "900", fontSize: 11, letterSpacing: 0.5 },
  hub: { width: 110, padding: 14, borderRadius: 14, borderWidth: 1, alignItems: "center", gap: 6, flexShrink: 0 },
  hubText: { color: COLORS.text, fontWeight: "800", fontSize: 12 },
});
