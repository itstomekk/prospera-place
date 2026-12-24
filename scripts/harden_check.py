"""LOCAL-ONLY hardening check: forges session cookies with the local dev SESSION_SECRET, so it can act as two
ordinary users. Never run against production (the real secret is not used here).

Usage: python scripts/harden_check.py http://127.0.0.1:8799 <session-secret> <user-a-id> <user-b-id> <admin-password>
Checks: link scheme allowlist, owner edit rules, hidden-listing reactions, upload quota under parallel uploads,
rate limit under parallel requests. Deletes every listing it creates; prints upload ids to delete.
"""
import concurrent.futures as cf
import hashlib
import hmac
import json
import sys
import time
import urllib.error
import urllib.request
from http.cookiejar import CookieJar

BASE, SECRET, UA_ID, UB_ID, ADMIN_PW = sys.argv[1].rstrip("/"), sys.argv[2], sys.argv[3], sys.argv[4], sys.argv[5]
UA = {"user-agent": "prospera-place-harden-check/1"}
results, upload_ids, created = [], [], []


def cookie(uid):
    exp = str(int(time.time() * 1000) + 3600_000)
    sig = hmac.new(SECRET.encode(), f"{uid}.{exp}".encode(), hashlib.sha256).hexdigest()
    return f"pp_session={uid}.{exp}.{sig}"


def call(method, path, body=None, ck=None, raw=None, headers=None, opener=None):
    h = {**UA, **(headers or {})}
    if ck:
        h["cookie"] = ck
    data = raw
    if body is not None:
        data = json.dumps(body).encode()
        h["content-type"] = "application/json"
    req = urllib.request.Request(BASE + path, data=data, method=method, headers=h)
    try:
        with (opener.open(req, timeout=60) if opener else urllib.request.urlopen(req, timeout=60)) as r:
            return r.status, r.read()
    except urllib.error.HTTPError as e:
        return e.code, e.read()


def j(c):
    try:
        return json.loads(c)
    except Exception:
        return None


def check(name, ok, detail=""):
    results.append(bool(ok))
    print(("PASS " if ok else "FAIL ") + name + (f"  [{detail}]" if detail and not ok else ""))


A, B = cookie(UA_ID), cookie(UB_ID)
jar = CookieJar()
admin = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
s, c = call("POST", "/api/auth/admin", {"password": ADMIN_PW}, opener=admin)
check("admin login", s == 200, str(s))

base = {"category": "forum", "name": "ZZ harden test", "short_description": "local test row"}
for bad in ("javascript:alert(1)", "JaVaScRiPt:alert(1)", "  javascript:alert(1)", "java\tscript:alert(1)", "data:text/html,x", "vbscript:x"):
    s, c = call("POST", "/api/listings", {**base, "website": bad}, ck=A)
    check(f"website {bad!r} -> 422", s == 422, f"{s} {c[:80]}")
for good in ("https://example.com", "example.com/page", "mailto:a@example.com", "tel:+15550100"):
    s, c = call("POST", "/api/listings", {**base, "cta_link": good}, ck=A)
    ok = s == 201
    if ok:
        created.append(j(c)["id"])
    check(f"cta_link {good!r} -> 201", ok, f"{s} {c[:80]}")

# Owner rules
s, c = call("POST", "/api/listings", {**base, "status": "pending"}, ck=A)
pend = j(c)["id"]; created.append(pend)
s, c = call("PATCH", "/api/listings", {"id": pend, "status": "approved", "name": "ZZ harden test edited"}, ck=A)
row = (j(c) or {}).get("listing", {})
check("owner cannot self-approve pending", s == 200 and row.get("status") == "pending" and row.get("name") == "ZZ harden test edited", f"{s} {row.get('status')}")
s, c = call("POST", "/api/comments", {"listing_id": pend, "content": "ZZ should not land"}, ck=B)
check("other user cannot comment on hidden listing -> 404", s == 404, str(s))
s, c = call("POST", "/api/thumbs", {"listing_id": pend}, ck=B)
check("other user cannot thumb hidden listing -> 404", s == 404, str(s))
s, c = call("POST", "/api/comments", {"listing_id": pend, "content": "ZZ owner comment"}, ck=A)
check("owner can comment on own pending listing", s == 201, str(s))
s, c = call("PATCH", "/api/listings", {"id": pend, "name": "hijack"}, ck=B)
check("other user cannot edit -> 403", s == 403, str(s))

s, c = call("POST", "/api/listings", {**base, "status": "approved"}, ck=A)
appr = j(c)["id"]; created.append(appr)
s, c = call("PATCH", "/api/listings", {"id": appr, "status": "pending"}, ck=A)
check("owner can withdraw to pending", s == 200 and j(c)["listing"]["status"] == "pending", str(s))
s, c = call("PATCH", "/api/listings", {"id": appr, "status": "rejected"}, opener=admin)
check("admin rejects", s == 200 and j(c)["listing"]["status"] == "rejected", str(s))
s, c = call("PATCH", "/api/listings", {"id": appr, "status": "approved", "name": "back"}, ck=A)
check("owner cannot edit a rejected listing -> 403", s == 403, f"{s} {c[:80]}")
s, c = call("PATCH", "/api/listings", {"id": appr, "is_featured": True}, ck=A)
check("owner cannot feature (field dropped or 403)", s in (200, 403) and (s == 403 or not j(c)["listing"]["is_featured"]), str(s))

# Upload quota (10 MB per user): 10 parallel uploads of ~1.4 MB, only 7 fit.
png_head = bytes.fromhex("89504e470d0a1a0a")
blob = png_head + b"\0" * (1400 * 1024)


def up(i):
    b = f"----zzq{i}"
    body = (f"--{b}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"q.png\"\r\nContent-Type: image/png\r\n\r\n").encode() + blob + f"\r\n--{b}--\r\n".encode()
    return call("POST", "/api/upload", raw=body, ck=B, headers={"content-type": f"multipart/form-data; boundary={b}"})


with cf.ThreadPoolExecutor(10) as ex:
    outs = list(ex.map(up, range(10)))
ok = [j(c)["url"] for s, c in outs if s == 201]
quota = [s for s, c in outs if s == 413]
upload_ids += [u.rsplit("/", 1)[1].split(".")[0] for u in ok]
check("parallel uploads: exactly 7 stored, 3 refused by quota", len(ok) == 7 and len(quota) == 3, f"stored={len(ok)} 413={len(quota)} other={[s for s, c in outs if s not in (201, 413)]}")

# Rate limit under parallel requests: /api/auth/admin allows 10 per hour per client.
with cf.ThreadPoolExecutor(25) as ex:
    outs = list(ex.map(lambda i: call("POST", "/api/auth/admin", {"password": "wrong-on-purpose"}), range(25)))
codes = [s for s, c in outs]
# The successful admin login above already used 1 of the 10.
check("parallel wrong logins: at most 9 answered 401, rest 429", codes.count(401) <= 9 and codes.count(401) + codes.count(429) == 25, f"401={codes.count(401)} 429={codes.count(429)}")

for lid in created:
    s, c = call("DELETE", f"/api/listings?id={lid}", opener=admin)
    check(f"cleanup listing {lid[:8]}", s == 200, str(s))
print("UPLOAD_IDS " + " ".join(upload_ids))
print(f"{sum(results)}/{len(results)} passed")
sys.exit(0 if all(results) else 1)
