"""End-to-end check of /sudo-api, the filtered /api/listings read and /mcp. Cleans up after itself.

Usage: python scripts/sudo_check.py <base-url> <file-with-sudo-key>
Creates one test listing (name starts with "ZZ sudo test"), two comments, a few thumbs and one tiny PNG upload,
then deletes them all. Upload rows have no delete route, so their ids are printed as "UPLOAD_IDS ..." for the
caller to remove with wrangler. Prints PASS/FAIL lines only; never prints the key.
"""
import base64
import urllib.parse
import json
import sys
import time
import urllib.error
import urllib.request
import uuid
from datetime import datetime, timedelta, timezone

BASE = sys.argv[1].rstrip("/")
KEY = open(sys.argv[2], encoding="utf-8").read().strip()
UA = {"user-agent": "prospera-place-sudo-check/1"}
results = []
upload_ids = []


def call(method, path, body=None, key=True, headers=None, raw=None):
    h = {**UA, **(headers or {})}
    if key:
        h["x-sudo-key"] = KEY
    data = None
    if raw is not None:
        data = raw
    elif body is not None:
        data = json.dumps(body).encode()
        h["content-type"] = "application/json"
    req = urllib.request.Request(BASE + path, data=data, method=method, headers=h)
    try:
        with urllib.request.urlopen(req, timeout=90) as r:
            c = r.read()
            return r.status, {k.lower(): v for k, v in r.headers.items()}, c
    except urllib.error.HTTPError as e:
        return e.code, {k.lower(): v for k, v in e.headers.items()}, e.read()


def j(c):
    try:
        return json.loads(c)
    except Exception:
        return None


def check(name, ok, detail=""):
    results.append(bool(ok))
    print(("PASS " if ok else "FAIL ") + name + (f"  [{detail}]" if detail and not ok else ""))


def totals():
    s, h, c = call("GET", "/api/listings?status=all&fields=id&limit=1")
    n_list = int(h.get("x-total-count", -1))
    cn = j(call("GET", "/api/counts", key=False)[2]) or {}
    return n_list, sum(cn.get("thumbs", {}).values()), sum(cn.get("comments", {}).values())


before = totals()
print("totals before (listings, thumbs, comments):", before)
token = "zzsudo" + uuid.uuid4().hex[:8]
name = f"ZZ sudo test {token}"
since = (datetime.now(timezone.utc) - timedelta(minutes=2)).isoformat()

# --- auth ---
s, h, c = call("OPTIONS", "/sudo-api/listing", key=False)
check("OPTIONS allows x-sudo-key", s in (200, 204) and "x-sudo-key" in h.get("access-control-allow-headers", ""), str(s))
s, h, c = call("POST", "/sudo-api/listing", {"name": "x"}, key=False)
check("listing without key -> 403", s == 403 and "x-sudo-key" in (j(c) or {}).get("error", ""), f"{s} {c[:80]}")
s, h, c = call("POST", "/sudo-api/listing", {"name": "x"}, key=False, headers={"x-sudo-key": "wrong"})
check("listing with wrong key -> 403", s == 403, str(s))
s, h, c = call("DELETE", f"/sudo-api/comment?id={uuid.uuid4()}", key=False)
check("comment DELETE without key -> 401", s == 401 and (j(c) or {}).get("error") == "Unauthorized", str(s))
s, h, c = call("GET", f"/sudo-api/like?key=claudetomek&listing={uuid.uuid4()}", key=False)
check("like with old ?key= only -> 403", s == 403, str(s))
s, h, c = call("GET", "/sudo-api/listing")
check("GET /sudo-api/listing -> 405", s == 405 and (j(c) or {}).get("allowed") == ["POST", "DELETE"], f"{s} {c[:80]}")
s, h, c = call("POST", "/sudo-api/nope", {})
check("unknown action -> 404", s == 404 and (j(c) or {}).get("error") == "Unknown action", str(s))

