"""Tests for the source registry, the start check, read tracking and the report.

Run: python3 -m unittest game-map/tools/factory/sources/test_sources.py   (Node 22 is needed for the track.mjs comparison)
Fixtures live in a temporary folder given to the code through LQ_REPO_ROOT, FACTORY_REGISTRY and FACTORY_DIR.
"""
import contextlib
import io
import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import registry as R
import sources
import track


def make_world():
    root = Path(tempfile.mkdtemp(prefix="factory-sources-"))
    cache = root / "game-map/.terrain-cache"
    (cache / "seoul/seoul-open/OA-1").mkdir(parents=True)
    (cache / "seoul/seoul-open/OA-2").mkdir(parents=True)
    (cache / "public-data").mkdir(parents=True)
    (cache / "seoul/seoul-open/OA-1/a.csv").write_text("x,y\n1,2\n3,4\n", encoding="utf-8")
    (cache / "seoul/seoul-open/OA-2/b.csv").write_text("x\n1\n", encoding="utf-8")
    (cache / "public-data/gj.csv").write_text("x\n1\n", encoding="utf-8")
    reg = {"v": 1, "roots": [{"id": "cache", "path": "game-map/.terrain-cache"}], "absent": [], "groups": [
        {"id": "alpha", "root": "cache", "match": "^seoul/seoul-open/OA-1/", "use": True, "uses": [{"stage": 2, "layer": "건물", "reader": "facts", "fields": ["x"]}],
         "sha256": {"seoul/seoul-open/OA-1/a.csv": R.sha256_file(cache / "seoul/seoul-open/OA-1/a.csv")}},
        {"id": "beta", "root": "cache", "match": "^seoul/seoul-open/OA-2/", "use": True, "uses": [{"stage": 2, "layer": "도로", "reader": "layers"}],
         "sha256": {"seoul/seoul-open/OA-2/b.csv": R.sha256_file(cache / "seoul/seoul-open/OA-2/b.csv")}},
        {"id": "gwangju-public", "root": "cache", "match": "^public-data/", "use": False, "reason": "광주 자료"}]}
    path = root / "registry.json"
    path.write_text(json.dumps(reg, ensure_ascii=False), encoding="utf-8")
    env = {"LQ_REPO_ROOT": str(root), "FACTORY_REGISTRY": str(path), "FACTORY_DIR": str(root / "F")}
    return root, cache, path, env


class World(unittest.TestCase):
    def setUp(self):
        self.root, self.cache, self.path, self.env = make_world()
        self.saved = {k: os.environ.get(k) for k in self.env}
        os.environ.update(self.env)
        self.addCleanup(lambda: shutil.rmtree(self.root, ignore_errors=True))
        self.addCleanup(self.restore)

    def restore(self):
        for k, v in self.saved.items():
            if v is None:
                os.environ.pop(k, None)
            else:
                os.environ[k] = v

    def run_cli(self, *argv):
        out = io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(io.StringIO()):
            code = sources.main(list(argv))
        return code, out.getvalue()


class StartCheck(World):
    def test_clean(self):
        code, out = self.run_cli("scan")
        self.assertEqual(code, 0, out)

    def test_empty_file_is_named_and_exits_2(self):
        (self.cache / "seoul/seoul-open/OA-9").mkdir()
        (self.cache / "seoul/seoul-open/OA-9/new-empty.csv").write_text("")
        code, out = self.run_cli("scan")
        self.assertEqual(code, 2)
        self.assertIn("cache:seoul/seoul-open/OA-9/new-empty.csv", out)

    def test_file_in_two_groups(self):
        reg = json.loads(self.path.read_text())
        reg["groups"].append({"id": "dup", "root": "cache", "match": "^seoul/seoul-open/OA-1/", "use": True, "uses": [{"stage": 2, "layer": "건물", "reader": "facts"}]})
        self.path.write_text(json.dumps(reg))
        code, out = self.run_cli("scan")
        self.assertEqual(code, 2)
        self.assertIn("두 묶음", out)

    def test_matching_but_unpinned_file(self):
        (self.cache / "seoul/seoul-open/OA-1/added.csv").write_text("x,y\n0,1\n")
        code, out = self.run_cli("scan")
        self.assertEqual(code, 2)
        self.assertIn("added.csv: 파일별 SHA-256이 없다", out)

    def test_same_size_and_timestamp_replacement(self):
        src = self.cache / "seoul/seoul-open/OA-1/a.csv"
        self.assertEqual(self.run_cli("scan")[0], 0)
        st = src.stat()
        scratch = src.with_suffix(".new")
        scratch.write_bytes(b"x" * st.st_size)
        os.utime(scratch, ns=(st.st_atime_ns, st.st_mtime_ns))
        scratch.replace(src)
        code, out = self.run_cli("scan")
        self.assertEqual(code, 2)
        self.assertIn("해시가 다른 파일", out)

    def test_changed_file_hash(self):
        (self.cache / "seoul/seoul-open/OA-1/a.csv").write_text("x,y\n9,9\n", encoding="utf-8")
        code, out = self.run_cli("scan")
        self.assertEqual(code, 2)
        self.assertIn("해시가 다른 파일", out)

    def test_missing_file(self):
        (self.cache / "seoul/seoul-open/OA-2/b.csv").unlink()
        code, out = self.run_cli("scan")
        self.assertEqual(code, 2)
        self.assertIn("쓴다고 적혔으나 없는 파일", out)

    def test_seoul_group_cannot_be_use_false(self):
        reg = json.loads(self.path.read_text())
        beta = next(g for g in reg["groups"] if g["id"] == "beta")
        beta.update(use=False, reason="광주 자료")
        beta.pop("uses")
        beta.pop("sha256")
        self.path.write_text(json.dumps(reg, ensure_ascii=False))
        code, out = self.run_cli("scan")
        self.assertEqual(code, 2)
        self.assertIn("서울 자료에 use:false", out)

    def test_use_false_needs_the_gwangju_reason(self):
        reg = json.loads(self.path.read_text())
        next(g for g in reg["groups"] if g["id"] == "gwangju-public")["reason"] = "쓰지 않는다"
        self.path.write_text(json.dumps(reg, ensure_ascii=False))
        code, out = self.run_cli("scan")
        self.assertEqual(code, 2)
        self.assertIn("use:false의 이유", out)

    def test_used_group_without_modules_is_rejected(self):
        reg = json.loads(self.path.read_text())
        next(g for g in reg["groups"] if g["id"] == "beta")["uses"] = []
        self.path.write_text(json.dumps(reg, ensure_ascii=False))
        code, out = self.run_cli("scan")
        self.assertEqual(code, 2)
        self.assertIn("읽는 모듈과 층", out)


