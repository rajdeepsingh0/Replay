import { useState } from "react";
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput,
  Image, ActivityIndicator, KeyboardAvoidingView, Platform,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import { api, COLORS, SPORTS } from "@/src/lib/api";

const SAMPLE_THUMBS = [
  "https://images.unsplash.com/photo-1546519638-68e109498ffc?w=800",
  "https://images.unsplash.com/photo-1551958219-acbc608c6377?w=800",
  "https://images.unsplash.com/photo-1571019613454-1cb2f99b2d8b?w=800",
  "https://images.unsplash.com/photo-1574629810360-7efbbe195018?w=800",
  "https://images.unsplash.com/photo-1517466787929-bc90951d0974?w=800",
  "https://images.unsplash.com/photo-1593341646782-e0b495cff86d?w=800",
];

export default function Upload() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState<1 | 2>(1);
  const [thumbnail, setThumbnail] = useState<string | null>(null);
  const [duration, setDuration] = useState(15);
  const [sport, setSport] = useState("Football");
  const [caption, setCaption] = useState("");
  const [hashtags, setHashtags] = useState("skills, training");
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pickFromGallery = async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (perm.status !== "granted") {
        setError("Gallery permission denied. Pick a sample below or open Settings.");
        return;
      }
      const r = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        quality: 0.7,
        base64: true,
      });
      if (!r.canceled && r.assets[0]) {
        setThumbnail(`data:image/jpeg;base64,${r.assets[0].base64}`);
        setStep(2);
      }
    } catch (e: any) {
      setError(e.message || "Could not pick media");
    }
  };

  const pickSample = (uri: string) => {
    setThumbnail(uri);
    setStep(2);
  };

  const publish = async () => {
    if (!thumbnail || !caption.trim()) {
      setError("Add a caption to continue");
      return;
    }
    setPublishing(true);
    setError(null);
    try {
      await api.createVideo({
        caption: caption.trim(),
        sport,
        hashtags: hashtags.split(/[,\s#]+/).map((h) => h.trim()).filter(Boolean),
        thumbnail_url: thumbnail,
        duration,
      });
      // reset and go to feed
      setThumbnail(null);
      setCaption("");
      setHashtags("skills, training");
      setStep(1);
      router.replace("/(tabs)/feed");
    } catch (e: any) {
      setError(e.message || "Upload failed");
    } finally {
      setPublishing(false);
    }
  };

  if (step === 1) {
    return (
      <SafeAreaView edges={["top"]} style={s.root} testID="upload-screen">
        <View style={s.header}>
          <Text style={s.title}>Create</Text>
          <Text style={s.sub}>Pick a clip to drop on the feed.</Text>
        </View>
        <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 120 }}>
          <TouchableOpacity testID="upload-record-btn" style={s.bigTile} activeOpacity={0.85} onPress={pickFromGallery}>
            <View style={[s.tileIcon, { backgroundColor: COLORS.primary }]}>
              <Ionicons name="videocam" size={28} color="#0A0A0A" />
            </View>
            <Text style={s.tileTitle}>Record now</Text>
            <Text style={s.tileSub}>Coming soon — uses gallery for now</Text>
          </TouchableOpacity>

          <TouchableOpacity testID="upload-gallery-btn" style={s.bigTile} activeOpacity={0.85} onPress={pickFromGallery}>
            <View style={[s.tileIcon, { backgroundColor: COLORS.secondary }]}>
              <Ionicons name="images" size={26} color="#0A0A0A" />
            </View>
            <Text style={s.tileTitle}>Upload from gallery</Text>
            <Text style={s.tileSub}>Pick a thumbnail / first frame</Text>
          </TouchableOpacity>

          {error && <Text style={s.err}>{error}</Text>}

          <Text style={[s.section, { marginTop: 20 }]}>OR PICK A SAMPLE CLIP</Text>
          <View style={s.sampleGrid}>
            {SAMPLE_THUMBS.map((u) => (
              <TouchableOpacity
                key={u}
                testID={`upload-sample-${u.slice(-12)}`}
                style={s.sampleTile}
                activeOpacity={0.85}
                onPress={() => pickSample(u)}
              >
                <Image source={{ uri: u }} style={s.sampleImg} />
                <View style={s.samplePlay}>
                  <Ionicons name="play" size={18} color="#0A0A0A" />
                </View>
              </TouchableOpacity>
            ))}
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={["top"]} style={s.root}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <View style={s.headerRow}>
          <TouchableOpacity testID="upload-back-btn" onPress={() => setStep(1)} style={s.backBtn}>
            <Ionicons name="chevron-back" size={26} color={COLORS.text} />
          </TouchableOpacity>
          <Text style={[s.title, { fontSize: 22 }]}>Publish</Text>
          <View style={{ width: 40 }} />
        </View>

        <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 200 }}>
          {thumbnail && (
            <View style={s.previewWrap}>
              <Image source={{ uri: thumbnail }} style={s.preview} />
              <View style={s.durationPill}>
                <Ionicons name="play" size={12} color="#0A0A0A" />
                <Text style={s.durationText}>{duration}s</Text>
              </View>
            </View>
          )}

          <Text style={s.label}>Caption</Text>
          <TextInput
            testID="upload-caption-input"
            value={caption}
            onChangeText={setCaption}
            placeholder="Tell us about this play..."
            placeholderTextColor={COLORS.textDim}
            multiline
            style={[s.input, { minHeight: 80, textAlignVertical: "top" }]}
          />

          <Text style={[s.label, { marginTop: 14 }]}>Sport</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8 }} style={{ height: 48 }}>
            {SPORTS.filter((sp) => sp !== "All").map((sp) => {
              const active = sp === sport;
              return (
                <TouchableOpacity
                  key={sp}
                  testID={`upload-sport-${sp.toLowerCase().replace(/\s/g, "-")}`}
                  onPress={() => setSport(sp)}
                  style={[s.chip, active && s.chipActive]}
                >
                  <Text style={[s.chipText, active && s.chipTextActive]}>{sp}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <Text style={[s.label, { marginTop: 6 }]}>Hashtags</Text>
          <TextInput
            testID="upload-hashtags-input"
            value={hashtags}
            onChangeText={setHashtags}
            placeholder="skills, training, streetfootball"
            placeholderTextColor={COLORS.textDim}
            style={s.input}
            autoCapitalize="none"
          />

          <Text style={[s.label, { marginTop: 14 }]}>Duration ({duration}s)</Text>
          <View style={s.durationRow}>
            {[8, 15, 30, 45, 60].map((d) => (
              <TouchableOpacity
                key={d}
                testID={`upload-duration-${d}`}
                onPress={() => setDuration(d)}
                style={[s.durBtn, duration === d && s.durBtnActive]}
              >
                <Text style={[s.durBtnText, duration === d && s.durBtnTextActive]}>{d}s</Text>
              </TouchableOpacity>
            ))}
          </View>

          {error && <Text style={s.err}>{error}</Text>}

          <TouchableOpacity
            testID="upload-publish-btn"
            style={[s.publishBtn, publishing && { opacity: 0.7 }]}
            disabled={publishing}
            onPress={publish}
            activeOpacity={0.85}
          >
            {publishing ? <ActivityIndicator color="#0A0A0A" /> : (
              <>
                <Ionicons name="rocket" size={18} color="#0A0A0A" />
                <Text style={s.publishText}>Publish & Earn 100 XP</Text>
              </>
            )}
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
  header: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 16 },
  headerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 8, paddingTop: 4, paddingBottom: 8 },
  backBtn: { width: 40, height: 40, justifyContent: "center", alignItems: "flex-start", paddingLeft: 8 },
  title: { color: COLORS.text, fontSize: 28, fontWeight: "900", letterSpacing: -0.5 },
  sub: { color: COLORS.textDim, fontSize: 13, marginTop: 4 },
  bigTile: {
    flexDirection: "row", alignItems: "center", padding: 16, gap: 14, marginTop: 12,
    backgroundColor: COLORS.bg2, borderRadius: 16, borderWidth: 1, borderColor: COLORS.border,
  },
  tileIcon: { width: 52, height: 52, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  tileTitle: { color: COLORS.text, fontWeight: "800", fontSize: 15, flexShrink: 1 },
  tileSub: { color: COLORS.textDim, fontSize: 12, marginTop: 2 },
  section: { color: COLORS.textDim, fontSize: 11, letterSpacing: 1.5, fontWeight: "700", marginBottom: 10 },
  sampleGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  sampleTile: { width: "48.6%", aspectRatio: 9 / 14, borderRadius: 12, overflow: "hidden", backgroundColor: COLORS.surface, position: "relative" },
  sampleImg: { width: "100%", height: "100%" },
  samplePlay: {
    position: "absolute", bottom: 8, right: 8, width: 30, height: 30, borderRadius: 15,
    backgroundColor: COLORS.primary, alignItems: "center", justifyContent: "center",
  },
  err: { color: COLORS.accent, fontSize: 13, marginTop: 12, paddingHorizontal: 4 },
  previewWrap: { aspectRatio: 9 / 16, borderRadius: 16, overflow: "hidden", backgroundColor: COLORS.surface, position: "relative", maxHeight: 360, alignSelf: "center", width: "100%" },
  preview: { width: "100%", height: "100%" },
  durationPill: {
    position: "absolute", top: 12, right: 12, flexDirection: "row", alignItems: "center", gap: 4,
    backgroundColor: COLORS.primary, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6,
  },
  durationText: { color: "#0A0A0A", fontWeight: "900", fontSize: 11 },
  label: { color: COLORS.textDim, fontSize: 11, textTransform: "uppercase", letterSpacing: 1.5, fontWeight: "700", marginTop: 18, marginBottom: 8 },
  input: {
    backgroundColor: COLORS.surface, borderColor: COLORS.border, borderWidth: 1, borderRadius: 14,
    paddingHorizontal: 16, paddingVertical: 12, color: COLORS.text, fontSize: 15,
  },
  chip: {
    paddingHorizontal: 14, height: 34, borderRadius: 999, borderWidth: 1,
    borderColor: COLORS.border, backgroundColor: COLORS.surface, justifyContent: "center", flexShrink: 0,
  },
  chipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  chipText: { color: COLORS.textDim, fontWeight: "700", fontSize: 12 },
  chipTextActive: { color: "#0A0A0A" },
  durationRow: { flexDirection: "row", gap: 8 },
  durBtn: { flex: 1, paddingVertical: 10, borderRadius: 10, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, alignItems: "center" },
  durBtnActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  durBtnText: { color: COLORS.text, fontWeight: "700", fontSize: 13 },
  durBtnTextActive: { color: "#0A0A0A" },
  publishBtn: {
    marginTop: 24, backgroundColor: COLORS.primary, borderRadius: 999, paddingVertical: 16,
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8,
  },
  publishText: { color: "#0A0A0A", fontWeight: "900", fontSize: 14, letterSpacing: 0.5, textTransform: "uppercase" },
});