# --- listing create ---
s, h, c = call("POST", "/sudo-api/listing", {"category": "nope", "name": name, "short_description": "x"})
check("bad category -> 400", s == 400 and "Allowed" in (j(c) or {}).get("error", ""), str(s))
s, h, c = call("POST", "/sudo-api/listing", {"category": "events", "short_description": "x"})
check("missing name -> 400", s == 400 and (j(c) or {}).get("error") == "Required: name, category, short_description", str(s))
s, h, c = call("POST", "/sudo-api/listing", {"category": "events", "name": name, "short_description": "x", "website": "javascript:alert(1)"})
check("javascript: website -> 400", s == 400, f"{s} {c[:80]}")
body = {
    "category": "events", "name": name, "short_description": "Test listing from sudo_check, deleted right away.",
    "tags": "alpha, beta", "event_date": "2099-01-02T00:00:00Z", "event_time": "19:00", "status": "pending",
    "is_featured": True, "website": "https://example.com", "image_url": "https://example.com/pic.jpg",
    "unknown_column": "dropped",
}
s, h, c = call("POST", "/sudo-api/listing", body)
lid = (j(c) or {}).get("id", "")
check("create listing -> {id}", s == 200 and len(lid) == 36 and list(j(c).keys()) == ["id"], f"{s} {c[:120]}")
s, h, c = call("GET", f"/api/listings?id={lid}", key=False)
row = (j(c) or {}).get("listing") or {}
check("created row: approved, curator, tags, date, image appended",
      row.get("status") == "approved" and row.get("user_id") == "16dffc62-335f-4838-bdcf-e77b617845e3"
      and row.get("tags") == ["alpha", "beta"] and row.get("event_date") == "2099-01-02"
      and str(row.get("long_description", "")).endswith("https://example.com/pic.jpg") and row.get("is_featured") is True,
      json.dumps({k: row.get(k) for k in ("status", "user_id", "tags", "event_date", "long_description", "is_featured")}))

# --- listing-update ---
s, h, c = call("POST", "/sudo-api/listing-update", {"id": lid, "fields": {"short_description": "updated", "image_url": "https://example.com/two.png"}})
r = j(c) or {}
check("listing-update -> row", s == 200 and r.get("short_description") == "updated"
      and r.get("long_description", "").count("https://example.com/") == 2 and isinstance(r.get("tags"), list), f"{s} {c[:160]}")
s, h, c = call("POST", "/sudo-api/listing-update", {"id": lid})
check("listing-update without fields -> 400", s == 400, str(s))
s, h, c = call("POST", "/sudo-api/listing-update", {"id": lid, "fields": {"bogus": 1}})
check("listing-update with no valid fields -> 400", s == 400 and (j(c) or {}).get("error") == "No valid fields to update", str(s))
s, h, c = call("POST", "/sudo-api/listing-update", {"id": str(uuid.uuid4()), "fields": {"name": "x"}})
check("listing-update unknown id -> 404", s == 404, str(s))

# --- admin-update ---
s, h, c = call("POST", "/sudo-api/admin-update", {"table": "listings", "id": lid, "fields": {"created_at": "2020-01-01T00:00:00Z", "is_featured": False}})
r = j(c) or {}
check("admin-update listings created_at + is_featured", s == 200 and r.get("created_at", "").startswith("2020-01-01") and r.get("is_featured") is False, f"{s} {c[:160]}")
s, h, c = call("POST", "/sudo-api/admin-update", {"table": "listings", "id": lid, "fields": {"btc_secret": 1}})
check("admin-update unknown column -> 400", s == 400 and "not allowed" in (j(c) or {}).get("error", ""), str(s))
s, h, c = call("POST", "/sudo-api/admin-update", {"table": "profiles", "id": lid, "fields": {"email": "x"}})
check("admin-update table profiles -> 400", s == 400, str(s))
s, h, c = call("POST", "/sudo-api/admin-update", {"table": "listings", "id": lid, "fields": {"cta_link": "data:text/html,x"}})
check("admin-update unsafe link -> 400", s == 400, str(s))

# --- filtered listings read (Agora read path) ---
s, h, c = call("GET", f"/api/listings?category=events&updated_since={urllib.parse.quote(since)}&fields=id,category,status,created_at,updated_at", key=False)
rows = j(c) or []
check("GET listings updated_since + fields", s == 200 and any(x["id"] == lid for x in rows)
      and all(set(x) == {"id", "category", "status", "created_at", "updated_at"} for x in rows) and "x-total-count" in h, f"{s} n={len(rows)}")
