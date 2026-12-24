"""Admin end-to-end check on a deployed site, signed in with the admin password. Cleans up after itself.

Usage: python scripts/admin_check.py <base-url> <file-with-admin-password>
Creates listings named "ZZ admin test <token>...", edits, approves, features, comments, thumbs, uploads a tiny image,
runs a real Workers AI bulk parse + save, then deletes everything it made. Upload rows have no delete route, so their
ids are printed as "UPLOAD_IDS ..." for removal with wrangler. Prints PASS/FAIL lines only.
"""
import json
import sys
import time
import urllib.error
import urllib.request
import uuid
from http.cookiejar import CookieJar

BASE = sys.argv[1].rstrip("/")
PW = open(sys.argv[2], encoding="utf-8").read().strip()
jar = CookieJar()
op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
UA = {"user-agent": "prospera-place-admin-check/1", "origin": BASE}
results, created, upload_ids = [], [], []


def call(method, path, body=None, raw=None, headers=None, auth=True):
    h = {**UA, **(headers or {})}
    data = raw
    if body is not None:
        data = json.dumps(body).encode()
        h["content-type"] = "application/json"
    req = urllib.request.Request(BASE + path, data=data, method=method, headers=h)
    try:
        with (op if auth else urllib.request.build_opener()).open(req, timeout=180) as r:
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


def totals():
    s, c = call("GET", "/api/listings?all=1")
    rows = j(c) or []
    cn = j(call("GET", "/api/counts")[1]) or {}
    return len(rows), sum(cn.get("thumbs", {}).values()), sum(cn.get("comments", {}).values())


tok = uuid.uuid4().hex[:8]
s, c = call("POST", "/api/auth/admin", {"password": "wrong"})
check("wrong admin password -> 401", s == 401, str(s))
s, c = call("POST", "/api/auth/admin", {"password": PW})
check("admin login", s == 200, str(s))
me = j(call("GET", "/api/auth/me")[1]) or {}
check("me isAdmin", me.get("isAdmin") is True)
before = totals()
print("totals before (all listings, thumbs, comments):", before)

# create pending, edit, approve, feature
s, c = call("POST", "/api/listings", {"category": "goods", "name": f"ZZ admin test {tok}", "short_description": "admin check row", "status": "pending", "tags": ["zz"]})
lid = (j(c) or {}).get("id", "")
created.append(lid)
check("create pending listing -> 201", s == 201 and lid, f"{s} {c[:100]}")
s, c = call("GET", f"/api/listings?id={lid}", auth=False)
check("pending listing hidden from public -> 404", s == 404, str(s))
s, c = call("PATCH", "/api/listings", {"id": lid, "short_description": "edited by admin check", "base_price_usd": 12.5})
check("edit", s == 200 and j(c)["listing"]["short_description"] == "edited by admin check", str(s))
s, c = call("PATCH", "/api/listings", {"id": lid, "status": "approved"})
check("approve", s == 200 and j(c)["listing"]["status"] == "approved", str(s))
s, c = call("PATCH", "/api/listings", {"id": lid, "is_featured": True})
check("feature", s == 200 and j(c)["listing"]["is_featured"] is True, str(s))
s, c = call("GET", f"/api/listings?id={lid}", auth=False)
check("approved listing public", s == 200 and j(c)["listing"]["is_featured"] is True, str(s))

# upload
png = bytes.fromhex("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c63f8ffff3f0005fe02fea7d6a4c50000000049454e44ae426082")
b = "----zzadmin" + tok
mp = (f"--{b}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"a.png\"\r\nContent-Type: image/png\r\n\r\n").encode() + png + f"\r\n--{b}--\r\n".encode()
s, c = call("POST", "/api/upload", raw=mp, headers={"content-type": f"multipart/form-data; boundary={b}"})
url = (j(c) or {}).get("url", "")
check("upload image -> 201", s == 201 and "/uploads/" in url, f"{s} {c[:100]}")
if url:
    upload_ids.append(url.rsplit("/", 1)[1].split(".")[0])
    with urllib.request.urlopen(urllib.request.Request(url, headers={"user-agent": UA["user-agent"]}), timeout=30) as r:
        check("upload served with sandbox CSP", r.status == 200 and "sandbox" in r.headers.get("content-security-policy", ""))
    s, c = call("PATCH", "/api/listings", {"id": lid, "long_description": f"with image\n{url}"})
    check("attach image to listing", s == 200, str(s))

