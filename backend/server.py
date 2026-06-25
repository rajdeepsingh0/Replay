"""RePlay - Sports Social Platform Backend (FastAPI + MongoDB)."""
from fastapi import FastAPI, APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from passlib.context import CryptContext
from jose import jwt, JWTError
from pydantic import BaseModel, EmailStr, Field
from typing import List, Optional
from datetime import datetime, timedelta, timezone
from pathlib import Path
import os
import uuid
import logging

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

# Config
MONGO_URL = os.environ["MONGO_URL"]
DB_NAME = os.environ["DB_NAME"]
JWT_SECRET = os.environ.get("JWT_SECRET", "replay-dev-secret-change-me-in-prod-7f2a8b9c1d3e4f5g")
JWT_ALG = "HS256"
JWT_EXPIRE_DAYS = 30

# Mongo
client = AsyncIOMotorClient(MONGO_URL)
db = client[DB_NAME]

# App
app = FastAPI(title="RePlay API")
api = APIRouter(prefix="/api")
pwd_ctx = CryptContext(schemes=["bcrypt"], deprecated="auto")
bearer = HTTPBearer(auto_error=False)

# ---------- Models ----------
class SignupIn(BaseModel):
    email: EmailStr
    password: str
    full_name: str
    sport: str = "Football"
    position: Optional[str] = None
    age_group: Optional[str] = "Senior"
    location: Optional[str] = "India"

class LoginIn(BaseModel):
    email: EmailStr
    password: str

class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: dict

class CommentIn(BaseModel):
    text: str

class ChallengeJoinIn(BaseModel):
    note: Optional[str] = None

class UploadIn(BaseModel):
    caption: str
    sport: str
    hashtags: List[str] = []
    thumbnail_url: str
    video_url: Optional[str] = None
    duration: int = 15

# ---------- Helpers ----------
def hash_pw(p: str) -> str:
    return pwd_ctx.hash(p)

def verify_pw(p: str, h: str) -> bool:
    try:
        return pwd_ctx.verify(p, h)
    except Exception:
        return False

def create_token(user_id: str) -> str:
    payload = {
        "sub": user_id,
        "exp": datetime.now(timezone.utc) + timedelta(days=JWT_EXPIRE_DAYS),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALG)

async def get_current_user(creds: Optional[HTTPAuthorizationCredentials] = Depends(bearer)):
    if not creds:
        raise HTTPException(401, "Missing token")
    try:
        payload = jwt.decode(creds.credentials, JWT_SECRET, algorithms=[JWT_ALG])
        user_id = payload.get("sub")
    except JWTError:
        raise HTTPException(401, "Invalid token")
    user = await db.users.find_one({"id": user_id}, {"_id": 0, "password_hash": 0})
    if not user:
        raise HTTPException(401, "User not found")
    return user

def public_user(u: dict) -> dict:
    return {
        "id": u["id"],
        "email": u.get("email"),
        "full_name": u.get("full_name"),
        "username": u.get("username"),
        "avatar": u.get("avatar"),
        "cover": u.get("cover"),
        "sport": u.get("sport"),
        "position": u.get("position"),
        "age_group": u.get("age_group"),
        "location": u.get("location"),
        "club": u.get("club"),
        "bio": u.get("bio"),
        "verified": u.get("verified", False),
        "xp": u.get("xp", 0),
        "level": u.get("level", 1),
        "streak_days": u.get("streak_days", 0),
        "followers": u.get("followers", 0),
        "following": u.get("following", 0),
        "opportunity_score": u.get("opportunity_score", 0),
        "district_rank": u.get("district_rank"),
        "state_rank": u.get("state_rank"),
        "country_rank": u.get("country_rank"),
        "badges": u.get("badges", []),
        "achievements": u.get("achievements", []),
    }

