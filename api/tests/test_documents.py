import uuid


def doc(pid: str, **fields) -> dict:
    return {"id": pid, "lineageId": f"lin-{pid}", "name": "P", "context": {"content": ""}, **fields}


def put(client, headers, pid, body, revision=None):
    return client.put(f"/api/v1/protocols/{pid}", headers=headers, json={"body": body, "revision": revision, "format_version": 2})


def test_a_protocol_is_its_members_and_written_with_its_revision(client, admin, make_user):
    eve, bob = make_user("eve"), make_user("bob")
    r = put(client, eve, "p1", doc("p1"))
    assert r.status_code == 200 and r.json()["revision"] == 1 and r.json()["role"] == "owner"
    # Bob is no member: he does not see it.
    assert client.get("/api/v1/protocols", headers=bob).json() == []
    assert client.get("/api/v1/protocols/p1", headers=bob).status_code == 404
    assert put(client, bob, "p1", doc("p1"), 1).json()["detail"]["code"] == "id_taken"
    # The admin sees every protocol.
    assert [p["id"] for p in client.get("/api/v1/protocols", headers=admin).json()] == ["p1"]
    # A write on the revision it read.
    r = put(client, eve, "p1", doc("p1", name="P2"), 1)
    assert r.json()["revision"] == 2 and r.json()["updatedBy"] == "Eve"
    # A write on an older one: refused, the stored protocol returned to merge with.
    stale = put(client, eve, "p1", doc("p1", name="P3"), 1)
    assert stale.status_code == 409
    assert stale.json()["detail"]["current"]["body"]["name"] == "P2"


def test_an_investigator_writes_their_own_protocols_and_a_reviewer_reads_every_one(client, make_user):
    ivy, rex = make_user("ivy", "investigator"), make_user("rex", "reviewer")
    assert put(client, ivy, "p1", doc("p1")).json()["role"] == "owner"
    # The libraries are the editors'.
    assert client.put("/api/v1/libraries/cost-tables", headers=ivy, json={"body": [], "revision": 0}).status_code == 403
    # The reviewer reads every protocol without being a member, writes none, creates none.
    assert [p["id"] for p in client.get("/api/v1/protocols", headers=rex).json()] == ["p1"]
    assert client.get("/api/v1/protocols/p1", headers=rex).json()["role"] == "viewer"
    assert put(client, rex, "p1", doc("p1"), 1).status_code == 403
    assert put(client, rex, "p2", doc("p2")).status_code == 403
    # Their permissions come with the account.
    me = client.get("/api/v1/auth/me", headers=rex).json()
    assert me["role"] == "reviewer" and "stats:read" in me["permissions"] and "protocol:create" not in me["permissions"]


def test_a_status_reserved_to_the_research_team_is_set_and_left_only_by_it(client, admin, make_user):
    ivy, ed = make_user("ivy", "investigator"), make_user("ed", "editor")
    info = lambda status: {"generalInfo": {"status": status}}  # noqa: E731
    assert put(client, ivy, "p1", doc("p1", **info("draft"))).status_code == 200
    client.put("/api/v1/protocols/p1/members", headers=ivy, json={"members": [{"userId": ivy.id, "role": "owner"}, {"userId": ed.id, "role": "editor"}]})
    # The defaults reserve "approved": the investigator submits, cannot approve.
    assert put(client, ivy, "p1", doc("p1", **info("submitted")), 1).status_code == 200
    r = put(client, ivy, "p1", doc("p1", **info("approved")), 2)
    assert r.status_code == 403 and r.json()["detail"]["code"] == "status_restricted"
    assert put(client, ed, "p1", doc("p1", **info("approved")), 2).status_code == 200
    # Nor take it off, nor create a protocol with it.
    assert put(client, ivy, "p1", doc("p1", **info("draft")), 3).status_code == 403
    assert put(client, ivy, "p1", doc("p1", name="other", **info("approved")), 3).status_code == 200
    assert put(client, ivy, "p2", doc("p2", **info("approved"))).status_code == 403
    # The instance's own list decides once it has one.
    statuses = {"version": 1, "statuses": [{"id": "draft", "label": {"fr": "B", "en": "D"}, "restricted": False}, {"id": "funded", "label": {"fr": "F", "en": "F"}, "restricted": True}]}
    assert client.put("/api/v1/libraries/protocol-statuses", headers=admin, json={"body": statuses, "revision": 0}).status_code == 200
    assert put(client, ivy, "p2", doc("p2", **info("approved"))).status_code == 200
    assert put(client, ivy, "p3", doc("p3", **info("funded"))).status_code == 403
    # Each change of status is in the activity log.
    actions = [a["action"] for a in client.get("/api/v1/activity", headers=admin).json()]
    assert actions.count("protocol.status") == 2


