// API client wrapper for RePlay backend
import { storage } from "@/src/utils/storage";

const BASE_URL = process.env.EXPO_PUBLIC_BACKEND_URL;
const TOKEN_KEY = "replay_token";

export type UserT = {
  id: string;
  email?: string;
  username?: string;
  full_name?: string;
  avatar?: string;
  cover?: string;
  sport?: string;
  position?: string;
  age_group?: string;
  location?: string;
  club?: string;
  bio?: string;
  verified?: boolean;
  xp?: number;
  level?: number;
  streak_days?: number;
  followers?: number;
  following?: number;
  opportunity_score?: number;
  district_rank?: number | null;
  state_rank?: number | null;
  country_rank?: number | null;
  badges?: string[];
  achievements?: string[];
};

export type VideoT = {
  id: string;
  user_id: string;
  caption: string;
  sport: string;
  hashtags: string[];
  thumbnail_url: string;
  video_url?: string | null;
  duration: number;
  likes_count: number;
  comments_count: number;
  saves_count: number;
  views_count: number;
  liked_by: string[];
  saved_by: string[];
  created_at: string;
  author?: UserT;
};

async function getToken(): Promise<string | null> {
  return await storage.secureGet<string>(TOKEN_KEY, "");
}

export async function setToken(token: string): Promise<void> {
  await storage.secureSet(TOKEN_KEY, token);
}

export async function clearToken(): Promise<void> {
  await storage.secureRemove(TOKEN_KEY);
}

