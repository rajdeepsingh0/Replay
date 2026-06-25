import { View, Text, StyleSheet, TouchableOpacity, ImageBackground, Dimensions } from "react-native";
import { useRouter } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { COLORS } from "@/src/lib/api";
import { SafeAreaView } from "react-native-safe-area-context";

const { height } = Dimensions.get("window");

export default function Welcome() {
  const router = useRouter();
  return (
    <View style={s.root}>
      <ImageBackground
        source={{ uri: "https://images.unsplash.com/photo-1517747614396-d21a78b850e8?w=1200" }}
        style={s.bg}
        imageStyle={{ opacity: 0.55 }}
      >
        <LinearGradient
          colors={["rgba(10,10,10,0.2)", "rgba(10,10,10,0.85)", "#0A0A0A"]}
          locations={[0, 0.55, 1]}
          style={StyleSheet.absoluteFillObject}
        />
        <SafeAreaView edges={["top", "bottom"]} style={{ flex: 1, justifyContent: "space-between" }}>
          <View style={s.top}>
            <View style={s.brandRow}>
              <View style={s.logoMark}>
                <Text style={s.logoMarkText}>R</Text>
              </View>
              <Text style={s.brand}>RePlay</Text>
            </View>
            <Text style={s.tagline}>Every Play. Every Player. Every Opportunity.</Text>
          </View>

          <View style={s.bottom}>
            <Text style={s.h1}>The home of{"\n"}grassroots sports.</Text>
            <Text style={s.sub}>Short clips. Real athletes. Real opportunities — from your district to the world stage.</Text>

            <View style={s.ctaRow}>
              <TouchableOpacity
                testID="welcome-signup-btn"
                style={s.primary}
                onPress={() => router.push("/(auth)/signup")}
                activeOpacity={0.85}
              >
                <Text style={s.primaryText}>Get Started</Text>
              </TouchableOpacity>
              <TouchableOpacity
                testID="welcome-login-btn"
                style={s.secondary}
                onPress={() => router.push("/(auth)/login")}
                activeOpacity={0.85}
              >
                <Text style={s.secondaryText}>I have an account</Text>
              </TouchableOpacity>
            </View>
            <Text style={s.demoHint}>Demo login • demo@replay.com / Demo@123</Text>
          </View>
        </SafeAreaView>
      </ImageBackground>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
  bg: { flex: 1, minHeight: height },
  top: { paddingHorizontal: 24, paddingTop: 12 },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  logoMark: {
    width: 36, height: 36, borderRadius: 10, backgroundColor: COLORS.primary,
    alignItems: "center", justifyContent: "center",
  },
  logoMarkText: { color: "#0A0A0A", fontWeight: "900", fontSize: 20 },
  brand: { color: COLORS.text, fontWeight: "900", fontSize: 22, letterSpacing: 0.5 },
  tagline: { color: COLORS.textDim, marginTop: 10, fontSize: 13, letterSpacing: 0.3 },
  bottom: { paddingHorizontal: 24, paddingBottom: 28, gap: 16 },
  h1: { color: COLORS.text, fontSize: 38, fontWeight: "900", lineHeight: 42, letterSpacing: -0.5 },
  sub: { color: COLORS.textDim, fontSize: 15, lineHeight: 22 },
  ctaRow: { gap: 12, marginTop: 8 },
  primary: {
    backgroundColor: COLORS.primary, borderRadius: 999, paddingVertical: 16, alignItems: "center",
    shadowColor: COLORS.primary, shadowOpacity: 0.45, shadowRadius: 18, shadowOffset: { width: 0, height: 0 }, elevation: 8,
  },
  primaryText: { color: "#0A0A0A", fontWeight: "900", fontSize: 15, letterSpacing: 0.5, textTransform: "uppercase" },
  secondary: {
    borderColor: COLORS.border, borderWidth: 1, borderRadius: 999, paddingVertical: 16, alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.04)",
  },
  secondaryText: { color: COLORS.text, fontWeight: "700", fontSize: 14 },
  demoHint: { color: COLORS.textDim, fontSize: 11, textAlign: "center", marginTop: 4 },
});