# comment, comment like, thumbs
s, c = call("POST", "/api/comments", {"listing_id": lid, "content": "admin check comment", "author": "ZZ Checker"})
cid = ((j(c) or {}).get("comment") or {}).get("id", "")
check("comment (custom author)", s == 201 and j(c)["comment"]["author"] == "ZZ Checker", str(s))
s, c = call("POST", "/api/comment-likes", {"comment_id": cid})
check("like comment", s == 200 and j(c)["added"] is True, str(s))
s, c = call("POST", "/api/thumbs", {"listing_id": lid})
check("thumb on", s == 200 and j(c)["added"] is True, str(s))
s, c = call("POST", "/api/thumbs", {"listing_id": lid, "multiple": True})
check("stack thumb (admin)", s == 200 and j(c)["added"] is True, str(s))
cn = j(call("GET", "/api/counts")[1]) or {}
check("counts show 2 thumbs, 1 comment", cn["thumbs"].get(lid) == 2 and cn["comments"].get(lid) == 1, f"{cn['thumbs'].get(lid)} {cn['comments'].get(lid)}")
s, c = call("DELETE", f"/api/comments?id={cid}")
check("delete comment", s == 200, str(s))

# bulk import with a real Workers AI call
raw = f"""ZZ bulk test {tok} kayak
category: goods
short_description: Two-seat sea kayak for sale, test entry
base_price_usd: 300
location: West Bay

ZZ bulk test {tok} yoga
category: events
short_description: Sunrise yoga class, test entry
event_date: 2099-03-04
event_time: 06:30
location: Pristine Bay
"""
t0 = time.time()
s, c = call("POST", "/api/admin/parse-listings", {"rawText": raw})
p = j(c) or {}
names = [x.get("name", "") for x in p.get("listings", [])]
check("Workers AI parse -> 2 listings", s == 200 and len(names) == 2 and all(tok in n for n in names), f"{s} {str(c[:200])}")
print(f"     parse took {time.time() - t0:.1f}s, totalParsed={p.get('totalParsed')} merged={p.get('mergedCount')}")
check("parse merged nothing into existing rows", p.get("mergedCount") == 0, str(p.get("mergedCount")))
if p.get("listings"):
    s, c = call("POST", "/api/admin/save-listings", {"listings": p["listings"]})
    check("save parsed -> 2 inserted", s == 200 and j(c)["insertedCount"] == 2, f"{s} {c[:120]}")
    s, c = call("GET", f"/api/listings?q=ZZ+bulk+test+{tok}&fields=id,name,category", auth=False)
    rows = j(c) or []
    created += [r["id"] for r in rows]
    check("bulk rows visible via filtered read", len(rows) == 2 and {r["category"] for r in rows} == {"goods", "events"}, f"{rows}")
    s, c = call("POST", "/api/admin/save-listings", {"listings": p["listings"]})
    check("save again -> duplicates skipped", s == 200 and j(c)["insertedCount"] == 0 and j(c)["duplicateCount"] == 2, f"{s} {c[:120]}")

for x in created:
    s, c = call("DELETE", f"/api/listings?id={x}")
    check(f"delete listing {x[:8]}", s == 200, str(s))
s, c = call("POST", "/api/auth/logout")
check("logout", s == 200)
after = totals()  # signed out now: ?all=1 is refused, so re-login for the count
call("POST", "/api/auth/admin", {"password": PW})
after = totals()
call("POST", "/api/auth/logout")
print("totals after (all listings, thumbs, comments):", after)
check("totals back to before", after == before, f"{before} vs {after}")
print("UPLOAD_IDS " + " ".join(upload_ids))
print(f"{sum(results)}/{len(results)} passed")
sys.exit(0 if all(results) else 1)