class Tracking(World):
    def test_unregistered_file_cannot_be_opened(self):
        (self.cache / "seoul/seoul-open/OA-9").mkdir()
        (self.cache / "seoul/seoul-open/OA-9/x.csv").write_text("x\n")
        t = track.Tracker("facts", run="t1")
        with self.assertRaises(KeyError):
            t.read("seoul/seoul-open/OA-9/x.csv", "건물")

    def test_line_and_report(self):
        t = track.Tracker("facts", run="t1")
        with t.read("seoul/seoul-open/OA-1/a.csv", "건물") as r:
            r.row(2)
            r.in_zone(1)
            r.adopt("x")
        t2 = track.Tracker("layers", run="t1")
        with t2.read(str(self.cache / "seoul/seoul-open/OA-2/b.csv"), "도로") as r:
            r.row()
            r.in_zone()
            r.adopt("x")
        line = json.loads((self.root / "F/facts/reads.jsonl").read_text().splitlines()[0])
        self.assertEqual(list(line), ["run", "source", "file", "reader", "layer", "rows", "inZone", "adopted"])
        self.assertEqual((line["source"], line["rows"], line["inZone"], line["adopted"]), ("alpha", 2, 1, {"x": 1}))
        code, out = self.run_cli("report")
        self.assertEqual(code, 0, out)

    def test_declared_but_never_read_fails(self):
        t = track.Tracker("facts", run="t1")
        with t.read("seoul/seoul-open/OA-1/a.csv", "건물") as r:
            r.row()
            r.in_zone()
            r.adopt("x")
        code, out = self.run_cli("report")
        self.assertEqual(code, 1)
        self.assertIn("읽은 행 0: beta", out)

    def test_zero_rows_for_a_listed_layer_fails(self):
        t = track.Tracker("facts", run="t1")
        with t.read("seoul/seoul-open/OA-1/a.csv", "건물"):
            pass
        t2 = track.Tracker("layers", run="t1")
        with t2.read("seoul/seoul-open/OA-2/b.csv", "도로") as r:
            r.row()
            r.in_zone()
            r.adopt("x")
        code, out = self.run_cli("report")
        self.assertEqual(code, 1)
        self.assertIn("읽은 행 0: alpha", out)

    def test_rows_in_zone_but_nothing_adopted_fails(self):
        t = track.Tracker("facts", run="t1")
        with t.read("seoul/seoul-open/OA-1/a.csv", "건물") as r:
            r.row(5)
            r.in_zone(5)
        t2 = track.Tracker("layers", run="t1")
        with t2.read("seoul/seoul-open/OA-2/b.csv", "도로") as r:
            r.row()
            r.in_zone()
            r.adopt("x")
        code, out = self.run_cli("report")
        self.assertEqual(code, 1)
        self.assertIn("채택 0: alpha", out)

    def test_rows_outside_the_zone_are_a_note_not_a_failure(self):
        t = track.Tracker("facts", run="t1")
        with t.read("seoul/seoul-open/OA-1/a.csv", "건물") as r:
            r.row(5)
        t2 = track.Tracker("layers", run="t1")
        with t2.read("seoul/seoul-open/OA-2/b.csv", "도로") as r:
            r.row()
        code, out = self.run_cli("report")
        self.assertEqual(code, 0, out)
        self.assertIn("구역 안 0", out)

    def test_absent_seoul_source_fails(self):
        reg = json.loads(self.path.read_text())
        reg["absent"] = [{"id": "15147477", "title": "보행자전용도로", "group": "beta", "where": "브이월드"}]
        self.path.write_text(json.dumps(reg, ensure_ascii=False))
        t = track.Tracker("facts", run="t1")
        with t.read("seoul/seoul-open/OA-1/a.csv", "건물") as r:
            r.row(); r.in_zone(); r.adopt("x")
        t2 = track.Tracker("layers", run="t1")
        with t2.read("seoul/seoul-open/OA-2/b.csv", "도로") as r:
            r.row(); r.in_zone(); r.adopt("x")
        code, out = self.run_cli("report")
        self.assertEqual(code, 1)
        self.assertIn("없는 서울 자료: 15147477", out)

    def test_unread_files_are_listed_and_strict_fails(self):
        (self.cache / "seoul/seoul-open/OA-1/second.csv").write_text("x\n1\n")
        reg = json.loads(self.path.read_text())
        next(g for g in reg["groups"] if g["id"] == "alpha")["sha256"]["seoul/seoul-open/OA-1/second.csv"] = R.sha256_file(self.cache / "seoul/seoul-open/OA-1/second.csv")
        self.path.write_text(json.dumps(reg, ensure_ascii=False))
        for reader, f, layer in (("facts", "a.csv", "건물"),):
            with track.Tracker(reader, run="t1").read("seoul/seoul-open/OA-1/" + f, layer) as r:
                r.row(); r.in_zone(); r.adopt("x")
        with track.Tracker("layers", run="t1").read("seoul/seoul-open/OA-2/b.csv", "도로") as r:
            r.row(); r.in_zone(); r.adopt("x")
        code, out = self.run_cli("report", "--files")
        self.assertEqual(code, 0)
        self.assertIn("second.csv", out)
        code, _ = self.run_cli("report", "--strict-files")
        self.assertEqual(code, 1)

    def test_python_and_node_write_the_same_line(self):
        env = dict(os.environ, **self.env, FACTORY_RUN="same")
        t = track.Tracker("facts", run="same")
        with t.read("seoul/seoul-open/OA-1/a.csv", "건물") as r:
            r.row(3); r.in_zone(2); r.adopt("y", 2); r.adopt("x")
        script = ("import {Tracker} from %s; const t=new Tracker({reader:'facts', out: %s});"
                  "const r=t.read('seoul/seoul-open/OA-1/a.csv','건물'); r.row(3); r.inZone(2); r.adopt('y',2); r.adopt('x'); r.end();"
                  % (json.dumps((HERE / "track.mjs").as_uri()), json.dumps(str(self.root / "node.jsonl"))))
        subprocess.run(["node", "--input-type=module", "-e", script], env=env, check=True)
        py = (self.root / "F/facts/reads.jsonl").read_text()
        js = (self.root / "node.jsonl").read_text()
        self.assertEqual(py, js)

    def test_node_refuses_an_unregistered_file(self):
        (self.cache / "seoul/seoul-open/OA-9").mkdir()
        (self.cache / "seoul/seoul-open/OA-9/x.csv").write_text("x\n")
        script = ("import {Tracker} from %s; const t=new Tracker({reader:'facts'}); try { t.read('seoul/seoul-open/OA-9/x.csv','건물'); process.exit(1) } catch (e) { process.exit(String(e).includes('not in the source registry') ? 0 : 2) }"
                  % json.dumps((HERE / "track.mjs").as_uri()))
        r = subprocess.run(["node", "--input-type=module", "-e", script], env=dict(os.environ, **self.env))
        self.assertEqual(r.returncode, 0)


