import { useCallback, useEffect, useState } from "react";
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Image, TextInput, ActivityIndicator,
  KeyboardAvoidingView, Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { api, COLORS } from "@/src/lib/api";

export default function ListingDetail() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [l, setL] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [pitch, setPitch] = useState("");
  const [applying, setApplying] = useState(false);
  const [applied, setApplied] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await api.sponsorListing(String(id));
      setL(r);
    } finally { setLoading(false); }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  const apply = async () => {
    if (!pitch.trim() || pitch.trim().length < 20) {
      setErr("Tell the brand why you're a fit (min 20 chars).");
      return;
    }
    setApplying(true);
    setErr(null);
    try {
      await api.applyToListing(String(id), pitch.trim());
      setApplied(true);
    } catch (e: any) {
      setErr(e?.message || "Apply failed");
    } finally { setApplying(false); }
  };

  if (loading || !l) {
    return (
      <View style={[s.root, { justifyContent: "center", alignItems: "center" }]}>
        <ActivityIndicator color={COLORS.primary} />
      </View>
    );
  }

  return (
    <View style={s.root} testID="listing-detail">
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <SafeAreaView edges={["top"]} style={s.header}>
          <TouchableOpacity testID="listing-back-btn" onPress={() => router.back()} style={s.backBtn}>
            <Ionicons name="chevron-back" size={26} color={COLORS.text} />
          </TouchableOpacity>
          <Text style={s.headerTitle} numberOfLines={1}>Apply</Text>
          <View style={{ width: 40 }} />
        </SafeAreaView>

        <ScrollView contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 24 }}>
          <View style={s.brandCard}>
            <Image source={{ uri: l.sponsor?.logo }} style={s.brandLogo} />
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                <Text style={s.brandName}>{l.sponsor?.name}</Text>
                {l.sponsor?.verified && <Ionicons name="checkmark-circle" size={14} color={COLORS.secondary} />}
              </View>
              <Text style={s.brandSub}>{l.sport} • {l.kind}</Text>
            </View>
          </View>

          <Text style={s.title}>{l.title}</Text>

          <View>
            <Text style={s.sectionLabel}>PERKS</Text>
            <View style={{ gap: 6 }}>
              {(l.perks || []).map((p: string) => (
                <View key={p} style={s.perkRow}>
                  <Ionicons name="checkmark-circle" size={16} color={COLORS.primary} />
                  <Text style={s.perkText}>{p}</Text>
                </View>
              ))}
            </View>
          </View>

          <View>
            <Text style={s.sectionLabel}>REQUIREMENTS</Text>
            <View style={{ gap: 6 }}>
              {(l.requirements || []).map((r: string) => (
                <View key={r} style={s.perkRow}>
                  <Ionicons name="ellipse" size={6} color={COLORS.textDim} />
                  <Text style={s.reqText}>{r}</Text>
                </View>
              ))}
            </View>
          </View>

          <View style={s.metaRow}>
            <View style={s.metaBox}>
              <Ionicons name="people-outline" size={14} color={COLORS.text} />
              <Text style={s.metaText}>{l.applicants_count} applied</Text>
            </View>
            <View style={s.metaBox}>
              <Ionicons name="time-outline" size={14} color={COLORS.warning} />
              <Text style={[s.metaText, { color: COLORS.warning }]}>{l.deadline}</Text>
            </View>
          </View>

          {applied ? (
            <View style={s.successBox}>
              <Ionicons name="checkmark-circle" size={48} color={COLORS.primary} />
              <Text style={s.successTitle}>Application sent!</Text>
              <Text style={s.successSub}>{l.sponsor?.name} will review your pitch. +5 Opportunity Score, +30 XP.</Text>
              <TouchableOpacity testID="listing-done-btn" style={s.doneBtn} onPress={() => router.back()}>
                <Text style={s.doneBtnText}>Back to Marketplace</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <>
              <Text style={s.sectionLabel}>YOUR PITCH</Text>
              <TextInput
                testID="apply-pitch-input"
                value={pitch}
                onChangeText={setPitch}
                placeholder="Why are you a fit for this opportunity? Share your story (20-500 chars)..."
                placeholderTextColor={COLORS.textDim}
                multiline
                maxLength={500}
                style={s.pitchInput}
              />
              {err && <Text style={s.errorText}>{err}</Text>}

              <TouchableOpacity
                testID="listing-apply-btn"
                style={[s.applyBtn, applying && { opacity: 0.7 }]}
                onPress={apply}
                disabled={applying}
                activeOpacity={0.85}
              >
                {applying ? <ActivityIndicator color="#0A0A0A" /> : (
                  <>
                    <Ionicons name="paper-plane" size={18} color="#0A0A0A" />
                    <Text style={s.applyBtnText}>Submit Application</Text>
                  </>
                )}
              </TouchableOpacity>
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
  header: { backgroundColor: COLORS.bg, borderBottomWidth: 1, borderBottomColor: COLORS.border, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 8, paddingVertical: 8 },
  backBtn: { width: 40, height: 40, justifyContent: "center", alignItems: "flex-start", paddingLeft: 8 },
  headerTitle: { color: COLORS.text, fontSize: 18, fontWeight: "900", letterSpacing: -0.3 },
  brandCard: { flexDirection: "row", alignItems: "center", gap: 12, padding: 12, backgroundColor: COLORS.bg2, borderRadius: 14, borderWidth: 1, borderColor: COLORS.border },
  brandLogo: { width: 48, height: 48, borderRadius: 12, backgroundColor: COLORS.surface },
  brandName: { color: COLORS.text, fontWeight: "900", fontSize: 15 },
  brandSub: { color: COLORS.textDim, fontSize: 11, marginTop: 2, textTransform: "capitalize" },
  title: { color: COLORS.text, fontSize: 24, fontWeight: "900", letterSpacing: -0.3, lineHeight: 28 },
  sectionLabel: { color: COLORS.textDim, fontSize: 10, letterSpacing: 1.5, fontWeight: "700", marginBottom: 8 },
  perkRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  perkText: { color: COLORS.text, fontSize: 14, fontWeight: "600" },
  reqText: { color: COLORS.textDim, fontSize: 13 },
  metaRow: { flexDirection: "row", gap: 16 },
  metaBox: { flexDirection: "row", alignItems: "center", gap: 4 },
  metaText: { color: COLORS.text, fontSize: 12, fontWeight: "700" },
  pitchInput: { backgroundColor: COLORS.surface, borderColor: COLORS.border, borderWidth: 1, borderRadius: 14, padding: 14, color: COLORS.text, fontSize: 14, minHeight: 120, textAlignVertical: "top" },
  errorText: { color: COLORS.accent, fontSize: 13, marginTop: 4 },
  applyBtn: { marginTop: 8, backgroundColor: COLORS.primary, borderRadius: 999, paddingVertical: 16, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  applyBtnText: { color: "#0A0A0A", fontWeight: "900", fontSize: 14, letterSpacing: 0.5, textTransform: "uppercase" },
  successBox: { alignItems: "center", padding: 24, gap: 8, backgroundColor: COLORS.bg2, borderRadius: 16, borderWidth: 1, borderColor: COLORS.primary, marginTop: 16 },
  successTitle: { color: COLORS.text, fontWeight: "900", fontSize: 20 },
  successSub: { color: COLORS.textDim, fontSize: 13, textAlign: "center", lineHeight: 18 },
  doneBtn: { marginTop: 8, paddingHorizontal: 24, paddingVertical: 12, borderRadius: 999, backgroundColor: COLORS.primary },
  doneBtnText: { color: "#0A0A0A", fontWeight: "900", fontSize: 13, letterSpacing: 0.5 },
});
