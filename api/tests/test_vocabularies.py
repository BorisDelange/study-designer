"""Vocabularies on the server: an ATHENA download uploaded in chunks, inspected, imported as
Parquet, searched; the data dictionaries."""

from __future__ import annotations

import io
import time
import zipfile

import duckdb
import pytest

from app import vocabularies as vocab

CONCEPT = "\n".join(
    [
        "concept_id\tconcept_name\tdomain_id\tvocabulary_id\tconcept_class_id\tstandard_concept\tconcept_code\tvalid_start_date\tvalid_end_date\tinvalid_reason",
        "4329847\tMyocardial infarction\tCondition\tSNOMED\tClinical Finding\tS\t22298006\t20020131\t20991231\t",
        "312327\tAcute myocardial infarction\tCondition\tSNOMED\tClinical Finding\tS\t57054005\t20020131\t20991231\t",
        '4000001\tHeart "attack" (old)\tCondition\tSNOMED\tClinical Finding\t\t999\t20020131\t20991231\tU',
        "8876\tmillimeter mercury column\tUnit\tUCUM\tUnit\tS\tmm[Hg]\t19700101\t20991231\t",
        "8554\tpercent\tUnit\tUCUM\tUnit\tS\t%\t19700101\t20991231\t",
        "45000001\tI21 Acute myocardial infarction\tCondition\tICD10\tICD10 code\t\tI21\t19700101\t20991231\t",
        "\tno id\tCondition\tSNOMED\tClinical Finding\tS\tx\t19700101\t20991231\t",
    ]
)
VOCABULARY = "\n".join(
    [
        "vocabulary_id\tvocabulary_name\tvocabulary_reference\tvocabulary_version\tvocabulary_concept_id",
        "None\tOMOP Standardized Vocabularies\tOMOP generated\tv5.0 27-FEB-26\t44819096",
        "SNOMED\tSystematic Nomenclature of Medicine\thttp://snomed.org\t2025-09-01 SNOMED CT International Edition\t44819097",
        "UCUM\tUnified Code for Units of Measure\thttp://unitsofmeasure.org\tVersion 1.8.2\t44819107",
        "ICD10\tICD10\tWHO\t2021 Release\t44819124",
        "LOINC\tLogical Observation Identifiers\thttp://loinc.org\t2.80\t44819102",
    ]
)


def athena_zip() -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        z.writestr("CONCEPT.csv", CONCEPT)
        z.writestr("VOCABULARY.csv", VOCABULARY)
        z.writestr("CONCEPT_RELATIONSHIP.csv", "concept_id_1\tconcept_id_2\n1\t2\n")
    return buf.getvalue()


def upload(client, headers, files: dict[str, bytes], chunk: int = 100) -> str:
    r = client.post("/api/v1/vocabularies/uploads", headers=headers, json={"files": [{"name": n, "size": len(b)} for n, b in files.items()]})
    assert r.status_code == 201, r.text
    upload_id = r.json()["id"]
    for i, data in enumerate(files.values()):
        for offset in range(0, len(data), chunk):
            r = client.put(f"/api/v1/vocabularies/uploads/{upload_id}/files/{i}?offset={offset}", headers={**headers, "Content-Type": "application/octet-stream"}, content=data[offset : offset + chunk])
            assert r.status_code == 200, r.text
    return upload_id


def wait(client, headers, job: dict) -> dict:
    for _ in range(200):
        r = client.get(f"/api/v1/vocabularies/jobs/{job['id']}", headers=headers)
        assert r.status_code == 200
        if r.json()["status"] != "running":
            return r.json()
        time.sleep(0.05)
    raise AssertionError("the job did not end")


def imported(client, admin, files=None, selected=None) -> list[dict]:
    upload_id = upload(client, admin, files or {"athena.zip": athena_zip()})
    seen = wait(client, admin, client.post(f"/api/v1/vocabularies/uploads/{upload_id}/inspect", headers=admin).json())
    assert seen["status"] == "done", seen
    found = seen["result"]
    body = {"selected": selected, "conceptCounts": found["conceptCounts"], "vocabularies": found["vocabularies"], "release": found["release"], "sourceName": "athena.zip"}
    done = wait(client, admin, client.post(f"/api/v1/vocabularies/uploads/{upload_id}/import", headers=admin, json=body).json())
    assert done["status"] == "done", done
    return done["result"]


