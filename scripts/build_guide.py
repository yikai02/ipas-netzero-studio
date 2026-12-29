#!/usr/bin/env python3
"""Build structured 9-chapter beginner-to-exam iPAS Net-Zero study guide JSON.

Single source of truth for both the web app's 「核心講義」 tab and the standalone
GoodNotes A4 vector PDF generator (scripts/generate_guide_pdf.py).
"""

from __future__ import annotations

import datetime
import json
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT_JSON = ROOT / "public" / "data" / "guide.json"

# Clean vector SVG diagrams using semantic classes styled identically in
# web CSS (light & dark mode) and standalone PDF print HTML.
DIAGRAM_ROADMAP = """<svg class="diagram-svg" viewBox="0 0 820 340" role="img" aria-label="iPAS 初級淨零碳規劃管理師完整知識架構心智圖">
  <defs>
    <marker id="arr-g" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" class="svg-accent-fill"/>
    </marker>
  </defs>
  <!-- Connectors -->
  <path d="M 410 72 L 410 104 L 205 104 L 205 128" fill="none" class="svg-line-accent" stroke-width="2" marker-end="url(#arr-g)"/>
  <path d="M 410 72 L 410 104 L 615 104 L 615 128" fill="none" class="svg-line-accent" stroke-width="2" marker-end="url(#arr-g)"/>
  <line x1="205" y1="176" x2="205" y2="200" class="svg-line" stroke-width="1.5"/>
  <line x1="78" y1="200" x2="332" y2="200" class="svg-line" stroke-width="1.5"/>
  <line x1="78" y1="200" x2="78" y2="218" class="svg-line" stroke-width="1.5"/>
  <line x1="205" y1="200" x2="205" y2="218" class="svg-line" stroke-width="1.5"/>
  <line x1="332" y1="200" x2="332" y2="218" class="svg-line" stroke-width="1.5"/>

  <line x1="615" y1="176" x2="615" y2="200" class="svg-line" stroke-width="1.5"/>
  <line x1="505" y1="200" x2="725" y2="200" class="svg-line" stroke-width="1.5"/>
  <line x1="505" y1="200" x2="505" y2="218" class="svg-line" stroke-width="1.5"/>
  <line x1="725" y1="200" x2="725" y2="218" class="svg-line" stroke-width="1.5"/>

  <!-- Root -->
  <rect x="275" y="18" width="270" height="54" rx="4" class="svg-box-accent"/>
  <text x="410" y="42" text-anchor="middle" class="svg-text-inv svg-bold" font-size="15">iPAS 初級淨零碳規劃管理師</text>
  <text x="410" y="61" text-anchor="middle" class="svg-text-inv" font-size="11">兩科各 50 題單選・75 分鐘・平均 ≥ 70 且單科 ≥ 60</text>

  <!-- Subject 1 -->
  <rect x="75" y="128" width="260" height="48" rx="4" class="svg-box-strong"/>
  <text x="205" y="149" text-anchor="middle" class="svg-text svg-bold" font-size="14">科目一：為什麼要減碳？（規則篇）</text>
  <text x="205" y="167" text-anchor="middle" class="svg-muted" font-size="11">淨零碳規劃管理基礎概論（L11101–L11203）</text>

  <!-- Subject 2 -->
  <rect x="485" y="128" width="260" height="48" rx="4" class="svg-box-strong"/>
  <text x="615" y="149" text-anchor="middle" class="svg-text svg-bold" font-size="14">科目二：碳排怎麼算？（工具篇）</text>
  <text x="615" y="167" text-anchor="middle" class="svg-muted" font-size="11">淨零碳盤查規範與程序概要（L12101–L12205）</text>

  <!-- Subject 1 children -->
  <rect x="18" y="218" width="120" height="92" rx="4" class="svg-box"/>
  <text x="78" y="241" text-anchor="middle" class="svg-accent-text svg-bold" font-size="12">Ch.1–2 全球與臺灣</text>
  <text x="78" y="261" text-anchor="middle" class="svg-text" font-size="11">COP 公約演進</text>
  <text x="78" y="278" text-anchor="middle" class="svg-text" font-size="11">2050 淨零路徑</text>
  <text x="78" y="295" text-anchor="middle" class="svg-text" font-size="11">NDC 3.0 / 碳費</text>

  <rect x="146" y="218" width="118" height="92" rx="4" class="svg-box"/>
  <text x="205" y="241" text-anchor="middle" class="svg-accent-text svg-bold" font-size="12">Ch.3 倡議與揭露</text>
  <text x="205" y="261" text-anchor="middle" class="svg-text" font-size="11">GRI / SASB</text>
  <text x="205" y="278" text-anchor="middle" class="svg-text" font-size="11">TCFD / IFRS S1S2</text>
  <text x="205" y="295" text-anchor="middle" class="svg-text" font-size="11">SBTi / RE100 / CDP</text>

  <rect x="272" y="218" width="120" height="92" rx="4" class="svg-box"/>
  <text x="332" y="241" text-anchor="middle" class="svg-accent-text svg-bold" font-size="12">Ch.4–5 碳價與中和</text>
  <text x="332" y="261" text-anchor="middle" class="svg-text" font-size="11">碳稅 vs ETS</text>
  <text x="332" y="278" text-anchor="middle" class="svg-text" font-size="11">歐盟 CBAM</text>
  <text x="332" y="295" text-anchor="middle" class="svg-text" font-size="11">ISO 14068 碳中和</text>

  <!-- Subject 2 children -->
  <rect x="424" y="218" width="162" height="92" rx="4" class="svg-box"/>
  <text x="505" y="241" text-anchor="middle" class="svg-accent-text svg-bold" font-size="12">Ch.6 組織型盤查</text>
  <text x="505" y="261" text-anchor="middle" class="svg-text" font-size="11">ISO 14064-1:2018</text>
  <text x="505" y="278" text-anchor="middle" class="svg-text" font-size="11">邊界法 &amp; 類別 1–6</text>
  <text x="505" y="295" text-anchor="middle" class="svg-text" font-size="11">清冊・報告書・查驗</text>

  <rect x="644" y="218" width="162" height="92" rx="4" class="svg-box"/>
  <text x="725" y="241" text-anchor="middle" class="svg-accent-text svg-bold" font-size="12">Ch.7 產品碳足跡</text>
  <text x="725" y="261" text-anchor="middle" class="svg-text" font-size="11">ISO 14067:2018</text>
  <text x="725" y="278" text-anchor="middle" class="svg-text" font-size="11">LCA 四階段 &amp; PCR</text>
  <text x="725" y="295" text-anchor="middle" class="svg-text" font-size="11">1% 切斷 / 一級數據 10%</text>

  <!-- Bottom bridge -->
  <path d="M 392 264 L 424 264" fill="none" class="svg-line-accent" stroke-width="1.5" stroke-dasharray="4 3"/>
  <text x="410" y="330" text-anchor="middle" class="svg-muted" font-size="11">學習順序建議：先懂國際規則脈絡（Ch.1–5）→ 再學盤查與計算工具（Ch.6–7）→ 考前衝刺公式與陷阱（Ch.8）</text>
</svg>"""

