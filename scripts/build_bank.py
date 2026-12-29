#!/usr/bin/env python3
"""Reproducible data acquisition, cleaning, errata & audit pipeline for iPAS Net-Zero bank."""

from __future__ import annotations

import argparse
import collections
import datetime
import difflib
import json
import pathlib
import re
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
RAW_BANK = ROOT / "raw" / "bank.raw.json"
OUT_BANK = ROOT / "public" / "data" / "bank.cleaned.json"
OUT_AUDIT = ROOT / "public" / "data" / "audit_report.json"
IMG_DIR = ROOT / "public" / "img"

UPSTREAM_BASE = "https://raw.githubusercontent.com/wertyjjj/iPAS_net_zero/main/"
UPSTREAM_IMGS = ["img/nz115-2-2_9.png", "img/nz115-2-2_15.png"]

# Official 116年度 topic label lookup (sourced from upstream bank.json)
TOPIC_LABELS = {
    "L11101": "L11101 聯合國氣候變遷大會締約方大會（COP）歷程與重要決議",
    "L11102": "L11102 極端氣候因應與能源轉型策略（含國內外氣候治理、臺灣能源供需現況、國際品牌商節能減碳要求與宣告等）",
    "L11103": "L11103 淨零排放專有名詞解釋",
    "L11201": "L11201 國際重要倡議概要與重點（CDP、SBTi、RE100、GRI、SASB、TCFD、IFRS等）",
    "L11202": "L11202 全球主要減碳趨勢與政策工具（如碳稅、碳交易、CBAM等）",
    "L11203": "L11203 碳中和標準",
    "L12101": "L12101 組織型溫室氣體盤查範圍與規範說明",
    "L12102": "L12102 組織型溫室氣體盤查邊界界定",
    "L12103": "L12103 溫室氣體排放量量化計算",
    "L12104": "L12104 溫室氣體排放清冊與報告書建立",
    "L12201": "L12201 碳足跡管理與計算基礎原則",
    "L12202": "L12202 生命週期評估（LCA）概念",
    "L12203": "L12203 產品類別規則（PCR）訂定概念",
    "L12204": "L12204 產品製程地圖製作與系統邊界",
    "L12205": "L12205 活動數據收集、碳排放係數取得及產品碳排放量計算與結果闡釋",
}

# Paper title typo fixes (8 known issues)
PAPER_TITLE_FIXES = {
    "121572": "113初級淨零碳規劃管理師能力鑑定參考樣題（基礎概論與盤查規範）",
}

# Patch incomplete 3-option questions -> complete 4-option questions
OPTION_PATCHES = {
    ("126492", 5): ("鋼鐵", "原題庫缺漏選項 D，已補上同屬 CBAM 管制對象之誘答項「鋼鐵」（答案仍為 C 塑膠）。"),
    ("121572", 23): ("碳排放量計算過程中的數據遺漏", "原題庫缺漏選項 D，已補上合理誘答項「碳排放量計算過程中的數據遺漏」（答案仍為 B）。"),
}

