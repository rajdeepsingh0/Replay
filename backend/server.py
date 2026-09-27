"""RePlay - Sports Social Platform Backend (FastAPI + MongoDB)."""
from fastapi import FastAPI, APIRouter, Depends, HTTPException, status, Request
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
from emergentintegrations.payments.stripe.checkout import StripeCheckout, CheckoutSessionRequest
from slowapi import Limiter
from slowapi.util import get_remote_address
from slowapi.errors import RateLimitExceeded
from slowapi.middleware import SlowAPIMiddleware
from fastapi.responses import JSONResponse
import os
import re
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
JWT_REFRESH_DAYS = 90
STRIPE_API_KEY = os.environ.get("STRIPE_API_KEY", "sk_test_emergent")
PREMIUM_AMOUNT = 299.0  # INR / month equivalent (test mode uses USD-equivalent)
PREMIUM_CURRENCY = "usd"

# Mongo
client = AsyncIOMotorClient(MONGO_URL)
db = client[DB_NAME]

# Rate limiter (IP based)
limiter = Limiter(key_func=get_remote_address)

# App
app = FastAPI(title="RePlay API")
app.state.limiter = limiter
app.add_exception_handler(
    RateLimitExceeded,
    lambda r, e: JSONResponse({"detail": "Too many requests"}, status_code=429),
)
app.add_middleware(SlowAPIMiddleware)

# Structured request logging middleware
@app.middleware("http")
async def add_request_id(request: Request, call_next):
    rid = request.headers.get("x-request-id") or str(uuid.uuid4())[:8]
    request.state.request_id = rid
    response = await call_next(request)
    response.headers["x-request-id"] = rid
    return response

api = APIRouter(prefix="/api")
pwd_ctx = CryptContext(schemes=["bcrypt"], deprecated="auto")
bearer = HTTPBearer(auto_error=False)

# ---------- Content moderation (lightweight, no external API) ----------
BANNED_WORDS = {
    # very small blocklist; replace with real moderation later
    "spam", "scam", "fuck", "shit", "bitch", "asshole", "cunt", "nigger",
    "faggot", "retard", "porn", "xxx",
}

def is_clean(text: str) -> bool:
    """Returns False if text contains banned words. Case-insensitive whole-word match."""
    t = text.lower()
    tokens = re.findall(r"[a-z0-9']+", t)
    return not any(tok in BANNED_WORDS for tok in tokens)

def assert_clean(text: str, field: str = "text"):
    if not is_clean(text):
        raise HTTPException(400, f"{field} contains inappropriate language")

# ---------- Password policy ----------
PWD_MIN = 8

def validate_password(p: str):
    if len(p) < PWD_MIN:
        raise HTTPException(400, f"Password must be at least {PWD_MIN} characters")
    if not re.search(r"[A-Za-z]", p) or not re.search(r"\d", p):
        raise HTTPException(400, "Password must include at least one letter and one digit")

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
    refresh_token: Optional[str] = None
    token_type: str = "bearer"
    user: dict

class RefreshIn(BaseModel):
    refresh_token: str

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
        "typ": "access",
        "exp": datetime.now(timezone.utc) + timedelta(days=JWT_EXPIRE_DAYS),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALG)

def create_refresh_token(user_id: str, jti: str) -> str:
    payload = {
        "sub": user_id,
        "typ": "refresh",
        "jti": jti,
        "exp": datetime.now(timezone.utc) + timedelta(days=JWT_REFRESH_DAYS),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALG)

async def get_current_user(creds: Optional[HTTPAuthorizationCredentials] = Depends(bearer)):
    if not creds:
        raise HTTPException(401, "Missing token")
    try:
        payload = jwt.decode(creds.credentials, JWT_SECRET, algorithms=[JWT_ALG])
        if payload.get("typ") not in (None, "access"):
            raise HTTPException(401, "Wrong token type")
        user_id = payload.get("sub")
    except JWTError:
        raise HTTPException(401, "Invalid token")
    user = await db.users.find_one(
        {"id": user_id, "$or": [{"deleted_at": None}, {"deleted_at": {"$exists": False}}]},
        {"_id": 0, "password_hash": 0},
    )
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
        "premium": u.get("premium", False),
        "premium_until": u.get("premium_until"),
    }

# ---------- Routes: Auth ----------
@api.post("/auth/signup", response_model=TokenOut)
@limiter.limit("5/minute")
async def signup(request: Request, body: SignupIn):
    validate_password(body.password)
    if not is_clean(body.full_name):
        raise HTTPException(400, "Name contains inappropriate content")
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
    jti = str(uuid.uuid4())
    await db.refresh_tokens.insert_one({"jti": jti, "user_id": uid, "revoked": False, "created_at": datetime.now(timezone.utc).isoformat()})
    return {
        "access_token": create_token(uid),
        "refresh_token": create_refresh_token(uid, jti),
        "token_type": "bearer",
        "user": public_user(user_doc),
    }

