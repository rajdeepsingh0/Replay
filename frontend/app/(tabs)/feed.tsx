import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  View, Text, StyleSheet, Dimensions, FlatList, ImageBackground, TouchableOpacity,
  Image, ActivityIndicator, ViewToken, ScrollView, Modal, TextInput, KeyboardAvoidingView, Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { api, COLORS, VideoT } from "@/src/lib/api";
import { useAuth } from "@/src/lib/auth-context";

const { height: SCREEN_H, width: SCREEN_W } = Dimensions.get("window");

type StoryGroup = { user: any; stories: any[] };

export default function Feed() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const tabBar = 60 + insets.bottom;
  const itemHeight = SCREEN_H - tabBar;
  const { user: me } = useAuth();

  const [videos, setVideos] = useState<VideoT[]>([]);
  const [stories, setStories] = useState<StoryGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeIdx, setActiveIdx] = useState(0);
  const [commentsFor, setCommentsFor] = useState<VideoT | null>(null);
  const [immersive, setImmersive] = useState(false);

  const load = useCallback(async () => {
    try {
      const [v, s] = await Promise.all([api.feed(), api.stories()]);
      setVideos(v);
      setStories(s);
    } catch (e) {
      console.warn("feed load error", e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const onViewable = useRef(({ viewableItems }: { viewableItems: ViewToken[] }) => {
    if (viewableItems.length > 0 && viewableItems[0].index != null) {
      setActiveIdx(viewableItems[0].index);
    }
  }).current;

  const onLike = async (vid: VideoT) => {
    if (!me) return;
    const liked = vid.liked_by.includes(me.id);
    // optimistic
    setVideos((prev) =>
      prev.map((v) =>
        v.id === vid.id
          ? {
              ...v,
              liked_by: liked ? v.liked_by.filter((u) => u !== me.id) : [...v.liked_by, me.id],
              likes_count: liked ? v.likes_count - 1 : v.likes_count + 1,
            }
          : v
      )
    );
    try { await api.likeVideo(vid.id); } catch {}
  };

  const onSave = async (vid: VideoT) => {
    if (!me) return;
    const saved = vid.saved_by.includes(me.id);
    setVideos((prev) =>
      prev.map((v) =>
        v.id === vid.id
          ? { ...v, saved_by: saved ? v.saved_by.filter((u) => u !== me.id) : [...v.saved_by, me.id] }
          : v
      )
    );
    try { await api.saveVideo(vid.id); } catch {}
  };

  if (loading) {
    return (
      <View style={[s.root, { justifyContent: "center", alignItems: "center" }]}>
        <ActivityIndicator color={COLORS.primary} />
      </View>
    );
  }

  return (
    <View style={s.root} testID="feed-screen">
      <FlatList
        data={videos}
        keyExtractor={(v) => v.id}
        renderItem={({ item, index }) => (
          <FeedItem
            video={item}
            height={itemHeight}
            active={index === activeIdx}
            liked={!!me && item.liked_by.includes(me.id)}
            saved={!!me && item.saved_by.includes(me.id)}
            onLike={() => onLike(item)}
            onSave={() => onSave(item)}
            onComment={() => setCommentsFor(item)}
            onOpenMessages={() => router.push("/messages")}
            onToggleImmersive={() => setImmersive((v) => !v)}
            immersive={immersive}
            topInset={insets.top}
            stories={stories}
            isFirst={index === 0}
          />
        )}
        pagingEnabled
        showsVerticalScrollIndicator={false}
        snapToInterval={itemHeight}
        decelerationRate="fast"
        onViewableItemsChanged={onViewable}
        viewabilityConfig={{ itemVisiblePercentThreshold: 60 }}
        getItemLayout={(_, i) => ({ length: itemHeight, offset: itemHeight * i, index: i })}
      />

      <CommentsModal
        video={commentsFor}
        onClose={() => setCommentsFor(null)}
      />
    </View>
  );
}

function FeedItem({
  video, height, active, liked, saved, onLike, onSave, onComment, onOpenMessages,
  onToggleImmersive, immersive, topInset, stories, isFirst,
}: {
  video: VideoT; height: number; active: boolean; liked: boolean; saved: boolean;
  onLike: () => void; onSave: () => void; onComment: () => void; onOpenMessages: () => void;
  onToggleImmersive: () => void; immersive: boolean;
  topInset: number; stories: StoryGroup[]; isFirst: boolean;
}) {
  return (
    <View style={{ width: SCREEN_W, height, backgroundColor: "#000" }}>
      <ImageBackground source={{ uri: video.thumbnail_url }} style={{ flex: 1 }} resizeMode="cover">
        <LinearGradient
          colors={["rgba(0,0,0,0.55)", "transparent", "transparent", "rgba(0,0,0,0.92)"]}
          locations={[0, 0.25, 0.55, 1]}
          style={StyleSheet.absoluteFillObject}
        />

        {/* Top header — only on first item so it doesn't pollute */}
        {isFirst && !immersive && (
          <View style={[s.topHeader, { paddingTop: topInset + 8 }]}>
            <View style={s.brandRow}>
              <View style={s.logoDot}><Text style={s.logoDotText}>R</Text></View>
              <Text style={s.brand}>RePlay</Text>
            </View>
            <View style={s.tabRow}>
              <Text style={s.tabActive}>For You</Text>
              <Text style={s.tabIdle}>Following</Text>
              <Text style={s.tabIdle}>Local</Text>
            </View>
            <TouchableOpacity
              testID="feed-messages-btn"
              onPress={onOpenMessages}
              style={s.messagesBtn}
              activeOpacity={0.8}
            >
              <Ionicons name="paper-plane-outline" size={20} color="#fff" />
            </TouchableOpacity>
          </View>
        )}

        {/* Stories strip on first card */}
        {isFirst && !immersive && stories.length > 0 && (
          <View style={[s.storiesWrap, { top: topInset + 78 }]}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ paddingHorizontal: 16, gap: 12 }}>
              {stories.map((g, i) => (
                <View key={i} style={s.storyItem}>
                  <View style={s.storyRing}>
                    <Image source={{ uri: g.user?.avatar }} style={s.storyAvatar} />
                  </View>
                  <Text style={s.storyName} numberOfLines={1}>
                    {g.user?.username || "athlete"}
                  </Text>
                </View>
              ))}
            </ScrollView>
          </View>
        )}

        {/* Play indicator (active) */}
        {active && (
          <View style={s.playBadge}>
            <Ionicons name="play" size={14} color="#0A0A0A" />
            <Text style={s.playBadgeText}>{video.duration}s</Text>
          </View>
        )}

        {/* Fullscreen toggle — always visible */}
        <TouchableOpacity
          testID={`feed-fullscreen-${video.id}`}
          onPress={onToggleImmersive}
          style={[s.fsBtn, { top: topInset + 12 }]}
          activeOpacity={0.7}
        >
          <Ionicons name={immersive ? "contract-outline" : "expand-outline"} size={14} color="#fff" />
        </TouchableOpacity>

        {/* Right action rail — sports scorecard style, not IG/TikTok */}
        {!immersive && (
        <View style={s.rail}>
          <ActionTile
            testID={`feed-hype-${video.id}`}
            icon={liked ? "flame" : "flame-outline"}
            label="HYPE"
            count={fmt(video.likes_count)}
            accent="#FF6B00"
            active={liked}
            onPress={onLike}
          />
          <ActionTile
            testID={`feed-voice-${video.id}`}
            icon="megaphone-outline"
            label="VOICE"
            count={fmt(video.comments_count)}
            accent={COLORS.secondary}
            active={false}
            onPress={onComment}
          />
          <ActionTile
            testID={`feed-bank-${video.id}`}
            icon={saved ? "ribbon" : "ribbon-outline"}
            label="BANK"
            count={fmt(video.saves_count)}
            accent={COLORS.primary}
            active={saved}
            onPress={onSave}
          />
          <ActionTile
            testID={`feed-boost-${video.id}`}
            icon="rocket-outline"
            label="BOOST"
            count="Send"
            accent={COLORS.accent}
            active={false}
            onPress={() => {}}
          />
        </View>
        )}

        {/* Bottom overlay - author + caption + sport */}
        {!immersive && (
        <View style={s.bottomOverlay}>
          <View style={s.authorRow}>
            <Image source={{ uri: video.author?.avatar }} style={s.authorAvatar} />
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Text style={s.authorName} numberOfLines={1}>
                  @{video.author?.username}
                </Text>
                {video.author?.verified && (
                  <Ionicons name="checkmark-circle" size={14} color={COLORS.secondary} />
                )}
              </View>
              <Text style={s.authorMeta} numberOfLines={1}>
                {video.author?.position} • {video.author?.location}
              </Text>
            </View>
            <TouchableOpacity testID={`feed-follow-${video.id}`} style={s.followBtn} activeOpacity={0.85}>
              <Text style={s.followBtnText}>Follow</Text>
            </TouchableOpacity>
          </View>

          <Text style={s.caption} numberOfLines={3}>{video.caption}</Text>

          <View style={s.tagRow}>
            <View style={s.sportPill}>
              <Ionicons name="football" size={11} color={COLORS.primary} />
              <Text style={s.sportPillText}>{video.sport}</Text>
            </View>
            {video.hashtags.slice(0, 3).map((h) => (
              <Text key={h} style={s.hashtag}>#{h}</Text>
            ))}
          </View>
        </View>
        )}
      </ImageBackground>
    </View>
  );
}

function ActionTile({
  testID, icon, label, count, accent, active, onPress,
}: {
  testID: string; icon: any; label: string; count: string;
  accent: string; active: boolean; onPress: () => void;
}) {
  return (
    <TouchableOpacity testID={testID} onPress={onPress} activeOpacity={0.75} style={s.tileWrap}>
      <View style={[s.tile, active && { borderColor: accent, backgroundColor: "rgba(255,255,255,0.06)" }]}>
        <Ionicons name={icon} size={22} color={active ? accent : "#fff"} />
        <Text style={[s.tileCount, active && { color: accent }]} numberOfLines={1}>{count}</Text>
        <View style={[s.tileBar, { backgroundColor: accent, opacity: active ? 1 : 0.4 }]} />
      </View>
      <Text style={s.tileLabel}>{label}</Text>
    </TouchableOpacity>
  );
}

function CommentsModal({ video, onClose }: { video: VideoT | null; onClose: () => void }) {
  const [comments, setComments] = useState<any[]>([]);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (!video) return;
    setLoading(true);
    api.comments(video.id).then((c) => setComments(c)).finally(() => setLoading(false));
  }, [video]);

  const send = async () => {
    if (!video || !text.trim()) return;
    const t = text.trim();
    setText("");
    try {
      const c = await api.addComment(video.id, t);
      setComments((prev) => [c, ...prev]);
    } catch {}
  };

  if (!video) return null;

  return (
    <Modal visible={!!video} animationType="slide" transparent onRequestClose={onClose}>
      <View style={s.modalBackdrop}>
        <TouchableOpacity style={{ flex: 1 }} onPress={onClose} activeOpacity={1} />
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          keyboardVerticalOffset={0}
        >
          <View style={[s.sheet, { paddingBottom: insets.bottom + 8 }]} testID="comments-sheet">
            <View style={s.sheetGrip} />
            <Text style={s.sheetTitle}>{video.comments_count + comments.length - (video.comments_count || 0)} Comments</Text>
            {loading ? (
              <ActivityIndicator color={COLORS.primary} style={{ marginTop: 24 }} />
            ) : (
              <FlatList
                data={comments}
                keyExtractor={(c) => c.id}
                contentContainerStyle={{ paddingVertical: 8 }}
                style={{ maxHeight: SCREEN_H * 0.45 }}
                renderItem={({ item }) => (
                  <View style={s.commentRow}>
                    <Image source={{ uri: item.author?.avatar }} style={s.commentAvatar} />
                    <View style={{ flex: 1 }}>
                      <Text style={s.commentName}>@{item.author?.username}</Text>
                      <Text style={s.commentText}>{item.text}</Text>
                    </View>
                  </View>
                )}
                ListEmptyComponent={
                  <Text style={{ color: COLORS.textDim, textAlign: "center", padding: 24 }}>
                    No comments yet. Drop the first one!
                  </Text>
                }
              />
            )}
            <View style={s.inputRow}>
              <TextInput
                testID="comment-input"
                value={text}
                onChangeText={setText}
                placeholder="Add a comment..."
                placeholderTextColor={COLORS.textDim}
                style={s.commentInput}
              />
              <TouchableOpacity testID="comment-send" onPress={send} style={s.sendBtn} disabled={!text.trim()}>
                <Ionicons name="send" size={18} color={text.trim() ? "#0A0A0A" : COLORS.textDim} />
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

function fmt(n: number): string {
  if (n >= 1000000) return (n / 1000000).toFixed(1) + "M";
  if (n >= 1000) return (n / 1000).toFixed(1) + "K";
  return String(n);
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#000" },
  topHeader: {
    position: "absolute", top: 0, left: 0, right: 0,
    paddingHorizontal: 16, flexDirection: "row", justifyContent: "space-between", alignItems: "center", zIndex: 10,
  },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  logoDot: {
    width: 26, height: 26, borderRadius: 7, backgroundColor: COLORS.primary, alignItems: "center", justifyContent: "center",
  },
  logoDotText: { color: "#0A0A0A", fontWeight: "900", fontSize: 14 },
  brand: { color: "#fff", fontWeight: "900", fontSize: 16, letterSpacing: 0.5 },
  tabRow: { flexDirection: "row", gap: 16 },
  tabActive: { color: "#fff", fontWeight: "900", fontSize: 14, textShadowColor: "rgba(204,255,0,0.6)", textShadowRadius: 8 },
  tabIdle: { color: "rgba(255,255,255,0.65)", fontWeight: "600", fontSize: 14 },
  messagesBtn: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.1)" },
  storiesWrap: { position: "absolute", left: 0, right: 0, zIndex: 9 },
  storyItem: { width: 64, alignItems: "center", gap: 6 },
  storyRing: {
    width: 60, height: 60, borderRadius: 32, borderWidth: 2, borderColor: COLORS.primary,
    padding: 2, alignItems: "center", justifyContent: "center",
  },
  storyAvatar: { width: 52, height: 52, borderRadius: 26 },
  storyName: { color: "#fff", fontSize: 10, fontWeight: "700" },
  playBadge: {
    position: "absolute", top: 18, right: 16, flexDirection: "row", alignItems: "center", gap: 4,
    backgroundColor: COLORS.primary, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999,
  },
  playBadgeText: { color: "#0A0A0A", fontSize: 11, fontWeight: "900" },
  rail: { position: "absolute", right: 8, bottom: 130, gap: 6, alignItems: "center" },
  tileWrap: { alignItems: "center", gap: 2 },
  tile: {
    width: 42, height: 46, borderRadius: 8, backgroundColor: "rgba(0,0,0,0.55)",
    borderWidth: 1, borderColor: "rgba(255,255,255,0.15)",
    alignItems: "center", justifyContent: "center", gap: 1,
    overflow: "hidden",
  },
  tileCount: { color: "#fff", fontSize: 9, fontWeight: "900", letterSpacing: 0.3, marginTop: 1 },
  tileBar: { position: "absolute", bottom: 0, left: 0, right: 0, height: 2 },
  tileLabel: { color: "rgba(255,255,255,0.65)", fontSize: 7, fontWeight: "900", letterSpacing: 1 },
  fsBtn: {
    position: "absolute", right: 12, width: 28, height: 28, borderRadius: 8,
    backgroundColor: "rgba(0,0,0,0.6)", borderWidth: 1, borderColor: "rgba(255,255,255,0.2)",
    alignItems: "center", justifyContent: "center", zIndex: 5,
  },
  bottomOverlay: { position: "absolute", left: 0, right: 60, bottom: 24, paddingHorizontal: 16, gap: 10 },
  authorRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  authorAvatar: { width: 32, height: 32, borderRadius: 16, borderWidth: 2, borderColor: COLORS.primary },
  authorName: { color: "#fff", fontWeight: "900", fontSize: 13 },
  authorMeta: { color: "rgba(255,255,255,0.7)", fontSize: 11, marginTop: 1 },
  followBtn: { backgroundColor: COLORS.primary, paddingHorizontal: 10, height: 24, borderRadius: 999, alignItems: "center", justifyContent: "center" },
  followBtnText: { color: "#0A0A0A", fontWeight: "900", fontSize: 10, letterSpacing: 0.4 },
  caption: { color: "#fff", fontSize: 14, lineHeight: 19 },
  tagRow: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8 },
  sportPill: {
    flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: "rgba(204,255,0,0.15)",
    paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, borderWidth: 1, borderColor: "rgba(204,255,0,0.4)",
  },
  sportPillText: { color: COLORS.primary, fontWeight: "800", fontSize: 11 },
  hashtag: { color: COLORS.secondary, fontSize: 12, fontWeight: "700" },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.6)", justifyContent: "flex-end" },
  sheet: { backgroundColor: COLORS.bg2, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 16, paddingTop: 8 },
  sheetGrip: { width: 40, height: 4, borderRadius: 2, backgroundColor: COLORS.border, alignSelf: "center", marginBottom: 12 },
  sheetTitle: { color: COLORS.text, fontWeight: "900", fontSize: 16, marginBottom: 8 },
  commentRow: { flexDirection: "row", gap: 10, paddingVertical: 8 },
  commentAvatar: { width: 36, height: 36, borderRadius: 18 },
  commentName: { color: COLORS.text, fontWeight: "800", fontSize: 13 },
  commentText: { color: COLORS.textDim, fontSize: 13, marginTop: 2 },
  inputRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: COLORS.border, marginTop: 4 },
  commentInput: {
    flex: 1, backgroundColor: COLORS.surface, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 12,
    color: COLORS.text, borderWidth: 1, borderColor: COLORS.border,
  },
  sendBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: COLORS.primary, alignItems: "center", justifyContent: "center" },
});