# Exact cross-subject / topic overrides keyed by (paper_id, question_number) -> (sj, tp_code, reason)
SUBJECT_OVERRIDES = {
    # Paper 126492 (考科1模擬試題)
    ("126492", 10): ("科目一", "L11202", "CBAM 排放計算屬全球政策工具，原誤歸科目二 L12205。"),
    # Paper 121964 (第二章淨零碳管理基礎概論)
    ("121964", 5): ("科目一", "L11203", "碳中和聲明揭露要素屬碳中和標準，原誤歸科目二 L12205。"),
    ("121964", 9): ("科目一", "L11203", "碳中和年度更新要求屬碳中和標準，原誤歸科目二 L12205。"),
    # Paper 121961 (第二章淨零碳管理基礎概論：CBAM)
    ("121961", 7): ("科目一", "L11202", "歐盟 CBAM 申報基礎屬政策工具，原誤歸科目二 L12201。"),
    ("121961", 8): ("科目一", "L11202", "歐盟 CBAM 預設值規定屬政策工具，原誤歸科目二 L12205。"),
    ("121961", 10): ("科目一", "L11202", "歐盟 CBAM 報告內容屬政策工具，原誤歸科目二 L12201。"),
    # Paper 121572 (113參考樣題)
    ("121572", 6): ("科目一", "L11101", "COP 實體會議因疫情延辦屬 COP 歷程，原誤歸科目二 L12101。"),
    ("121572", 13): ("科目一", "L11101", "UNFCCC 發展中國家特殊考量屬公約決議，原誤歸科目二 L12101。"),
    ("121572", 22): ("科目一", "L11103", "碳中和定義屬淨零專有名詞，原誤歸科目二 L12101。"),
    ("121572", 24): ("科目一", "L11103", "CCUS 定義屬減碳專有名詞，原誤歸科目二 L12103。"),
    ("121572", 32): ("科目一", "L11201", "CDP 數據集重點屬國際重要倡議，原誤歸科目二 L12101。"),
    # Paper 120985 (淨零碳規劃管理基礎概論)
    ("120985", 14): ("科目一", "L11201", "全球甲烷承諾倡議屬國際倡議，原誤歸科目二 L12103。"),
    ("120985", 19): ("科目一", "L11202", "歐盟 CBAM 排放計入範疇屬政策工具，原誤歸科目二 L12103。"),
    # Paper 120956 (第一章組織型溫室氣體盤查)
    ("120956", 3): ("科目二", "L12104", "ISO 14064-1:2018 強制揭露項目屬盤查清冊與報告，原誤歸科目一 L11201。"),
    # Paper 120849 (檢定模擬題庫1-50，科目一為主)
    ("120849", 11): ("科目一", "L11202", "歐盟 CBAM 排放概念屬政策工具，原誤歸科目二 L12205。"),
    ("120849", 23): ("科目一", "L11103", "主要溫室氣體來源基礎概念屬概論，原誤歸科目二 L12103。"),
    ("120849", 25): ("科目一", "L11201", "上市櫃公司永續資訊揭露位置屬國內政策規範，原誤歸科目二 L12102。"),
    ("120849", 33): ("科目一", "L11201", "IFRS S2 揭露範疇要求屬國際重要倡議，原誤歸科目二 L12103。"),
    # Paper 120848 (檢定模擬題庫51-120，科目二為主)
    ("120848", 57): ("科目二", "L12201", "產品碳足跡報告要求屬碳足跡管理原則，原誤歸科目一 L11201。"),
    ("120848", 60): ("科目二", "L12202", "產品碳足跡與組織盤查相同階段屬 LCA 概念，原誤歸科目一 L11103。"),
    ("120848", 73): ("科目二", "L12104", "ISO 14064-1:2018 強制揭露項目屬盤查清冊與報告，原誤歸科目一 L11201。"),
    ("120848", 115): ("科目二", "L12201", "產品碳足跡盤查原則屬碳足跡基礎，原誤歸科目一 L11103。"),
    ("120848", 117): ("科目二", "L12204", "B2B 產品生命週期歷程屬系統邊界，原誤歸科目一 L11103。"),
    ("120848", 118): ("科目二", "L12204", "原料取得階段範疇屬製程地圖與系統邊界，原誤歸科目一 L11103。"),
}

# OCR typo replacements applied to stem & options
OCR_REPLACEMENTS = [
    ("C0P", "COP"),
    ("範圖", "範圍"),
    ("氣雅", "氣體"),
    ("的是的是什麼", "的目的是什麼"),
    ("scientificapproach", "scientific approach"),
]

# Non-official terminology normalization (Mainland Chinese -> Taiwan Traditional)
TERM_NORMALIZATIONS = [
    ("信息", "資訊"),
    ("抵消", "抵換"),
    ("-＞", "→"),
    ("╳", "×"),
]

