"""
Review ALL sessions: screenshot each brochure.html → Vision QA → notes to .md
"""
import os
import sys
import json
import base64
import subprocess
import tempfile
import re
from pathlib import Path
from datetime import datetime

# Add backend to path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "backend"))

SESSIONS_DIR = os.path.join(os.path.dirname(__file__), "..", "backend", "sessions")
OUTPUT_MD = os.path.join(os.path.dirname(__file__), "..", "docs", "session_visual_review.md")

# Load templates for comparison context
TEMPLATES_DIR = os.path.join(os.path.dirname(__file__), "..", "templates")

# ── Edge screenshot ──────────────────────────────────────────────
def find_edge():
    candidates = [
        os.path.join(os.environ.get("ProgramFiles(x86)", ""), "Microsoft", "Edge", "Application", "msedge.exe"),
        os.path.join(os.environ.get("ProgramFiles", ""), "Microsoft", "Edge", "Application", "msedge.exe"),
        os.path.join(os.environ.get("LOCALAPPDATA", ""), "Microsoft", "Edge", "Application", "msedge.exe"),
    ]
    for p in candidates:
        if os.path.isfile(p):
            return p
    raise FileNotFoundError("Edge not found")


def screenshot_html(html_path: str, output_png: str, page_num: int = 1,
                    width_mm: int = 279, height_mm: int = 216) -> bool:
    """Screenshot a specific page from a full brochure HTML file."""
    edge = find_edge()

    # Read the HTML
    with open(html_path, "r", encoding="utf-8") as f:
        html = f.read()

    # Extract specific page section
    pages = re.findall(r'<section[^>]*class="page"[^>]*>.*?</section>', html, re.DOTALL)
    if not pages:
        # Try without class
        pages = re.findall(r'<section.*?</section>', html, re.DOTALL)

    if page_num > len(pages):
        return False

    page_html = pages[page_num - 1]

    # Extract <style> blocks from original HTML
    styles = re.findall(r'<style[^>]*>.*?</style>', html, re.DOTALL)
    style_block = "\n".join(styles)

    # Build standalone HTML for this page
    standalone = f"""<!DOCTYPE html><html><head><meta charset="UTF-8">
{style_block}
<style>
* {{ box-sizing: border-box; margin: 0; padding: 0; }}
html, body {{ margin: 0; padding: 0; overflow: hidden; width: {width_mm}mm; height: {height_mm}mm; }}
body {{ font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; }}
</style>
</head><body>{page_html}</body></html>"""

    # Write temp HTML
    tmp = os.path.join(os.path.dirname(output_png), f"_temp_review_p{page_num}.html")
    with open(tmp, "w", encoding="utf-8") as f:
        f.write(standalone)

    try:
        file_url = "file:///" + os.path.abspath(tmp).replace("\\", "/")
        w_px = int(width_mm * 96 / 25.4)
        h_px = int(height_mm * 96 / 25.4)

        cmd = [
            edge, "--headless=new", "--disable-gpu", "--no-sandbox",
            "--run-all-compositor-stages-before-draw",
            "--hide-scrollbars",
            "--virtual-time-budget=5000",
            f"--window-size={w_px},{h_px}",
            f"--screenshot={os.path.abspath(output_png)}",
            file_url,
        ]
        subprocess.run(cmd, capture_output=True, timeout=30)
        return os.path.isfile(output_png)
    except Exception as e:
        print(f"  Screenshot error: {e}")
        return False
    finally:
        if os.path.exists(tmp):
            os.remove(tmp)