class RealRegistry(unittest.TestCase):
    """The committed registry against the real folders (skipped when the cache is not on this machine)."""

    def setUp(self):
        for k in ("LQ_REPO_ROOT", "FACTORY_REGISTRY", "FACTORY_DIR"):
            os.environ.pop(k, None)
        self.reg = R.load(HERE / "registry.json")
        rts = R.root_paths(self.reg)
        if not (rts["cache"] / "seoul").is_dir():
            self.skipTest("no terrain cache on this machine")
        self.rts = rts

    def test_every_file_is_in_exactly_one_group_and_counts_match_the_plan(self):
        import groups
        m = R.Matcher(self.reg)
        count = {}
        for r, p, _ in R.walk(self.reg, self.rts):
            g = m.group_of(r, p)  # raises when in none or two
            count[g["id"]] = count.get(g["id"], 0) + 1
        for gid, want in groups.EXPECTED.items():
            if want is not None:
                self.assertEqual(count.get(gid), want, gid)
        self.assertEqual(set(count), set(groups.EXPECTED))
        self.assertEqual(sum(count.values()), 65_410)
        for g in self.reg["groups"]:
            if g["use"]:
                self.assertEqual(len(g["sha256"]), count[g["id"]], g["id"])

    def test_unused_groups_are_gwangju_or_barred_by_their_terms(self):
        for g in self.reg["groups"]:
            if g["use"]:
                self.assertTrue(g["uses"], g["id"])
            else:
                self.assertEqual(g["reason"], "광주 자료" if g["id"].startswith("gwangju-") else "이용 조건", g["id"])
                self.assertFalse(g.get("uses"), g["id"])


if __name__ == "__main__":
    unittest.main()