# Explicit factual / standard / dispute alerts keyed by (paper_id, question_number)
EXPLICIT_ALERTS = {
    ("120985", 20): {
        "code": "outdated_figure",
        "severity": "warning",
        "title": "舊版減量目標（NDC 2.0）",
        "detail": "本題答案為 2022 年舊版目標 24%±1%。我國已於 2025 年 11 月公布 NDC 3.0：2030 年較 2005 年減量 28%±2%（2032 年 32%±2%、2035 年 38%±2%）。",
    },
    ("120985", 17): {
        "code": "outdated_figure",
        "severity": "warning",
        "title": "RE100 目標年份準則已更新",
        "detail": "本題依舊規作答 2050 年；RE100 2025 年版加入準則已將目標年提前至最遲 2040 年（總部在亞、非、南美洲者可例外選 2041–2050 年並設期中目標）。",
    },
    ("121959", 9): {
        "code": "outdated_figure",
        "severity": "warning",
        "title": "RE100 目標年份準則已更新",
        "detail": "RE100 2025 年版加入準則已將新會員目標年提前至最遲 2040 年（部分區域例外可延至 2041–2050 年）。",
    },
    ("142357", 22): {
        "code": "outdated_figure",
        "severity": "warning",
        "title": "SBTi SME 舊版人數定義",
        "detail": "本題依 SBTi 舊版 FAQ（員工人數 <500 人）命題；自 2024 年起已收緊為 <250 人等多項條件並排除電力、FLAG 等特定產業。",
    },
    ("120848", 52): {
        "code": "outdated_figure",
        "severity": "warning",
        "title": "機關名稱已改制（環保署 → 環境部）",
        "detail": "行政院環境保護署已於 2023 年 8 月 22 日升格改制為「環境部」，現行規範仍沿用一級數據合計達 10% 之核心原則。",
    },
    ("120848", 109): {
        "code": "outdated_figure",
        "severity": "warning",
        "title": "機關名稱已改制（環保署 → 環境部）",
        "detail": "原「環保署」已於 2023 年 8 月升格為「環境部」，碳足跡係數管理單位現為環境部氣候變遷署。",
    },
    ("120848", 112): {
        "code": "outdated_figure",
        "severity": "warning",
        "title": "機關名稱已改制（環保署 → 環境部）",
        "detail": "原「環保署碳標籤」已更名為環境部產品碳足跡標籤。",
    },
    ("142357", 25): {
        "code": "disputed_official",
        "severity": "danger",
        "title": "官方答案與實務指引矛盾（疑義題）",
        "detail": "考場官答公告為 (A)；但 SBTi 官方文件與初級學習指引均載明 SME 可跳過「承諾」步驟（A 實為正確敘述），且免設量化範疇三目標（C 反而不正確）。應考時依官答留意，實務觀念請以指引為準。",
    },
    ("147092", 13): {
        "code": "disputed_official",
        "severity": "danger",
        "title": "官方題幹疑漏寫「不正確」",
        "detail": "官方答案為 (A)，但 (A) 敘述的是展延與證書到期日前 3 個月，並非第一次監督稽核時程；本題唯有解讀為「選出錯誤敘述」時官答 (A) 才成立。",
    },
    ("147092", 4): {
        "code": "disputed_official",
        "severity": "danger",
        "title": "題幹定義與官方計算式落差",
        "detail": "題幹將 EH 定義為「鍋爐生產相同蒸汽量所需燃料排放量」（字面上已含鍋爐效率，EP 應為 60），但官方答案 (B) 仍再除以鍋爐效率 80% 計算出 50。請留意官方解法。",
    },
    ("nz115-3-1", 13): {
        "code": "disputed_official",
        "severity": "danger",
        "title": "多個選項用語不夠嚴謹（官答 B）",
        "detail": "官方答案為 (B)（ISO 14068-1 不適用國家/地區）。補充：(D)「不再產生任何溫室氣體排放」與 (A)「僅限二氧化碳」在標準定義下亦不夠精確。",
    },
    ("120985", 23): {
        "code": "low_quality_community",
        "severity": "danger",
        "title": "網友整理題品質偏低（建議略過）",
        "detail": "IPCC AR6 並無「每升溫 0.5°C 衝擊呈 10 次方增加」之官方表述，屬網友自編劣質題，預設隔離不納入複習。",
    },
    ("120849", 37): {
        "code": "low_quality_community",
        "severity": "danger",
        "title": "題幹混雜兩場 COP 決議",
        "detail": "「每年提供 1,000 億美元氣候資金」為 2009 年 COP15 承諾；COP27 決議的是首度同意設立「損失與損害基金」。原題把兩者混為一談。",
    },
    ("120849", 49): {
        "code": "low_quality_community",
        "severity": "danger",
        "title": "IFRS S1/S2 選項敘述具爭議",
        "detail": "原題意欲指僅 S2 附 SASB 行業指引，但嚴格來說 S1 亦要求企業考量 SASB 準則辨識永續風險與機會。",
    },
    ("121572", 44): {
        "code": "low_quality_community",
        "severity": "danger",
        "title": "樣題翻譯失真",
        "detail": "選項 C 原意為「科學研究和全球碳預算」（參見 121958#4），本樣題誤譯為「科學研究和全面實施計畫」。",
    },
}