# ── Vision QA ────────────────────────────────────────────────────
def vision_qa_page(screenshot_path: str, page_num: int,
                   template_images: list = None) -> dict:
    """Vision QA comparing against professional templates."""
    from openai import OpenAI

    # Import key from brochure module
    try:
        from brochure import OPENAI_API_KEY
        api_key = OPENAI_API_KEY
    except ImportError:
        api_key = os.environ.get("OPENAI_API_KEY", "")

    client = OpenAI(api_key=api_key)

    with open(screenshot_path, "rb") as f:
        img_b64 = base64.b64encode(f.read()).decode()

    content_parts = [
        {"type": "text", "text": f"""Evaluate this AI-generated brochure page {page_num}.
Compare it against PROFESSIONAL brochure standards (Canva/Behance level).

Score STRICTLY on these criteria (1-10 each):
1. TYPOGRAPHY: hierarchy, size consistency, readability, font weight
2. COLOR SYSTEM: palette harmony, contrast ratios, professional feel
3. LAYOUT & GRID: alignment, spacing, visual balance, no dead space
4. IMAGE INTEGRATION: sizing, placement, quality, blend with design
5. VISUAL POLISH: borders, decorative elements, consistency, finishing
6. PRINT READINESS: margins, text safe areas, no clipping

Then give an OVERALL score (0-100) where:
- 90-100 = Professional agency quality
- 70-89 = Good, minor polish needed
- 50-69 = Acceptable but amateur feel
- 30-49 = Needs significant work
- 0-29 = Broken/unusable

Be BRUTALLY HONEST. Most AI-generated brochures score 30-50 by professional standards.

Output ONLY valid JSON:
{{
  "scores": {{
    "typography": <1-10>,
    "color_system": <1-10>,
    "layout_grid": <1-10>,
    "image_integration": <1-10>,
    "visual_polish": <1-10>,
    "print_readiness": <1-10>
  }},
  "overall": <0-100>,
  "top_issues": ["issue1", "issue2", "issue3"],
  "vs_professional": "what specific things make this look amateur vs a real brochure template",
  "page": {page_num}
}}"""},
        {"type": "image_url", "image_url": {
            "url": f"data:image/png;base64,{img_b64}",
            "detail": "high",
        }},
    ]

    # Add template reference images if available
    if template_images:
        content_parts[0] = {"type": "text", "text": content_parts[0]["text"].replace(
            "PROFESSIONAL brochure standards",
            "the REFERENCE TEMPLATE images shown below"
        )}
        for tpl_path in template_images[:2]:  # Max 2 templates
            with open(tpl_path, "rb") as f:
                tpl_b64 = base64.b64encode(f.read()).decode()
            content_parts.append({"type": "image_url", "image_url": {
                "url": f"data:image/png;base64,{tpl_b64}",
                "detail": "low",
            }})

    try:
        resp = client.chat.completions.create(
            model="gpt-5.2",
            messages=[
                {"role": "developer", "content": "You are a strict print design QA reviewer. Output ONLY valid JSON."},
                {"role": "user", "content": content_parts},
            ],
            max_completion_tokens=4000,
        )
        raw = (resp.choices[0].message.content or "").strip()
        start = raw.find("{")
        end = raw.rfind("}") + 1
        if start >= 0 and end > start:
            return json.loads(raw[start:end])
        return {"overall": 0, "top_issues": ["Parse failed"], "raw": raw[:200]}
    except Exception as e:
        return {"overall": 0, "top_issues": [str(e)]}