DIAGRAM_COP = """<svg class="diagram-svg" viewBox="0 0 820 220" role="img" aria-label="聯合國氣候公約與 COP 關鍵會議演進時間軸">
  <line x1="40" y1="88" x2="780" y2="88" class="svg-line-accent" stroke-width="3"/>
  <!-- Nodes -->
  <g font-family="inherit">
    <circle cx="70" cy="88" r="8" class="svg-accent-fill"/>
    <text x="70" y="64" text-anchor="middle" class="svg-accent-text svg-bold" font-size="12">1992</text>
    <text x="70" y="114" text-anchor="middle" class="svg-text svg-bold" font-size="11">UNFCCC</text>
    <text x="70" y="131" text-anchor="middle" class="svg-muted" font-size="10">地球高峰會</text>
    <text x="70" y="146" text-anchor="middle" class="svg-muted" font-size="10">確立 CBDR 原則</text>

    <circle cx="182" cy="88" r="8" class="svg-accent-fill"/>
    <text x="182" y="64" text-anchor="middle" class="svg-accent-text svg-bold" font-size="12">1995</text>
    <text x="182" y="114" text-anchor="middle" class="svg-text svg-bold" font-size="11">COP1 柏林</text>
    <text x="182" y="131" text-anchor="middle" class="svg-muted" font-size="10">首屆締約方大會</text>

    <circle cx="294" cy="88" r="8" class="svg-accent-fill"/>
    <text x="294" y="64" text-anchor="middle" class="svg-accent-text svg-bold" font-size="12">1997 / 2005</text>
    <text x="294" y="114" text-anchor="middle" class="svg-text svg-bold" font-size="11">京都議定書</text>
    <text x="294" y="131" text-anchor="middle" class="svg-muted" font-size="10">COP3 通過 / 生效</text>
    <text x="294" y="146" text-anchor="middle" class="svg-muted" font-size="10">減 5.2%・三彈性機制</text>

    <circle cx="406" cy="88" r="8" class="svg-accent-fill"/>
    <text x="406" y="64" text-anchor="middle" class="svg-accent-text svg-bold" font-size="12">2009</text>
    <text x="406" y="114" text-anchor="middle" class="svg-text svg-bold" font-size="11">COP15 哥本哈根</text>
    <text x="406" y="131" text-anchor="middle" class="svg-muted" font-size="10">每年千億美元</text>
    <text x="406" y="146" text-anchor="middle" class="svg-muted" font-size="10">氣候資金承諾</text>

    <circle cx="518" cy="88" r="9" class="svg-warn-fill"/>
    <text x="518" y="64" text-anchor="middle" class="svg-warn-text svg-bold" font-size="12">2015 / 2016</text>
    <text x="518" y="114" text-anchor="middle" class="svg-text svg-bold" font-size="11">巴黎協定 COP21</text>
    <text x="518" y="131" text-anchor="middle" class="svg-muted" font-size="10">2°C / 1.5°C 目標</text>
    <text x="518" y="146" text-anchor="middle" class="svg-muted" font-size="10">每 5 年更新 NDC</text>

    <circle cx="630" cy="88" r="8" class="svg-accent-fill"/>
    <text x="630" y="64" text-anchor="middle" class="svg-accent-text svg-bold" font-size="12">2021–2023</text>
    <text x="630" y="114" text-anchor="middle" class="svg-text svg-bold" font-size="11">COP26 / 27 / 28</text>
    <text x="630" y="131" text-anchor="middle" class="svg-muted" font-size="10">26 煤炭・27 損損基金</text>
    <text x="630" y="146" text-anchor="middle" class="svg-muted" font-size="10">28 再生 3 倍・能效 2 倍</text>

    <circle cx="742" cy="88" r="9" class="svg-warn-fill"/>
    <text x="742" y="64" text-anchor="middle" class="svg-warn-text svg-bold" font-size="12">2024</text>
    <text x="742" y="114" text-anchor="middle" class="svg-text svg-bold" font-size="11">COP29 巴庫</text>
    <text x="742" y="131" text-anchor="middle" class="svg-muted" font-size="10">第 6.4 條 PACM</text>
    <text x="742" y="146" text-anchor="middle" class="svg-muted" font-size="10">3,000 億美元/年目標</text>
  </g>
  <rect x="40" y="172" width="740" height="34" rx="4" class="svg-box-soft"/>
  <text x="410" y="193" text-anchor="middle" class="svg-text" font-size="11">口訣：公約立原則 → 京都硬配額 → 巴黎交 NDC → COP29 第 6.4 條</text>
</svg>"""

DIAGRAM_TAIWAN = """<svg class="diagram-svg" viewBox="0 0 820 230" role="img" aria-label="臺灣碳費徵收與自主減量優惠費率邏輯圖">
  <rect x="20" y="36" width="168" height="72" rx="4" class="svg-box-strong"/>
  <text x="104" y="64" text-anchor="middle" class="svg-text svg-bold" font-size="13">對象門檻判定</text>
  <text x="104" y="84" text-anchor="middle" class="svg-muted" font-size="11">年排 ≥ 2.5 萬 tCO₂e</text>
  <text x="104" y="100" text-anchor="middle" class="svg-muted" font-size="10">電力/燃氣/製造業</text>

  <line x1="188" y1="72" x2="226" y2="72" class="svg-line-accent" stroke-width="2"/>

  <rect x="226" y="36" width="168" height="72" rx="4" class="svg-box"/>
  <text x="310" y="60" text-anchor="middle" class="svg-accent-text svg-bold" font-size="12">收費排放量算法</text>
  <text x="310" y="79" text-anchor="middle" class="svg-text" font-size="10">一般：排放 − 2.5 萬噸 K 值</text>
  <text x="310" y="96" text-anchor="middle" class="svg-warn-text" font-size="10">高碳洩漏：排放 × 0.2（無 K）</text>

  <line x1="394" y1="72" x2="432" y2="72" class="svg-line-accent" stroke-width="2"/>

  <rect x="432" y="18" width="174" height="50" rx="4" class="svg-box-soft"/>
  <text x="519" y="40" text-anchor="middle" class="svg-text svg-bold" font-size="12">未提自主減量計畫</text>
  <text x="519" y="58" text-anchor="middle" class="svg-warn-text svg-bold" font-size="12">一般費率 300 元/噸</text>

  <rect x="432" y="78" width="174" height="56" rx="4" class="svg-box-accent"/>
  <text x="519" y="101" text-anchor="middle" class="svg-text-inv svg-bold" font-size="12">提出自主減量計畫</text>
  <text x="519" y="120" text-anchor="middle" class="svg-text-inv" font-size="11">優惠費率 100 / 50 元/噸</text>

  <line x1="606" y1="106" x2="640" y2="106" class="svg-line-accent" stroke-width="2"/>

  <rect x="640" y="36" width="160" height="98" rx="4" class="svg-box"/>
  <text x="720" y="58" text-anchor="middle" class="svg-accent-text svg-bold" font-size="12">減量額度扣抵</text>
  <text x="720" y="77" text-anchor="middle" class="svg-text" font-size="10">國內上限 10%（自願 1.2×）</text>
  <text x="720" y="94" text-anchor="middle" class="svg-muted" font-size="10">先期 0.3×（高洩漏 0.1×）</text>
  <text x="720" y="111" text-anchor="middle" class="svg-muted" font-size="10">國外上限 5%（限一般事業）</text>

  <rect x="20" y="158" width="780" height="54" rx="4" class="svg-box-soft"/>
  <text x="410" y="180" text-anchor="middle" class="svg-text svg-bold" font-size="12">臺灣 NDC 3.0（2025 年 11 月公布，基準年 2005）</text>
  <text x="410" y="200" text-anchor="middle" class="svg-accent-text" font-size="12">2030：28% ± 2%　｜　2032：32% ± 2%　｜　2035：38% ± 2%　｜　2050：淨零入法</text>
</svg>"""

DIAGRAM_ESG = """<svg class="diagram-svg" viewBox="0 0 820 260" role="img" aria-label="GRI SASB TCFD IFRS 雙重重大性定位矩陣">
  <!-- Axes -->
  <line x1="80" y1="220" x2="770" y2="220" class="svg-line" stroke-width="1.5"/>
  <line x1="80" y1="220" x2="80" y2="26" class="svg-line" stroke-width="1.5"/>
  <text x="425" y="246" text-anchor="middle" class="svg-muted" font-size="12">資訊核心受眾：利害關係人（社會/環境衝擊） ←――――――――→ 投資人與債權人（企業財務價值）</text>
  <text x="34" y="124" text-anchor="middle" class="svg-muted" font-size="12" transform="rotate(-90 34 124)">法規強制與一致性程度</text>

  <!-- GRI -->
  <rect x="112" y="54" width="186" height="92" rx="4" class="svg-box"/>
  <text x="205" y="84" text-anchor="middle" class="svg-accent-text svg-bold" font-size="16">GRI</text>
  <text x="205" y="106" text-anchor="middle" class="svg-text svg-bold" font-size="12">衝擊重大性</text>
  <text x="205" y="126" text-anchor="middle" class="svg-muted" font-size="11">企業對環境/社會的影響</text>

  <!-- SASB -->
  <rect x="330" y="114" width="186" height="84" rx="4" class="svg-box"/>
  <text x="423" y="142" text-anchor="middle" class="svg-accent-text svg-bold" font-size="16">SASB</text>
  <text x="423" y="164" text-anchor="middle" class="svg-text svg-bold" font-size="12">財務重大性（77 產業）</text>
  <text x="423" y="182" text-anchor="middle" class="svg-muted" font-size="11">特定產業量化永續指標</text>

  <!-- TCFD -->
  <rect x="548" y="114" width="204" height="84" rx="4" class="svg-box-soft"/>
  <text x="650" y="142" text-anchor="middle" class="svg-text svg-bold" font-size="16">TCFD 四大構面</text>
  <text x="650" y="164" text-anchor="middle" class="svg-muted" font-size="11">治理・策略・風險管理・指標目標</text>
  <text x="650" y="182" text-anchor="middle" class="svg-warn-text" font-size="10">已納入 IFRS S2 核心架構</text>

  <!-- IFRS S1/S2 -->
  <rect x="330" y="34" width="422" height="62" rx="4" class="svg-box-accent"/>
  <text x="541" y="61" text-anchor="middle" class="svg-text-inv svg-bold" font-size="15">IFRS S1（一般永續）/ IFRS S2（氣候相關揭露）</text>
  <text x="541" y="81" text-anchor="middle" class="svg-text-inv" font-size="11">ISSB 制定全球基準・吸收 TCFD 四大構面並參考 SASB 產業指引</text>

  <line x1="423" y1="114" x2="423" y2="96" class="svg-line-accent" stroke-width="2" stroke-dasharray="3 2"/>
  <line x1="650" y1="114" x2="650" y2="96" class="svg-line-accent" stroke-width="2" stroke-dasharray="3 2"/>
</svg>"""

