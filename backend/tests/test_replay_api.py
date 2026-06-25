"""RePlay backend API regression tests."""
import os
import uuid
import pytest
import requests

BASE_URL = os.environ.get("EXPO_PUBLIC_BACKEND_URL", "https://athlete-hub-219.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"

DEMO_EMAIL = "demo@replay.com"
DEMO_PASSWORD = "Demo@123"


def _no_objectid(obj):
    """Recursively assert there is no `_id` key in the response."""
    if isinstance(obj, dict):
        assert "_id" not in obj, f"Found _id in dict: keys={list(obj.keys())}"
        for v in obj.values():
            _no_objectid(v)
    elif isinstance(obj, list):
        for it in obj:
            _no_objectid(it)


@pytest.fixture(scope="session")
def session():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


@pytest.fixture(scope="session")
def demo_token(session):
    r = session.post(f"{API}/auth/login", json={"email": DEMO_EMAIL, "password": DEMO_PASSWORD})
    assert r.status_code == 200, f"Login failed: {r.status_code} {r.text}"
    data = r.json()
    assert "access_token" in data and "user" in data
    return data["access_token"]


@pytest.fixture(scope="session")
def auth_headers(demo_token):
    return {"Authorization": f"Bearer {demo_token}", "Content-Type": "application/json"}


# ---------- Health ----------
class TestHealth:
    def test_root(self, session):
        r = session.get(f"{API}/")
        assert r.status_code == 200
        assert r.json().get("ok") is True


# ---------- Auth ----------
class TestAuth:
    def test_login_demo(self, session):
        r = session.post(f"{API}/auth/login", json={"email": DEMO_EMAIL, "password": DEMO_PASSWORD})
        assert r.status_code == 200
        d = r.json()
        assert d["token_type"] == "bearer"
        assert d["user"]["email"] == DEMO_EMAIL
        assert d["user"]["verified"] is True
        _no_objectid(d)

    def test_login_bad_password(self, session):
        r = session.post(f"{API}/auth/login", json={"email": DEMO_EMAIL, "password": "wrong"})
        assert r.status_code == 400

    def test_signup_new(self, session):
        rand_email = f"test_{uuid.uuid4().hex[:8]}@replay.example.com"
        r = session.post(f"{API}/auth/signup", json={
            "email": rand_email, "password": "Pass@1234", "full_name": "Test User",
            "sport": "Football", "position": "Midfielder", "location": "Pune, India",
        })
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["user"]["email"] == rand_email
        assert d["user"]["xp"] == 50
        _no_objectid(d)

    def test_signup_duplicate(self, session):
        r = session.post(f"{API}/auth/signup", json={
            "email": DEMO_EMAIL, "password": "x", "full_name": "x", "sport": "Football",
        })
        assert r.status_code == 400

    def test_me(self, session, auth_headers):
        r = session.get(f"{API}/auth/me", headers=auth_headers)
        assert r.status_code == 200
        assert r.json()["email"] == DEMO_EMAIL

    def test_me_unauth(self, session):
        r = session.get(f"{API}/auth/me")
        assert r.status_code == 401


# ---------- Videos ----------
class TestVideos:
    def test_list(self, session):
        r = session.get(f"{API}/videos")
        assert r.status_code == 200
        items = r.json()
        assert isinstance(items, list) and len(items) > 0
        assert items[0].get("author") is not None
        _no_objectid(items)

    def test_create_video_awards_xp(self, session, auth_headers):
        # XP before
        me0 = session.get(f"{API}/auth/me", headers=auth_headers).json()
        xp_before = me0["xp"]

        payload = {
            "caption": "TEST_upload caption",
            "sport": "Football",
            "hashtags": ["test"],
            "thumbnail_url": "https://images.unsplash.com/photo-1546519638-68e109498ffc?w=800",
            "duration": 10,
        }
        r = session.post(f"{API}/videos", headers=auth_headers, json=payload)
        assert r.status_code == 200, r.text
        v = r.json()
        assert v["caption"] == payload["caption"]
        assert v["likes_count"] == 0
        _no_objectid(v)
        pytest.video_id = v["id"]

        me1 = session.get(f"{API}/auth/me", headers=auth_headers).json()
        assert me1["xp"] == xp_before + 100, f"XP not awarded: {xp_before} -> {me1['xp']}"

    def test_like_toggle(self, session, auth_headers):
        vid = pytest.video_id
        r = session.post(f"{API}/videos/{vid}/like", headers=auth_headers)
        assert r.status_code == 200
        assert r.json()["liked"] is True
        r2 = session.post(f"{API}/videos/{vid}/like", headers=auth_headers)
        assert r2.json()["liked"] is False

    def test_save_toggle(self, session, auth_headers):
        vid = pytest.video_id
        r = session.post(f"{API}/videos/{vid}/save", headers=auth_headers)
        assert r.status_code == 200
        assert r.json()["saved"] is True
        r2 = session.post(f"{API}/videos/{vid}/save", headers=auth_headers)
        assert r2.json()["saved"] is False

    def test_comments_get_and_post(self, session, auth_headers):
        # Pick a seeded video that has comments
        feed = session.get(f"{API}/videos").json()
        target_vid = feed[0]["id"]
        r = session.get(f"{API}/videos/{target_vid}/comments")
        assert r.status_code == 200
        comments = r.json()
        assert isinstance(comments, list)
        _no_objectid(comments)

        r2 = session.post(f"{API}/videos/{target_vid}/comments", headers=auth_headers, json={"text": "TEST comment 🔥"})
        assert r2.status_code == 200
        c = r2.json()
        assert c["text"] == "TEST comment 🔥"
        assert c["author"]["email"] == DEMO_EMAIL
        _no_objectid(c)


# ---------- Stories ----------
class TestStories:
    def test_stories(self, session):
        r = session.get(f"{API}/stories")
        assert r.status_code == 200
        groups = r.json()
        assert isinstance(groups, list) and len(groups) > 0
        assert "user" in groups[0] and "stories" in groups[0]
        _no_objectid(groups)


# ---------- Challenges ----------
class TestChallenges:
    def test_list_daily(self, session):
        r = session.get(f"{API}/challenges", params={"cadence": "daily"})
        assert r.status_code == 200
        items = r.json()
        assert all(c["cadence"] == "daily" for c in items)
        assert len(items) > 0
        _no_objectid(items)
        pytest.challenge_id = items[0]["id"]

    def test_get_challenge_with_leaderboard(self, session):
        r = session.get(f"{API}/challenges/{pytest.challenge_id}")
        assert r.status_code == 200
        c = r.json()
        assert "leaderboard" in c and len(c["leaderboard"]) > 0
        assert c["leaderboard"][0].get("user") is not None
        _no_objectid(c)

    def test_join_challenge_awards_xp(self, session, auth_headers):
        me0 = session.get(f"{API}/auth/me", headers=auth_headers).json()
        ch0 = session.get(f"{API}/challenges/{pytest.challenge_id}").json()
        p_before = ch0["participants_count"]

        r = session.post(f"{API}/challenges/{pytest.challenge_id}/join", headers=auth_headers)
        assert r.status_code == 200
        assert r.json()["joined"] is True

        ch1 = session.get(f"{API}/challenges/{pytest.challenge_id}").json()
        assert ch1["participants_count"] == p_before + 1

        me1 = session.get(f"{API}/auth/me", headers=auth_headers).json()
        assert me1["xp"] == me0["xp"] + 50


# ---------- Tournaments ----------
class TestTournaments:
    def test_list(self, session):
        r = session.get(f"{API}/tournaments")
        assert r.status_code == 200
        items = r.json()
        assert len(items) > 0
        assert "name" in items[0] and "sport" in items[0]
        _no_objectid(items)


# ---------- Opportunities ----------
class TestOpportunities:
    def test_list_all(self, session):
        r = session.get(f"{API}/opportunities")
        assert r.status_code == 200
        items = r.json()
        assert len(items) > 0
        _no_objectid(items)

    def test_filter_trial(self, session):
        r = session.get(f"{API}/opportunities", params={"kind": "trial"})
        assert r.status_code == 200
        items = r.json()
        assert all(o["kind"] == "trial" for o in items)
        assert len(items) >= 1


# ---------- Leaderboard ----------
class TestLeaderboard:
    def test_top(self, session):
        r = session.get(f"{API}/leaderboard")
        assert r.status_code == 200
        items = r.json()
        assert len(items) > 0
        # ensure sorted by xp desc
        xps = [u["xp"] for u in items]
        assert xps == sorted(xps, reverse=True)
        _no_objectid(items)


# ---------- Search ----------
class TestSearch:
    def test_search_arjun(self, session):
        r = session.get(f"{API}/search", params={"q": "arjun"})
        assert r.status_code == 200
        d = r.json()
        assert "users" in d
        assert any("arjun" in u["full_name"].lower() or "arjun" in (u.get("username") or "").lower() for u in d["users"])
        _no_objectid(d)


# ---------- Notifications ----------
class TestNotifications:
    def test_notifications_demo(self, session, auth_headers):
        r = session.get(f"{API}/notifications", headers=auth_headers)
        assert r.status_code == 200
        items = r.json()
        assert isinstance(items, list) and len(items) > 0
        assert "title" in items[0]
        _no_objectid(items)

    def test_notifications_unauth(self, session):
        r = session.get(f"{API}/notifications")
        assert r.status_code == 401
