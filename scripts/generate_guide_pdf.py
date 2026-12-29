#!/usr/bin/env python3
"""Render public/data/guide.json into a GoodNotes-ready A4 vector PDF using headless Chrome."""

from __future__ import annotations

import html
import json
import pathlib
import subprocess
import tempfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
GUIDE_JSON = ROOT / "public" / "data" / "guide.json"
OUT_PDF = ROOT / "public" / "docs" / "iPAS_初級淨零碳規劃管理師_零基礎完整講義.pdf"
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"


def e(val: object) -> str:
    return html.escape(str(val or ""))


def render_html(data: dict) -> str:
    meta = data["meta"]
    chapters = data["chapters"]

    toc_rows = "\n".join(
        f"""<div class="toc-row">
          <span class="toc-code">{e(c['code'])}</span>
          <span class="toc-title">{e(c['title'])}</span>
          <span class="toc-meta">{e(c['subject'])} · {c['readMinutes']} 分鐘</span>
        </div>"""
        for c in chapters
    )

    ch_blocks = []
    for c in chapters:
        sec_html = []
        for s in c["sections"]:
            parts = [f"<h3>{e(s['heading'])}</h3>"]
            if s.get("body"):
                parts.append(f"<p>{e(s['body'])}</p>")
            if s.get("bullets"):
                lis = "".join(f"<li>{e(b)}</li>" for b in s["bullets"])
                parts.append(f"<ul>{lis}</ul>")
            if s.get("table"):
                t = s["table"]
                ths = "".join(f"<th>{e(h)}</th>" for h in t["headers"])
                trs = "".join(
                    "<tr>" + "".join(f"<td>{e(cell)}</td>" for cell in row) + "</tr>"
                    for row in t["rows"]
                )
                parts.append(f"<table><thead><tr>{ths}</tr></thead><tbody>{trs}</tbody></table>")
            if s.get("callout"):
                co = s["callout"]
                cls = f"callout callout-{e(co.get('type', 'tip'))}"
                parts.append(
                    f'<div class="{cls}"><strong>{e(co["title"])}</strong><p>{e(co["body"])}</p></div>'
                )
            sec_html.append(f'<section class="sec">{"".join(parts)}</section>')

        tk_lis = "".join(f"<li>{e(t)}</li>" for t in c.get("takeaways", []))
        topics_str = " ".join(c.get("topicCodes") or ["全科總覽"])

        ch_blocks.append(
            f"""<article class="chapter">
              <div class="ch-head">
                <h1>{e(c['code'])} {e(c['title'])}</h1>
                <div class="ch-meta">
                  <span class="badge">{e(c['subject'])}</span>
                  <span class="badge mono">{e(topics_str)}</span>
                  <span class="badge">建議閱讀 {c['readMinutes']} 分鐘</span>
                </div>
                <p class="ch-summary">{e(c['summary'])}</p>
              </div>
              <figure class="diagram-box">
                {c['diagramSvg']}
                <figcaption>{e(c['diagramTitle'])}</figcaption>
              </figure>
              {"".join(sec_html)}
              <div class="takeaways">
                <strong>本章考前速記重點</strong>
                <ul>{tk_lis}</ul>
              </div>
              <div class="pencil-notes">Apple Pencil 重點補充與個人註記區</div>
            </article>"""
        )

    return f"""<!DOCTYPE html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8">
<title>{e(meta['title'])}</title>
<style>
  @page {{ size: A4 portrait; margin: 14mm 14mm 16mm 14mm; }}
  * {{ box-sizing: border-box; }}
  html, body {{ margin: 0; padding: 0; background: #faf8f4; color: #1d222b; font-family: "PingFang TC", "Noto Sans TC", "Microsoft JhengHei", sans-serif; font-size: 9.8pt; line-height: 1.58; }}
  .cover {{ page-break-after: always; padding: 18mm 6mm 10mm; display: flex; flex-direction: column; min-height: 255mm; }}
  .cover-rule {{ border-top: 3px solid #1e5e3f; width: 42mm; margin-bottom: 8mm; }}
  .cover h1 {{ font-family: "Songti TC", "Noto Serif TC", Georgia, serif; font-size: 27pt; line-height: 1.2; margin: 0 0 4mm; color: #14221c; }}
  .cover-sub {{ font-size: 12pt; color: #3a4640; margin: 0 0 10mm; }}
  .toc {{ border-top: 1.5px solid #1d222b; border-bottom: 1.5px solid #1d222b; padding: 4mm 0; margin-top: 6mm; }}
  .toc-head {{ font-family: "Songti TC", "Noto Serif TC", serif; font-size: 12pt; font-weight: 700; color: #1e5e3f; margin: 0 0 3mm; }}
  .toc-row {{ display: flex; align-items: baseline; gap: 4mm; padding: 2mm 0; border-bottom: 0.5pt solid #d8d3c8; }}
  .toc-row:last-child {{ border-bottom: 0; }}
  .toc-code {{ font-family: Menlo, monospace; font-weight: 700; color: #1e5e3f; width: 12mm; flex-shrink: 0; }}
  .toc-title {{ font-weight: 600; flex: 1; }}
  .toc-meta {{ font-size: 8.5pt; color: #5b636e; white-space: nowrap; }}
  .cover-foot {{ margin-top: auto; border-top: 0.5pt solid #c9c3b6; padding-top: 4mm; font-size: 8.5pt; color: #5b636e; }}

  .chapter {{ page-break-before: always; }}
  .ch-head {{ border-bottom: 2px solid #1d222b; padding-bottom: 3mm; margin-bottom: 4mm; }}
  .ch-head h1 {{ font-family: "Songti TC", "Noto Serif TC", serif; font-size: 18pt; line-height: 1.25; margin: 0 0 2mm; color: #14221c; }}
  .ch-meta {{ display: flex; flex-wrap: wrap; gap: 2mm; margin-bottom: 2mm; }}
  .badge {{ font-size: 7.8pt; padding: 0.6mm 2mm; border: 0.6pt solid #b8b2a6; background: #f1eee7; color: #2b323b; }}
  .mono {{ font-family: Menlo, monospace; }}
  .ch-summary {{ margin: 0; font-size: 9.8pt; color: #3d4652; }}

  .diagram-box {{ margin: 4mm 0 5mm; padding: 3mm; border: 0.8pt solid #c8c2b5; background: #ffffff; break-inside: avoid; }}
  .diagram-svg {{ width: 100%; height: auto; display: block; }}
  .diagram-box figcaption {{ text-align: center; font-size: 8pt; color: #5b636e; margin-top: 1.5mm; }}

  /* Semantic SVG palette for crisp print */
  .svg-box {{ fill: #f7f5f0; stroke: #8a8376; stroke-width: 1.2; }}
  .svg-box-soft {{ fill: #efece4; stroke: #c5bfb2; stroke-width: 1; }}
  .svg-box-strong {{ fill: #e6efe9; stroke: #1e5e3f; stroke-width: 1.5; }}
  .svg-box-accent {{ fill: #1e5e3f; stroke: #1e5e3f; stroke-width: 1.5; }}
  .svg-line {{ stroke: #7f796e; }}
  .svg-line-accent {{ stroke: #1e5e3f; }}
  .svg-accent-fill {{ fill: #1e5e3f; }}
  .svg-warn-fill {{ fill: #9c5a18; }}
  .svg-text {{ fill: #1d222b; }}
  .svg-text-inv {{ fill: #f8f6f2; }}
  .svg-muted {{ fill: #555e6a; }}
  .svg-accent-text {{ fill: #1b5438; }}
  .svg-warn-text {{ fill: #8c4814; }}
  .svg-bold {{ font-weight: 700; }}

  .sec {{ margin-bottom: 4.5mm; break-inside: avoid; }}
  h3 {{ font-family: "Songti TC", "Noto Serif TC", serif; font-size: 12pt; color: #1e5e3f; margin: 0 0 1.5mm; border-left: 2.5pt solid #1e5e3f; padding-left: 2.5mm; }}
  p {{ margin: 0 0 2mm; }}
  ul {{ margin: 0 0 2mm; padding-left: 5mm; }}
  li {{ margin-bottom: 1mm; }}

  table {{ width: 100%; border-collapse: collapse; margin: 2mm 0 2.5mm; font-size: 8.6pt; break-inside: avoid; }}
  th, td {{ border: 0.5pt solid #c4beb2; padding: 1.6mm 2.2mm; text-align: left; vertical-align: top; }}
  th {{ background: #ede9e0; font-weight: 700; color: #1d222b; }}

  .callout {{ border: 0.8pt solid #1e5e3f; background: #edf4f0; padding: 2.2mm 3mm; margin: 2mm 0; break-inside: avoid; font-size: 8.9pt; }}
  .callout strong {{ display: block; color: #1b5438; margin-bottom: 0.8mm; }}
  .callout p {{ margin: 0; }}
  .callout-warn {{ border-color: #9c5a18; background: #f8f1e6; }}
  .callout-warn strong {{ color: #8c4814; }}
  .callout-danger {{ border-color: #a62b24; background: #f8ecea; }}
  .callout-danger strong {{ color: #8f221b; }}

  .takeaways {{ border-top: 1.2pt solid #1d222b; border-bottom: 1.2pt solid #1d222b; background: #f3f0e9; padding: 2.5mm 3.5mm; margin-top: 4mm; break-inside: avoid; }}
  .takeaways strong {{ display: block; color: #1e5e3f; font-size: 9.5pt; margin-bottom: 1mm; }}
  .takeaways ul {{ margin: 0; padding-left: 4.5mm; font-size: 8.9pt; }}

  .pencil-notes {{ margin-top: 4mm; border: 0.6pt dashed #b5aea0; padding: 1.5mm 2.5mm; height: 26mm; font-size: 7.6pt; color: #6a717a; background-image: linear-gradient(to bottom, transparent 6mm, #dcd7cc 6.2mm); background-size: 100% 6.2mm; break-inside: avoid; }}
</style>
</head>
<body>
  <section class="cover">
    <div class="cover-rule"></div>
    <h1>{e(meta['title'])}</h1>
    <p class="cover-sub">{e(meta['subtitle'])}</p>
    <p style="font-size: 9.8pt; color: #2b323b; max-width: 155mm;">專為初次接觸淨零與碳盤查的考生設計：從氣候危機與國際公約出發，順著商管與法規邏輯推進至 ISO 14064-1、ISO 14067 實務計算與高頻考場陷阱。建議直接匯入 iPad GoodNotes 搭配 Apple Pencil 劃記使用。</p>
    <div class="toc">
      <div class="toc-head">目錄（共 {meta['totalChapters']} 章，建議總閱讀 {meta['totalReadMinutes']} 分鐘）</div>
      {toc_rows}
    </div>
    <div class="cover-foot">
      產出日期：{e(meta['generatedAt'][:10])}　|　對應線上工作台：https://yikai02.github.io/ipas-netzero-studio/　|　已同步 115/116 年度法規勘誤（NDC 3.0、RE100 2025、ISO 14068:2026、SBTi SME 2024）
    </div>
  </section>
  {"".join(ch_blocks)}
</body>
</html>"""