def test_members_hold_functions_which_every_reader_sees_with_the_protocol(client, make_user):
    eve, bob = make_user("eve"), make_user("bob")
    put(client, eve, "p1", doc("p1"))
    r = client.put("/api/v1/protocols/p1/members", headers=eve, json={"members": [{"userId": eve.id, "role": "owner", "functions": ["sponsor"]}, {"userId": bob.id, "role": "viewer", "functions": ["referent", "referent"]}]})
    assert r.status_code == 200
    assert {m["displayName"]: m["functions"] for m in r.json()["members"]} == {"Eve": ["sponsor"], "Bob": ["referent"]}
    listed = client.get("/api/v1/protocols", headers=bob).json()[0]
    assert sorted((f["displayName"], f["functions"][0]) for f in listed["functions"]) == [("Bob", "referent"), ("Eve", "sponsor")]
    assert client.get("/api/v1/protocols/p1", headers=eve).json()["functions"] == listed["functions"]
    # Bounded: a function is a short id.
    too_long = client.put("/api/v1/protocols/p1/members", headers=eve, json={"members": [{"userId": eve.id, "role": "owner", "functions": ["x" * 61]}]})
    assert too_long.status_code == 422


def test_facets_come_with_each_write_and_the_statistics_read_them_without_the_documents(client, admin, make_user):
    eve, rev = make_user("eve"), make_user("rev", "reviewer")
    facets = {"v": 1, "status": "draft", "badges": ["AAP::Datae"]}
    r = client.put("/api/v1/protocols/p1", headers=eve, json={"body": doc("p1"), "facets": facets})
    assert r.status_code == 200
    put(client, eve, "p2", doc("p2"))
    # A write without facets keeps the ones there.
    put(client, eve, "p1", doc("p1", name="again"), 1)
    # The statistics' readers only, every protocol, no document.
    assert client.get("/api/v1/protocols/facets", headers=eve).status_code == 403
    rows = client.get("/api/v1/protocols/facets", headers=rev).json()
    assert [(row["id"], row["facets"]) for row in rows] == [("p1", facets), ("p2", None)]
    assert "body" not in rows[0] and rows[0]["functions"] == []
    # Worked out again on their own, by whoever edits the protocol: the revision stays.
    assert client.put("/api/v1/protocols/p2/facets", headers=rev, json={"facets": {"v": 1}}).status_code == 403
    assert client.put("/api/v1/protocols/p2/facets", headers=admin, json={"facets": {"v": 1}}).status_code == 204
    assert client.get("/api/v1/protocols/p2", headers=eve).json()["revision"] == 1
    assert client.get("/api/v1/protocols/facets", headers=admin).json()[1]["facets"] == {"v": 1}
    # Bounded: a line, not a document.
    big = client.put("/api/v1/protocols/p2/facets", headers=eve, json={"facets": {"x": "y" * 70_000}})
    assert big.status_code == 413 and big.json()["detail"]["code"] == "facets_too_large"


def test_a_new_account_is_an_investigator_unless_another_role_is_picked(client, admin):
    r = client.post("/api/v1/users", headers=admin, json={"username": "new", "password": "a long enough password"})
    assert r.status_code == 201 and r.json()["role"] == "investigator"


def test_the_envelope_is_checked_and_the_body_kept_as_sent(client, make_user):
    eve = make_user("eve")
    assert put(client, eve, "p1", doc("other")).json()["detail"]["code"] == "envelope_mismatch"
    assert put(client, eve, "p1", {"id": "p1"}).json()["detail"]["code"] == "envelope_invalid"
    body = doc("p1", z=1, a={"y": 2, "b": [3, {"k": None}]})
    put(client, eve, "p1", body)
    got = client.get("/api/v1/protocols/p1", headers=eve).json()["body"]
    assert got == body and list(got) == list(body)