@api.post("/auth/login", response_model=TokenOut)
@limiter.limit("10/minute")
async def login(request: Request, body: LoginIn):
    user = await db.users.find_one({"email": body.email.lower()})
    if user:
        locked_until = user.get("locked_until")
        if locked_until and datetime.fromisoformat(locked_until) > datetime.now(timezone.utc):
            raise HTTPException(429, "Account temporarily locked. Try again in 15 minutes.")
    if not user or not verify_pw(body.password, user["password_hash"]):
        if user:
            failed = (user.get("failed_logins") or 0) + 1
            update: dict = {"failed_logins": failed}
            if failed >= 5:
                update["locked_until"] = (datetime.now(timezone.utc) + timedelta(minutes=15)).isoformat()
                update["failed_logins"] = 0
            await db.users.update_one({"id": user["id"]}, {"$set": update})
        raise HTTPException(400, "Invalid email or password")
    # Success — reset lockout state
    await db.users.update_one(
        {"id": user["id"]},
        {"$set": {"failed_logins": 0, "locked_until": None, "last_login": datetime.now(timezone.utc).isoformat()}},
    )
    jti = str(uuid.uuid4())
    await db.refresh_tokens.insert_one({"jti": jti, "user_id": user["id"], "revoked": False, "created_at": datetime.now(timezone.utc).isoformat()})
    return {
        "access_token": create_token(user["id"]),
        "refresh_token": create_refresh_token(user["id"], jti),
        "token_type": "bearer",
        "user": public_user(user),
    }

@api.post("/auth/refresh")
async def refresh_token(body: RefreshIn):
    try:
        payload = jwt.decode(body.refresh_token, JWT_SECRET, algorithms=[JWT_ALG])
    except JWTError:
        raise HTTPException(401, "Invalid refresh token")
    if payload.get("typ") != "refresh":
        raise HTTPException(401, "Wrong token type")
    user_id = payload.get("sub")
    old_jti = payload.get("jti")
    # rotation: revoke old, mint new
    tok = await db.refresh_tokens.find_one({"jti": old_jti})
    if not tok or tok.get("revoked"):
        raise HTTPException(401, "Refresh token revoked or unknown")
    await db.refresh_tokens.update_one({"jti": old_jti}, {"$set": {"revoked": True, "revoked_at": datetime.now(timezone.utc).isoformat()}})
    new_jti = str(uuid.uuid4())
    await db.refresh_tokens.insert_one({"jti": new_jti, "user_id": user_id, "revoked": False, "created_at": datetime.now(timezone.utc).isoformat()})
    return {
        "access_token": create_token(user_id),
        "refresh_token": create_refresh_token(user_id, new_jti),
        "token_type": "bearer",
    }

@api.post("/auth/logout")
async def logout(body: RefreshIn):
    try:
        payload = jwt.decode(body.refresh_token, JWT_SECRET, algorithms=[JWT_ALG])
        jti = payload.get("jti")
        if jti:
            await db.refresh_tokens.update_one({"jti": jti}, {"$set": {"revoked": True}})
    except JWTError:
        pass
    return {"ok": True}

@api.post("/auth/delete-account")
async def delete_account(user=Depends(get_current_user)):
    """Soft-delete: marks user + revokes all refresh tokens. GDPR/DPDP compliant."""
    now = datetime.now(timezone.utc).isoformat()
    await db.users.update_one(
        {"id": user["id"]},
        {"$set": {"deleted_at": now, "email": f"deleted+{user['id']}@replay.deleted"}},
    )
    await db.refresh_tokens.update_many({"user_id": user["id"]}, {"$set": {"revoked": True}})
    return {"deleted": True}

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
    assert_clean(body.caption, "Caption")
    for h in body.hashtags:
        assert_clean(h, "Hashtag")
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
    assert_clean(body.text, "Comment")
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

# ---------- Routes: Messages (DMs + Team Chat) ----------
class MessageIn(BaseModel):
    text: str

def _dm_key(a: str, b: str) -> str:
    return "::".join(sorted([a, b]))