DIAGRAM_CBAM = """<svg class="diagram-svg" viewBox="0 0 820 225" role="img" aria-label="歐盟 CBAM 六大管制產品與憑證抵減流程">
  <rect x="20" y="22" width="230" height="114" rx="4" class="svg-box"/>
  <text x="135" y="47" text-anchor="middle" class="svg-accent-text svg-bold" font-size="13">管制 6 大高碳產品</text>
  <text x="135" y="70" text-anchor="middle" class="svg-text" font-size="12">鋼鐵・鋁・水泥</text>
  <text x="135" y="92" text-anchor="middle" class="svg-text" font-size="12">肥料・電力・氫</text>
  <text x="135" y="118" text-anchor="middle" class="svg-warn-text svg-bold" font-size="11">陷阱：塑膠／玻璃目前不在範圍</text>

  <line x1="250" y1="79" x2="294" y2="79" class="svg-line-accent" stroke-width="2"/>

  <rect x="294" y="22" width="234" height="114" rx="4" class="svg-box-strong"/>
  <text x="411" y="47" text-anchor="middle" class="svg-text svg-bold" font-size="13">計算產品隱含碳排</text>
  <text x="411" y="71" text-anchor="middle" class="svg-text" font-size="11">直接排放（全納入）</text>
  <text x="411" y="91" text-anchor="middle" class="svg-text" font-size="11">間接排放（視產品類別）</text>
  <text x="411" y="116" text-anchor="middle" class="svg-muted" font-size="10">缺實際數據時採歐盟預設值</text>

  <line x1="528" y1="79" x2="572" y2="79" class="svg-line-accent" stroke-width="2"/>

  <rect x="572" y="22" width="228" height="114" rx="4" class="svg-box-accent"/>
  <text x="686" y="47" text-anchor="middle" class="svg-text-inv svg-bold" font-size="13">購買 CBAM 憑證</text>
  <text x="686" y="71" text-anchor="middle" class="svg-text-inv" font-size="12">1 張憑證 = 1 公噸 CO₂e</text>
  <text x="686" y="93" text-anchor="middle" class="svg-text-inv" font-size="11">價格掛鉤 EU ETS 週均價</text>
  <text x="686" y="116" text-anchor="middle" class="svg-text-inv" font-size="10">2026-01-01 正式收費實施</text>

  <rect x="20" y="156" width="780" height="48" rx="4" class="svg-box-soft"/>
  <text x="410" y="177" text-anchor="middle" class="svg-text svg-bold" font-size="12">憑證抵減黃金原則：只承認出口國實際支付的「外顯碳價」（如碳稅、碳費、ETS）</text>
  <text x="410" y="194" text-anchor="middle" class="svg-warn-text" font-size="11">自願性碳權（VCS / GS）與 ISO 14068 碳中和宣告，皆「不可」用來抵減歐盟 CBAM 憑證！</text>
</svg>"""

DIAGRAM_PYRAMID = """<svg class="diagram-svg" viewBox="0 0 820 220" role="img" aria-label="ISO 14068 碳中和減緩層級金字塔">
  <!-- Tier 1: Base (Most preferred) -->
  <polygon points="110,192 510,192 465,134 155,134" class="svg-box-accent"/>
  <text x="310" y="160" text-anchor="middle" class="svg-text-inv svg-bold" font-size="14">1. 自身減量（最優先）</text>
  <text x="310" y="179" text-anchor="middle" class="svg-text-inv" font-size="11">節能設備・製程改善・再生能源</text>

  <!-- Tier 2: Middle -->
  <polygon points="160,126 460,126 410,74 210,74" class="svg-box-strong"/>
  <text x="310" y="100" text-anchor="middle" class="svg-text svg-bold" font-size="13">2. 溫室氣體移除</text>
  <text x="310" y="117" text-anchor="middle" class="svg-muted" font-size="10">造林碳匯・CCUS・負碳技術</text>

  <!-- Tier 3: Top (Last resort) -->
  <polygon points="216,66 404,66 310,16" class="svg-box"/>
  <text x="310" y="48" text-anchor="middle" class="svg-warn-text svg-bold" font-size="12">3. 抵換剩餘</text>
  <text x="310" y="61" text-anchor="middle" class="svg-muted" font-size="9">高品質碳權</text>

  <!-- Right side key facts -->
  <rect x="540" y="28" width="260" height="164" rx="4" class="svg-box-soft"/>
  <text x="560" y="54" class="svg-accent-text svg-bold" font-size="13">ISO 14068 四大必考重點</text>
  <text x="560" y="79" class="svg-text" font-size="11">• 適用：組織、商品、服務、活動</text>
  <text x="560" y="99" class="svg-warn-text svg-bold" font-size="11">• 不適用：國家、地區、城市</text>
  <text x="560" y="119" class="svg-text" font-size="11">• 嚴禁只靠買碳權宣告碳中和</text>
  <text x="560" y="139" class="svg-text" font-size="11">• 碳權年份建議 5 年內（避免 2020 前）</text>
  <text x="560" y="159" class="svg-text" font-size="11">• 嚴禁兩方重複計算/重複宣稱</text>
  <text x="560" y="179" class="svg-muted" font-size="10">（取代 PAS 2060；2026-09 改號 ISO 14068:2026）</text>
</svg>"""

DIAGRAM_14064 = """<svg class="diagram-svg" viewBox="0 0 820 265" role="img" aria-label="ISO 14064-1 盤查邊界與六大類別流程圖">
  <!-- 6-step bar (matches official 115-2 #144865-7: 246315) -->
  <text x="20" y="24" class="svg-accent-text svg-bold" font-size="13">盤查標準六步驟（115-2 官方考題 246315）：</text>
  <g font-size="11">
    <rect x="20" y="36" width="118" height="36" rx="4" class="svg-box-accent"/><text x="79" y="58" text-anchor="middle" class="svg-text-inv svg-bold">1. 邊界設定</text>
    <rect x="150" y="36" width="118" height="36" rx="4" class="svg-box"/><text x="209" y="58" text-anchor="middle" class="svg-text svg-bold">2. 排放源鑑別</text>
    <rect x="280" y="36" width="118" height="36" rx="4" class="svg-box"/><text x="339" y="58" text-anchor="middle" class="svg-text svg-bold">3. 排放量計算</text>
    <rect x="410" y="36" width="118" height="36" rx="4" class="svg-box"/><text x="469" y="58" text-anchor="middle" class="svg-text svg-bold">4. 數據品質管理</text>
    <rect x="540" y="36" width="118" height="36" rx="4" class="svg-box"/><text x="599" y="58" text-anchor="middle" class="svg-text svg-bold">5. 盤查資料保存</text>
    <rect x="670" y="36" width="130" height="36" rx="4" class="svg-box"/><text x="735" y="58" text-anchor="middle" class="svg-text svg-bold">6. 清冊與報告書</text>
  </g>
  <text x="410" y="92" text-anchor="middle" class="svg-muted" font-size="11">口訣：邊 → 源 → 算 → 質 → 存 → 報（先保存佐證資料，最後編製清冊與盤查報告書！）</text>

  <!-- Organizational Boundary -->
  <rect x="20" y="112" width="380" height="134" rx="4" class="svg-box-soft"/>
  <text x="40" y="138" class="svg-accent-text svg-bold" font-size="13">組織邊界三大設定方法</text>
  <text x="40" y="162" class="svg-text svg-bold" font-size="11">• 營運控制權法（最常用）</text>
  <text x="52" y="179" class="svg-muted" font-size="10">能主導營運政策即計 100%（不看持股比例）</text>
  <text x="40" y="201" class="svg-text svg-bold" font-size="11">• 財務控制權法（金管會財報邏輯）</text>
  <text x="52" y="218" class="svg-muted" font-size="10">具財務主導權納入合併報表子公司即計 100%</text>
  <text x="40" y="236" class="svg-text svg-bold" font-size="11">• 股權比例法：按持股百分比認列（合資常用）</text>

  <!-- Environment Ministry vs FSC -->
  <rect x="420" y="112" width="380" height="134" rx="4" class="svg-box"/>
  <text x="440" y="138" class="svg-accent-text svg-bold" font-size="13">臺灣雙軌邊界比較（必考差異！）</text>
  <text x="440" y="164" class="svg-text svg-bold" font-size="12">環境部（列管事業／碳費）</text>
  <text x="440" y="182" class="svg-muted" font-size="11">依「工廠登記證 / 管制編號」單一場址劃分</text>
  <line x1="440" y1="196" x2="780" y2="196" class="svg-line" stroke-width="1"/>
  <text x="440" y="216" class="svg-text svg-bold" font-size="12">金管會（上市櫃永續揭露）</text>
  <text x="440" y="234" class="svg-muted" font-size="11">依「合併財務報表」邊界（含國內外子公司）</text>
</svg>"""