# ── Main ─────────────────────────────────────────────────────────
def main():
    os.makedirs(os.path.dirname(OUTPUT_MD), exist_ok=True)

    # Collect template references for comparison
    template_refs = [
        os.path.join(TEMPLATES_DIR, "Template 3", "CYBERINT BRO", "Cover.png"),
        os.path.join(TEMPLATES_DIR, "Template 5", "CyBERTRAX Bi-Fold Brochure", "1.png"),
    ]
    template_refs = [t for t in template_refs if os.path.exists(t)]

    # Find all sessions with brochure.html
    sessions = []
    for d in sorted(os.listdir(SESSIONS_DIR)):
        session_dir = os.path.join(SESSIONS_DIR, d)
        if not os.path.isdir(session_dir):
            continue
        html_path = os.path.join(session_dir, "brochure.html")
        if os.path.exists(html_path):
            sessions.append((d, session_dir, html_path))

    print(f"Found {len(sessions)} sessions with brochure.html")

    all_results = []

    for i, (sid, sdir, html_path) in enumerate(sessions):
        print(f"\n[{i+1}/{len(sessions)}] {sid}")

        session_results = {"session_id": sid, "pages": []}

        # Check how many pages
        with open(html_path, "r", encoding="utf-8") as f:
            html = f.read()

        page_count = len(re.findall(r'<section[^>]*class="page"', html))
        if page_count == 0:
            page_count = len(re.findall(r'<section', html))
        page_count = min(page_count, 4)  # Cap at 4

        if page_count == 0:
            print(f"  No pages found, skipping")
            continue

        for pn in range(1, page_count + 1):
            # Check if screenshot already exists
            ss_path = os.path.join(sdir, f"review_page{pn}.png")

            if not os.path.exists(ss_path):
                print(f"  Screenshotting page {pn}...")
                ok = screenshot_html(html_path, ss_path, page_num=pn)
                if not ok:
                    print(f"  Failed to screenshot page {pn}")
                    continue

            # Check if QA already done (skip if score > 0)
            qa_file = os.path.join(sdir, f"review_qa_page{pn}.json")
            if os.path.exists(qa_file):
                with open(qa_file) as f:
                    existing = json.load(f)
                if existing.get("overall", 0) > 0:
                    print(f"  Page {pn}: already reviewed ({existing['overall']}/100), skipping")
                    session_results["pages"].append(existing)
                    continue

            # Vision QA
            print(f"  Vision QA page {pn}...")
            qa = vision_qa_page(ss_path, pn, template_refs)
            qa["page"] = pn
            session_results["pages"].append(qa)

            # Save per-session JSON
            qa_file = os.path.join(sdir, f"review_qa_page{pn}.json")
            with open(qa_file, "w", encoding="utf-8") as f:
                json.dump(qa, f, indent=2, ensure_ascii=False)

            overall = qa.get("overall", 0)
            print(f"  Page {pn}: {overall}/100")

        all_results.append(session_results)

    # ── Write .md report ─────────────────────────────────────────
    print(f"\nWriting report to {OUTPUT_MD}...")

    with open(OUTPUT_MD, "w", encoding="utf-8") as md:
        md.write("# Session Visual Review Report\n\n")
        md.write(f"Generated: {datetime.now().strftime('%Y-%m-%d %H:%M')}\n")
        md.write(f"Total sessions reviewed: {len(all_results)}\n\n")

        # Summary table
        md.write("## Summary\n\n")
        md.write("| Session | P1 | P2 | Avg | Typography | Color | Layout | Images | Polish | Print |\n")
        md.write("|---------|----|----|-----|------------|-------|--------|--------|--------|-------|\n")

        all_scores = []
        for r in all_results:
            sid = r["session_id"][:12]
            p1 = next((p for p in r["pages"] if p.get("page") == 1), {})
            p2 = next((p for p in r["pages"] if p.get("page") == 2), {})

            s1 = p1.get("overall", 0)
            s2 = p2.get("overall", 0)
            avg = (s1 + s2) / 2 if s1 and s2 else s1 or s2
            all_scores.append(avg)

            scores1 = p1.get("scores", {})
            scores2 = p2.get("scores", {})

            def avg_score(key):
                v1 = scores1.get(key, 0)
                v2 = scores2.get(key, 0)
                if v1 and v2:
                    return (v1 + v2) / 2
                return v1 or v2

            md.write(f"| {sid}… | {s1} | {s2} | {avg:.0f} | "
                     f"{avg_score('typography'):.1f} | {avg_score('color_system'):.1f} | "
                     f"{avg_score('layout_grid'):.1f} | {avg_score('image_integration'):.1f} | "
                     f"{avg_score('visual_polish'):.1f} | {avg_score('print_readiness'):.1f} |\n")

        if all_scores:
            md.write(f"\n**Overall average: {sum(all_scores)/len(all_scores):.1f}/100**\n\n")

        # Common issues
        md.write("## Common Issues Across Sessions\n\n")
        issue_counts = {}
        for r in all_results:
            for p in r["pages"]:
                for issue in p.get("top_issues", []):
                    # Normalize
                    key = issue[:80]
                    issue_counts[key] = issue_counts.get(key, 0) + 1

        sorted_issues = sorted(issue_counts.items(), key=lambda x: -x[1])
        for issue, count in sorted_issues[:20]:
            md.write(f"- **[{count}x]** {issue}\n")

        # Detailed per-session notes
        md.write("\n\n## Detailed Session Notes\n\n")
        for r in all_results:
            sid = r["session_id"]
            md.write(f"### {sid}\n\n")
            for p in r["pages"]:
                pn = p.get("page", "?")
                overall = p.get("overall", 0)
                scores = p.get("scores", {})
                md.write(f"**Page {pn}** — Score: {overall}/100\n")
                if scores:
                    md.write(f"- Typography: {scores.get('typography', '?')}/10 | "
                             f"Color: {scores.get('color_system', '?')}/10 | "
                             f"Layout: {scores.get('layout_grid', '?')}/10 | "
                             f"Images: {scores.get('image_integration', '?')}/10 | "
                             f"Polish: {scores.get('visual_polish', '?')}/10 | "
                             f"Print: {scores.get('print_readiness', '?')}/10\n")
                for issue in p.get("top_issues", []):
                    md.write(f"- {issue}\n")
                vs_pro = p.get("vs_professional", "")
                if vs_pro:
                    md.write(f"- **vs Professional:** {vs_pro}\n")
                md.write("\n")

    print(f"\nDone! Report saved to {OUTPUT_MD}")
    print(f"Total sessions: {len(all_results)}")
    if all_scores:
        print(f"Average score: {sum(all_scores)/len(all_scores):.1f}/100")
        print(f"Best: {max(all_scores):.0f} | Worst: {min(all_scores):.0f}")


if __name__ == "__main__":
    main()
