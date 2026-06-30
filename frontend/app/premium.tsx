import { useCallback, useEffect, useState } from "react";
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, Platform, Linking,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useLocalSearchParams, useRouter } from "expo-router";
import { api, COLORS } from "@/src/lib/api";
import { useAuth } from "@/src/lib/auth-context";

const PERKS = [
  { icon: "checkmark-circle", text: "Verified Athlete Badge (auto-applied)" },
  { icon: "trending-up", text: "Boosted profile in Explore + Opportunity Score" },
  { icon: "rocket", text: "Priority on sponsor & scout shortlists" },
  { icon: "analytics", text: "Advanced analytics on your highlights" },
  { icon: "color-palette", text: "Exclusive profile themes & cover frames" },
  { icon: "trophy", text: "Premium-only daily challenges with bigger XP" },
];

export default function Premium() {
  const router = useRouter();
  const { user, refresh } = useAuth();
  const params = useLocalSearchParams<{ status?: string; session_id?: string }>();
  const [polling, setPolling] = useState(false);
  const [pollMsg, setPollMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (params.status === "success" && params.session_id) {
      pollStatus(String(params.session_id));
    } else if (params.status === "cancel") {
      setPollMsg("Payment cancelled. No charge was made.");
    }
  }, [params.status, params.session_id]);

  const pollStatus = useCallback(async (sessionId: string) => {
    setPolling(true);
    setPollMsg("Confirming payment...");
    let attempts = 0;
    const maxAttempts = 12; // ~60s
    const intervalMs = 5000;
    const tick = async () => {
      attempts++;
      try {
        const st = await api.premiumStatus(sessionId);
        if (st.payment_status === "paid") {
          setPolling(false);
          setPollMsg("🎉 Welcome to RePlay Premium!");
          await refresh();
          return;
        }
        if (st.status === "expired") {
          setPolling(false);
          setPollMsg("Checkout expired. Try again.");
          return;
        }
        if (attempts >= maxAttempts) {
          setPolling(false);
          setPollMsg("Still processing. Refresh in a minute to confirm.");
          return;
        }
        setTimeout(tick, intervalMs);
      } catch (e: any) {
        setPolling(false);
        setPollMsg(e?.message || "Could not confirm payment");
      }
    };
    tick();
  }, [refresh]);

  const startCheckout = async () => {
    setErr(null);
    setLoading(true);
    try {
      const origin =
        Platform.OS === "web" && typeof window !== "undefined"
          ? window.location.origin
          : process.env.EXPO_PUBLIC_BACKEND_URL!;
      const r = await api.premiumCheckout(origin);
      if (Platform.OS === "web") {
        window.location.href = r.url;
      } else {
        await Linking.openURL(r.url);
      }
    } catch (e: any) {
      setErr(e?.message || "Could not start checkout");
    } finally { setLoading(false); }
  };

  const isPremium = user?.premium;

  return (
    <View style={s.root} testID="premium-screen">
      <LinearGradient
        colors={["#0A0A0A", "#1A1A1A", "#0A0A0A"]}
        style={StyleSheet.absoluteFillObject}
      />
      <SafeAreaView edges={["top"]} style={s.header}>
        <TouchableOpacity testID="premium-back-btn" onPress={() => router.back()} style={s.backBtn}>
          <Ionicons name="close" size={26} color={COLORS.text} />
        </TouchableOpacity>
      </SafeAreaView>

      <ScrollView contentContainerStyle={{ padding: 24, paddingBottom: 80 }}>
        <View style={s.hero}>
          <LinearGradient
            colors={[COLORS.primary, COLORS.secondary]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={s.crownWrap}
          >
            <Ionicons name="diamond" size={36} color="#0A0A0A" />
          </LinearGradient>
          <Text style={s.tagSmall}>REPLAY</Text>
          <Text style={s.tagBig}>PREMIUM</Text>
          <Text style={s.tagSub}>
            Stand out. Get noticed. Land deals.
          </Text>
        </View>

        {pollMsg && (
          <View style={s.banner}>
            {polling && <ActivityIndicator color={COLORS.primary} />}
            <Text style={s.bannerText}>{pollMsg}</Text>
          </View>
        )}

        {isPremium && !pollMsg && (
          <View style={[s.banner, { borderColor: COLORS.primary }]}>
            <Ionicons name="checkmark-circle" size={20} color={COLORS.primary} />
            <Text style={s.bannerText}>You are RePlay Premium. Renews monthly.</Text>
          </View>
        )}

        <View style={s.priceBox}>
          <Text style={s.priceCurrency}>$</Text>
          <Text style={s.priceAmount}>2.99</Text>
          <Text style={s.pricePeriod}>/month</Text>
        </View>
        <Text style={s.priceNote}>Cancel anytime. Test mode pricing (~₹299/mo when live).</Text>

        <View style={s.perksList}>
          {PERKS.map((p, i) => (
            <View key={i} style={s.perkRow}>
              <View style={s.perkIcon}>
                <Ionicons name={p.icon as any} size={18} color={COLORS.primary} />
              </View>
              <Text style={s.perkText}>{p.text}</Text>
            </View>
          ))}
        </View>

        {err && <Text style={s.errorText}>{err}</Text>}

        {!isPremium && (
          <TouchableOpacity
            testID="premium-upgrade-btn"
            style={[s.upgradeBtn, loading && { opacity: 0.7 }]}
            onPress={startCheckout}
            disabled={loading || polling}
            activeOpacity={0.85}
          >
            {loading ? <ActivityIndicator color="#0A0A0A" /> : (
              <>
                <Ionicons name="rocket" size={18} color="#0A0A0A" />
                <Text style={s.upgradeBtnText}>Upgrade to Premium</Text>
              </>
            )}
          </TouchableOpacity>
        )}

        <Text style={s.legal}>
          Payments are processed securely by Stripe. By upgrading you agree to our Terms of Service & Privacy Policy.
        </Text>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
  header: { paddingHorizontal: 8, paddingTop: 8 },
  backBtn: { width: 40, height: 40, justifyContent: "center", alignItems: "flex-start", paddingLeft: 8 },
  hero: { alignItems: "center", gap: 6, marginBottom: 24 },
  crownWrap: { width: 80, height: 80, borderRadius: 24, alignItems: "center", justifyContent: "center", marginBottom: 12 },
  tagSmall: { color: COLORS.textDim, fontSize: 11, letterSpacing: 3, fontWeight: "700" },
  tagBig: { color: COLORS.text, fontSize: 44, fontWeight: "900", letterSpacing: -1, marginTop: -2 },
  tagSub: { color: COLORS.textDim, fontSize: 14, textAlign: "center", marginTop: 4, lineHeight: 20 },
  banner: { flexDirection: "row", alignItems: "center", gap: 10, padding: 12, backgroundColor: COLORS.bg2, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border, marginBottom: 16 },
  bannerText: { color: COLORS.text, fontWeight: "700", fontSize: 13, flex: 1 },
  priceBox: { flexDirection: "row", alignItems: "flex-end", justifyContent: "center", gap: 4, marginBottom: 4 },
  priceCurrency: { color: COLORS.textDim, fontSize: 22, fontWeight: "900", marginBottom: 16 },
  priceAmount: { color: COLORS.primary, fontSize: 64, fontWeight: "900", letterSpacing: -2 },
  pricePeriod: { color: COLORS.textDim, fontSize: 16, fontWeight: "700", marginBottom: 18 },
  priceNote: { color: COLORS.textDim, fontSize: 11, textAlign: "center", marginBottom: 28 },
  perksList: { gap: 14, marginBottom: 24 },
  perkRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  perkIcon: { width: 36, height: 36, borderRadius: 10, backgroundColor: "rgba(204,255,0,0.12)", alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "rgba(204,255,0,0.3)" },
  perkText: { color: COLORS.text, fontSize: 14, fontWeight: "600", flex: 1, lineHeight: 19 },
  errorText: { color: COLORS.accent, fontSize: 13, textAlign: "center", marginBottom: 12 },
  upgradeBtn: { backgroundColor: COLORS.primary, borderRadius: 999, paddingVertical: 16, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  upgradeBtnText: { color: "#0A0A0A", fontWeight: "900", fontSize: 15, letterSpacing: 0.5, textTransform: "uppercase" },
  legal: { color: COLORS.textDim, fontSize: 10, textAlign: "center", marginTop: 20, lineHeight: 15, paddingHorizontal: 16 },
});