# Knowledge dimension tag regexes
TAG_PATTERNS = {
    "calculation": re.compile(
        r"(計算|公式|GWP|排放係數|tCO₂e|kgCO₂e|CO2e|活動數據|公噸|先熱後電|回收期|NPV|IRR|折現|熱值|敏感度|比例|分攤|百分比|乘以|除以|\d+\.?\d*\s*(%|t|kg|GWh|MWh|kWh|萬|億))",
        re.IGNORECASE,
    ),
    "iso_standard": re.compile(
        r"(ISO\s*14064|ISO\s*14067|ISO\s*14068|ISO\s*14040|ISO\s*14044|ISO\s*14026|ISO\s*14071|ISO\s*50001|ISO\s*17021|PAS\s*2060)",
        re.IGNORECASE,
    ),
    "law_taiwan": re.compile(
        r"(氣候變遷因應法|碳費|環境部|環保署|金管會|盤查登錄|查驗管理辦法|自主減量|先期減量|自願減量專案|T-REC|國發會|2050淨零|臺灣|台灣|我國)",
        re.IGNORECASE,
    ),
    "esg_finance": re.compile(
        r"(IFRS|TCFD|TNFD|SBTi|GRI|SASB|CDP|RE100|EV100|EP100|CBAM|碳權|碳交易|碳定價|碳洩漏|ESG|永續報告書|綠色金融|財務|投資|評級|確信)",
        re.IGNORECASE,
    ),
}

NORM_RE = re.compile(r"[\s\(\)（）「」『』、，。？！：；\.,?!:;？\-—_'\"]+")
SRC_PRIORITY = {"official": 0, "sample": 1, "other": 2}


def normalize_stem(text: str) -> str:
    return NORM_RE.sub("", text or "").lower()


def download_if_needed(offline: bool) -> None:
    RAW_BANK.parent.mkdir(parents=True, exist_ok=True)
    IMG_DIR.mkdir(parents=True, exist_ok=True)
    if not offline and not RAW_BANK.exists():
        urllib.request.urlretrieve(UPSTREAM_BASE + "bank.json", RAW_BANK)
    for rel in UPSTREAM_IMGS:
        dest = ROOT / "public" / rel
        if not offline and not dest.exists():
            urllib.request.urlretrieve(UPSTREAM_BASE + rel, dest)


def clean_paper_title(pid: str, title: str) -> tuple[str, str | None]:
    orig = title
    if pid in PAPER_TITLE_FIXES:
        return PAPER_TITLE_FIXES[pid], orig
    fixed = title.replace("淨零探", "淨零碳").rstrip(")").strip()
    if fixed != orig:
        return fixed, orig
    return title, None


