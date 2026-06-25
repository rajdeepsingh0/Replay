import { useState } from "react";
import {
  View, Text, StyleSheet, TextInput, TouchableOpacity, ActivityIndicator,
  KeyboardAvoidingView, Platform, ScrollView,
} from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { COLORS, SPORTS } from "@/src/lib/api";
import { useAuth } from "@/src/lib/auth-context";

const SPORT_OPTIONS = SPORTS.filter((s) => s !== "All");

export default function Signup() {
  const router = useRouter();
  const { signup } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [sport, setSport] = useState("Football");
  const [position, setPosition] = useState("");
  const [location, setLocation] = useState("");
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const onSubmit = async () => {
    setErr(null);
    if (!name.trim() || !email.trim() || password.length < 6) {
      setErr("Fill all fields. Password min 6 chars.");
      return;
    }
    setLoading(true);
    try {
      await signup({
        full_name: name.trim(),
        email: email.trim().toLowerCase(),
        password,
        sport,
        position: position.trim() || null,
        location: location.trim() || "India",
      });
    } catch (e: any) {
      setErr(e.message || "Signup failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView edges={["top", "bottom"]} style={s.root}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
          <TouchableOpacity testID="signup-back-btn" onPress={() => router.back()} style={s.back}>
            <Ionicons name="chevron-back" size={28} color={COLORS.text} />
          </TouchableOpacity>

          <Text style={s.h1}>Claim your{"\n"}athlete profile.</Text>
          <Text style={s.sub}>Get discovered. Earn XP. Land opportunities.</Text>

          <View style={{ height: 28 }} />

          <Text style={s.label}>Full name</Text>
          <TextInput testID="signup-name-input" value={name} onChangeText={setName}
            placeholder="Arjun Sharma" placeholderTextColor={COLORS.textDim} style={s.input} />

          <Text style={[s.label, { marginTop: 14 }]}>Email</Text>
          <TextInput testID="signup-email-input" value={email} onChangeText={setEmail}
            autoCapitalize="none" keyboardType="email-address"
            placeholder="you@replay.com" placeholderTextColor={COLORS.textDim} style={s.input} />

          <Text style={[s.label, { marginTop: 14 }]}>Password</Text>
          <TextInput testID="signup-password-input" value={password} onChangeText={setPassword}
            secureTextEntry placeholder="At least 6 characters" placeholderTextColor={COLORS.textDim} style={s.input} />

          <Text style={[s.label, { marginTop: 18 }]}>Primary sport</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8, paddingVertical: 4 }} style={{ marginHorizontal: -4 }}>
            {SPORT_OPTIONS.map((sp) => {
              const active = sp === sport;
              return (
                <TouchableOpacity
                  key={sp}
                  testID={`signup-sport-${sp.toLowerCase().replace(/\s/g, "-")}`}
                  onPress={() => setSport(sp)}
                  style={[s.chip, active && s.chipActive]}
                  activeOpacity={0.85}
                >
                  <Text style={[s.chipText, active && s.chipTextActive]}>{sp}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <Text style={[s.label, { marginTop: 18 }]}>Position (optional)</Text>
          <TextInput testID="signup-position-input" value={position} onChangeText={setPosition}
            placeholder="e.g. Striker, Point Guard" placeholderTextColor={COLORS.textDim} style={s.input} />

          <Text style={[s.label, { marginTop: 14 }]}>Location</Text>
          <TextInput testID="signup-location-input" value={location} onChangeText={setLocation}
            placeholder="e.g. Mumbai, India" placeholderTextColor={COLORS.textDim} style={s.input} />

          {err && <Text testID="signup-error" style={s.err}>{err}</Text>}

          <TouchableOpacity testID="signup-submit-btn" style={[s.primary, loading && { opacity: 0.7 }]}
            disabled={loading} onPress={onSubmit}>
            {loading ? <ActivityIndicator color="#0A0A0A" /> : <Text style={s.primaryText}>Create Account</Text>}
          </TouchableOpacity>

          <View style={s.footerRow}>
            <Text style={s.sub}>Already a player? </Text>
            <TouchableOpacity testID="signup-go-login" onPress={() => router.replace("/(auth)/login")}>
              <Text style={s.linkText}>Log in</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
  scroll: { padding: 24, paddingTop: 12, flexGrow: 1 },
  back: { marginBottom: 16, width: 40, height: 40, justifyContent: "center" },
  h1: { color: COLORS.text, fontSize: 32, fontWeight: "900", letterSpacing: -0.5, lineHeight: 36 },
  sub: { color: COLORS.textDim, fontSize: 14, marginTop: 6 },
  label: { color: COLORS.textDim, fontSize: 11, textTransform: "uppercase", letterSpacing: 1.5, fontWeight: "700", marginBottom: 8 },
  input: {
    backgroundColor: COLORS.surface, borderColor: COLORS.border, borderWidth: 1,
    borderRadius: 14, paddingHorizontal: 16, paddingVertical: 14, color: COLORS.text, fontSize: 15,
  },
  chip: {
    paddingHorizontal: 16, height: 36, borderRadius: 999, borderWidth: 1,
    borderColor: COLORS.border, backgroundColor: COLORS.surface, justifyContent: "center", flexShrink: 0,
  },
  chipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  chipText: { color: COLORS.textDim, fontWeight: "700", fontSize: 13 },
  chipTextActive: { color: "#0A0A0A" },
  err: { color: COLORS.accent, marginTop: 14, fontSize: 13 },
  primary: { marginTop: 28, backgroundColor: COLORS.primary, borderRadius: 999, paddingVertical: 16, alignItems: "center" },
  primaryText: { color: "#0A0A0A", fontWeight: "900", fontSize: 15, letterSpacing: 0.5, textTransform: "uppercase" },
  footerRow: { flexDirection: "row", justifyContent: "center", marginTop: 24, marginBottom: 24 },
  linkText: { color: COLORS.primary, fontWeight: "800", fontSize: 14 },
});