def test_an_athena_download_is_inspected_then_imported_and_searched(client, admin, make_user):
    viewer = make_user("vera", "viewer")
    assert client.post("/api/v1/vocabularies/uploads", headers=viewer, json={"files": [{"name": "a.zip", "size": 1}]}).status_code == 403

    data = athena_zip()
    upload_id = upload(client, admin, {"athena.zip": data})
    # A chunk out of place is refused.
    r = client.put(f"/api/v1/vocabularies/uploads/{upload_id}/files/0?offset=3", headers=admin, content=b"x")
    assert (r.status_code, r.json()["detail"]["code"]) == (409, "bad_offset")
    seen = wait(client, admin, client.post(f"/api/v1/vocabularies/uploads/{upload_id}/inspect", headers=admin).json())
    assert seen["status"] == "done"
    result = seen["result"]
    assert result["conceptFile"] == "CONCEPT.csv"
    assert result["release"] == "v5.0 27-FEB-26"
    assert [v["vocabularyId"] for v in result["vocabularies"]] == ["SNOMED", "UCUM", "ICD10", "LOINC"]
    # The row with no id is counted, as the site counts it; it is not imported.
    assert result["conceptCounts"] == {"SNOMED": 4, "UCUM": 2, "ICD10": 1}

    # SNOMED and UCUM ticked, LOINC too (absent from CONCEPT: left alone), ICD10 not.
    body = {"selected": ["SNOMED", "UCUM", "LOINC"], "conceptCounts": result["conceptCounts"], "vocabularies": result["vocabularies"], "release": result["release"], "sourceName": "athena.zip"}
    done = wait(client, admin, client.post(f"/api/v1/vocabularies/uploads/{upload_id}/import", headers=admin, json=body).json())
    assert done["status"] == "done", done
    assert done["progress"]["rows"] == 5
    # The upload is gone with the import.
    assert client.post(f"/api/v1/vocabularies/uploads/{upload_id}/inspect", headers=admin).status_code == 404

    listed = client.get("/api/v1/vocabularies", headers=viewer).json()
    assert [(v["vocabularyId"], v["conceptCount"], v["domains"]) for v in listed] == [("SNOMED", 3, ["Condition"]), ("UCUM", 2, ["Unit"])]
    assert listed[0]["vocabularyVersion"] == "2025-09-01 SNOMED CT International Edition"
    assert listed[0]["release"] == "v5.0 27-FEB-26"
    assert "incomplete" not in listed[0]

    def search(**params):
        r = client.get("/api/v1/concepts", headers=viewer, params=params)
        assert r.status_code == 200, r.text
        return r.json()

    # Words start the name's words, in any order; the exact name first, then the shorter.
    names = [c["conceptName"] for c in search(q="infarc myocard")["concepts"]]
    assert names == ["Myocardial infarction", "Acute myocardial infarction"]
    assert search(q="Myocardial infarction")["concepts"][0]["conceptId"] == 4329847
    assert [c["conceptName"] for c in search(q="attack")["concepts"]] == ['Heart "attack" (old)']
    assert search(q="yocard")["concepts"] == []
    # An id, a code.
    assert search(q="8876")["concepts"][0]["conceptCode"] == "mm[Hg]"
    assert search(q="mm[Hg]")["concepts"][0]["conceptId"] == 8876
    # The filters, and the limit.
    assert [c["conceptId"] for c in search(q="", vocabulary="UCUM")["concepts"]] == [8554, 8876]
    assert [c["conceptId"] for c in search(q="", standard="N")["concepts"]] == [4000001]
    assert {c["vocabularyId"] for c in search(q="", domain="Unit")["concepts"]} == {"UCUM"}
    page = search(q="", limit=2)
    assert len(page["concepts"]) == 2 and page["more"] is True
    # Every field, as the site's AthenaConcept.
    assert search(q="percent")["concepts"][0] == {
        "conceptId": 8554,
        "conceptName": "percent",
        "domainId": "Unit",
        "vocabularyId": "UCUM",
        "conceptClassId": "Unit",
        "standardConcept": "S",
        "conceptCode": "%",
        "invalidReason": "",
    }

    assert [c["conceptCode"] for c in client.get("/api/v1/vocabularies/UCUM/concepts", headers=viewer).json()] == ["%", "mm[Hg]"]
    assert client.get("/api/v1/concepts/312327", headers=viewer).json()["conceptName"] == "Acute myocardial infarction"
    assert client.get("/api/v1/concepts/1", headers=viewer).status_code == 404

    # A new import replaces a vocabulary whole.
    assert [v["vocabularyId"] for v in imported(client, admin, selected=["UCUM"])] == ["UCUM"]
    assert len(client.get("/api/v1/vocabularies", headers=viewer).json()) == 2

    # Removing one, then all.
    assert client.delete("/api/v1/vocabularies/UCUM", headers=viewer).status_code == 403
    assert client.delete("/api/v1/vocabularies/UCUM", headers=admin).status_code == 204
    assert [v["vocabularyId"] for v in client.get("/api/v1/vocabularies", headers=admin).json()] == ["SNOMED"]
    assert search(q="percent")["concepts"] == []
    assert client.delete("/api/v1/vocabularies", headers=admin).status_code == 204
    assert client.get("/api/v1/vocabularies", headers=admin).json() == []
    actions = [a["action"] for a in client.get("/api/v1/activity", headers=admin).json()]
    assert "vocabulary.import" in actions and "vocabulary.delete" in actions