s, h, c = call("GET", f"/api/listings?q={token}", key=False)
rows = j(c) or []
check("GET listings q=<token> -> 1", s == 200 and len(rows) == 1 and rows[0]["id"] == lid and h.get("access-control-allow-origin") == "*", f"{s} {len(rows)}")
s, h, c = call("GET", "/api/listings?status=all&limit=1", key=False)
check("status=all without key -> 403", s == 403, str(s))
s, h, c = call("GET", "/api/listings?status=pending&limit=1&fields=id,status")
check("status=pending with key -> 200", s == 200 and all(x["status"] == "pending" for x in (j(c) or [])), str(s))
for bad in ("limit=0", "order=name.asc", "fields=id,password", "updated_since=yesterday", "category=cars&limit=5"):
    s, h, c = call("GET", f"/api/listings?{bad}", key=False)
    check(f"bad filter {bad} -> 400", s == 400, str(s))

# --- MCP ---
def rpc(method, params=None, id_=1):
    body = {"jsonrpc": "2.0", "method": method, **({"params": params} if params is not None else {})}
    if id_ is not None:
        body["id"] = id_
    return call("POST", "/mcp", body, key=False, headers={"accept": "application/json, text/event-stream"})


s, h, c = rpc("initialize", {"protocolVersion": "2025-06-18", "capabilities": {}, "clientInfo": {"name": "check", "version": "1"}})
check("mcp initialize", s == 200 and (j(c) or {}).get("result", {}).get("serverInfo", {}).get("name") == "prospera-place-mcp", f"{s} {c[:120]}")
s, h, c = rpc("notifications/initialized", id_=None)
check("mcp notification -> 202", s == 202, str(s))
s, h, c = rpc("tools/list")
check("mcp tools/list -> 2 tools", s == 200 and [t["name"] for t in j(c)["result"]["tools"]] == ["search_listings", "get_listing"], str(s))
s, h, c = rpc("tools/call", {"name": "search_listings", "arguments": {"query": token, "category": "events"}})
sc = ((j(c) or {}).get("result") or {}).get("structuredContent") or {}
check("mcp search_listings finds test row", s == 200 and sc.get("count") == 1 and sc["items"][0]["id"] == lid and "user_id" not in sc["items"][0], f"{s} {c[:160]}")
s, h, c = rpc("tools/call", {"name": "get_listing", "arguments": {"id": lid}})
check("mcp get_listing", s == 200 and j(c)["result"]["structuredContent"]["listing"]["id"] == lid, str(s))
s, h, c = rpc("tools/call", {"name": "get_listing", "arguments": {"id": str(uuid.uuid4())}})
check("mcp get_listing unknown -> isError", s == 200 and j(c)["result"].get("isError") is True, str(s))
s, h, c = rpc("nope/method")
check("mcp unknown method -> -32601", (j(c) or {}).get("error", {}).get("code") == -32601, str(s))
s, h, c = call("GET", "/mcp", key=False)
check("mcp GET -> 405", s == 405, str(s))

# --- comments ---
s, h, c = call("POST", "/sudo-api/comment", {"listing_id": lid, "author": "ZZ tester"})
check("comment missing content -> 400", s == 400, str(s))
s, h, c = call("POST", "/sudo-api/comment", {"listing_id": lid, "author": "ZZ tester", "content": "hello sudo check one"})
c1 = (j(c) or {}).get("id", "")
check("comment create -> {id}", s == 200 and len(c1) == 36, f"{s} {c[:100]}")
s, h, c = call("POST", "/sudo-api/comment", {"listing_id": lid, "author": "ZZ tester", "content": "hello sudo check two"})
c2 = (j(c) or {}).get("id", "")
s, h, c = call("POST", "/sudo-api/admin-update", {"table": "comments", "id": c2, "fields": {"content": "hello sudo check two, edited"}})
check("admin-update comments content", s == 200 and (j(c) or {}).get("content") == "hello sudo check two, edited", f"{s} {c[:100]}")
s, h, c = call("GET", f"/api/comments?listing_id={lid}", key=False)
check("comments visible", s == 200 and len(j(c) or []) == 2, str(s))
q = f"listing={lid}&author={urllib.parse.quote('ZZ tester')}&content_prefix={urllib.parse.quote('hello sudo')}"
s, h, c = call("DELETE", f"/sudo-api/comment?{q}")
r = j(c) or {}
check("comment DELETE selector ambiguous -> 409", s == 409 and r.get("error") == "ambiguous" and r.get("count") == 2, f"{s} {c[:100]}")
s, h, c = call("DELETE", f"/sudo-api/comment?id={c1}")
r = j(c) or {}
check("comment DELETE by id -> deleted row", s == 200 and r.get("ok") is True and r.get("deleted", {}).get("id") == c1, str(s))
s, h, c = call("DELETE", f"/sudo-api/comment?id={c1}")
check("comment DELETE again -> 404", s == 404, str(s))
s, h, c = call("DELETE", f"/sudo-api/comment?{q}")
check("comment DELETE selector single -> 200", s == 200 and (j(c) or {}).get("id") == c2, f"{s} {c[:100]}")