DIAGRAM_LCA = """<svg class="diagram-svg" viewBox="0 0 820 230" role="img" aria-label="產品碳足跡五階段生命週期與 B2B B2C 系統邊界圖">
  <!-- 5 stages -->
  <g font-size="12">
    <rect x="20" y="34" width="136" height="58" rx="4" class="svg-box-accent"/><text x="88" y="60" text-anchor="middle" class="svg-text-inv svg-bold">1. 原料取得</text><text x="88" y="78" text-anchor="middle" class="svg-text-inv" font-size="10">開採 / 農業 / 上游</text>
    <rect x="180" y="34" width="136" height="58" rx="4" class="svg-box-accent"/><text x="248" y="60" text-anchor="middle" class="svg-text-inv svg-bold">2. 製造生產</text><text x="248" y="78" text-anchor="middle" class="svg-text-inv" font-size="10">加工 / 廠內能耗</text>
    <rect x="340" y="34" width="136" height="58" rx="4" class="svg-box"/><text x="408" y="60" text-anchor="middle" class="svg-text svg-bold">3. 配送銷售</text><text x="408" y="78" text-anchor="middle" class="svg-muted" font-size="10">物流 / 倉儲 / 通路</text>
    <rect x="500" y="34" width="136" height="58" rx="4" class="svg-box"/><text x="568" y="60" text-anchor="middle" class="svg-text svg-bold">4. 使用階段</text><text x="568" y="78" text-anchor="middle" class="svg-muted" font-size="10">耗電 / 保養 / 維修</text>
    <rect x="660" y="34" width="140" height="58" rx="4" class="svg-box"/><text x="730" y="60" text-anchor="middle" class="svg-text svg-bold">5. 廢棄處理</text><text x="730" y="78" text-anchor="middle" class="svg-muted" font-size="10">回收 / 焚化 / 掩埋</text>
  </g>
  <!-- B2B bracket -->
  <path d="M 20 108 L 20 120 L 316 120 L 316 108" fill="none" class="svg-line-accent" stroke-width="2"/>
  <text x="168" y="138" text-anchor="middle" class="svg-accent-text svg-bold" font-size="12">B2B 搖籃到大門（Cradle-to-Gate）：前 2 階段</text>

  <!-- B2C bracket -->
  <path d="M 20 152 L 20 164 L 800 164 L 800 152" fill="none" class="svg-line" stroke-width="2"/>
  <text x="410" y="182" text-anchor="middle" class="svg-text svg-bold" font-size="12">B2C 搖籃到墳墓（Cradle-to-Grave）：完整 5 階段（台灣碳標籤適用）</text>

  <!-- Threshold pills -->
  <rect x="20" y="196" width="780" height="28" rx="4" class="svg-box-soft"/>
  <text x="410" y="214" text-anchor="middle" class="svg-muted" font-size="11">LCA：目標範疇 → LCI 盤查 → LCIA 衝擊 → 闡釋　｜　切斷 &lt; 1%　｜　一級數據 ≥ 10%</text>
</svg>"""