def apply_text_fixes(text: str, is_official: bool) -> tuple[str, bool, bool]:
    """Return (cleaned_text, ocr_fixed, term_fixed)."""
    ocr_fixed = False
    term_fixed = False
    out = text
    for old, new in OCR_REPLACEMENTS:
        if old in out:
            out = out.replace(old, new)
            ocr_fixed = True
    if not is_official:
        for old, new in TERM_NORMALIZATIONS:
            if old in out:
                out = out.replace(old, new)
                term_fixed = True
    return out, ocr_fixed, term_fixed


def build(offline: bool = False) -> tuple[dict, dict]:
    download_if_needed(offline)
    raw_papers = json.loads(RAW_BANK.read_text(encoding="utf-8"))

    papers_out = []
    questions_out = []

    audit_title_fixes = []
    audit_option_patches = []
    audit_ocr_fixes = []
    audit_subject_fixes = []
    audit_term_fixes = []
    audit_alerts = []

    for p in raw_papers:
        pid = p["id"]
        lv = p["level"]
        src = p["src"]
        is_official = src == "official"
        ptitle, orig_title = clean_paper_title(pid, p["title"])
        if orig_title is not None:
            audit_title_fixes.append({"pid": pid, "before": orig_title, "after": ptitle})

        papers_out.append(
            {
                "id": pid,
                "level": lv,
                "src": src,
                "title": ptitle,
                "count": len(p["qs"]),
                "file": p.get("file"),
                "yamol": bool(p.get("yamol")),
            }
        )

        for idx, rq in enumerate(p["qs"]):
            n = rq["n"]
            k = f"{pid}:{idx}"
            flags: list[str] = []
            alerts: list[dict] = []

            # Clean question stem & options
            orig_q = rq["q"]
            q_text, q_ocr, q_term = apply_text_fixes(orig_q, is_official)
            opts_out = []
            any_opt_ocr = False
            any_opt_term = False
            for opt in rq["o"]:
                o_clean, o_ocr, o_term = apply_text_fixes(opt, is_official)
                opts_out.append(o_clean)
                any_opt_ocr = any_opt_ocr or o_ocr
                any_opt_term = any_opt_term or o_term

            if q_ocr or any_opt_ocr:
                flags.append("ocr_fixed")
                audit_ocr_fixes.append(
                    {
                        "k": k,
                        "pid": pid,
                        "n": n,
                        "before": orig_q if q_ocr else " / ".join(rq["o"]),
                        "after": q_text if q_ocr else " / ".join(opts_out),
                    }
                )
            if q_term or any_opt_term:
                flags.append("term_normalized")
                audit_term_fixes.append({"k": k, "pid": pid, "n": n, "q": q_text[:60]})

            # Patch missing 4th option
            if (pid, n) in OPTION_PATCHES:
                added_opt, patch_reason = OPTION_PATCHES[(pid, n)]
                if len(opts_out) == 3:
                    opts_out.append(added_opt)
                    flags.append("patched_option")
                    audit_option_patches.append(
                        {"k": k, "pid": pid, "n": n, "added": added_opt, "reason": patch_reason}
                    )

            # Subject & topic overrides
            sj = rq["sj"]
            tp = rq["tp"]
            if (pid, n) in SUBJECT_OVERRIDES:
                new_sj, new_tp_code, reason = SUBJECT_OVERRIDES[(pid, n)]
                old_sj, old_tp = sj, tp
                sj = new_sj
                tp = TOPIC_LABELS[new_tp_code]
                flags.append("subject_fixed")
                audit_subject_fixes.append(
                    {
                        "k": k,
                        "pid": pid,
                        "n": n,
                        "before": f"{old_sj} / {old_tp[:6]}",
                        "after": f"{sj} / {new_tp_code}",
                        "reason": reason,
                        "q": q_text[:65],
                    }
                )

            # Validate subject <-> topic prefix strictly
            tp_code = tp.split()[0]
            expected_prefix = (
                "L11"
                if (lv == "初級" and sj == "科目一")
                else "L12"
                if (lv == "初級" and sj == "科目二")
                else "L21"
                if (lv == "中級" and sj == "科目一")
                else "L22"
            )
            if not tp_code.startswith(expected_prefix):
                raise ValueError(f"Subject/topic mismatch on {k} (#{n}): lv={lv} sj={sj} tp={tp}")

            # Alerts
            if pid == "121964":
                alerts.append(
                    {
                        "code": "deprecated_standard",
                        "severity": "warning",
                        "title": "PAS 2060 已廢止並由 ISO 14068-1 取代",
                        "detail": "BSI 已於 ISO 14068-1:2023 發布後 24 個月撤回 PAS 2060（ISO 14068-1 亦於 2026-09 改號為 ISO 14068:2026）。建議僅作觀念對照，考試請以 ISO 14068 為主。",
                    }
                )
            if (pid, n) in EXPLICIT_ALERTS:
                alerts.append(EXPLICIT_ALERTS[(pid, n)])

            if alerts:
                for al in alerts:
                    audit_alerts.append(
                        {"k": k, "pid": pid, "n": n, "code": al["code"], "title": al["title"], "q": q_text[:65]}
                    )

            # Knowledge dimension tags
            blob = f"{q_text} {' '.join(opts_out)} {rq.get('ex') or ''}"
            tags = [tag for tag, rx in TAG_PATTERNS.items() if rx.search(blob)]

            ans = "".join(sorted(set(rq["a"].strip().upper())))
            is_multi = len(ans) > 1

            item = {
                "k": k,
                "pid": pid,
                "ptitle": ptitle,
                "lv": lv,
                "src": src,
                "sj": sj,
                "tp": tp,
                "n": n,
                "q": q_text,
                "o": opts_out,
                "a": ans,
                "m": is_multi,
                "g": rq.get("g") or None,
                "img": rq.get("img") or None,
                "ex": rq.get("ex") or "",
                "exs": rq.get("exs") or "詳解",
                "file": p.get("file"),
                "ym": bool(p.get("yamol")),
                "flags": flags,
                "alerts": alerts,
                "tags": tags,
                "upstreamDup": rq.get("dup") or 0,
            }
            if q_ocr or q_term:
                item["rawQ"] = orig_q
            questions_out.append(item)

    # Deduplication clustering within each level
    by_level: dict[str, list[dict]] = collections.defaultdict(list)
    for item in questions_out:
        by_level[item["lv"]].append(item)

    dedup_clusters = []
    cluster_id = 0
    for lv, items in by_level.items():
        n_items = len(items)
        norms = [normalize_stem(x["q"]) for x in items]
        parent = list(range(n_items))

        def find(x: int) -> int:
            while parent[x] != x:
                parent[x] = parent[parent[x]]
                x = parent[x]
            return x

        def union(a: int, b: int) -> None:
            ra, rb = find(a), find(b)
            if ra != rb:
                parent[rb] = ra

        # Pass 1: exact normalized stem
        seen_norm: dict[str, int] = {}
        for i, ns in enumerate(norms):
            if ns in seen_norm:
                union(i, seen_norm[ns])
            else:
                seen_norm[ns] = i

        # Pass 2: near-duplicate stem similarity >= 0.88 (same subject, length >= 14)
        for i in range(n_items):
            if len(norms[i]) < 14:
                continue
            for j in range(i + 1, n_items):
                if find(i) == find(j) or len(norms[j]) < 14:
                    continue
                if items[i]["sj"] != items[j]["sj"]:
                    continue
                len_ratio = min(len(norms[i]), len(norms[j])) / max(len(norms[i]), len(norms[j]))
                if len_ratio < 0.82:
                    continue
                if difflib.SequenceMatcher(None, norms[i], norms[j]).ratio() >= 0.88:
                    union(i, j)

        groups: dict[int, list[int]] = collections.defaultdict(list)
        for i in range(n_items):
            groups[find(i)].append(i)

        for idxs in groups.values():
            if len(idxs) == 1:
                it = items[idxs[0]]
                it["dedupGroup"] = None
                it["canonical"] = True
                it["dupPeers"] = []
                it["dupCount"] = 0
                continue
            cluster_id += 1
            gid = f"dup-{cluster_id:03d}"
            # Sort to pick best canonical question
            ranked = sorted(
                idxs,
                key=lambda i: (
                    SRC_PRIORITY.get(items[i]["src"], 9),
                    sum(1 for al in items[i]["alerts"] if al["severity"] == "danger"),
                    sum(1 for al in items[i]["alerts"] if al["severity"] == "warning"),
                    1 if "patched_option" in items[i]["flags"] else 0,
                    -len(items[i]["ex"]),
                ),
            )
            canonical_idx = ranked[0]
            all_keys = [items[i]["k"] for i in ranked]
            for i in ranked:
                it = items[i]
                it["dedupGroup"] = gid
                it["canonical"] = i == canonical_idx
                it["dupPeers"] = [pk for pk in all_keys if pk != it["k"]]
                it["dupCount"] = len(ranked)
            dedup_clusters.append(
                {
                    "id": gid,
                    "level": lv,
                    "size": len(ranked),
                    "canonical": items[canonical_idx]["k"],
                    "peers": all_keys,
                    "q": items[canonical_idx]["q"][:70],
                }
            )

    # Compute summary metadata
    lv_counts = collections.Counter(x["lv"] for x in questions_out)
    src_counts = collections.Counter(x["src"] for x in questions_out)
    canonical_count = sum(1 for x in questions_out if x["canonical"])
    tag_counts = collections.Counter(t for x in questions_out for t in x["tags"])
    alert_counts = collections.Counter(al["code"] for x in questions_out for al in x["alerts"])

    meta = {
        "generatedAt": datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=8))).isoformat(timespec="seconds"),
        "sourceRepo": "https://github.com/wertyjjj/iPAS_net_zero",
        "totalPapers": len(papers_out),
        "totalQuestions": len(questions_out),
        "canonicalQuestions": canonical_count,
        "byLevel": dict(lv_counts),
        "bySource": dict(src_counts),
        "byTag": dict(tag_counts),
        "byAlert": dict(alert_counts),
    }

    cleaned_payload = {"meta": meta, "papers": papers_out, "questions": questions_out}
    audit_payload = {
        "meta": meta,
        "summary": {
            "titleFixes": len(audit_title_fixes),
            "optionPatches": len(audit_option_patches),
            "ocrFixes": len(audit_ocr_fixes),
            "termNormalizations": len(audit_term_fixes),
            "subjectFixes": len(audit_subject_fixes),
            "alertsTotal": len(audit_alerts),
            "dedupClusters": len(dedup_clusters),
            "duplicateCopiesCollapsed": len(questions_out) - canonical_count,
        },
        "titleFixes": audit_title_fixes,
        "optionPatches": audit_option_patches,
        "ocrFixes": audit_ocr_fixes,
        "termNormalizations": audit_term_fixes,
        "subjectFixes": audit_subject_fixes,
        "alerts": audit_alerts,
        "dedupClusters": sorted(dedup_clusters, key=lambda c: (-c["size"], c["id"])),
    }

    OUT_BANK.parent.mkdir(parents=True, exist_ok=True)
    OUT_BANK.write_text(json.dumps(cleaned_payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    OUT_AUDIT.write_text(json.dumps(audit_payload, ensure_ascii=False, indent=2), encoding="utf-8")
    return cleaned_payload, audit_payload


def main() -> None:
    parser = argparse.ArgumentParser(description="Build cleaned iPAS Net-Zero question bank & audit report.")
    parser.add_argument("--offline", action="store_true", help="Rebuild from local raw/bank.raw.json without network.")
    args = parser.parse_args()
    _, audit = build(offline=args.offline)
    print("Built bank.cleaned.json & audit_report.json")
    print(json.dumps(audit["summary"], ensure_ascii=False, indent=2))
    print("Alerts by code:", json.dumps(audit["meta"]["byAlert"], ensure_ascii=False))
    print("Canonical unique questions:", audit["meta"]["canonicalQuestions"], "/", audit["meta"]["totalQuestions"])


if __name__ == "__main__":
    main()
