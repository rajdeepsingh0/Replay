import { useState } from "react";
import {
  View, Text, StyleSheet, TextInput, TouchableOpacity, ActivityIndicator,
  KeyboardAvoidingView, Platform, ScrollView,
} from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { COLORS } from "@/src/lib/api";
import { useAuth } from "@/src/lib/auth-context";

export default function Login() {
  const router = useRouter();
  const { login } = useAuth();
  const [email, setEmail] = useState("demo@replay.com");
  const [password, setPassword] = useState("Demo@123");
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const onSubmit = async () => {
    setErr(null);
    setLoading(true);
    try {
      await login(email.trim().toLowerCase(), password);
    } catch (e: any) {
      setErr(e.message || "Login failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView edges={["top", "bottom"]} style={s.root}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
          <TouchableOpacity testID="login-back-btn" onPress={() => router.back()} style={s.back}>
            <Ionicons name="chevron-back" size={28} color={COLORS.text} />
          </TouchableOpacity>

          <Text style={s.h1}>Welcome back.</Text>
          <Text style={s.sub}>Log back into RePlay to continue your streak.</Text>

          <View style={{ height: 32 }} />

          <Text style={s.label}>Email</Text>
          <TextInput
            testID="login-email-input"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            placeholder="you@replay.com"
            placeholderTextColor={COLORS.textDim}
            style={s.input}
          />

          <Text style={[s.label, { marginTop: 16 }]}>Password</Text>
          <TextInput
            testID="login-password-input"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            placeholder="••••••••"
            placeholderTextColor={COLORS.textDim}
            style={s.input}
          />

          {err && (
            <Text testID="login-error" style={s.err}>{err}</Text>
          )}

          <TouchableOpacity
            testID="login-submit-btn"
            style={[s.primary, loading && { opacity: 0.7 }]}
            disabled={loading}
            onPress={onSubmit}
          >
            {loading ? <ActivityIndicator color="#0A0A0A" /> : <Text style={s.primaryText}>Log In</Text>}
          </TouchableOpacity>

          <View style={s.footerRow}>
            <Text style={s.sub}>New to RePlay? </Text>
            <TouchableOpacity testID="login-go-signup" onPress={() => router.replace("/(auth)/signup")}>
              <Text style={s.linkText}>Create account</Text>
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
  back: { marginBottom: 24, width: 40, height: 40, justifyContent: "center" },
  h1: { color: COLORS.text, fontSize: 32, fontWeight: "900", letterSpacing: -0.5 },
  sub: { color: COLORS.textDim, fontSize: 14, marginTop: 6 },
  label: { color: COLORS.textDim, fontSize: 11, textTransform: "uppercase", letterSpacing: 1.5, fontWeight: "700", marginBottom: 8 },
  input: {
    backgroundColor: COLORS.surface, borderColor: COLORS.border, borderWidth: 1,
    borderRadius: 14, paddingHorizontal: 16, paddingVertical: 14, color: COLORS.text, fontSize: 15,
  },
  err: { color: COLORS.accent, marginTop: 14, fontSize: 13 },
  primary: {
    marginTop: 28, backgroundColor: COLORS.primary, borderRadius: 999, paddingVertical: 16, alignItems: "center",
  },
  primaryText: { color: "#0A0A0A", fontWeight: "900", fontSize: 15, letterSpacing: 0.5, textTransform: "uppercase" },
  footerRow: { flexDirection: "row", justifyContent: "center", marginTop: 24 },
  linkText: { color: COLORS.primary, fontWeight: "800", fontSize: 14 },
});
