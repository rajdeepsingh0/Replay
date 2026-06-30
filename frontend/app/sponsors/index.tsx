import { useCallback, useEffect, useState } from "react";
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Image, ImageBackground, ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { api, COLORS } from "@/src/lib/api";

export default function SponsorsIndex() {
  const router = useRouter();
  const [sponsors, setSponsors] = useState<any[]>([]);
  const [listings, setListings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const [sps, ls] = await Promise.all([api.sponsors(), api.sponsorListings()]);
      setSponsors(sps);
      setListings(ls);
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  return (
    <View style={s.root} testID="sponsors-screen">
      <SafeAreaView edges={["top"]} style={s.header}>
        <View style={s.headerRow}>
          <TouchableOpacity testID="sponsors-back-btn" onPress={() => router.back()} style={s.backBtn}>
            <Ionicons name="chevron-back" size={26} color={COLORS.text} />
          </TouchableOpacity>
          <Text style={s.title}>Sponsor Marketplace</Text>
          <View style={{ width: 40 }} />
        </View>
      </SafeAreaView>

      <ScrollView contentContainerStyle={{ paddingBottom: 120 }}>
        {loading ? (
          <ActivityIndicator color={COLORS.primary} style={{ marginTop: 40 }} />
        ) : (
          <>
            {/* Brand Pages */}
            <View style={s.section}>
              <View style={s.sectionHeader}>
                <Text style={s.sectionTitle}>Brand Pages</Text>
                <Text style={s.sectionMeta}>{sponsors.length} brands</Text>
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 10, paddingHorizontal: 16, paddingVertical: 4 }}>
                {sponsors.map((sp) => (
                  <TouchableOpacity
                    key={sp.id}
                    testID={`sponsor-${sp.id}`}
                    style={s.brandCard}
                    activeOpacity={0.85}
                    onPress={() => router.push({ pathname: "/sponsors/[id]", params: { id: sp.id } })}
                  >
                    <Image source={{ uri: sp.logo }} style={s.brandLogo} />
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                      <Text style={s.brandName} numberOfLines={1}>{sp.name}</Text>
                      {sp.verified && <Ionicons name="checkmark-circle" size={12} color={COLORS.secondary} />}
                    </View>
                    <Text style={s.brandTag} numberOfLines={2}>{sp.tagline}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>

            {/* Active Listings */}
            <View style={s.section}>
              <View style={s.sectionHeader}>
                <Text style={s.sectionTitle}>Open Opportunities</Text>
                <Text style={s.sectionMeta}>{listings.length} listings</Text>
              </View>
              <View style={{ paddingHorizontal: 16, gap: 12 }}>
                {listings.map((l) => (
                  <TouchableOpacity
                    key={l.id}
                    testID={`listing-${l.id}`}
                    activeOpacity={0.85}
                    style={s.listingCard}
                    onPress={() => router.push({ pathname: "/sponsors/listing/[id]", params: { id: l.id } })}
                  >
                    <View style={s.listingHeader}>
                      <Image source={{ uri: l.sponsor?.logo }} style={s.listingLogo} />
                      <View style={{ flex: 1 }}>
                        <Text style={s.listingTitle} numberOfLines={1}>{l.title}</Text>
                        <Text style={s.listingSponsor} numberOfLines={1}>{l.sponsor?.name} • {l.sport}</Text>
                      </View>
                      <View style={s.kindPill}>
                        <Text style={s.kindPillText}>{l.kind.toUpperCase()}</Text>
                      </View>
                    </View>
                    <View style={s.perksRow}>
                      {(l.perks || []).slice(0, 2).map((p: string) => (
                        <View key={p} style={s.perkChip}>
                          <Ionicons name="gift-outline" size={11} color={COLORS.primary} />
                          <Text style={s.perkText} numberOfLines={1}>{p}</Text>
                        </View>
                      ))}
                    </View>
                    <View style={s.listingFooter}>
                      <View style={s.listingFooterItem}>
                        <Ionicons name="people-outline" size={11} color={COLORS.textDim} />
                        <Text style={s.listingFooterText}>{l.applicants_count} applied</Text>
                      </View>
                      <View style={s.listingFooterItem}>
                        <Ionicons name="time-outline" size={11} color={COLORS.warning} />
                        <Text style={[s.listingFooterText, { color: COLORS.warning }]}>{l.deadline}</Text>
                      </View>
                      <Text style={s.applyArrow}>Apply →</Text>
                    </View>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          </>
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
  title: { color: COLORS.text, fontSize: 20, fontWeight: "900", letterSpacing: -0.3 },
  section: { marginTop: 16 },
  sectionHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", paddingHorizontal: 16, marginBottom: 12 },
  sectionTitle: { color: COLORS.text, fontSize: 18, fontWeight: "900" },
  sectionMeta: { color: COLORS.textDim, fontSize: 11, textTransform: "uppercase", letterSpacing: 1, fontWeight: "700" },
  brandCard: { width: 150, padding: 14, gap: 6, backgroundColor: COLORS.bg2, borderRadius: 14, borderWidth: 1, borderColor: COLORS.border, alignItems: "center" },
  brandLogo: { width: 48, height: 48, borderRadius: 12, backgroundColor: COLORS.surface, marginBottom: 4 },
  brandName: { color: COLORS.text, fontWeight: "800", fontSize: 13 },
  brandTag: { color: COLORS.textDim, fontSize: 10, textAlign: "center", lineHeight: 13 },
  listingCard: { backgroundColor: COLORS.bg2, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: COLORS.border, gap: 10 },
  listingHeader: { flexDirection: "row", alignItems: "center", gap: 10 },
  listingLogo: { width: 40, height: 40, borderRadius: 10, backgroundColor: COLORS.surface },
  listingTitle: { color: COLORS.text, fontWeight: "900", fontSize: 14 },
  listingSponsor: { color: COLORS.textDim, fontSize: 11, marginTop: 2 },
  kindPill: { backgroundColor: "rgba(0,243,255,0.15)", paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, borderWidth: 1, borderColor: "rgba(0,243,255,0.4)" },
  kindPillText: { color: COLORS.secondary, fontWeight: "900", fontSize: 9, letterSpacing: 0.8 },
  perksRow: { flexDirection: "row", gap: 6, flexWrap: "wrap" },
  perkChip: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: "rgba(204,255,0,0.1)", paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999, maxWidth: "55%" },
  perkText: { color: COLORS.primary, fontWeight: "700", fontSize: 10 },
  listingFooter: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 4 },
  listingFooterItem: { flexDirection: "row", alignItems: "center", gap: 3 },
  listingFooterText: { color: COLORS.textDim, fontSize: 11, fontWeight: "700" },
  applyArrow: { color: COLORS.primary, fontWeight: "900", fontSize: 12, marginLeft: "auto" },
});