# --- like ---
s, h, c = call("GET", f"/sudo-api/like?listing={lid}&count=3")
check("like count=3 by id", s == 200 and j(c) == {"ok": True, "listing_id": lid, "added": 3}, f"{s} {c[:100]}")
s, h, c = call("POST", "/sudo-api/like", {"listing": name.upper()})
check("like by name (case-insensitive)", s == 200 and (j(c) or {}).get("added") == 1, f"{s} {c[:100]}")
cn = j(call("GET", "/api/counts", key=False)[2]) or {}
check("thumbs counted = 4", cn.get("thumbs", {}).get(lid) == 4, str(cn.get("thumbs", {}).get(lid)))
s, h, c = call("GET", f"/sudo-api/like?listing={urllib.parse.quote('no such listing ' + token)}")
check("like unknown name -> 404", s == 404, str(s))

# --- upload ---
png = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==")
s, h, c = call("POST", "/sudo-api/upload", {"filename": "t.png", "content_base64": base64.b64encode(png).decode(), "content_type": "image/png"})
url = (j(c) or {}).get("url", "")
check("upload JSON base64 -> {url}", s == 200 and "/uploads/" in url, f"{s} {c[:100]}")
if url:
    upload_ids.append(url.rsplit("/", 1)[1].split(".")[0])
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=30) as r:
        check("uploaded file served", r.status == 200 and r.headers["content-type"] == "image/png" and r.read() == png)
boundary = "----zzsudo" + token
mp = (f"--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"t.png\"\r\nContent-Type: image/png\r\n\r\n").encode() + png + f"\r\n--{boundary}--\r\n".encode()
s, h, c = call("POST", "/sudo-api/upload", raw=mp, headers={"content-type": f"multipart/form-data; boundary={boundary}"})
url2 = (j(c) or {}).get("url", "")
check("upload multipart -> {url}", s == 200 and "/uploads/" in url2, f"{s} {c[:100]}")
if url2:
    upload_ids.append(url2.rsplit("/", 1)[1].split(".")[0])
s, h, c = call("POST", "/sudo-api/upload", {"filename": "t.svg", "content_base64": "PHN2Zz4=", "content_type": "image/svg+xml"})
check("upload svg -> 400", s == 400, str(s))
big = base64.b64encode(b"\x89PNG" + b"0" * (1600 * 1024)).decode()
s, h, c = call("POST", "/sudo-api/upload", {"filename": "b.png", "content_base64": big, "content_type": "image/png"})
check("upload 1.6 MB -> 413", s == 413, str(s))

# --- listing delete ---
s, h, c = call("DELETE", "/sudo-api/listing", {"id": lid})
check("listing DELETE (JSON body) -> {ok,id}", s == 200 and j(c) == {"ok": True, "id": lid}, f"{s} {c[:100]}")
s, h, c = call("GET", f"/api/listings?id={lid}", key=False)
check("deleted listing -> 404", s == 404, str(s))
time.sleep(1)
after = totals()
print("totals after (listings, thumbs, comments):", after)
check("totals back to before", after == before, f"{before} vs {after}")
print("UPLOAD_IDS " + " ".join(upload_ids))
print(f"{sum(results)}/{len(results)} passed")
sys.exit(0 if all(results) else 1)