CHAPTERS = [
    {
        "id": "ch0-roadmap",
        "order": 0,
        "code": "Ch.0",
        "subject": "總覽",
        "title": "零基礎起跑地圖與應試策略",
        "summary": "第一次接觸淨零碳規劃管理師？這一章用 3 分鐘建立整張考試藍圖，搞懂兩科分工、官方及格線與最高效率的讀書順序。",
        "readMinutes": 3,
        "topicCodes": [],
        "diagramTitle": "iPAS 初級淨零碳規劃管理師・完整知識架構心智圖",
        "diagramSvg": DIAGRAM_ROADMAP,
        "sections": [
            {
                "id": "ch0-exam",
                "heading": "考試怎麼考？先弄懂規則才不會白忙",
                "body": "iPAS 初級淨零碳規劃管理師採電腦化單選測驗，兩科內容其實是互補的「規則篇＋工具篇」。科目一考國際氣候政策與永續金融規則，科目二考企業與產品到底怎麼算出碳排放量。",
                "table": {
                    "headers": ["項目", "科目一：基礎概論", "科目二：盤查規範與程序概要"],
                    "rows": [
                        ["題型與題數", "50 題單選（75 分鐘）", "50 題單選（75 分鐘）"],
                        ["核心視角", "為什麼要減碳（政策/倡議/碳價）", "碳排怎麼算（ISO 14064-1 / 14067）"],
                        ["同梯雙科及格", "兩科平均 ≥ 70 分，且單科皆 ≥ 60 分", "單科 ≥ 70 分可保留成績 3 個年度"],
                        ["116 年度最近梯次", "116-1 初級：2027-05-22（六）", "報名：116/02/15 – 116/04/13 12:00"],
                    ],
                },
            },
            {
                "id": "ch0-order",
                "heading": "最適合商管/零基礎背景的通關順序",
                "body": "你不用先背法條。按照這份講義的邏輯脈絡：先透過 Ch.1–Ch.5 掌握 ESG、CBAM、碳費與碳中和這些「商管與新聞常見的大故事」，再進入 Ch.6–Ch.7 專攻你比較不熟的「ISO 14064-1 盤查與 ISO 14067 碳足跡計算細節」，最後用 Ch.8 速記高頻數字與計算公式。",
                "bullets": [
                    "每讀完一章，直接按頁面底部的「立刻刷本章真題」，把剛建立的觀念馬上變成肌肉記憶。",
                    "這本講義刻意與網站上的「官方勘誤資料庫」同步，所有過時考點（如 PAS 2060、舊版 NDC 24%）都會直接標紅提醒。",
                    "建議考前至少把 115 年初級第 1～3 次官方公告真題（300 題）刷到純答對率 85% 以上，再去打全真模擬考。",
                ],
                "callout": {
                    "type": "tip",
                    "title": "戰略小抄：70 / 60 的省力法則",
                    "body": "因為初級同時報考兩科時只需「總平均 ≥ 70 且單科 ≥ 60」，建議用較好拿分的科目一衝到 82 分以上，科目二穩住 70 分以上，就算碰到偏門的計算題也毫無壓力。",
                },
            },
        ],
        "takeaways": [
            "兩科＝科目一「政策與揭露規則」＋科目二「盤查與碳足跡工具」。",
            "同梯雙科平均 ≥ 70 且單科 ≥ 60 即永久拿證，初級證書永久有效。",
            "先讀懂邏輯脈絡再刷真題，比直接硬背 800 題省一半時間。",
        ],
    },
    {
        "id": "ch1-climate-cop",
        "order": 1,
        "code": "Ch.1",
        "subject": "科目一",
        "title": "氣候危機根源與國際公約演進",
        "summary": "為什麼全世界突然都在談淨零？從七大溫室氣體與暖化潛勢 GWP 出發，一條時間軸看懂 UNFCCC、京都議定書、巴黎協定到 COP29。",
        "readMinutes": 5,
        "topicCodes": ["L11101", "L11103"],
        "diagramTitle": "聯合國氣候公約與 COP 關鍵會議演進時間軸",
        "diagramSvg": DIAGRAM_COP,
        "sections": [
            {
                "id": "ch1-ghg",
                "heading": "先認識主角：七大溫室氣體與 GWP（全球暖化潛勢）",
                "body": "不同氣體困住熱量的能力差很多，為了方便加總，科學界以「二氧化碳（CO₂）= 1」作為基準尺，算出每種氣體的暖化倍數，稱為 GWP（Global Warming Potential，全球暖化潛勢），統一換算成「二氧化碳當量（CO₂e）」。",
                "table": {
                    "headers": ["溫室氣體", "常見來源", "記憶重點（必考）"],
                    "rows": [
                        ["CO₂ 二氧化碳", "燃燒化石燃料、製程", "GWP = 1，總排放占比最高"],
                        ["CH₄ 甲烷", "畜牧、垃圾掩埋、稻田、廢水", "GWP 約 27–30（AR6），全球甲烷承諾 2030 減 30%"],
                        ["N₂O 氧化亞氮", "化肥使用、尼龍製程", "GWP 約 273（AR6），壽命長"],
                        ["HFCs / PFCs / SF₆ / NF₃", "冷媒、半導體製程、絕緣氣體", "四大含氟氣體，GWP 可高達數千至 2 萬以上"],
                    ],
                },
                "callout": {
                    "type": "warn",
                    "title": "名詞分辨：淨零排放 vs 碳中和 vs 氣候中性",
                    "body": "「碳中和（Carbon Neutrality）」可以只針對二氧化碳或特定標的並透過抵換達成；「淨零排放（Net Zero）」則要求涵蓋所有溫室氣體、以大幅自身減量為前提，僅將極少量無法消除的殘餘排放以永久移除抵銷。",
                },
            },
            {
                "id": "ch1-cop",
                "heading": "三大公約與 COP 考點對照",
                "body": "國際氣候治理從早期「由上而下分配減量額度（京都議定書）」，演變成今天「各國自己交作業並定期加碼（巴黎協定）」，核心關鍵都是每一年的 COP（締約方大會）。",
                "table": {
                    "headers": ["里程碑", "年份", "最重要的一句話考點"],
                    "rows": [
                        ["UNFCCC", "1992", "確立「共同但有區別的責任（CBDR）」；最終目標是穩定大氣溫室氣體濃度"],
                        ["COP1（柏林）", "1995", "第一屆締約方大會召開（注意：1992 是公約通過，1995 才是 COP1！）"],
                        ["京都議定書（COP3）", "1997 / 2005", "附件一已開發國家平均減量 5.2%（第一承諾期 2008–2012）；三彈性機制 CDM / JI / IET"],
                        ["COP15（哥本哈根）", "2009", "富裕國家承諾 2020 年起每年提供 1,000 億美元氣候資金（常被與 COP27 混淆！）"],
                        ["巴黎協定（COP21）", "2015 / 2016", "具法律拘束力；升溫控制遠低於 2°C、努力限制 1.5°C；各國每 5 年更新一次 NDC"],
                        ["COP26（格拉斯哥）", "2021", "首度將「逐步減少燃煤（Phase down）」寫入決議；敲定第 6 條框架"],
                        ["COP27（埃及）", "2022", "首度同意設立「損失與損害基金（Loss and Damage Fund）」"],
                        ["COP28（杜拜）", "2023", "首次全球盤點（GST）；2030 再生能源 3 倍（約 11,000 GW）、能效提升 2 倍；轉型脫離化石燃料"],
                        ["COP29（巴庫）", "2024", "拍板第 6.4 條「巴黎協定額度機制（PACM）」；氣候融資新目標 2035 年達每年 3,000 億美元"],
                    ],
                },
                "callout": {
                    "type": "danger",
                    "title": "高頻陷阱：巴黎協定第 6 條三種合作途徑（6.2 / 6.4 / 6.8）",
                    "body": "第 6.2 條為「合作方法（ITMO）」，僅限締約方雙邊合作；第 6.4 條（PACM）開放國家、企業與個人參與減量專案取得碳權（仍須東道國授權）；第 6.8 條為「非市場方法（NMA）」（不涉及碳權交易之政策/技術合作）。注意：NDC 是各國減量承諾，不屬於第六條三種合作途徑！",
                },
            },
        ],
        "takeaways": [
            "GWP 統一把七大溫室氣體換算成 CO₂e；京都議定書 1997 通過、2005 生效。",
            "巴黎協定兩大數字：2°C / 1.5°C、每 5 年提交更新 NDC。",
            "分清：千億美元＝COP15；損失與損害基金＝COP27；三倍再生＝COP28；第 6.4 條 PACM＝COP29。",
        ],
    },
    {
        "id": "ch2-taiwan-netzero",
        "order": 2,
        "code": "Ch.2",
        "subject": "科目一",
        "title": "淨零轉型與臺灣氣候治理法規",
        "summary": "從國際走回臺灣！一次記熟臺灣 2050 淨零藍圖（四大策略＋十二項戰略）、最新 NDC 3.0 數字，以及《氣候變遷因應法》碳費怎麼收。",
        "readMinutes": 5,
        "topicCodes": ["L11102"],
        "diagramTitle": "臺灣碳費徵收、自主減量優惠費率與 NDC 3.0 邏輯圖",
        "diagramSvg": DIAGRAM_TAIWAN,
        "sections": [
            {
                "id": "ch2-roadmap",
                "heading": "臺灣 2050 淨零排放路徑：四大策略＋兩大基礎",
                "body": "國發會於 2022 年公布臺灣 2050 淨零藍圖，把整個國家轉型拆解成「能源、產業、生活、社會」四大轉型策略，搭配「科技研發、氣候法制」兩大治理基礎，並進一步展開 12 項關鍵戰略（如風電光電、氫能、儲能、運具電動化、資源循環零廢棄、碳捕捉利用及封存 CCUS、自然碳匯、淨零綠生活等）。",
                "bullets": [
                    "四大轉型策略：能源轉型、產業轉型、生活轉型、社會轉型（不包含「核能全面擴建」或「碳匯完全替代減碳」）。",
                    "雙軸轉型概念：數位轉型（AI、物聯網、智慧電表）賦能綠色轉型（自動化盤查、能效優化）。",
                    "氫能定位：2050 年長期關鍵零碳能源之一（應用於發電、工業製程與重型運輸），並非短期取代所有電力。",
                ],
                "callout": {
                    "type": "warn",
                    "title": "重要勘誤：NDC 舊版 24%±1% 已升級為 NDC 3.0！",
                    "body": "2022 年舊版 2030 減量目標是 24%±1%，但舊網題庫仍會出現。我國已於 2025 年 11 月公布 NDC 3.0：較 2005 基準年，2030 年減 28%±2%、2032 年減 32%±2%、2035 年減 38%±2%。",
                },
            },
            {
                "id": "ch2-law",
                "heading": "《氣候變遷因應法》與碳費三子法重點",
                "body": "臺灣在 2023 年 2 月將原《溫室氣體減量及管理法》（溫管法）修法更名為《氣候變遷因應法》，正式將「2050 年淨零排放」入法，並於同年 8 月由原環保署升格為「環境部」。碳費制度由三大核心子法支撐：《碳費收費辦法》、《自主減量計畫管理辦法》與《碳費徵收對象溫室氣體減量指定目標》。",
                "table": {
                    "headers": ["規則項目", "核心數字與規定", "考試愛考的比較"],
                    "rows": [
                        ["徵收門檻", "年排放量 ≥ 2.5 萬公噸 CO₂e", "電力業、燃氣供應業及製造業之直接＋用電間接排放"],
                        ["收費排放量算法", "一般事業：排放量 − 2.5 萬噸 K 值", "高碳洩漏風險事業「不適用」2.5 萬噸免稅額，直接以「排放量 × 0.2」計費（需提自主減量計畫）"],
                        ["一般費率", "每公噸 300 元", "未提出自主減量計畫者適用"],
                        ["優惠費率 A / B", "每公噸 50 元 / 100 元", "提出自主減量計畫並達指定減量目標（SBTi 較嚴格適用 50 元）"],
                        ["國內額度扣抵比率", "自願減量/抵換專案 1.2 倍", "先期減量額度限前三年：非高碳洩漏 0.3 倍、高碳洩漏 0.1 倍；合計扣除上限為收費排放量 10%"],
                        ["國外額度扣抵上限", "上限 5% 收費排放量", "須經中央主管機關認可，且「僅限非高碳洩漏風險事業」使用"],
                    ],
                },
            },
        ],
        "takeaways": [
            "臺灣 2050 四大轉型：能源、產業、生活、社會；兩大基礎：科技研發、氣候法制。",
            "記住最新 NDC 3.0：2030 減 28%±2%、2035 減 38%±2%（基準年 2005）。",
            "碳費關鍵數：2.5 萬噸門檻、300 / 100 / 50 元費率、國內減量額度最高抵 10%。",
        ],
    },
    {
        "id": "ch3-esg-initiatives",
        "order": 3,
        "code": "Ch.3",
        "subject": "科目一",
        "title": "國際永續揭露與倡議生態系",
        "summary": "GRI、SASB、TCFD、IFRS S1/S2、CDP、SBTi、RE100 總是一團亂？用這張「誰看這份報告」的矩陣圖一次全部理清。",
        "readMinutes": 6,
        "topicCodes": ["L11201"],
        "diagramTitle": "國際永續揭露四大準則定位矩陣（雙重重大性）",
        "diagramSvg": DIAGRAM_ESG,
        "sections": [
            {
                "id": "ch3-reporting",
                "heading": "一張表分辨四大永續揭露準則",
                "body": "初學者最容易混淆 GRI、SASB、TCFD 與 IFRS S1/S2，其實只要問一個問題：「這份報告主要是寫給誰看的？」就能瞬間分辨。",
                "table": {
                    "headers": ["準則", "核心對象", "重大性角度", "最常見考點"],
                    "rows": [
                        ["GRI", "多元利害關係人（員工、社區、NGO）", "衝擊重大性（由內而外）", "不能取代 SASB / TCFD，兩者屬互補"],
                        ["SASB", "投資人、金融機構", "財務重大性（由外而內）", "涵蓋 77 個特定產業量化指標"],
                        ["TCFD", "投資人與董事會", "氣候風險與機會", "四大構面：治理、策略、風險管理、指標與目標；已被 IFRS S2 吸收"],
                        ["IFRS S1 / S2", "全球資本市場投資人", "財務重大性（全球統一基準）", "S1＝一般永續，S2＝氣候揭露（必揭露範疇一二三排放）"],
                    ],
                },
            },
            {
                "id": "ch3-initiatives",
                "heading": "企業最常被客戶要求的五大國際倡議",
                "body": "除了寫報告書，蘋果、微軟等國際品牌商還會透過下列五大倡議逼供應鏈實質減碳：",
                "bullets": [
                    "CDP（原碳揭露計畫 Carbon Disclosure Project，2000 成立）：透過獨立問卷與 A–D 評分，協助投資人評估企業與城市之氣候、水資源、森林風險。",
                    "SBTi（科學基礎減量目標倡議）：由 CDP、UNGC、WRI、WWF 共同發起，對標巴黎協定 1.5°C 路徑（範疇一＋二約每年線性減 4.2%）；當範疇三 ≥ 總排放 40% 時，須設定範疇三目標（近期涵蓋 67%、長期淨零涵蓋 90%）。",
                    "RE100（100% 再生能源倡議）：加入門檻通常為集團年用電量 ≥ 100 GWh，須每年報告進度，核能不算再生能源。注意：2025 年版準則將新會員目標年提前至最遲 2040 年（亞/非/南美例外 2041–2050）。",
                    "T-REC（臺灣再生能源憑證）：每 1,000 度（1 MWh）再生電力核發 1 張憑證，主要用於證明使用綠電、降低範疇二（市場基礎法）排放，不能抵消範疇一直接排放。",
                    "EV100 / EP100：EV100 聚焦 2030 電動車轉型，EP100 聚焦提升能源生產力（能效加倍）。",
                ],
                "callout": {
                    "type": "danger",
                    "title": "版本地雷：SBTi SME 定義與 115-1 疑義題",
                    "body": "舊版 SBTi 定義中小企業為「員工 < 500 人」；2024 年起已收緊為 < 250 人等多項條件。另外 115-1 初級科目一第 25 題屬官方疑義題（考場官答公告 A，但指引實際寫明 SME 可跳過承諾步驟、免設量化範疇三目標），務必看網站警示。",
                },
            },
        ],
        "takeaways": [
            "GRI 看衝擊（利害關係人）；SASB/IFRS 看財務（投資人）；TCFD 四構面已被 IFRS S2 吸收。",
            "SBTi 四大發起組織：CDP、UNGC、WRI、WWF；範疇三 ≥ 40% 須設目標（近期 67% / 長期 90%）。",
            "RE100 門檻 100 GWh、排除核能、新準則目標年 2040；1 張 T-REC＝1 MWh（1,000 度綠電）。",
        ],
    },
    {
        "id": "ch4-cbam-pricing",
        "order": 4,
        "code": "Ch.4",
        "subject": "科目一",
        "title": "碳定價機制與歐盟 CBAM 全拆解",
        "summary": "用經濟學的「價格工具 vs 數量工具」秒懂碳稅、碳費與排放交易 ETS，並完全掌握出口導向企業最頭痛的歐盟碳關稅 CBAM。",
        "readMinutes": 4,
        "topicCodes": ["L11202"],
        "diagramTitle": "歐盟 CBAM 六大管制產品與憑證抵減邏輯圖",
        "diagramSvg": DIAGRAM_CBAM,
        "sections": [
            {
                "id": "ch4-pricing",
                "heading": "碳稅（碳費）vs 排放交易制度（ETS）",
                "body": "碳定價的本質就是把污染的外部成本「內部化」。它分成兩條路線：直接規定每噸收多少錢（價格工具），或先限制總量讓市場競標價格（數量工具）。",
                "table": {
                    "headers": ["比較維度", "碳稅 / 碳費（價格工具）", "總量管制排放交易 ETS（數量工具）"],
                    "rows": [
                        ["政府先決定什麼？", "固定「碳價」（如每噸 300 元）", "固定「總排放上限（Cap）」"],
                        ["不確定的是什麼？", "最終減量成果（看企業反應）", "市場交易價格（由供需決定）"],
                        ["徵收機關與資金用途", "碳稅多由財稅機關徵收、入國庫一般收入；我國碳費由環境部徵收、專款專用於溫室氣體管理基金", "由主管機關核發／拍賣總量配額，拍賣收益依各國制度專款運用"],
                        ["代表案例", "臺灣碳費、北歐與新加坡碳稅", "歐盟 EU ETS、韓國與中國碳市場"],
                        ["碳權本質", "無配額交易，依排放量直接繳費", "低排企業可賣剩餘配額給高排企業"],
                    ],
                },
            },
            {
                "id": "ch4-cbam",
                "heading": "歐盟 CBAM（碳邊境調整機制）五大高頻考點",
                "body": "歐盟為了防止境內高標準導致工廠外移到管制寬鬆國家（稱為「碳洩漏 Carbon Leakage」），要求進口歐盟的六大高碳產品須補齊與 EU ETS 相當的碳成本。",
                "bullets": [
                    "管制六大產品：鋼鐵、鋁、水泥、肥料、電力、氫（常考干擾選項：塑膠、紡織、半導體目前皆不在第一批管制內）。",
                    "時程：2023 年 10 月至 2025 年 12 月為過渡期（僅須申報、免買憑證）；2026 年 1 月 1 日正式進入收費期。",
                    "憑證單位：每 1 張 CBAM 憑證等同 1 公噸 CO₂e 隱含碳排放，價格掛鉤 EU ETS 拍賣週均價。",
                    "可抵減條件：僅限出口商在原產國「實際支付的外顯碳價」（如碳稅、碳費、ETS）；隱性成本（如補貼退出）與自願碳權皆不可抵減。",
                    "缺數據怎麼辦？若進口產品無法取得實際排放量，改採歐盟公告之「預設值（Default Values）」（通常偏高懲罰性估算）。",
                ],
                "callout": {
                    "type": "warn",
                    "title": "臺灣碳交易定位：TCX（臺灣碳權交易所）",
                    "body": "TCX 主要功能為提供企業交易「國內自願減量額度」與「國際高品質碳權」之平台，以及辦理碳諮詢教育；現階段並不等同於強制性總量管制 ETS 市場。",
                },
            },
        ],
        "takeaways": [
            "碳稅＝鎖價格（量不確定）；ETS＝鎖總量（價不確定）。",
            "CBAM 六大產品：鋼鐵、鋁、水泥、肥料、電力、氫；1 張憑證＝1 tCO₂e。",
            "只有原產國實付「外顯碳價」能抵 CBAM，買自願碳權或宣告碳中和都無效。",
        ],
    },
    {
        "id": "ch5-carbon-neutral",
        "order": 5,
        "code": "Ch.5",
        "subject": "科目一",
        "title": "碳中和標準演進（PAS 2060 → ISO 14068）",
        "summary": "別再背已經撤回的舊標準！一次看懂從英國 PAS 2060 升級到國際標準 ISO 14068-1（2026 改號 ISO 14068:2026）的關鍵改變。",
        "readMinutes": 3,
        "topicCodes": ["L11203"],
        "diagramTitle": "ISO 14068 碳中和減緩層級金字塔",
        "diagramSvg": DIAGRAM_PYRAMID,
        "sections": [
            {
                "id": "ch5-hierarchy",
                "heading": "核心精神：沒有減量，就不配談碳中和",
                "body": "過去有些企業排放完全不減，只花小錢買廉價碳權就宣稱「碳中和產品」，遭到嚴厲批評為「漂綠（Greenwashing）」。ISO 14068 明確規定了減緩層級的嚴格順序：",
                "bullets": [
                    "第一步（先界定）：決定碳中和標的物與邊界（商品、服務、活動、組織），之後才進行量化與目標設定。",
                    "第二步（優先減量）：自身製程節能、燃料替代、綠電採購，並可採「絕對值（總量）」或「強度值（單位產出）」追蹤。",
                    "第三步（再移除）：運用自然碳匯或技術移除（如 CCUS）消除難以消除的排放。",
                    "第四步（最後抵換）：僅剩餘排放才得以高品質、已註銷之碳信用額度進行抵換。",
                ],
                "callout": {
                    "type": "danger",
                    "title": "必考標準更新：PAS 2060 已廢止！",
                    "body": "BSI 已於 ISO 14068-1:2023 發布後 24 個月正式撤回 PAS 2060；此外 ISO 14068-1:2023 已於 2026-09-11 改發布為 ISO 14068:2026（僅標題與編號微調，核心內容相同）。本網站題庫預設已幫你隔離 10 題舊版 PAS 2060 題！",
                },
            },
            {
                "id": "ch5-rules",
                "heading": "碳中和宣告與碳權品質四大紅線",
                "table": {
                    "headers": ["審查面向", "ISO 14068 要求", "常見錯誤誘答選項"],
                    "rows": [
                        ["適用對象", "組織、商品、服務、建築、活動事件", "不包含國家、地區或城市（國家用「淨零」）"],
                        ["活動生命週期", "規劃期、準備期、執行期及活動後期全納", "只算活動當天現場用電"],
                        ["碳權年份品質", "建議使用近 5 年內產生之高品質碳權", "不推薦 2020 年以前老舊方法學碳權"],
                        ["防重複計算", "同一筆減量或移除不可被兩組織同時宣稱", "上下游兩公司各自拿同一張註銷證明宣告"],
                    ],
                },
            },
        ],
        "takeaways": [
            "減緩層級永遠是：自身減量 → 溫室氣體移除 → 最後才抵換。",
            "ISO 14068 適用組織/產品/活動，不適用國家宣告。",
            "標準比較：ISO 14064-1＝組織盤查；ISO 14067＝產品碳足跡；ISO 14068＝碳中和。",
        ],
    },
    {
        "id": "ch6-iso14064",
        "order": 6,
        "code": "Ch.6",
        "subject": "科目二",
        "title": "組織型溫室氣體盤查實務（ISO 14064-1:2018）",
        "summary": "進入科目二重頭戲！把整間公司的碳排算清楚需要哪 6 個步驟？營運控制權法 vs 財務控制權法怎麼判？類別 1–6 怎麼跟 Scope 1–3 對齊？",
        "readMinutes": 6,
        "topicCodes": ["L12101", "L12102", "L12103", "L12104"],
        "diagramTitle": "ISO 14064-1:2018 盤查六步驟與邊界設定比較",
        "diagramSvg": DIAGRAM_14064,
        "sections": [
            {
                "id": "ch6-cats",
                "heading": "最常混淆對照表：ISO 14064-1 六大類別 vs GHG Protocol 三大範疇",
                "body": "初學者最容易把「類別」和「範疇」混在一起。記住：舊版 ISO 14064-1:2006 和 GHG Protocol 都是分成範疇一/二/三；2018 新版 ISO 14064-1 則把原本的範疇三拆細為類別 3、4、5、6。",
                "table": {
                    "headers": ["ISO 14064-1:2018 類別", "GHG Protocol 範疇", "典型排放源（一眼辨識）"],
                    "rows": [
                        ["類別 1：直接溫室氣體排放與移除", "Scope 1 範疇一", "鍋爐/發電機燃燒、公務車油料、製程排放、冷媒/化糞池逸散"],
                        ["類別 2：輸入能源之間接排放", "Scope 2 範疇二", "外購台電電力、外購蒸汽、冷卻水能源"],
                        ["類別 3：運輸之間接排放", "Scope 3（上/下游運輸）", "貨運配送、員工通勤、公務出差（機票/捷運/公車）"],
                        ["類別 4：組織使用產品之間接排放", "Scope 3（上游）", "採購原物料開採與煉製、委外廢棄物處理、上游租賃資產"],
                        ["類別 5：與組織產品使用有關之間接排放", "Scope 3（下游）", "售出產品使用時耗電、售出產品生命終期廢棄處理、投資"],
                        ["類別 6：其他來源之間接排放", "Scope 3（其他）", "前述類別未涵蓋之顯著其他排放"],
                    ],
                },
                "callout": {
                    "type": "tip",
                    "title": "特殊強制揭露項目：生物源 CO₂",
                    "body": "生質燃料燃燒等「生物源二氧化碳（Biogenic CO₂）」排放與移除，必須與一般化石燃料排放「分開量化、獨立揭露」，不能直接混進類別 1 總排放。",
                },
            },
            {
                "id": "ch6-report",
                "heading": "量化原則、登錄小數位與查驗概念",
                "bullets": [
                    "基本計算公式：溫室氣體排放量 ＝ 活動數據 × 排放係數 × GWP（換算為 tCO₂e）。",
                    "登錄小數位規則：依環境部規定登錄排放量時，應四捨五入至「小數點後第三位」（例如 18,625.56743 tCO₂e → 18,625.567 tCO₂e）。",
                    "盤查五大原則：相關性、完整性、一致性、準確性、透明度（若排除次要排放源須於報告書說明理由）。",
                    "盤查 vs 登錄 vs 查驗：三者各有法定程序與期限，互不取代！查驗常見兩等級：「合理確信（較嚴格，肯定句）」與「有限確信（消極保證，未發現重大不實）」。",
                    "實務起手式：先由高階主管指派跨部門盤查推動小組（而非只叫工程師算），因為活動數據散落於財會、採購、總務與廠務。",
                ],
            },
        ],
        "takeaways": [
            "六步驟順序（官方 246315）：邊界設定 → 排放源鑑別 → 排放量計算 → 數據品質管理 → 盤查資料保存 → 清冊與盤查報告書（邊源算質存報）。",
            "類別 1＝直接；類別 2＝外購能源；類別 3＝運輸/通勤/出差；類別 4＝購買產品與廢棄處理；類別 5＝賣出產品使用與棄置。",
            "環境部看工廠登記證，金管會看合併財報邊界；登錄數值取到小數點後第三位。",
        ],
    },
    {
        "id": "ch7-iso14067-lca",
        "order": 7,
        "code": "Ch.7",
        "subject": "科目二",
        "title": "產品碳足跡與生命週期評估（ISO 14067 & LCA）",
        "summary": "組織盤查是算「一家公司一年排多少」，產品碳足跡則是用放大鏡算「一顆蛋糕或一支手機從誕生到報廢排多少」。",
        "readMinutes": 5,
        "topicCodes": ["L12201", "L12202", "L12203", "L12204", "L12205"],
        "diagramTitle": "產品生命週期五階段與 B2B / B2C 系統邊界圖",
        "diagramSvg": DIAGRAM_LCA,
        "sections": [
            {
                "id": "ch7-lca",
                "heading": "LCA 生命週期評估四階段 & 功能單位",
                "body": "ISO 14067 產品碳足跡的底層方法論就是 LCA（ISO 14040 / 14044）。在做任何計算之前，必須先在第一階段定義「功能單位（Functional Unit）」，例如「1 公升瓶裝水」或「提供 1 人次 1 公里運輸服務」，不同產品才能公平比較。",
                "bullets": [
                    "LCA 四階段：1. 目標與範疇界定（定功能單位與系統邊界） → 2. 生命週期盤查分析（LCI，收集投入產出數據） → 3. 生命週期衝擊評估（LCIA，轉算成潛在環境衝擊） → 4. 生命週期闡釋（找熱點與結論）。",
                    "ISO 14067 排放分配優先順序（115-1、115-2 連考兩次）：1. 避免分配（細分製程或擴大系統邊界） → 2. 物理關係分配 → 3. 經濟價值等其他關係分配。",
                    "一級數據 vs 特定場所數據（115-3 考題）：一級數據是直接量測或依直接量測計算的數據，可來自供應鏈各處；「特定場所數據」是一級數據的子集，不可劃上等號。",
                    "PCR（產品類別規則）：同一類產品的統一遊戲規則，規定邊界、功能單位與數據要求；若無對應 PCR，仍須依 ISO 14067 精神自訂並經審查。",
                    "必要文件區分：組織盤查產出「清冊與盤查報告書」；產品碳足跡產出的是「CFP 研究報告」。",
                ],
            },
            {
                "id": "ch7-data",
                "heading": "一級數據 10% 門檻、切斷原則與 ISO 家族分工",
                "table": {
                    "headers": ["規範項目", "核心門檻 / 規定", "高頻陷阱提醒"],
                    "rows": [
                        ["切斷原則（Cut-off）", "單一排放源貢獻 < 總量 1% 可排除", "排除總和亦不得影響完整性，須記載說明"],
                        ["一級數據（Primary Data）", "製造階段＋上游供應商一級數據合計 ≥ 10%", "若自身製造階段僅占 5%，須補齊供應商一級數據至 ≥ 10%"],
                        ["主要供應商覆蓋", "供應商眾多時，主要供應商供應量累計須 > 50%", "常考誘答選項寫成 75%（錯！）"],
                        ["買碳權能讓碳足跡歸零嗎？", "絕對不行！碳抵換不可計入產品 CFP", "只允許另做「碳中和」宣告，不能改寫原本碳足跡數字"],
                        ["碳標籤查證途徑", "第三方查證 OR 國內關鍵性審查皆可", "並非只能透過單一管道"],
                    ],
                },
                "callout": {
                    "type": "tip",
                    "title": "ISO 足跡與溝通標準家族速記",
                    "body": "ISO 14040/14044＝LCA 原則與要求｜ISO 14067＝產品碳足跡量化｜ISO 14026＝足跡溝通標準｜ISO 14071＝關鍵性審查｜ISO 14068＝碳中和（不屬碳足跡溝通標準！）。",
                },
            },
        ],
        "takeaways": [
            "B2B＝搖籃到大門（原料＋製造）；B2C＝搖籃到墳墓（完整 5 階段）。",
            "記住關鍵百分比：單一源切斷 < 1%；一級數據合計 ≥ 10%；主要供應商累計 > 50%。",
            "買碳權不能把產品碳足跡歸零；碳足跡報告叫「CFP 研究報告」。",
        ],
    },
    {
        "id": "ch8-formulas",
        "order": 8,
        "code": "Ch.8",
        "subject": "總覽",
        "title": "高頻計算公式速查與考場陷阱總盤點",
        "summary": "考前最後 10 分鐘只看這一章！集中整理最常出現的計算題型、單位換算防呆、以及官方題庫的疑義題應對指南。",
        "readMinutes": 4,
        "topicCodes": ["L12103", "L12205"],
        "diagramTitle": "考前必備核心公式與單位換算總覽（可列印對照）",
        "diagramSvg": """<svg class="diagram-svg" viewBox="0 0 820 190" role="img" aria-label="三大高頻計算公式與單位換算檢核表">
  <rect x="20" y="20" width="248" height="106" rx="4" class="svg-box-accent"/>
  <text x="144" y="48" text-anchor="middle" class="svg-text-inv svg-bold" font-size="13">基本排放量公式</text>
  <text x="144" y="75" text-anchor="middle" class="svg-text-inv svg-bold" font-size="12">活動數據 × 排放係數 × GWP</text>
  <text x="144" y="99" text-anchor="middle" class="svg-text-inv" font-size="10">若電力係數已是 kgCO₂e/kWh</text>
  <text x="144" y="114" text-anchor="middle" class="svg-text-inv" font-size="10">免再重複乘 GWP！</text>

  <rect x="286" y="20" width="248" height="106" rx="4" class="svg-box-strong"/>
  <text x="410" y="48" text-anchor="middle" class="svg-accent-text svg-bold" font-size="13">出差 / 運輸碳足跡</text>
  <text x="410" y="75" text-anchor="middle" class="svg-text svg-bold" font-size="12">Σ ( 人次 × 公里 × 延人公里係數 )</text>
  <text x="410" y="99" text-anchor="middle" class="svg-muted" font-size="10">共乘捷運/公車：兩人各自算 1 人次！</text>
  <text x="410" y="114" text-anchor="middle" class="svg-muted" font-size="10">步行排放量 = 0</text>

  <rect x="552" y="20" width="248" height="106" rx="4" class="svg-box"/>
  <text x="676" y="48" text-anchor="middle" class="svg-accent-text svg-bold" font-size="13">單位換算防呆</text>
  <text x="676" y="75" text-anchor="middle" class="svg-text svg-bold" font-size="12">1 tCO₂e = 1,000 kgCO₂e</text>
  <text x="676" y="99" text-anchor="middle" class="svg-muted" font-size="10">1 MWh = 1,000 kWh（度）</text>
  <text x="676" y="114" text-anchor="middle" class="svg-muted" font-size="10">環境部登錄取到小數點後第 3 位</text>

  <rect x="20" y="142" width="780" height="34" rx="4" class="svg-box-soft"/>
  <text x="410" y="163" text-anchor="middle" class="svg-warn-text svg-bold" font-size="12">算題第一步先圈「單位」：看到 kg vs t 或 公秉 vs 公升，90% 的失分都來自少除 1,000 或多乘 GWP。</text>
</svg>""",
        "sections": [
            {
                "id": "ch8-numbers",
                "heading": "初級高頻必背數字總表（一頁通殺）",
                "table": {
                    "headers": ["關鍵詞", "正確數字 / 門檻", "容易寫錯的誘答"],
                    "rows": [
                        ["京都議定書減量 / 生效", "減 5.2%（2008–2012）/ 2005 生效", "1997 是通過年份，非生效"],
                        ["巴黎協定溫升與 NDC", "遠低於 2°C、努力 1.5°C / 每 5 年更新", "每 3 年或每 10 年"],
                        ["臺灣 NDC 3.0（2005 基準）", "2030：28%±2%｜2035：38%±2%", "舊版 24%±1%（2022）"],
                        ["臺灣碳費門檻與費率", "2.5 萬 tCO₂e / 300・100・50 元", "1 萬噸門檻"],
                        ["RE100 門檻 / 新目標年", "100 GWh / 2040（亞非南美例外 2050）", "10 GWh 或包含核能"],
                        ["SBTi 範疇三門檻", "≥ 40% 須設目標（近期 67% / 長期 90%）", "50% 或 100% 涵蓋"],
                        ["CBAM 憑證單位與日期", "1 張 = 1 tCO₂e / 2026-01-01 實施", "塑膠納入管制（錯）"],
                        ["組織盤查登錄小數位", "小數點後第 3 位", "整數或小數點後 2 位"],
                        ["CFP 切斷 / 一級數據 / 供應商", "單一源 < 1% / 一級 ≥ 10% / 供應商 > 50%", "供應商 75%（錯）"],
                    ],
                },
            },
            {
                "id": "ch8-disputes",
                "heading": "官方疑義題與低品質網友題應對策略",
                "body": "在我們清洗後的題庫裡，所有「官方公告疑義」與「過時法規題」都已經加上醒目警示標籤。考前最後衝刺時建議維持預設的「官方 115 真題＋去重＋隔離過時/劣質」開關，避免把過期數字背進腦裡。",
                "bullets": [
                    "115-1 初級科目一 #25（SBTi SME 路徑）：官答公告 (A)，實務上指引寫明 SME 可跳過承諾步驟、免設量化範疇三目標。",
                    "115-3 初級科目一 #13（ISO 14068-1 碳中和概念）：官答公告 (B)（不適用國家/地區），補充留意 (D)「不再排放」亦不嚴謹。",
                    "115-2 初級科目二 #15（員工出差共乘計算）：考題附原圖列出各項交通工具延人公里排放係數，記得「兩人共乘＝各計 1 人次」再加總！",
                ],
            },
        ],
        "takeaways": [
            "算排放量前先圈單位：係數含 CO₂e 就不重複乘 GWP，kg 換 t 除以 1,000。",
            "考前把這份數字總表掃過 3 次，至少能穩抓科目一與科目二超過 15 題送分題。",
            "做完講義直接切換「專注刷題」→「全真模擬考」，驗證自己是否穩站 70 分以上。",
        ],
    },
]


def main() -> None:
    payload = {
        "meta": {
            "version": "1.0.0",
            "generatedAt": datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=8))).isoformat(timespec="seconds"),
            "title": "iPAS 初級淨零碳規劃管理師・零基礎完整講義",
            "subtitle": "邏輯脈絡編排 × 向量心智圖 × 最新 115/116 法規勘誤版",
            "totalChapters": len(CHAPTERS),
            "totalReadMinutes": sum(c["readMinutes"] for c in CHAPTERS),
        },
        "chapters": CHAPTERS,
    }
    OUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    OUT_JSON.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Wrote {OUT_JSON} ({len(CHAPTERS)} chapters, {OUT_JSON.stat().st_size:,} bytes)")


if __name__ == "__main__":
    main()