def main() -> None:
    data = json.loads(GUIDE_JSON.read_text(encoding="utf-8"))
    OUT_PDF.parent.mkdir(parents=True, exist_ok=True)
    html_str = render_html(data)

    with tempfile.NamedTemporaryFile("w", suffix=".html", delete=False, encoding="utf-8") as tmp:
        tmp.write(html_str)
        tmp_path = pathlib.Path(tmp.name)

    try:
        for flag in ("--headless=new", "--headless"):
            cmd = [
                CHROME,
                flag,
                "--disable-gpu",
                "--no-sandbox",
                "--no-pdf-header-footer",
                f"--print-to-pdf={OUT_PDF}",
                f"file://{tmp_path}",
            ]
            res = subprocess.run(cmd, capture_output=True, text=True, timeout=60)
            if res.returncode == 0 and OUT_PDF.exists() and OUT_PDF.stat().st_size > 100_000:
                break
        if not OUT_PDF.exists() or OUT_PDF.stat().st_size < 100_000:
            raise RuntimeError(f"PDF generation failed: {res.stderr[:500]}")
        magic = OUT_PDF.read_bytes()[:5]
        if magic != b"%PDF-":
            raise RuntimeError(f"Invalid PDF magic bytes: {magic!r}")
        print(f"Generated PDF: {OUT_PDF} ({OUT_PDF.stat().st_size:,} bytes)")
    finally:
        tmp_path.unlink(missing_ok=True)


if __name__ == "__main__":
    main()