# ---------- Routes: Auth ----------
@api.post("/auth/signup", response_model=TokenOut)
async def signup(body: SignupIn):
    if await db.users.find_one({"email": body.email.lower()}):
        raise HTTPException(400, "Email already registered")
    uid = str(uuid.uuid4())
    username = body.email.split("@")[0].lower() + "_" + uid[:4]
    user_doc = {
        "id": uid,
        "email": body.email.lower(),
        "username": username,
        "password_hash": hash_pw(body.password),
        "full_name": body.full_name,
        "sport": body.sport,
        "position": body.position,
        "age_group": body.age_group,
        "location": body.location,
        "club": None,
        "bio": "New athlete on RePlay. Ready to ball.",
        "avatar": f"https://api.dicebear.com/7.x/avataaars/png?seed={username}",
        "cover": "https://images.unsplash.com/photo-1517747614396-d21a78b850e8?w=800",
        "verified": False,
        "xp": 50,
        "level": 1,
        "streak_days": 1,
        "followers": 0,
        "following": 0,
        "opportunity_score": 12,
        "district_rank": None,
        "state_rank": None,
        "country_rank": None,
        "badges": ["Newcomer"],
        "achievements": [],
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.users.insert_one(user_doc)
    return {"access_token": create_token(uid), "token_type": "bearer", "user": public_user(user_doc)}

@api.post("/auth/login", response_model=TokenOut)
async def login(body: LoginIn):
    user = await db.users.find_one({"email": body.email.lower()})
    if not user or not verify_pw(body.password, user["password_hash"]):
        raise HTTPException(400, "Invalid email or password")
    return {"access_token": create_token(user["id"]), "token_type": "bearer", "user": public_user(user)}

@api.get("/auth/me")
async def me(user=Depends(get_current_user)):
    return public_user(user)

# ---------- Routes: Users ----------
@api.get("/users/{user_id}")
async def get_user(user_id: str):
    u = await db.users.find_one({"id": user_id}, {"_id": 0, "password_hash": 0})
    if not u:
        raise HTTPException(404, "User not found")
    return public_user(u)

@api.get("/users/{user_id}/videos")
async def user_videos(user_id: str):
    vids = await db.videos.find({"user_id": user_id}, {"_id": 0}).sort("created_at", -1).to_list(100)
    return vids

# ---------- Routes: Videos / Feed ----------
@api.get("/videos")
async def get_feed(skip: int = 0, limit: int = 20, sport: Optional[str] = None):
    q = {}
    if sport and sport.lower() != "all":
        q["sport"] = sport
    vids = await db.videos.find(q, {"_id": 0}).sort("created_at", -1).skip(skip).limit(limit).to_list(limit)
    # attach author
    user_ids = list({v["user_id"] for v in vids})
    users = await db.users.find({"id": {"$in": user_ids}}, {"_id": 0, "password_hash": 0}).to_list(len(user_ids))
    user_map = {u["id"]: public_user(u) for u in users}
    for v in vids:
        v["author"] = user_map.get(v["user_id"])
    return vids

@api.post("/videos")
async def create_video(body: UploadIn, user=Depends(get_current_user)):
    vid = {
        "id": str(uuid.uuid4()),
        "user_id": user["id"],
        "caption": body.caption,
        "sport": body.sport,
        "hashtags": body.hashtags,
        "thumbnail_url": body.thumbnail_url,
        "video_url": body.video_url,
        "duration": body.duration,
        "likes_count": 0,
        "comments_count": 0,
        "saves_count": 0,
        "views_count": 0,
        "liked_by": [],
        "saved_by": [],
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.videos.insert_one(vid)
    # Award XP
    await db.users.update_one({"id": user["id"]}, {"$inc": {"xp": 100}})
    vid.pop("_id", None)
    return vid

@api.post("/videos/{video_id}/like")
async def like_video(video_id: str, user=Depends(get_current_user)):
    v = await db.videos.find_one({"id": video_id})
    if not v:
        raise HTTPException(404, "Video not found")
    uid = user["id"]
    liked = uid in v.get("liked_by", [])
    if liked:
        await db.videos.update_one({"id": video_id}, {"$pull": {"liked_by": uid}, "$inc": {"likes_count": -1}})
        return {"liked": False, "likes_count": v["likes_count"] - 1}
    else:
        await db.videos.update_one({"id": video_id}, {"$addToSet": {"liked_by": uid}, "$inc": {"likes_count": 1}})
        return {"liked": True, "likes_count": v["likes_count"] + 1}

@api.post("/videos/{video_id}/save")
async def save_video(video_id: str, user=Depends(get_current_user)):
    v = await db.videos.find_one({"id": video_id})
    if not v:
        raise HTTPException(404, "Video not found")
    uid = user["id"]
    saved = uid in v.get("saved_by", [])
    if saved:
        await db.videos.update_one({"id": video_id}, {"$pull": {"saved_by": uid}, "$inc": {"saves_count": -1}})
        return {"saved": False}
    else:
        await db.videos.update_one({"id": video_id}, {"$addToSet": {"saved_by": uid}, "$inc": {"saves_count": 1}})
        return {"saved": True}

@api.get("/videos/{video_id}/comments")
async def get_comments(video_id: str):
    comments = await db.comments.find({"video_id": video_id}, {"_id": 0}).sort("created_at", -1).to_list(100)
    # enrich with author
    user_ids = list({c["user_id"] for c in comments})
    users = await db.users.find({"id": {"$in": user_ids}}, {"_id": 0, "password_hash": 0}).to_list(len(user_ids))
    user_map = {u["id"]: public_user(u) for u in users}
    for c in comments:
        c["author"] = user_map.get(c["user_id"])
    return comments

@api.post("/videos/{video_id}/comments")
async def add_comment(video_id: str, body: CommentIn, user=Depends(get_current_user)):
    c = {
        "id": str(uuid.uuid4()),
        "video_id": video_id,
        "user_id": user["id"],
        "text": body.text,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.comments.insert_one(c)
    await db.videos.update_one({"id": video_id}, {"$inc": {"comments_count": 1}})
    c.pop("_id", None)
    c["author"] = public_user(user)
    return c

# ---------- Routes: Stories ----------
@api.get("/stories")
async def get_stories():
    stories = await db.stories.find({}, {"_id": 0}).sort("created_at", -1).to_list(50)
    user_ids = list({s["user_id"] for s in stories})
    users = await db.users.find({"id": {"$in": user_ids}}, {"_id": 0, "password_hash": 0}).to_list(len(user_ids))
    user_map = {u["id"]: public_user(u) for u in users}
    # group by user
    grouped = {}
    for s in stories:
        uid = s["user_id"]
        if uid not in grouped:
            grouped[uid] = {"user": user_map.get(uid), "stories": []}
        grouped[uid]["stories"].append(s)
    return list(grouped.values())

# ---------- Routes: Challenges ----------
@api.get("/challenges")
async def list_challenges(cadence: Optional[str] = None):
    q = {}
    if cadence:
        q["cadence"] = cadence
    items = await db.challenges.find(q, {"_id": 0}).sort("created_at", -1).to_list(100)
    return items

@api.get("/challenges/{challenge_id}")
async def get_challenge(challenge_id: str):
    c = await db.challenges.find_one({"id": challenge_id}, {"_id": 0})
    if not c:
        raise HTTPException(404, "Challenge not found")
    # leaderboard
    user_ids = [e["user_id"] for e in c.get("leaderboard", [])]
    users = await db.users.find({"id": {"$in": user_ids}}, {"_id": 0, "password_hash": 0}).to_list(len(user_ids))
    user_map = {u["id"]: public_user(u) for u in users}
    for e in c.get("leaderboard", []):
        e["user"] = user_map.get(e["user_id"])
    return c

@api.post("/challenges/{challenge_id}/join")
async def join_challenge(challenge_id: str, user=Depends(get_current_user)):
    c = await db.challenges.find_one({"id": challenge_id})
    if not c:
        raise HTTPException(404, "Challenge not found")
    await db.challenges.update_one(
        {"id": challenge_id}, {"$addToSet": {"participants": user["id"]}, "$inc": {"participants_count": 1}}
    )
    await db.users.update_one({"id": user["id"]}, {"$inc": {"xp": 50}})
    return {"joined": True}

# ---------- Routes: Tournaments ----------
@api.get("/tournaments")
async def list_tournaments():
    items = await db.tournaments.find({}, {"_id": 0}).sort("starts_at", 1).to_list(100)
    return items

@api.get("/tournaments/{tournament_id}")
async def get_tournament(tournament_id: str):
    t = await db.tournaments.find_one({"id": tournament_id}, {"_id": 0})
    if not t:
        raise HTTPException(404, "Tournament not found")
    return t

# ---------- Routes: Opportunities ----------
@api.get("/opportunities")
async def list_opportunities(kind: Optional[str] = None):
    q = {}
    if kind and kind.lower() != "all":
        q["kind"] = kind
    items = await db.opportunities.find(q, {"_id": 0}).sort("created_at", -1).to_list(100)
    return items

# ---------- Routes: Leaderboards ----------
@api.get("/leaderboard")
async def leaderboard(scope: str = "country"):
    users = await db.users.find({}, {"_id": 0, "password_hash": 0}).sort("xp", -1).limit(20).to_list(20)
    return [public_user(u) for u in users]

# ---------- Routes: Search/Explore ----------
@api.get("/search")
async def search(q: str = "", sport: Optional[str] = None):
    query = {}
    if q:
        query["$or"] = [
            {"full_name": {"$regex": q, "$options": "i"}},
            {"username": {"$regex": q, "$options": "i"}},
            {"location": {"$regex": q, "$options": "i"}},
        ]
    if sport and sport.lower() != "all":
        query["sport"] = sport
    users = await db.users.find(query, {"_id": 0, "password_hash": 0}).limit(20).to_list(20)
    return {"users": [public_user(u) for u in users]}

# ---------- Routes: Notifications ----------
@api.get("/notifications")
async def get_notifications(user=Depends(get_current_user)):
    items = await db.notifications.find({"user_id": user["id"]}, {"_id": 0}).sort("created_at", -1).limit(50).to_list(50)
    return items

# ---------- Health ----------
@api.get("/")
async def root():
    return {"ok": True, "service": "RePlay API"}

# ---------- Seed ----------
SPORTS = ["Football", "Cricket", "Basketball", "Volleyball", "Hockey", "Kabaddi",
          "Athletics", "Badminton", "Table Tennis", "Tennis", "Boxing", "Swimming", "Cycling", "Martial Arts"]

SEED_THUMBS = [
    "https://images.pexels.com/photos/15048601/pexels-photo-15048601.jpeg",
    "https://images.unsplash.com/photo-1544698310-74ea9d1c8258?w=800",
    "https://images.unsplash.com/photo-1431324155629-1a6deb1dec8d?w=800",
    "https://images.unsplash.com/photo-1517747614396-d21a78b850e8?w=800",
    "https://images.unsplash.com/photo-1577471488278-16eec37ffcc2?w=800",
    "https://images.unsplash.com/photo-1546519638-68e109498ffc?w=800",
    "https://images.unsplash.com/photo-1530549387789-4c1017266635?w=800",
    "https://images.unsplash.com/photo-1551958219-acbc608c6377?w=800",
    "https://images.unsplash.com/photo-1486286701208-1d58e9338013?w=800",
    "https://images.unsplash.com/photo-1579952363873-27f3bade9f55?w=800",
    "https://images.unsplash.com/photo-1574629810360-7efbbe195018?w=800",
    "https://images.unsplash.com/photo-1517466787929-bc90951d0974?w=800",
    "https://images.unsplash.com/photo-1593341646782-e0b495cff86d?w=800",
    "https://images.unsplash.com/photo-1606925797300-0b35e9d1794e?w=800",
    "https://images.unsplash.com/photo-1571019613454-1cb2f99b2d8b?w=800",
]

async def seed_db():
    if await db.users.count_documents({}) > 0:
        return
    print("Seeding RePlay demo data...")

    # Demo athletes
    athletes = [
        ("Arjun Sharma", "arjun.s", "Football", "Striker", "Mumbai, India", "Mumbai City FC", True, 4820, 18, 12450, 1),
        ("Priya Reddy", "priya.r", "Cricket", "All-Rounder", "Hyderabad, India", "Hyderabad U-21", True, 3950, 15, 8230, 3),
        ("Vikram Singh", "vikram.s", "Basketball", "Point Guard", "Delhi, India", "Delhi Capitals BBL", False, 3210, 12, 5610, 7),
        ("Ananya Iyer", "ananya.i", "Badminton", "Singles", "Bengaluru, India", "PBSP Academy", True, 2980, 11, 4870, 5),
        ("Rohan Mehra", "rohan.m", "Football", "Midfielder", "Pune, India", "FC Pune", False, 2450, 9, 3210, 12),
        ("Sneha Kapoor", "sneha.k", "Tennis", "Singles", "Chandigarh, India", "Chandigarh Lawn TC", False, 2100, 8, 2940, 18),
        ("Karan Patel", "karan.p", "Cricket", "Fast Bowler", "Ahmedabad, India", "Gujarat Titans Acad.", False, 1890, 7, 2410, 24),
        ("Ishita Nair", "ishita.n", "Athletics", "100m Sprint", "Kochi, India", "Kerala Athletics", True, 1750, 7, 2150, 9),
        ("Aditya Rao", "aditya.r", "Volleyball", "Spiker", "Chennai, India", "TN Volleyball Acad.", False, 1430, 6, 1820, 32),
        ("Maya Joshi", "maya.j", "Swimming", "Freestyle", "Mumbai, India", "AquaPro Mumbai", False, 1210, 5, 1450, 21),
    ]

    user_docs = []
    # Demo user (login: demo@replay.com / Demo@123)
    demo_uid = str(uuid.uuid4())
    user_docs.append({
        "id": demo_uid,
        "email": "demo@replay.com",
        "username": "demo_athlete",
        "password_hash": hash_pw("Demo@123"),
        "full_name": "Demo Athlete",
        "sport": "Football",
        "position": "Winger",
        "age_group": "U-21",
        "location": "Mumbai, India",
        "club": "RePlay United",
        "bio": "Built different. Trained harder. Tag me in your highlights.",
        "avatar": "https://api.dicebear.com/7.x/avataaars/png?seed=demo_athlete",
        "cover": "https://images.unsplash.com/photo-1517747614396-d21a78b850e8?w=800",
        "verified": True,
        "xp": 1280,
        "level": 5,
        "streak_days": 12,
        "followers": 1240,
        "following": 86,
        "opportunity_score": 78,
        "district_rank": 4,
        "state_rank": 38,
        "country_rank": 412,
        "badges": ["Newcomer", "7-Day Streak", "Crossbar Champ", "Trending Creator"],
        "achievements": ["Top Scorer - U21 Mumbai League", "Player of the Month - Jan 2026"],
        "created_at": datetime.now(timezone.utc).isoformat(),
    })

    for i, (name, uname, sport, pos, loc, club, verified, xp, lvl, followers, drank) in enumerate(athletes):
        uid = str(uuid.uuid4())
        user_docs.append({
            "id": uid,
            "email": f"{uname}@replay.demo",
            "username": uname,
            "password_hash": hash_pw("Athlete@123"),
            "full_name": name,
            "sport": sport,
            "position": pos,
            "age_group": "U-21" if i % 2 == 0 else "Senior",
            "location": loc,
            "club": club,
            "bio": f"{sport} player. {pos}. Grinding daily.",
            "avatar": f"https://api.dicebear.com/7.x/avataaars/png?seed={uname}",
            "cover": SEED_THUMBS[i % len(SEED_THUMBS)],
            "verified": verified,
            "xp": xp,
            "level": lvl,
            "streak_days": (i * 3) % 30 + 1,
            "followers": followers,
            "following": 50 + i * 10,
            "opportunity_score": 90 - i * 5,
            "district_rank": drank,
            "state_rank": drank * 10,
            "country_rank": drank * 80,
            "badges": ["Verified Athlete"] if verified else ["Rising Star"],
            "achievements": [f"{sport} District Champion 2025"],
            "created_at": datetime.now(timezone.utc).isoformat(),
        })

    await db.users.insert_many(user_docs)

    # Videos
    captions = [
        "Top corner finish 🔥 Practice pays off!",
        "Crossbar challenge — first try, no edit!",
        "Wicket of the day. Yorker on the money.",
        "Step back three. All net. 🏀",
        "Smashing it from the baseline 🎾",
        "Sprint drills at sunrise 🌅",
        "Boxing footwork session, week 4.",
        "Nutmeg of the season! 😎",
        "Free kick wonderstrike. Watch the curve.",
        "Diving header for the winner!",
        "Cover drive textbook style 🏏",
        "Volleyball spike at full power.",
        "Badminton smash drill — 50 reps!",
        "100m sprint personal best today.",
        "Behind-the-scenes recovery routine.",
    ]
    hashtags_pool = [["football", "skills", "streetfootball"], ["cricket", "yorker", "fastbowling"],
                    ["basketball", "stepback", "dunk"], ["badminton", "smash", "training"],
                    ["athletics", "sprint", "personalbest"], ["volleyball", "spike", "team"],
                    ["boxing", "footwork", "training"], ["tennis", "baseline", "rally"]]

    videos = []
    for i in range(len(captions)):
        author = user_docs[i % len(user_docs)]
        videos.append({
            "id": str(uuid.uuid4()),
            "user_id": author["id"],
            "caption": captions[i],
            "sport": author["sport"],
            "hashtags": hashtags_pool[i % len(hashtags_pool)],
            "thumbnail_url": SEED_THUMBS[i % len(SEED_THUMBS)],
            "video_url": None,
            "duration": 8 + (i * 3) % 38,
            "likes_count": 120 + i * 47,
            "comments_count": 8 + i * 3,
            "saves_count": 12 + i * 5,
            "views_count": 1200 + i * 340,
            "liked_by": [],
            "saved_by": [],
            "created_at": (datetime.now(timezone.utc) - timedelta(hours=i * 4)).isoformat(),
        })
    await db.videos.insert_many(videos)

    # Comments
    comment_samples = ["This is insane! 🔥", "How did you do that??", "Goals 🎯", "Tagged my coach!", "We need more of this"]
    comments = []
    for i, v in enumerate(videos[:8]):
        for j in range(3):
            author = user_docs[(i + j + 1) % len(user_docs)]
            comments.append({
                "id": str(uuid.uuid4()),
                "video_id": v["id"],
                "user_id": author["id"],
                "text": comment_samples[(i + j) % len(comment_samples)],
                "created_at": (datetime.now(timezone.utc) - timedelta(minutes=i * 30 + j * 10)).isoformat(),
            })
    if comments:
        await db.comments.insert_many(comments)

    # Stories
    story_types = ["Training", "Match Day", "Gym", "Recovery", "Travel", "Locker Room"]
    stories = []
    for i, u in enumerate(user_docs[:7]):
        stories.append({
            "id": str(uuid.uuid4()),
            "user_id": u["id"],
            "type": story_types[i % len(story_types)],
            "image_url": SEED_THUMBS[(i + 3) % len(SEED_THUMBS)],
            "created_at": (datetime.now(timezone.utc) - timedelta(hours=i * 2)).isoformat(),
            "expires_at": (datetime.now(timezone.utc) + timedelta(hours=24 - i * 2)).isoformat(),
        })
    await db.stories.insert_many(stories)

    # Challenges
    challenges = [
        ("Crossbar Challenge", "daily", "Football", "Hit the crossbar from outside the box. Best 3 attempts.",
         SEED_THUMBS[1], "24h left", 500, 4820),
        ("Weak Foot Finish", "weekly", "Football", "Score 5 goals with your weaker foot.",
         SEED_THUMBS[3], "3d left", 750, 2140),
        ("Longest Keepy Uppy", "daily", "Football", "Most consecutive juggles wins the day.",
         SEED_THUMBS[5], "24h left", 400, 6310),
        ("Fastest Sprint", "weekly", "Athletics", "100m sprint. Submit your timed run.",
         SEED_THUMBS[8], "5d left", 1000, 1820),
        ("Best Celebration", "monthly", "All", "Most creative goal celebration of the month.",
         SEED_THUMBS[9], "12d left", 2000, 9450),
        ("Nutmeg Challenge", "weekly", "Football", "Cleanest nutmeg of the week.",
         SEED_THUMBS[10], "4d left", 600, 3210),
    ]
    chal_docs = []
    for title, cadence, sport, desc, cover, time_left, xp_reward, p_count in challenges:
        # build a leaderboard
        lb = []
        for idx, u in enumerate(user_docs[:5]):
            lb.append({"user_id": u["id"], "score": 250 - idx * 30, "rank": idx + 1})
        chal_docs.append({
            "id": str(uuid.uuid4()),
            "title": title,
            "cadence": cadence,
            "sport": sport,
            "description": desc,
            "cover": cover,
            "time_left": time_left,
            "xp_reward": xp_reward,
            "participants_count": p_count,
            "participants": [u["id"] for u in user_docs[:5]],
            "leaderboard": lb,
            "created_at": datetime.now(timezone.utc).isoformat(),
        })
    await db.challenges.insert_many(chal_docs)

    # Tournaments
    tournaments = [
        ("Mumbai U-21 Premier Cup", "Football", "Mumbai, India", "2026-03-12", "Open Registration", 32,
         "https://images.unsplash.com/photo-1431324155629-1a6deb1dec8d?w=800"),
        ("Hyderabad T20 Knockout", "Cricket", "Hyderabad, India", "2026-03-18", "Open Registration", 16,
         "https://images.unsplash.com/photo-1540747913346-19e32dc3e97e?w=800"),
        ("South Zone Basketball Showdown", "Basketball", "Chennai, India", "2026-03-22", "Open Registration", 12,
         "https://images.unsplash.com/photo-1546519638-68e109498ffc?w=800"),
        ("Delhi Open Badminton 2026", "Badminton", "Delhi, India", "2026-04-02", "Open Registration", 64,
         "https://images.unsplash.com/photo-1626224583764-f87db24ac4ea?w=800"),
        ("National Athletics Meet", "Athletics", "Pune, India", "2026-04-15", "Coming Soon", 200,
         "https://images.unsplash.com/photo-1486286701208-1d58e9338013?w=800"),
    ]
    t_docs = []
    for name, sport, loc, date, stat, teams, cover in tournaments:
        t_docs.append({
            "id": str(uuid.uuid4()),
            "name": name,
            "sport": sport,
            "location": loc,
            "starts_at": date,
            "status": stat,
            "teams_count": teams,
            "prize_pool": "₹2,50,000",
            "cover": cover,
            "organizer": "RePlay Sports League",
            "fixtures": [
                {"home": "Team Alpha", "away": "Team Beta", "time": "Mar 12, 10:00 AM"},
                {"home": "Team Gamma", "away": "Team Delta", "time": "Mar 12, 2:00 PM"},
            ],
            "created_at": datetime.now(timezone.utc).isoformat(),
        })
    await db.tournaments.insert_many(t_docs)

    # Opportunities
    opps = [
        ("Trial: Mumbai City FC U-21", "trial", "Football", "Mumbai, India", "Open trials for U-21 squad. Bring boots and ID.",
         SEED_THUMBS[1], "Apply by Mar 10"),
        ("Scholarship: SAI Sports Authority", "scholarship", "All", "Pan India", "Full sports scholarship for emerging athletes.",
         SEED_THUMBS[3], "Apply by Mar 25"),
        ("Coaching Camp: Cricket Pace Bowling", "camp", "Cricket", "Bengaluru, India", "7-day intensive pace bowling camp.",
         SEED_THUMBS[6], "Starts Apr 2"),
        ("Sponsor Hunt: Sportswear Brand", "sponsor", "All", "Remote", "Apply to be a brand athlete. ₹50k stipend.",
         SEED_THUMBS[8], "Rolling"),
        ("Academy: Delhi Capitals Basketball", "academy", "Basketball", "Delhi, India", "Year-long elite academy program.",
         SEED_THUMBS[7], "Apply by Mar 30"),
        ("Tournament Open: South Zone Cup", "tournament", "Football", "Chennai, India", "Register your team for South Zone Cup.",
         SEED_THUMBS[2], "Register by Mar 20"),
    ]
    o_docs = []
    for title, kind, sport, loc, desc, cover, deadline in opps:
        o_docs.append({
            "id": str(uuid.uuid4()),
            "title": title,
            "kind": kind,
            "sport": sport,
            "location": loc,
            "description": desc,
            "cover": cover,
            "deadline": deadline,
            "created_at": datetime.now(timezone.utc).isoformat(),
        })
    await db.opportunities.insert_many(o_docs)

    # Notifications for demo user
    notifs = [
        {"id": str(uuid.uuid4()), "user_id": demo_uid, "type": "coach_view",
         "title": "Coach viewed your profile", "body": "Coach Rajiv from Mumbai City FC viewed your highlights.",
         "created_at": (datetime.now(timezone.utc) - timedelta(hours=2)).isoformat()},
        {"id": str(uuid.uuid4()), "user_id": demo_uid, "type": "challenge",
         "title": "Crossbar Challenge ending soon", "body": "4 hours left. Submit your entry to win XP.",
         "created_at": (datetime.now(timezone.utc) - timedelta(hours=4)).isoformat()},
        {"id": str(uuid.uuid4()), "user_id": demo_uid, "type": "tournament",
         "title": "Mumbai U-21 Premier Cup", "body": "Registration is now open. You are eligible.",
         "created_at": (datetime.now(timezone.utc) - timedelta(hours=8)).isoformat()},
        {"id": str(uuid.uuid4()), "user_id": demo_uid, "type": "milestone",
         "title": "🎉 5,000 XP milestone!", "body": "You unlocked the Performance Pro badge.",
         "created_at": (datetime.now(timezone.utc) - timedelta(days=1)).isoformat()},
    ]
    await db.notifications.insert_many(notifs)
    print(f"Seed complete: {len(user_docs)} users, {len(videos)} videos, {len(chal_docs)} challenges, {len(t_docs)} tournaments, {len(o_docs)} opportunities.")


@app.on_event("startup")
async def on_startup():
    try:
        await seed_db()
    except Exception as e:
        logging.exception("Seed failed: %s", e)


@app.on_event("shutdown")
async def on_shutdown():
    client.close()

app.include_router(api)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s")
logger = logging.getLogger("replay")