async function request<T>(path: string, opts: RequestInit = {}, auth = false): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(opts.headers as Record<string, string> | undefined),
  };
  if (auth) {
    const t = await getToken();
    if (t) headers.Authorization = `Bearer ${t}`;
  }
  const res = await fetch(`${BASE_URL}/api${path}`, { ...opts, headers });
  if (!res.ok) {
    let detail = "Request failed";
    try {
      const j = await res.json();
      detail = j.detail || JSON.stringify(j);
    } catch {}
    throw new Error(detail);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export const api = {
  // Auth
  signup: (body: any) => request<{ access_token: string; refresh_token?: string; user: UserT }>("/auth/signup", { method: "POST", body: JSON.stringify(body) }),
  login: (body: any) => request<{ access_token: string; refresh_token?: string; user: UserT }>("/auth/login", { method: "POST", body: JSON.stringify(body) }),
  refresh: (refresh_token: string) => request<{ access_token: string; refresh_token: string }>("/auth/refresh", { method: "POST", body: JSON.stringify({ refresh_token }) }),
  logout: (refresh_token: string) => request<{ ok: boolean }>("/auth/logout", { method: "POST", body: JSON.stringify({ refresh_token }) }),
  deleteAccount: () => request<{ deleted: boolean }>("/auth/delete-account", { method: "POST" }, true),
  me: () => request<UserT>("/auth/me", {}, true),

  // Feed / Videos
  feed: (sport?: string) => request<VideoT[]>(`/videos${sport && sport !== "All" ? `?sport=${encodeURIComponent(sport)}` : ""}`),
  createVideo: (body: any) => request<VideoT>("/videos", { method: "POST", body: JSON.stringify(body) }, true),
  likeVideo: (id: string) => request<{ liked: boolean; likes_count: number }>(`/videos/${id}/like`, { method: "POST" }, true),
  saveVideo: (id: string) => request<{ saved: boolean }>(`/videos/${id}/save`, { method: "POST" }, true),
  comments: (id: string) => request<any[]>(`/videos/${id}/comments`),
  addComment: (id: string, text: string) =>
    request<any>(`/videos/${id}/comments`, { method: "POST", body: JSON.stringify({ text }) }, true),

  // Stories
  stories: () => request<any[]>("/stories"),

  // Challenges
  challenges: (cadence?: string) =>
    request<any[]>(`/challenges${cadence ? `?cadence=${cadence}` : ""}`),
  challenge: (id: string) => request<any>(`/challenges/${id}`),
  joinChallenge: (id: string) => request<{ joined: boolean }>(`/challenges/${id}/join`, { method: "POST" }, true),

  // Tournaments
  tournaments: () => request<any[]>("/tournaments"),
  tournament: (id: string) => request<any>(`/tournaments/${id}`),

  // Opportunities
  opportunities: (kind?: string) =>
    request<any[]>(`/opportunities${kind && kind !== "All" ? `?kind=${kind}` : ""}`),

  // User
  user: (id: string) => request<UserT>(`/users/${id}`),
  userVideos: (id: string) => request<VideoT[]>(`/users/${id}/videos`),

  // Search
  search: (q: string, sport?: string) =>
    request<{ users: UserT[] }>(`/search?q=${encodeURIComponent(q)}${sport && sport !== "All" ? `&sport=${sport}` : ""}`),

  // Leaderboard
  leaderboard: () => request<UserT[]>("/leaderboard"),

  // Notifications
  notifications: () => request<any[]>("/notifications", {}, true),

  // Messages / DMs / Team Chat
  conversations: () => request<any[]>("/conversations", {}, true),
  startDM: (otherUserId: string) => request<any>(`/conversations/dm/${otherUserId}`, { method: "POST" }, true),
  messages: (convId: string) => request<any[]>(`/conversations/${convId}/messages`, {}, true),
  sendMessage: (convId: string, text: string) =>
    request<any>(`/conversations/${convId}/messages`, { method: "POST", body: JSON.stringify({ text }) }, true),

  // Teams
  teams: (sport?: string) => request<any[]>(`/teams${sport && sport !== "All" ? `?sport=${sport}` : ""}`),
  team: (id: string) => request<any>(`/teams/${id}`),
  joinTeam: (id: string) => request<{ joined: boolean; already: boolean }>(`/teams/${id}/join`, { method: "POST" }, true),

  // Sponsors
  sponsors: () => request<any[]>("/sponsors"),
  sponsor: (id: string) => request<any>(`/sponsors/${id}`),
  sponsorListings: (sport?: string) =>
    request<any[]>(`/sponsor-listings${sport && sport !== "All" ? `?sport=${sport}` : ""}`),
  sponsorListing: (id: string) => request<any>(`/sponsor-listings/${id}`),
  applyToListing: (id: string, pitch: string) =>
    request<{ applied: boolean }>(`/sponsor-listings/${id}/apply`, { method: "POST", body: JSON.stringify({ pitch }) }, true),
  myApplications: () => request<any[]>("/me/applications", {}, true),

  // Premium
  premiumCheckout: (origin: string) =>
    request<{ url: string; session_id: string }>("/premium/checkout", {
      method: "POST",
      body: JSON.stringify({ origin }),
    }, true),
  premiumStatus: (sessionId: string) =>
    request<{ status: string; payment_status: string; amount_total: number; currency: string }>(
      `/premium/status/${sessionId}`, {}, true
    ),

  // Live streams
  liveList: (status?: string) => request<any[]>(`/live${status ? `?status=${status}` : ""}`),
  liveGet: (id: string) => request<any>(`/live/${id}`),
  liveSchedule: (body: any) => request<any>("/live/schedule", { method: "POST", body: JSON.stringify(body) }, true),
  liveStart: (id: string) => request<{ started: boolean }>(`/live/${id}/start`, { method: "POST" }, true),
  liveEnd: (id: string) => request<{ ended: boolean }>(`/live/${id}/end`, { method: "POST" }, true),
  liveJoin: (id: string) => request<{ joined: boolean }>(`/live/${id}/join`, { method: "POST" }, true),
};

export const COLORS = {
  bg: "#0A0A0A",
  bg2: "#121212",
  surface: "#1A1A1A",
  primary: "#CCFF00",
  secondary: "#00F3FF",
  accent: "#FF0055",
  text: "#F5F5F5",
  textDim: "#A1A1AA",
  border: "#27272A",
  success: "#26FFAE",
  warning: "#FFB800",
};

export const SPORTS = [
  "All", "Football", "Cricket", "Basketball", "Volleyball", "Hockey", "Kabaddi",
  "Athletics", "Badminton", "Table Tennis", "Tennis", "Boxing", "Swimming", "Cycling", "Martial Arts"
];
