import { useCallback, useEffect, useState } from "react";
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Image, ImageBackground, ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useLocalSearchParams, useRouter } from "expo-router";
import { api, COLORS } from "@/src/lib/api";
import { useAuth } from "@/src/lib/auth-context";

export default function TeamDetail() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const [team, setTeam] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [joining, setJoining] = useState(false);

  const load = useCallback(async () => {
    try {
      const t = await api.team(String(id));
      setTeam(t);
    } finally { setLoading(false); }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  const isMember = team && user && team.members?.includes(user.id);

  const join = async () => {
    if (!team) return;
    setJoining(true);
    try {
      await api.joinTeam(team.id);
      await load();
    } finally { setJoining(false); }
  };

  const openChat = () => {
    if (!team) return;
    router.push({
      pathname: "/messages/[id]",
      params: { id: team.conversation_id, title: team.name, avatar: team.cover, kind: "team" },
    });
  };

  if (loading || !team) {
    return (
      <View style={[s.root, { justifyContent: "center", alignItems: "center" }]}>
        <ActivityIndicator color={COLORS.primary} />
      </View>
    );
  }

  return (
    <View style={s.root} testID="team-detail">
      <ScrollView contentContainerStyle={{ paddingBottom: 140 }}>
        <ImageBackground source={{ uri: team.cover }} style={s.cover}>
          <LinearGradient
            colors={["rgba(0,0,0,0.45)", "transparent", "rgba(10,10,10,1)"]}
            style={StyleSheet.absoluteFillObject}
          />
          <SafeAreaView edges={["top"]} style={{ flex: 1 }}>
            <TouchableOpacity testID="team-back-btn" onPress={() => router.back()} style={s.backBtn}>
              <Ionicons name="chevron-back" size={26} color="#fff" />
            </TouchableOpacity>
            <View style={s.coverBody}>
              <View style={s.sportPill}>
                <Text style={s.sportPillText}>{team.sport.toUpperCase()}</Text>
              </View>
              <Text style={s.teamName}>{team.name}</Text>
              <Text style={s.teamLoc}><Ionicons name="location-outline" size={12} color={COLORS.textDim} /> {team.location}</Text>
            </View>
          </SafeAreaView>
        </ImageBackground>

        <View style={s.body}>
          <Text style={s.desc}>{team.description}</Text>

          <View style={s.statsRow}>
            <View style={s.statBox}>
              <Ionicons name="people" size={16} color={COLORS.primary} />
              <Text style={s.statNum}>{team.members_count}</Text>
              <Text style={s.statLabel}>MEMBERS</Text>
            </View>
            <View style={s.statBox}>
              <Ionicons name="trophy" size={16} color={COLORS.warning} />
              <Text style={s.statNum}>12</Text>
              <Text style={s.statLabel}>WINS</Text>
            </View>
            <View style={s.statBox}>
              <Ionicons name="trending-up" size={16} color={COLORS.secondary} />
              <Text style={s.statNum}>#3</Text>
              <Text style={s.statLabel}>DIVISION</Text>
            </View>
          </View>

          <Text style={s.sectionLabel}>MEMBERS</Text>
          <View style={{ gap: 8 }}>
            {(team.members_hydrated || []).map((m: any) => (
              <View key={m.id} style={s.memberRow}>
                <Image source={{ uri: m.avatar }} style={s.memberAvatar} />
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                    <Text style={s.memberName}>{m.full_name}</Text>
                    {m.verified && <Ionicons name="checkmark-circle" size={13} color={COLORS.secondary} />}
                  </View>
                  <Text style={s.memberMeta}>{m.position} • Level {m.level}</Text>
                </View>
                <View style={s.xpPill}>
                  <Ionicons name="flash" size={11} color={COLORS.primary} />
                  <Text style={s.xpPillText}>{m.xp}</Text>
                </View>
              </View>
            ))}
          </View>
        </View>
      </ScrollView>

      <SafeAreaView edges={["bottom"]} style={s.bottomBar}>
        <View style={s.bottomBarRow}>
          {isMember ? (
            <TouchableOpacity testID="team-chat-btn" style={s.fullBtn} onPress={openChat} activeOpacity={0.85}>
              <Ionicons name="chatbubbles" size={18} color="#0A0A0A" />
              <Text style={s.fullBtnText}>Open Team Chat</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              testID="team-join-btn"
              style={[s.fullBtn, joining && { opacity: 0.7 }]}
              onPress={join}
              disabled={joining}
              activeOpacity={0.85}
            >
              {joining ? <ActivityIndicator color="#0A0A0A" /> : (
                <>
                  <Ionicons name="add" size={18} color="#0A0A0A" />
                  <Text style={s.fullBtnText}>Join Team</Text>
                </>
              )}
            </TouchableOpacity>
          )}
        </View>
      </SafeAreaView>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
  cover: { height: 280, justifyContent: "flex-end" },
  backBtn: { margin: 12, width: 40, height: 40, borderRadius: 20, backgroundColor: "rgba(0,0,0,0.5)", alignItems: "center", justifyContent: "center" },
  coverBody: { padding: 16, marginTop: "auto", gap: 6 },
  sportPill: { alignSelf: "flex-start", backgroundColor: COLORS.primary, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  sportPillText: { color: "#0A0A0A", fontWeight: "900", fontSize: 9, letterSpacing: 0.8 },
  teamName: { color: "#fff", fontSize: 28, fontWeight: "900", letterSpacing: -0.5 },
  teamLoc: { color: COLORS.textDim, fontSize: 13, fontWeight: "600" },
  body: { padding: 16, gap: 16 },
  desc: { color: COLORS.text, fontSize: 14, lineHeight: 20 },
  statsRow: { flexDirection: "row", gap: 10 },
  statBox: { flex: 1, padding: 12, backgroundColor: COLORS.bg2, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border, alignItems: "center", gap: 4 },
  statNum: { color: COLORS.text, fontWeight: "900", fontSize: 16 },
  statLabel: { color: COLORS.textDim, fontSize: 9, letterSpacing: 1, fontWeight: "700" },
  sectionLabel: { color: COLORS.textDim, fontSize: 11, letterSpacing: 1.5, fontWeight: "700" },
  memberRow: { flexDirection: "row", alignItems: "center", gap: 12, padding: 10, backgroundColor: COLORS.bg2, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border },
  memberAvatar: { width: 44, height: 44, borderRadius: 22 },
  memberName: { color: COLORS.text, fontWeight: "800", fontSize: 14 },
  memberMeta: { color: COLORS.textDim, fontSize: 11, marginTop: 2 },
  xpPill: { flexDirection: "row", alignItems: "center", gap: 3, backgroundColor: "rgba(204,255,0,0.15)", paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999 },
  xpPillText: { color: COLORS.primary, fontWeight: "900", fontSize: 11 },
  bottomBar: { position: "absolute", bottom: 0, left: 0, right: 0, backgroundColor: COLORS.bg, borderTopWidth: 1, borderTopColor: COLORS.border },
  bottomBarRow: { padding: 12 },
  fullBtn: { backgroundColor: COLORS.primary, borderRadius: 999, paddingVertical: 14, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  fullBtnText: { color: "#0A0A0A", fontWeight: "900", fontSize: 14, letterSpacing: 0.5, textTransform: "uppercase" },
});