def test_sharing_with_members_and_the_instance(client, make_user):
    eve, bob, val = make_user("eve"), make_user("bob"), make_user("val", "viewer")
    put(client, eve, "p1", doc("p1"))
    # Only the owner shares.
    assert client.put("/api/v1/protocols/p1/members", headers=bob, json={"members": []}).status_code == 404
    r = client.put("/api/v1/protocols/p1/members", headers=eve, json={"members": [{"userId": eve.id, "role": "owner"}, {"userId": bob.id, "role": "editor"}]})
    assert r.status_code == 200 and {m["displayName"] for m in r.json()["members"]} == {"Eve", "Bob"}
    assert put(client, bob, "p1", doc("p1", name="by Bob"), 1).status_code == 200
    # Bob cannot delete it nor share it: he edits it.
    assert client.delete("/api/v1/protocols/p1", headers=bob).status_code == 403
    assert client.put("/api/v1/protocols/p1/members", headers=eve, json={"members": [{"userId": bob.id, "role": "editor"}]}).json()["detail"]["code"] == "no_owner"
    # Shared with the instance: every account reads it, a viewer never writes.
    assert client.get("/api/v1/protocols/p1", headers=val).status_code == 404
    client.put("/api/v1/protocols/p1/members", headers=eve, json={"members": [{"userId": eve.id, "role": "owner"}, {"userId": val.id, "role": "editor"}], "visibility": "instance"})
    assert client.get("/api/v1/protocols/p1", headers=val).json()["role"] == "viewer"
    assert put(client, val, "p1", doc("p1"), 2).status_code == 403
    assert client.get("/api/v1/protocols/p1", headers=bob).json()["role"] == "viewer"
    # A viewer creates nothing.
    assert put(client, val, "p2", doc("p2")).status_code == 403
    assert client.delete("/api/v1/protocols/p1", headers=eve).status_code == 204


def test_a_membership_writes_only_with_the_roles_protocol_write(client, admin, make_user):
    eve, rex = make_user("eve"), make_user("rex", "reviewer")
    put(client, eve, "p1", doc("p1"))
    client.put("/api/v1/protocols/p1/members", headers=eve, json={"members": [{"userId": eve.id, "role": "owner"}, {"userId": rex.id, "role": "editor"}]})
    # A reviewer has no `protocol:write`: an editor's membership still reads only.
    assert client.get("/api/v1/protocols/p1", headers=rex).json()["role"] == "viewer"
    assert put(client, rex, "p1", doc("p1"), 1).status_code == 403
    # Given it, the membership is what it says.
    perms = next(r for r in client.get("/api/v1/roles", headers=admin).json()["roles"] if r["id"] == "reviewer")["permissions"]
    client.patch("/api/v1/roles/reviewer", headers=admin, json={"permissions": [*perms, "protocol:write"]})
    assert client.get("/api/v1/protocols/p1", headers=rex).json()["role"] == "editor"
    assert put(client, rex, "p1", doc("p1", name="by Rex"), 1).status_code == 200


def test_revisions_and_who_else_has_it_open(client, make_user):
    eve, bob = make_user("eve"), make_user("bob")
    put(client, eve, "p1", doc("p1"))
    client.put("/api/v1/protocols/p1/members", headers=eve, json={"members": [{"userId": eve.id, "role": "owner"}, {"userId": bob.id, "role": "editor"}]})
    assert client.get("/api/v1/protocols/revisions?open=p1", headers=eve).json() == {"revisions": {"p1": 1}, "present": []}
    r = client.get("/api/v1/protocols/revisions?open=p1", headers=bob).json()
    assert r["present"] == [{"userId": eve.id, "displayName": "Eve"}]


