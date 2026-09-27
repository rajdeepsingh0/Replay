import { useState } from "react";
import {
  View, Text, StyleSheet, TouchableOpacity, TextInput, ScrollView, ActivityIndicator,
  KeyboardAvoidingView, Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { api, COLORS, SPORTS } from "@/src/lib/api";

const SPORT_OPTS = SPORTS.filter((s) => s !== "All");

export default function GoLive() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [sport, setSport] = useState("Football");
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const start = async () => {
    if (title.trim().length < 4) {
      setErr("Give your stream a title (min 4 chars)");
      return;
    }
    setLoading(true);
    setErr(null);
    try {
      const r = await api.liveSchedule({ title: title.trim(), sport });
      router.replace({ pathname: "/live/[id]", params: { id: r.id } });
    } catch (e: any) {
      setErr(e?.message || "Could not start");
    } finally { setLoading(false); }
  };

  return (
    <View style={s.root} testID="go-live-screen">
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <SafeAreaView edges={["top"]} style={s.header}>
          <TouchableOpacity testID="golive-back-btn" onPress={() => router.back()} style={s.backBtn}>
            <Ionicons name="close" size={26} color={COLORS.text} />
          </TouchableOpacity>
          <Text style={s.title}>Go Live</Text>
          <View style={{ width: 40 }} />
        </SafeAreaView>

        <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 60, gap: 18 }}>
          <View style={s.hero}>
            <View style={s.livePulse} />
            <Text style={s.heroText}>You're about to go live. Ball. Talk. Coach. Viewers see it in real-time.</Text>
          </View>

          <View>
            <Text style={s.label}>Stream Title</Text>
            <TextInput
              testID="golive-title-input"
              value={title}
              onChangeText={setTitle}
              placeholder="What are you streaming? e.g. Freestyle sesh + Q&A"
              placeholderTextColor={COLORS.textDim}
              style={s.input}
              maxLength={80}
            />
          </View>

          <View>
            <Text style={s.label}>Sport</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8, paddingVertical: 4 }} style={{ marginHorizontal: -4 }}>
              {SPORT_OPTS.map((sp) => {
                const active = sp === sport;
                return (
                  <TouchableOpacity
                    key={sp}
                    testID={`golive-sport-${sp.toLowerCase().replace(/\s/g, "-")}`}
                    onPress={() => setSport(sp)}
                    style={[s.chip, active && s.chipActive]}
                  >
                    <Text style={[s.chipText, active && s.chipTextActive]}>{sp}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>

          <View style={s.notice}>
            <Ionicons name="information-circle" size={16} color={COLORS.warning} />
            <Text style={s.noticeText}>
              Real broadcasting needs a streaming provider (Mux / 100ms / AWS IVS). Playbook screen is wired — plug in provider keys to broadcast from your camera.
            </Text>
          </View>

          {err && <Text style={s.err}>{err}</Text>}

          <TouchableOpacity
            testID="golive-start-btn"
            style={[s.startBtn, loading && { opacity: 0.7 }]}
            onPress={start}
            disabled={loading}
            activeOpacity={0.85}
          >
            {loading ? <ActivityIndicator color="#fff" /> : (
              <>
                <View style={s.startDot} />
                <Text style={s.startText}>Start Live Stream</Text>
              </>
            )}
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 8, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  backBtn: { width: 40, height: 40, justifyContent: "center", alignItems: "flex-start", paddingLeft: 8 },
  title: { color: COLORS.text, fontSize: 22, fontWeight: "900", letterSpacing: -0.3 },
  hero: { flexDirection: "row", alignItems: "center", gap: 10, padding: 14, backgroundColor: "rgba(255,0,85,0.08)", borderRadius: 14, borderWidth: 1, borderColor: "rgba(255,0,85,0.3)" },
  livePulse: { width: 12, height: 12, borderRadius: 6, backgroundColor: COLORS.accent },
  heroText: { color: COLORS.text, fontSize: 13, lineHeight: 18, flex: 1 },
  label: { color: COLORS.textDim, fontSize: 11, letterSpacing: 1.5, fontWeight: "700", marginBottom: 8, textTransform: "uppercase" },
  input: { backgroundColor: COLORS.surface, borderColor: COLORS.border, borderWidth: 1, borderRadius: 14, paddingHorizontal: 16, paddingVertical: 14, color: COLORS.text, fontSize: 15 },
  chip: { paddingHorizontal: 14, height: 34, borderRadius: 999, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface, justifyContent: "center", flexShrink: 0 },
  chipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  chipText: { color: COLORS.textDim, fontWeight: "700", fontSize: 12 },
  chipTextActive: { color: "#0A0A0A" },
  notice: { flexDirection: "row", alignItems: "flex-start", gap: 8, padding: 12, backgroundColor: "rgba(255,184,0,0.08)", borderRadius: 12, borderWidth: 1, borderColor: "rgba(255,184,0,0.3)" },
  noticeText: { color: COLORS.text, fontSize: 11, lineHeight: 15, flex: 1 },
  err: { color: COLORS.accent, fontSize: 13 },
  startBtn: { marginTop: 8, backgroundColor: COLORS.accent, borderRadius: 999, paddingVertical: 16, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10 },
  startDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: "#fff" },
  startText: { color: "#fff", fontWeight: "900", fontSize: 15, letterSpacing: 0.5, textTransform: "uppercase" },
});