def test_tables_picked_one_by_one_comma_separated_or_parquet(client, admin, tmp_path):
    concept_csv = 'concept_id,concept_name,domain_id,vocabulary_id,standard_concept,concept_code\n1,"Blood pressure, systolic",Measurement,LOINC,S,8480-6\n'
    assert [v["vocabularyId"] for v in imported(client, admin, {"CONCEPT.csv": concept_csv.encode()})] == ["LOINC"]
    found = client.get("/api/v1/concepts", headers=admin, params={"q": "systolic"}).json()["concepts"]
    assert found[0]["conceptName"] == "Blood pressure, systolic"
    assert found[0]["conceptClassId"] == ""

    parquet = tmp_path / "CONCEPT.parquet"
    with duckdb.connect() as con:
        con.execute(f"COPY (SELECT 2 AS concept_id, 'Body weight' AS concept_name, 'Measurement' AS domain_id, 'LOINC' AS vocabulary_id, 'S' AS standard_concept, '29463-7' AS concept_code) TO '{parquet}' (FORMAT parquet)")
    imported(client, admin, {"CONCEPT.parquet": parquet.read_bytes()})
    assert [c["conceptName"] for c in client.get("/api/v1/concepts", headers=admin, params={"q": "", "vocabulary": "LOINC"}).json()["concepts"]] == ["Body weight"]


def test_windows_line_endings_are_read_as_the_site_reads_them(client, admin):
    crlf = CONCEPT.replace("\n", "\r\n").encode()
    imported(client, admin, {"CONCEPT.csv": crlf}, selected=["UCUM"])
    percent = client.get("/api/v1/concepts", headers=admin, params={"q": "percent"}).json()["concepts"][0]
    assert percent["invalidReason"] == ""
    assert percent["conceptCode"] == "%"


def test_a_download_with_no_concept_table_is_refused(client, admin):
    upload_id = upload(client, admin, {"VOCABULARY.csv": VOCABULARY.encode()})
    seen = wait(client, admin, client.post(f"/api/v1/vocabularies/uploads/{upload_id}/inspect", headers=admin).json())
    assert (seen["status"], seen["error"]["code"]) == ("error", "no_concept")


def test_a_zip_member_is_counted_as_it_is_extracted(tmp_path):
    archive = tmp_path / "a.zip"
    archive.write_bytes(athena_zip())
    with pytest.raises(vocab.VocabularyError) as err:
        vocab.find_tables([archive], tmp_path, max_bytes=100)
    assert err.value.code == "too_large"


def test_a_name_s_words_as_the_site_reads_them():
    assert vocab.name_words("Heart \"attack\" (old) — Œdème, œdème") == ["heart", "attack", "old", "œdème"]


def test_data_dictionaries(client, admin, make_user):
    editor = make_user("eve")
    dictionary = {"id": "d1", "name": "Rea", "commit": "abc", "conceptSetCount": 2}
    sets = [{"id": "s1", "name": "Heart rate", "dictionaryId": "d1"}, {"id": "s2", "name": "Weight", "dictionaryId": "d1"}]
    body = {"dictionary": dictionary, "conceptSets": sets, "unitConversions": [], "recommendedUnits": []}
    assert client.put("/api/v1/dictionaries/d1", headers=editor, json=body).status_code == 403
    r = client.put("/api/v1/dictionaries/d1", headers=admin, json=body)
    assert r.status_code == 200, r.text
    assert client.get("/api/v1/dictionaries", headers=editor).json() == [dictionary]
    assert [s["id"] for s in client.get("/api/v1/dictionaries/concept-sets", headers=editor, params={"dictionary": "d1"}).json()] == ["s1", "s2"]
    # Sent again whole: a set gone is removed.
    client.put("/api/v1/dictionaries/d1", headers=admin, json={**body, "conceptSets": sets[:1]})
    assert [s["id"] for s in client.get("/api/v1/dictionaries/concept-sets", headers=editor).json()] == ["s1"]
    assert client.put("/api/v1/dictionaries/d2", headers=admin, json=body).json()["detail"]["code"] == "id_mismatch"
    assert client.delete("/api/v1/dictionaries/d1", headers=admin).status_code == 204
    assert client.get("/api/v1/dictionaries", headers=editor).json() == []
    assert client.get("/api/v1/dictionaries/concept-sets", headers=editor).json() == []