def test_the_protocols_a_user_has_open_for_an_agent(client, make_user):
    eve, bob = make_user("eve"), make_user("bob")
    put(client, eve, "p1", doc("p1", name="IMPACT"))
    put(client, eve, "p2", doc("p2", name="SEPSIS"))
    assert client.get("/api/v1/protocols/open", headers=eve).json() == {"protocols": []}
    client.get("/api/v1/protocols/revisions?open=p2", headers=eve)
    assert client.get("/api/v1/protocols/open", headers=eve).json() == {"protocols": [{"id": "p2", "name": "SEPSIS"}]}
    # Each account's own: Bob has nothing open.
    assert client.get("/api/v1/protocols/open", headers=bob).json() == {"protocols": []}


def test_libraries_are_the_instances_one_document_per_kind(client, admin, make_user):
    eve, val = make_user("eve"), make_user("val", "viewer")
    assert client.get("/api/v1/libraries/people", headers=val).json() == {"kind": "people", "revision": 0, "body": None, "updatedAt": None, "updatedBy": None, "writable": False}
    assert client.get("/api/v1/libraries/nope", headers=val).status_code == 404
    people = [{"id": "a", "lastName": "Curie"}]
    r = client.put("/api/v1/libraries/people", headers=eve, json={"body": people, "revision": 0})
    assert r.json()["revision"] == 1
    assert client.get("/api/v1/libraries/people", headers=val).json()["body"] == people
    assert client.put("/api/v1/libraries/people", headers=val, json={"body": [], "revision": 1}).status_code == 403
    assert client.put("/api/v1/libraries/people", headers=eve, json={"body": [], "revision": 0}).status_code == 409
    # The instance's settings are the admin's.
    assert client.put("/api/v1/libraries/instance-info", headers=eve, json={"body": {}, "revision": 0}).status_code == 403
    assert client.put("/api/v1/libraries/instance-info", headers=admin, json={"body": {"name": "CHU"}, "revision": 0}).status_code == 200
    # The reset is the admin's.
    assert client.delete("/api/v1/libraries/people", headers=eve).status_code == 403
    assert client.delete("/api/v1/libraries/people", headers=admin).status_code == 204
    assert client.get("/api/v1/libraries/people", headers=eve).json()["body"] is None


def test_files_are_kept_by_their_hash(client, settings, admin, make_user):
    eve, val = make_user("eve"), make_user("val", "viewer")
    a, b = str(uuid.uuid4()), str(uuid.uuid4())
    for fid in (a, b):
        r = client.put(f"/api/v1/files/{fid}", headers=eve, files={"file": ("fig.png", b"PNGDATA", "image/png")}, data={"scope": "attachment"})
        assert r.status_code == 200, r.text
    blobs = [p for p in (settings.data_dir / "_files").iterdir() if not p.name.startswith(".")]
    assert len(blobs) == 1
    assert client.get(f"/api/v1/files/{a}", headers=val).content == b"PNGDATA"
    assert client.put(f"/api/v1/files/{a}", headers=val, files={"file": ("x", b"x")}).status_code == 403
    client.delete(f"/api/v1/files/{a}", headers=eve)
    assert blobs[0].exists()
    client.delete(f"/api/v1/files/{b}", headers=eve)
    assert not blobs[0].exists()
    word = client.put("/api/v1/files/w1", headers=eve, files={"file": ("t.docx", b"DOCX")}, data={"scope": "word-template", "meta": '{"name": "T"}'})
    assert word.json()["meta"] == {"name": "T"}
    assert [f["id"] for f in client.get("/api/v1/files?scope=word-template", headers=val).json()] == ["w1"]


def test_orphan_attachments_go_after_a_day(client, app, settings, make_user):
    from datetime import timedelta

    from app.models import StoredFile, now
    from app.routes.files import collect_orphans

    eve = make_user("eve")
    for fid in ("kept", "orphan", "fresh"):
        client.put(f"/api/v1/files/{fid}", headers=eve, files={"file": (fid, fid.encode())})
    put(client, eve, "p1", doc("p1", attachments=[{"id": "kept"}]))
    with app.state.sessions() as db:
        for fid in ("kept", "orphan"):
            db.get(StoredFile, fid).created_at = now() - timedelta(days=2)
        db.commit()
        assert collect_orphans(db, settings) == 1
        assert {f.id for f in db.query(StoredFile)} == {"kept", "fresh"}
