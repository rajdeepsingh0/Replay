# RePlay - Product Requirements Document

## Tagline
Every Play. Every Player. Every Opportunity.

## Vision
A sports social platform combining TikTok-style vertical video engagement with LinkedIn-style athlete networking and an opportunity discovery engine for athletes, coaches, academies, clubs, and tournament organizers.

## MVP Scope (Built)
- **Auth**: JWT (signup, login, /me) with bcrypt password hashing
- **Vertical Feed**: TikTok-style infinite scroll, like / comment / save / share, sport pill, hashtags, follow CTA
- **Stories**: 24h disappearing stories grouped by user, neon-ring carousel on feed
- **Upload (3-tap)**: Pick gallery or sample → caption + sport + hashtags + duration → publish (+100 XP)
- **Profile**: Cover, avatar, XP bar, level, streak, follower/following/opportunity-score, district/state/country rank, badges, videos grid, achievements
- **Challenges**: Daily / weekly / monthly cadence, cards with cover + XP reward + time-left, detail modal with hydrated leaderboard, join (+50 XP)
- **Explore**: Sport chip filter row, trending athletes leaderboard, opportunity engine cards (trial / scholarship / camp / academy / sponsor / tournament), tournaments carousel, athletes list, search
- **Notifications API**: Coach view, challenge ending, tournament reg open, milestone

## Tech Stack
- **Backend**: FastAPI, Motor (async MongoDB), Pydantic, python-jose (JWT), passlib (bcrypt)
- **Frontend**: Expo SDK 54 + Expo Router (file-based), React Native, expo-image-picker, expo-linear-gradient, @expo/vector-icons, react-native-safe-area-context
- **Storage**: Token saved via `@/src/utils/storage` (secureStore on native, web fallback)

## Design Language (Dark, Energetic)
- Background: `#0A0A0A` / Surface: `#1A1A1A` / Border: `#27272A`
- Primary (neon-lime): `#CCFF00` / Secondary (cyan): `#00F3FF` / Accent (hot-pink): `#FF0055` / Warning (amber): `#FFB800`
- 8pt grid, 44pt min touch targets, kebab-case testIDs everywhere

## Seeded Demo Data
- 11 users (demo@replay.com / Demo@123 + 10 athletes across 9 sports)
- 15 videos, 6 stories, 6 challenges, 5 tournaments, 6 opportunities, 4 notifications, ~24 comments

## Out of MVP (Future)
- AI auto-captioning / skill detection
- Real video playback (currently thumbnail-based)
- Voice rooms, live streaming
- Marketplace / monetization
- Team / tournament organizer dashboards
- AR training, wearables, fantasy sports
