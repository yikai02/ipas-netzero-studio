import json
import pathlib
import re
import unittest

ROOT = pathlib.Path(__file__).resolve().parent.parent
BANK_PATH = ROOT / "public" / "data" / "bank.cleaned.json"
AUDIT_PATH = ROOT / "public" / "data" / "audit_report.json"
IMG_DIR = ROOT / "public" / "img"


class TestCleanedBank(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.bank = json.loads(BANK_PATH.read_text(encoding="utf-8"))
        cls.audit = json.loads(AUDIT_PATH.read_text(encoding="utf-8"))
        cls.qs = cls.bank["questions"]
        cls.by_pn = {(q["pid"], q["n"]): q for q in cls.qs}

    def test_totals_and_sources(self):
        self.assertEqual(len(self.qs), 871)
        self.assertEqual(self.bank["meta"]["byLevel"]["初級"], 671)
        self.assertEqual(self.bank["meta"]["byLevel"]["中級"], 200)
        self.assertEqual(self.bank["meta"]["bySource"]["official"], 500)
        self.assertEqual(len(self.bank["papers"]), 33)

    def test_options_and_answers_integrity(self):
        valid_letters = set("ABCD")
        for q in self.qs:
            with self.subTest(k=q["k"]):
                self.assertEqual(len(q["o"]), 4, f"{q['k']} does not have 4 options")
                for opt in q["o"]:
                    self.assertTrue(opt.strip(), f"{q['k']} has empty option")
                self.assertTrue(q["a"], f"{q['k']} missing answer")
                self.assertTrue(set(q["a"]).issubset(valid_letters), f"{q['k']} invalid answer {q['a']}")
                self.assertEqual(bool(q["m"]), len(q["a"]) > 1, f"{q['k']} m flag mismatch")

    def test_subject_matches_topic_prefix(self):
        for q in self.qs:
            code = q["tp"].split()[0]
            if q["lv"] == "初級":
                prefix = "L11" if q["sj"] == "科目一" else "L12"
            else:
                prefix = "L21" if q["sj"] == "科目一" else "L22"
            self.assertTrue(code.startswith(prefix), f"{q['k']} sj={q['sj']} tp={q['tp']}")

    def test_no_known_ocr_leftovers(self):
        bad_tokens = ["C0P", "氣雅", "範圖", "的是的是", "淨零探", "淨零碳查", "scientificapproach"]
        for p in self.bank["papers"]:
            for bt in bad_tokens:
                self.assertNotIn(bt, p["title"], f"Paper {p['id']} title has {bt}")
            self.assertFalse(p["title"].endswith(")"), f"Paper {p['id']} has stray trailing ')'")
        for q in self.qs:
            blob = q["q"] + " " + " ".join(q["o"])
            for bt in bad_tokens:
                self.assertNotIn(bt, blob, f"{q['k']} contains OCR leftover {bt}")
            if q["src"] != "official":
                self.assertNotIn("信息", blob, f"{q['k']} contains 信息")
                self.assertNotIn("抵消", blob, f"{q['k']} contains 抵消")

    def test_patched_options_and_subject_fixes(self):
        self.assertIn("patched_option", self.by_pn[("126492", 5)]["flags"])
        self.assertIn("patched_option", self.by_pn[("121572", 23)]["flags"])
        self.assertEqual(self.by_pn[("121572", 6)]["sj"], "科目一")
        self.assertEqual(self.by_pn[("126492", 10)]["sj"], "科目一")
        self.assertEqual(self.by_pn[("120956", 3)]["sj"], "科目二")
        self.assertEqual(self.by_pn[("120848", 73)]["sj"], "科目二")
        self.assertEqual(self.by_pn[("120848", 117)]["sj"], "科目二")

    def test_images_exist_locally(self):
        referenced = []
        for q in self.qs:
            for rel in q["img"] or []:
                referenced.append(rel)
                path = ROOT / "public" / rel
                self.assertTrue(path.exists(), f"Missing image {path}")
                self.assertGreater(path.stat().st_size, 1000)
        self.assertEqual(len(referenced), 2)

    def test_expected_alerts_present(self):
        pas_qs = [q for q in self.qs if q["pid"] == "121964"]
        self.assertEqual(len(pas_qs), 10)
        for q in pas_qs:
            codes = {a["code"] for a in q["alerts"]}
            self.assertIn("deprecated_standard", codes)
        self.assertIn("outdated_figure", {a["code"] for a in self.by_pn[("120985", 20)]["alerts"]})
        self.assertIn("disputed_official", {a["code"] for a in self.by_pn[("142357", 25)]["alerts"]})
        self.assertIn("low_quality_community", {a["code"] for a in self.by_pn[("120985", 23)]["alerts"]})

    def test_dedup_clusters_and_audit_report(self):
        self.assertGreater(self.audit["summary"]["dedupClusters"], 20)
        self.assertLess(self.bank["meta"]["canonicalQuestions"], 871)
        by_k = {q["k"]: q for q in self.qs}
        for c in self.audit["dedupClusters"]:
            self.assertTrue(by_k[c["canonical"]]["canonical"])
            for peer_k in c["peers"]:
                self.assertEqual(by_k[peer_k]["dedupGroup"], c["id"])


if __name__ == "__main__":
    unittest.main()
