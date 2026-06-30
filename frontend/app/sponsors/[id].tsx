import { useCallback, useEffect, useState } from "react";
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Image, ImageBackground, ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useLocalSearchParams, useRouter } from "expo-router";
import { api, COLORS } from "@/src/lib/api";

export default function SponsorDetail() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [sp, setSp] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const r = await api.sponsor(String(id));
      setSp(r);
    } finally { setLoading(false); }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  if (loading || !sp) {
    return (
      <View style={[s.root, { justifyContent: "center", alignItems: "center" }]}>
        <ActivityIndicator color={COLORS.primary} />
      </View>
    );
  }

  return (
    <View style={s.root} testID="sponsor-detail">
      <ScrollView contentContainerStyle={{ paddingBottom: 60 }}>
        <ImageBackground source={{ uri: sp.cover }} style={s.cover}>
          <LinearGradient
            colors={["rgba(0,0,0,0.5)", "transparent", "rgba(10,10,10,1)"]}
            style={StyleSheet.absoluteFillObject}
          />
          <SafeAreaView edges={["top"]} style={{ flex: 1 }}>
            <TouchableOpacity testID="sponsor-back-btn" onPress={() => router.back()} style={s.backBtn}>
              <Ionicons name="chevron-back" size={26} color="#fff" />
            </TouchableOpacity>
            <View style={s.coverBody}>
              <Image source={{ uri: sp.logo }} style={s.logo} />
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 10 }}>
                <Text style={s.name}>{sp.name}</Text>
                {sp.verified && <Ionicons name="checkmark-circle" size={18} color={COLORS.secondary} />}
              </View>
              <Text style={s.tagline}>{sp.tagline}</Text>
            </View>
          </SafeAreaView>
        </ImageBackground>

        <View style={s.body}>
          <Text style={s.desc}>{sp.description}</Text>

          <Text style={s.sectionLabel}>OPEN LISTINGS ({sp.listings?.length || 0})</Text>
          <View style={{ gap: 10 }}>
            {(sp.listings || []).map((l: any) => (
              <TouchableOpacity
                key={l.id}
                testID={`brand-listing-${l.id}`}
                activeOpacity={0.85}
                onPress={() => router.push({ pathname: "/sponsors/listing/[id]", params: { id: l.id } })}
                style={s.listing}
              >
                <View style={{ flex: 1 }}>
                  <Text style={s.listingTitle}>{l.title}</Text>
                  <Text style={s.listingMeta}>{l.sport} • {l.applicants_count} applied</Text>
                </View>
                <View style={s.kindPill}>
                  <Text style={s.kindPillText}>{l.kind.toUpperCase()}</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={COLORS.textDim} />
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
  cover: { height: 280 },
  backBtn: { margin: 12, width: 40, height: 40, borderRadius: 20, backgroundColor: "rgba(0,0,0,0.5)", alignItems: "center", justifyContent: "center" },
  coverBody: { padding: 16, marginTop: "auto" },
  logo: { width: 64, height: 64, borderRadius: 14, backgroundColor: COLORS.surface, borderWidth: 2, borderColor: COLORS.bg },
  name: { color: "#fff", fontSize: 24, fontWeight: "900", letterSpacing: -0.3 },
  tagline: { color: COLORS.textDim, fontSize: 13, marginTop: 4 },
  body: { padding: 16, gap: 16 },
  desc: { color: COLORS.text, fontSize: 14, lineHeight: 20 },
  sectionLabel: { color: COLORS.textDim, fontSize: 11, letterSpacing: 1.5, fontWeight: "700" },
  listing: { flexDirection: "row", alignItems: "center", gap: 10, padding: 12, backgroundColor: COLORS.bg2, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border },
  listingTitle: { color: COLORS.text, fontWeight: "800", fontSize: 14 },
  listingMeta: { color: COLORS.textDim, fontSize: 11, marginTop: 2 },
  kindPill: { backgroundColor: "rgba(0,243,255,0.15)", paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  kindPillText: { color: COLORS.secondary, fontWeight: "900", fontSize: 9, letterSpacing: 0.8 },
});
