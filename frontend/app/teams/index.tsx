import { useCallback, useEffect, useState } from "react";
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Image, ImageBackground, ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { api, COLORS } from "@/src/lib/api";

export default function TeamsIndex() {
  const router = useRouter();
  const [teams, setTeams] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const r = await api.teams();
      setTeams(r);
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  return (
    <View style={s.root} testID="teams-screen">
      <SafeAreaView edges={["top"]} style={s.header}>
        <View style={s.headerRow}>
          <TouchableOpacity testID="teams-back-btn" onPress={() => router.back()} style={s.backBtn}>
            <Ionicons name="chevron-back" size={26} color={COLORS.text} />
          </TouchableOpacity>
          <Text style={s.title}>Teams</Text>
          <View style={{ width: 40 }} />
        </View>
      </SafeAreaView>

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 80, gap: 12 }}>
        {loading ? (
          <ActivityIndicator color={COLORS.primary} style={{ marginTop: 40 }} />
        ) : (
          teams.map((t) => (
            <TouchableOpacity
              key={t.id}
              testID={`team-${t.id}`}
              style={s.card}
              activeOpacity={0.85}
              onPress={() => router.push({ pathname: "/teams/[id]", params: { id: t.id } })}
            >
              <ImageBackground source={{ uri: t.cover }} style={s.cover} imageStyle={{ borderRadius: 16 }}>
                <LinearGradient
                  colors={["rgba(0,0,0,0.1)", "rgba(0,0,0,0.92)"]}
                  style={[StyleSheet.absoluteFillObject, { borderRadius: 16 }]}
                />
                <View style={s.body}>
                  <View style={s.sportPill}>
                    <Text style={s.sportPillText}>{t.sport}</Text>
                  </View>
                  <Text style={s.name} numberOfLines={1}>{t.name}</Text>
                  <Text style={s.location} numberOfLines={1}>{t.location}</Text>
                  <View style={s.footer}>
                    <Ionicons name="people" size={13} color={COLORS.primary} />
                    <Text style={s.footerText}>{t.members_count} members</Text>
                    <Text style={[s.footerText, { marginLeft: "auto", color: COLORS.text }]}>View →</Text>
                  </View>
                </View>
              </ImageBackground>
            </TouchableOpacity>
          ))
        )}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
  header: { backgroundColor: COLORS.bg, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  headerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 8, paddingVertical: 8 },
  backBtn: { width: 40, height: 40, justifyContent: "center", alignItems: "flex-start", paddingLeft: 8 },
  title: { color: COLORS.text, fontSize: 22, fontWeight: "900", letterSpacing: -0.3 },
  card: { borderRadius: 16, overflow: "hidden" },
  cover: { height: 170, justifyContent: "flex-end" },
  body: { padding: 14, gap: 4 },
  sportPill: { alignSelf: "flex-start", backgroundColor: "rgba(204,255,0,0.95)", paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, marginBottom: 4 },
  sportPillText: { color: "#0A0A0A", fontWeight: "900", fontSize: 9, letterSpacing: 0.8 },
  name: { color: "#fff", fontWeight: "900", fontSize: 18 },
  location: { color: COLORS.textDim, fontSize: 12 },
  footer: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 6 },
  footerText: { color: COLORS.primary, fontWeight: "800", fontSize: 12 },
});