@api.get("/conversations")
async def list_conversations(user=Depends(get_current_user)):
    convs = await db.conversations.find(
        {"participants": user["id"]}, {"_id": 0}
    ).sort("last_message_at", -1).to_list(100)
    # hydrate the "other" user for DMs
    other_ids = set()
    for c in convs:
        if c.get("kind") == "dm":
            for p in c["participants"]:
                if p != user["id"]:
                    other_ids.add(p)
    others = await db.users.find({"id": {"$in": list(other_ids)}}, {"_id": 0, "password_hash": 0}).to_list(len(other_ids))
    user_map = {u["id"]: public_user(u) for u in others}
    for c in convs:
        if c.get("kind") == "dm":
            for p in c["participants"]:
                if p != user["id"]:
                    c["other_user"] = user_map.get(p)
                    break
    return convs

@api.post("/conversations/dm/{other_user_id}")
async def get_or_create_dm(other_user_id: str, user=Depends(get_current_user)):
    if other_user_id == user["id"]:
        raise HTTPException(400, "Cannot DM yourself")
    other = await db.users.find_one({"id": other_user_id}, {"_id": 0, "password_hash": 0})
    if not other:
        raise HTTPException(404, "User not found")
    key = _dm_key(user["id"], other_user_id)
    existing = await db.conversations.find_one({"key": key}, {"_id": 0})
    if existing:
        existing["other_user"] = public_user(other)
        return existing
    conv = {
        "id": str(uuid.uuid4()),
        "kind": "dm",
        "key": key,
        "participants": sorted([user["id"], other_user_id]),
        "title": None,
        "cover": None,
        "last_message": None,
        "last_message_at": datetime.now(timezone.utc).isoformat(),
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.conversations.insert_one(dict(conv))
    conv["other_user"] = public_user(other)
    return conv

@api.get("/conversations/{conv_id}/messages")
async def list_messages(conv_id: str, user=Depends(get_current_user)):
    conv = await db.conversations.find_one({"id": conv_id})
    if not conv:
        raise HTTPException(404, "Conversation not found")
    # for DM, must be participant. For team, must be member.
    if conv.get("kind") == "dm" and user["id"] not in conv["participants"]:
        raise HTTPException(403, "Not a participant")
    msgs = await db.messages.find({"conversation_id": conv_id}, {"_id": 0}).sort("created_at", 1).limit(200).to_list(200)
    # hydrate authors
    uids = list({m["user_id"] for m in msgs})
    users = await db.users.find({"id": {"$in": uids}}, {"_id": 0, "password_hash": 0}).to_list(len(uids))
    user_map = {u["id"]: public_user(u) for u in users}
    for m in msgs:
        m["author"] = user_map.get(m["user_id"])
    return msgs

@api.post("/conversations/{conv_id}/messages")
async def send_message(conv_id: str, body: MessageIn, user=Depends(get_current_user)):
    conv = await db.conversations.find_one({"id": conv_id})
    if not conv:
        raise HTTPException(404, "Conversation not found")
    if conv.get("kind") == "dm" and user["id"] not in conv["participants"]:
        raise HTTPException(403, "Not a participant")
    if conv.get("kind") == "team":
        team = await db.teams.find_one({"id": conv.get("team_id")})
        if not team or user["id"] not in team.get("members", []):
            raise HTTPException(403, "Not a team member")
    text = body.text.strip()
    if not text:
        raise HTTPException(400, "Empty message")
    if not is_clean(text):
        raise HTTPException(400, "Message contains inappropriate language")
    msg = {
        "id": str(uuid.uuid4()),
        "conversation_id": conv_id,
        "user_id": user["id"],
        "text": text,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.messages.insert_one(dict(msg))
    await db.conversations.update_one(
        {"id": conv_id},
        {"$set": {"last_message": text[:100], "last_message_at": msg["created_at"]}},
    )
    msg["author"] = public_user(user)
    return msg

# ---------- Routes: Teams ----------
@api.get("/teams")
async def list_teams(sport: Optional[str] = None):
    q = {}
    if sport and sport.lower() != "all":
        q["sport"] = sport
    teams = await db.teams.find(q, {"_id": 0}).sort("name", 1).to_list(50)
    return teams

@api.get("/teams/{team_id}")
async def get_team(team_id: str):
    t = await db.teams.find_one({"id": team_id}, {"_id": 0})
    if not t:
        raise HTTPException(404, "Team not found")
    members = await db.users.find({"id": {"$in": t.get("members", [])}}, {"_id": 0, "password_hash": 0}).to_list(50)
    t["members_hydrated"] = [public_user(m) for m in members]
    return t

@api.post("/teams/{team_id}/join")
async def join_team(team_id: str, user=Depends(get_current_user)):
    t = await db.teams.find_one({"id": team_id})
    if not t:
        raise HTTPException(404, "Team not found")
    is_member = user["id"] in t.get("members", [])
    if is_member:
        return {"joined": True, "already": True}
    await db.teams.update_one(
        {"id": team_id},
        {"$addToSet": {"members": user["id"]}, "$inc": {"members_count": 1}},
    )
    # also add to the team conversation so user can chat
    if t.get("conversation_id"):
        await db.conversations.update_one(
            {"id": t["conversation_id"]},
            {"$addToSet": {"participants": user["id"]}},
        )
    return {"joined": True, "already": False}

# ---------- Routes: Sponsors / Brand Marketplace ----------
class ApplyIn(BaseModel):
    pitch: str

@api.get("/sponsors")
async def list_sponsors():
    items = await db.sponsors.find({}, {"_id": 0}).sort("name", 1).to_list(100)
    return items

@api.get("/sponsors/{sponsor_id}")
async def get_sponsor(sponsor_id: str):
    sp = await db.sponsors.find_one({"id": sponsor_id}, {"_id": 0})
    if not sp:
        raise HTTPException(404, "Sponsor not found")
    listings = await db.sponsor_listings.find({"sponsor_id": sponsor_id}, {"_id": 0}).sort("created_at", -1).to_list(50)
    sp["listings"] = listings
    return sp

@api.get("/sponsor-listings")
async def list_sponsor_listings(sport: Optional[str] = None):
    q = {}
    if sport and sport.lower() != "all":
        q["sport"] = sport
    items = await db.sponsor_listings.find(q, {"_id": 0}).sort("created_at", -1).to_list(100)
    # hydrate sponsor
    sids = list({l["sponsor_id"] for l in items})
    sponsors = await db.sponsors.find({"id": {"$in": sids}}, {"_id": 0}).to_list(len(sids))
    smap = {s["id"]: s for s in sponsors}
    for l in items:
        l["sponsor"] = smap.get(l["sponsor_id"])
    return items

@api.get("/sponsor-listings/{listing_id}")
async def get_sponsor_listing(listing_id: str):
    l = await db.sponsor_listings.find_one({"id": listing_id}, {"_id": 0})
    if not l:
        raise HTTPException(404, "Listing not found")
    sp = await db.sponsors.find_one({"id": l["sponsor_id"]}, {"_id": 0})
    l["sponsor"] = sp
    return l

@api.post("/sponsor-listings/{listing_id}/apply")
async def apply_to_listing(listing_id: str, body: ApplyIn, user=Depends(get_current_user)):
    l = await db.sponsor_listings.find_one({"id": listing_id})
    if not l:
        raise HTTPException(404, "Listing not found")
    existing = await db.sponsor_applications.find_one({"listing_id": listing_id, "user_id": user["id"]})
    if existing:
        raise HTTPException(400, "Already applied")
    app_doc = {
        "id": str(uuid.uuid4()),
        "listing_id": listing_id,
        "sponsor_id": l["sponsor_id"],
        "user_id": user["id"],
        "pitch": body.pitch.strip()[:500],
        "status": "pending",
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.sponsor_applications.insert_one(dict(app_doc))
    await db.sponsor_listings.update_one({"id": listing_id}, {"$inc": {"applicants_count": 1}})
    await db.users.update_one({"id": user["id"]}, {"$inc": {"opportunity_score": 5, "xp": 30}})
    return {"applied": True, "application_id": app_doc["id"]}

@api.get("/me/applications")
async def my_applications(user=Depends(get_current_user)):
    apps = await db.sponsor_applications.find({"user_id": user["id"]}, {"_id": 0}).sort("created_at", -1).to_list(100)
    lids = list({a["listing_id"] for a in apps})
    listings = await db.sponsor_listings.find({"id": {"$in": lids}}, {"_id": 0}).to_list(len(lids))
    sids = list({l["sponsor_id"] for l in listings})
    sponsors = await db.sponsors.find({"id": {"$in": sids}}, {"_id": 0}).to_list(len(sids))
    smap = {s["id"]: s for s in sponsors}
    lmap = {l["id"]: l for l in listings}
    for a in apps:
        l = lmap.get(a["listing_id"])
        if l:
            l = dict(l)
            l["sponsor"] = smap.get(l["sponsor_id"])
            a["listing"] = l
    return apps

# ---------- Routes: Premium (Stripe) ----------
class CheckoutBody(BaseModel):
    origin: str  # e.g. https://athlete-hub-219.preview.emergentagent.com

@api.post("/premium/checkout")
async def premium_checkout(body: CheckoutBody, request: Request, user=Depends(get_current_user)):
    host_url = str(request.base_url).rstrip("/")
    webhook_url = f"{host_url}/api/stripe/webhook"
    sc = StripeCheckout(api_key=STRIPE_API_KEY, webhook_url=webhook_url)
    origin = body.origin.rstrip("/")
    req = CheckoutSessionRequest(
        amount=PREMIUM_AMOUNT,
        currency=PREMIUM_CURRENCY,
        success_url=f"{origin}/premium?status=success&session_id={{CHECKOUT_SESSION_ID}}",
        cancel_url=f"{origin}/premium?status=cancel",
        metadata={"user_id": user["id"], "kind": "premium_subscription"},
    )
    resp = await sc.create_checkout_session(req)
    # persist a payment_transactions record
    await db.payment_transactions.insert_one({
        "id": str(uuid.uuid4()),
        "session_id": resp.session_id,
        "user_id": user["id"],
        "amount": PREMIUM_AMOUNT,
        "currency": PREMIUM_CURRENCY,
        "status": "pending",
        "created_at": datetime.now(timezone.utc).isoformat(),
    })
    return {"url": resp.url, "session_id": resp.session_id}

@api.get("/premium/status/{session_id}")
async def premium_status(session_id: str, user=Depends(get_current_user)):
    sc = StripeCheckout(api_key=STRIPE_API_KEY)
    try:
        st = await sc.get_checkout_status(session_id)
    except Exception as e:
        raise HTTPException(400, f"Stripe error: {e}")
    # idempotent upgrade — but only if the session was created by THIS user
    txn = await db.payment_transactions.find_one({"session_id": session_id})
    if not txn or txn.get("user_id") != user["id"]:
        raise HTTPException(403, "Session does not belong to current user")
    if st.payment_status == "paid" and txn.get("status") != "complete":
        until = (datetime.now(timezone.utc) + timedelta(days=30)).isoformat()
        await db.users.update_one(
            {"id": user["id"]},
            {"$set": {"premium": True, "verified": True, "premium_until": until},
             "$addToSet": {"badges": "Premium Pro"}},
        )
        await db.payment_transactions.update_one(
            {"session_id": session_id},
            {"$set": {"status": "complete", "completed_at": datetime.now(timezone.utc).isoformat()}},
        )
    return {
        "status": st.status,
        "payment_status": st.payment_status,
        "amount_total": st.amount_total,
        "currency": st.currency,
    }

@app.post("/api/stripe/webhook")
async def stripe_webhook(request: Request):
    payload = await request.body()
    signature = request.headers.get("stripe-signature")
    sc = StripeCheckout(api_key=STRIPE_API_KEY)
    try:
        event = await sc.handle_webhook(payload, signature)
    except Exception as e:
        raise HTTPException(400, f"Webhook error: {e}")
    if event.event_type == "checkout.session.completed" and event.payment_status == "paid":
        user_id = (event.metadata or {}).get("user_id")
        if user_id:
            until = (datetime.now(timezone.utc) + timedelta(days=30)).isoformat()
            await db.users.update_one(
                {"id": user_id},
                {"$set": {"premium": True, "verified": True, "premium_until": until},
                 "$addToSet": {"badges": "Premium Pro"}},
            )
            await db.payment_transactions.update_one(
                {"session_id": event.session_id},
                {"$set": {"status": "complete", "completed_at": datetime.now(timezone.utc).isoformat()}},
            )
    return {"received": True}

# ---------- Routes: Live Streams ----------
class LiveScheduleIn(BaseModel):
    title: str
    sport: str
    cover: Optional[str] = None
    scheduled_at: Optional[str] = None

@api.get("/live")
async def list_live(status: Optional[str] = None):
    q: dict = {}
    if status:
        q["status"] = status
    streams = await db.live_streams.find(q, {"_id": 0}).sort([("status", -1), ("started_at", -1)]).to_list(100)
    uids = list({s["host_id"] for s in streams})
    users = await db.users.find({"id": {"$in": uids}}, {"_id": 0, "password_hash": 0}).to_list(len(uids))
    umap = {u["id"]: public_user(u) for u in users}
    for s in streams:
        s["host"] = umap.get(s["host_id"])
    return streams

@api.get("/live/{stream_id}")
async def get_live(stream_id: str):
    st = await db.live_streams.find_one({"id": stream_id}, {"_id": 0})
    if not st:
        raise HTTPException(404, "Stream not found")
    host = await db.users.find_one({"id": st["host_id"]}, {"_id": 0, "password_hash": 0})
    st["host"] = public_user(host) if host else None
    return st

@api.post("/live/schedule")
async def schedule_live(body: LiveScheduleIn, user=Depends(get_current_user)):
    assert_clean(body.title, "Title")
    sid = str(uuid.uuid4())
    doc = {
        "id": sid,
        "host_id": user["id"],
        "title": body.title.strip(),
        "sport": body.sport,
        "cover": body.cover or "https://images.unsplash.com/photo-1517747614396-d21a78b850e8?w=800",
        "status": "scheduled" if body.scheduled_at else "live",
        "scheduled_at": body.scheduled_at,
        "started_at": None if body.scheduled_at else datetime.now(timezone.utc).isoformat(),
        "ended_at": None,
        "hls_url": None,  # populated by streaming provider (Mux/100ms/AWS IVS)
        "viewer_count": 0,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.live_streams.insert_one(dict(doc))
    return doc

@api.post("/live/{stream_id}/start")
async def start_live(stream_id: str, user=Depends(get_current_user)):
    st = await db.live_streams.find_one({"id": stream_id})
    if not st:
        raise HTTPException(404, "Stream not found")
    if st["host_id"] != user["id"]:
        raise HTTPException(403, "Only host can start")
    await db.live_streams.update_one(
        {"id": stream_id},
        {"$set": {"status": "live", "started_at": datetime.now(timezone.utc).isoformat()}},
    )
    return {"started": True}

@api.post("/live/{stream_id}/end")
async def end_live(stream_id: str, user=Depends(get_current_user)):
    st = await db.live_streams.find_one({"id": stream_id})
    if not st:
        raise HTTPException(404, "Stream not found")
    if st["host_id"] != user["id"]:
        raise HTTPException(403, "Only host can end")
    await db.live_streams.update_one(
        {"id": stream_id},
        {"$set": {"status": "ended", "ended_at": datetime.now(timezone.utc).isoformat()}},
    )
    return {"ended": True}

@api.post("/live/{stream_id}/join")
async def join_live(stream_id: str, user=Depends(get_current_user)):
    st = await db.live_streams.find_one({"id": stream_id})
    if not st:
        raise HTTPException(404, "Stream not found")
    await db.live_streams.update_one({"id": stream_id}, {"$inc": {"viewer_count": 1}})
    return {"joined": True}

# ---------- Health ----------
@api.get("/")
async def root():
    return {"ok": True, "service": "RePlay API"}

@api.get("/health")
async def health():
    try:
        await db.command("ping")
        db_ok = True
    except Exception:
        db_ok = False
    return {"status": "ok" if db_ok else "degraded", "db": db_ok, "ts": datetime.now(timezone.utc).isoformat()}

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

    # ---------- Teams ----------
    team_specs = [
        ("Mumbai City U-21", "Football", "Mumbai, India",
         "Youth squad of Mumbai City FC. Training Tue/Thu/Sat.",
         "https://images.unsplash.com/photo-1431324155629-1a6deb1dec8d?w=800",
         [user_docs[0]["id"], user_docs[1]["id"], user_docs[5]["id"]]),  # demo, arjun, rohan
        ("Hyderabad U-21 Cricket", "Cricket", "Hyderabad, India",
         "T20 squad. Net practice 6 AM daily.",
         "https://images.unsplash.com/photo-1540747913346-19e32dc3e97e?w=800",
         [user_docs[2]["id"], user_docs[7]["id"]]),
        ("Delhi Capitals BBL", "Basketball", "Delhi, India",
         "Elite basketball squad. Open trials in March.",
         "https://images.unsplash.com/photo-1546519638-68e109498ffc?w=800",
         [user_docs[3]["id"]]),
        ("PBSP Smashers", "Badminton", "Bengaluru, India",
         "Top-ranked badminton club. PBL feeder pathway.",
         "https://images.unsplash.com/photo-1626224583764-f87db24ac4ea?w=800",
         [user_docs[4]["id"]]),
    ]
    team_docs = []
    team_convs = []
    team_msgs = []
    sample_team_msgs = [
        "Training tomorrow 6 AM. Be there.",
        "Great session yesterday boys 💪",
        "Match fixture is up on the team page.",
        "Coach wants the recovery videos by tonight.",
        "Who's in for extra finishing drills after main session?",
    ]
    for name, sport, loc, desc, cover, members in team_specs:
        tid = str(uuid.uuid4())
        cid = str(uuid.uuid4())
        team_docs.append({
            "id": tid,
            "name": name,
            "sport": sport,
            "location": loc,
            "description": desc,
            "cover": cover,
            "members": members,
            "members_count": len(members),
            "conversation_id": cid,
            "created_at": datetime.now(timezone.utc).isoformat(),
        })
        team_convs.append({
            "id": cid,
            "kind": "team",
            "team_id": tid,
            "title": name,
            "cover": cover,
            "participants": list(members),
            "last_message": sample_team_msgs[0],
            "last_message_at": (datetime.now(timezone.utc) - timedelta(minutes=15)).isoformat(),
            "created_at": datetime.now(timezone.utc).isoformat(),
        })
        for i, m in enumerate(members[:3]):
            team_msgs.append({
                "id": str(uuid.uuid4()),
                "conversation_id": cid,
                "user_id": m,
                "text": sample_team_msgs[i % len(sample_team_msgs)],
                "created_at": (datetime.now(timezone.utc) - timedelta(minutes=60 - i * 15)).isoformat(),
            })
    if team_docs:
        await db.teams.insert_many(team_docs)
        await db.conversations.insert_many(team_convs)
    if team_msgs:
        await db.messages.insert_many(team_msgs)

    # ---------- DM conversations + messages ----------
    dm_pairs = [
        (demo_uid, user_docs[1]["id"], ["Hey, saw your goal — class!", "Thanks bro 🙏 yours was unreal too", "Training tomorrow? Same spot?"]),
        (demo_uid, user_docs[3]["id"], ["Coach asked about your form. Looking good.", "Appreciate it. Let's link up after the match."]),
        (demo_uid, user_docs[7]["id"], ["You free for the Mumbai showcase next week?", "Send me details!"]),
    ]
    dm_convs = []
    dm_msgs = []
    for a, b, texts in dm_pairs:
        cid = str(uuid.uuid4())
        dm_convs.append({
            "id": cid,
            "kind": "dm",
            "key": _dm_key(a, b),
            "participants": sorted([a, b]),
            "title": None,
            "cover": None,
            "last_message": texts[-1][:100],
            "last_message_at": datetime.now(timezone.utc).isoformat(),
            "created_at": datetime.now(timezone.utc).isoformat(),
        })
        for i, t in enumerate(texts):
            sender = a if i % 2 == 0 else b
            dm_msgs.append({
                "id": str(uuid.uuid4()),
                "conversation_id": cid,
                "user_id": sender,
                "text": t,
                "created_at": (datetime.now(timezone.utc) - timedelta(minutes=(len(texts) - i) * 8)).isoformat(),
            })
    if dm_convs:
        await db.conversations.insert_many(dm_convs)
    if dm_msgs:
        await db.messages.insert_many(dm_msgs)

    # ---------- Sponsors / Brand Marketplace ----------
    sponsor_specs = [
        ("Nivia Sports", "Pan-India sportswear & equipment brand. Official kit partner of national leagues.",
         "https://images.unsplash.com/photo-1556906781-9a412961c28c?w=800",
         "https://images.unsplash.com/photo-1556906781-9a412961c28c?w=200",
         "₹50 Cr+ partner deals shipped", True),
        ("Decathlon India", "Sports retail. Looking for grassroots brand athletes across 14 sports.",
         "https://images.unsplash.com/photo-1521412644187-c49fa049e84d?w=800",
         "https://images.unsplash.com/photo-1521412644187-c49fa049e84d?w=200",
         "Active in 80+ Indian cities", True),
        ("Yonex Badminton", "World leader in badminton equipment. Sponsoring rising shuttlers.",
         "https://images.unsplash.com/photo-1626224583764-f87db24ac4ea?w=800",
         "https://images.unsplash.com/photo-1626224583764-f87db24ac4ea?w=200",
         "Sponsors 200+ PBL athletes", True),
        ("MyProtein India", "Sports nutrition. Athlete affiliate program with monthly stipend.",
         "https://images.unsplash.com/photo-1593095948071-474c5cc2989d?w=800",
         "https://images.unsplash.com/photo-1593095948071-474c5cc2989d?w=200",
         "Available across India", True),
        ("SG Cricket", "Premier Indian cricket equipment. Bat, pad, gear sponsorships.",
         "https://images.unsplash.com/photo-1540747913346-19e32dc3e97e?w=800",
         "https://images.unsplash.com/photo-1540747913346-19e32dc3e97e?w=200",
         "Trusted by Team India players", True),
    ]
    sponsor_docs = []
    for name, desc, cover, logo, tagline, verified in sponsor_specs:
        sponsor_docs.append({
            "id": str(uuid.uuid4()),
            "name": name,
            "description": desc,
            "cover": cover,
            "logo": logo,
            "tagline": tagline,
            "verified": verified,
            "created_at": datetime.now(timezone.utc).isoformat(),
        })
    await db.sponsors.insert_many(sponsor_docs)

    listing_specs = [
        # (sponsor_index, title, kind, sport, perks, requirements, deadline)
        (0, "Brand Athlete - Football U-21", "athlete", "Football",
         ["Free kit + boots", "₹15,000/month stipend", "Social media features"],
         ["U-21", "Min 500 followers", "Active poster"],
         "Apply by Mar 20"),
        (0, "Goalkeeper Gloves Sponsorship", "gear", "Football",
         ["Free Nivia GK gloves (Quarterly)", "Discount code"],
         ["Active goalkeeper", "Min 100 followers"],
         "Rolling"),
        (1, "Decathlon Athlete Affiliate", "affiliate", "All",
         ["10% commission", "Free monthly gear box"],
         ["Any sport", "Min 1000 followers"],
         "Apply by Mar 25"),
        (2, "Yonex Junior Rising Star", "athlete", "Badminton",
         ["Free racquets (2x yearly)", "₹10,000/month stipend", "Tournament fees covered"],
         ["U-18", "Ranked top 50 in state"],
         "Apply by Apr 5"),
        (3, "MyProtein Athlete Program", "affiliate", "All",
         ["15% commission", "Free monthly stack (whey + creatine)"],
         ["Min 500 followers", "Posts 2x weekly"],
         "Rolling"),
        (4, "SG Cricket Bat Sponsorship", "gear", "Cricket",
         ["Free SG Player Bat (1x yearly)", "Pads + gloves package"],
         ["Active club cricketer", "Min 300 followers"],
         "Apply by Apr 12"),
    ]
    listing_docs = []
    for sponsor_idx, title, kind, sport, perks, reqs, deadline in listing_specs:
        listing_docs.append({
            "id": str(uuid.uuid4()),
            "sponsor_id": sponsor_docs[sponsor_idx]["id"],
            "title": title,
            "kind": kind,
            "sport": sport,
            "perks": perks,
            "requirements": reqs,
            "deadline": deadline,
            "applicants_count": 8 + (sponsor_idx * 5),
            "created_at": datetime.now(timezone.utc).isoformat(),
        })
    await db.sponsor_listings.insert_many(listing_docs)

    # ---------- Live Streams (seeded demo) ----------
    live_specs = [
        (user_docs[1]["id"], "Mumbai U-21 Trials LIVE", "Football",
         "https://images.unsplash.com/photo-1431324155629-1a6deb1dec8d?w=800",
         "live", "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8", 342),
        (user_docs[2]["id"], "Cricket Net Session — Yorkers Only", "Cricket",
         "https://images.unsplash.com/photo-1540747913346-19e32dc3e97e?w=800",
         "live", "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8", 128),
        (user_docs[3]["id"], "3-Point Shootout Challenge", "Basketball",
         "https://images.unsplash.com/photo-1546519638-68e109498ffc?w=800",
         "scheduled", None, 0),
    ]
    live_docs = []
    for host_id, title, sport, cover, statv, hls, viewers in live_specs:
        live_docs.append({
            "id": str(uuid.uuid4()),
            "host_id": host_id,
            "title": title,
            "sport": sport,
            "cover": cover,
            "status": statv,
            "scheduled_at": (datetime.now(timezone.utc) + timedelta(hours=6)).isoformat() if statv == "scheduled" else None,
            "started_at": datetime.now(timezone.utc).isoformat() if statv == "live" else None,
            "ended_at": None,
            "hls_url": hls,
            "viewer_count": viewers,
            "created_at": datetime.now(timezone.utc).isoformat(),
        })
    await db.live_streams.insert_many(live_docs)

    print(f"Seed complete: {len(user_docs)} users, {len(videos)} videos, {len(chal_docs)} challenges, {len(t_docs)} tournaments, {len(o_docs)} opportunities, {len(team_docs)} teams, {len(sponsor_docs)} sponsors, {len(live_docs)} live streams.")


@app.on_event("startup")
async def on_startup():
    try:
        # Create indexes for performance
        await db.users.create_index("email", unique=True)
        await db.users.create_index("id", unique=True)
        await db.users.create_index("xp")
        await db.videos.create_index("user_id")
        await db.videos.create_index("created_at")
        await db.videos.create_index("sport")
        await db.comments.create_index("video_id")
        await db.stories.create_index("created_at")
        await db.challenges.create_index("cadence")
        await db.conversations.create_index("participants")
        await db.conversations.create_index("key")
        await db.messages.create_index([("conversation_id", 1), ("created_at", 1)])
        await db.notifications.create_index([("user_id", 1), ("created_at", -1)])
        await db.sponsor_applications.create_index([("listing_id", 1), ("user_id", 1)], unique=True)
        await db.payment_transactions.create_index("session_id", unique=True)
        await db.refresh_tokens.create_index("jti", unique=True)
        await db.refresh_tokens.create_index("user_id")
        await db.live_streams.create_index([("status", -1), ("started_at", -1)])
        await seed_db()
    except Exception as e:
        logging.exception("Startup failed: %s", e)


@app.on_event("shutdown")
async def on_shutdown():
    client.close()

app.include_router(api)

# Tighten CORS in production. Comma-separated in env CORS_ORIGINS or "*" for dev.
CORS_ORIGINS = [o.strip() for o in os.environ.get("CORS_ORIGINS", "*").split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=CORS_ORIGINS,
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s")
logger = logging.getLogger("replay")
