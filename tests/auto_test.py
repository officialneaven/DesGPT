#!/usr/bin/env python3
"""auto_test.py - Automated brochure generation and evaluation."""

from __future__ import annotations
import argparse, json, os, re, sys, time
from collections import Counter
from datetime import datetime
from pathlib import Path
from typing import Any, Optional
import requests

BASE_URL = os.getenv("BROCHURE_API_URL", "http://localhost:8000")
PROJECT_ROOT = Path(__file__).resolve().parent.parent
SESSIONS_DIR = PROJECT_ROOT / "backend" / "sessions"
RESULTS_FILE = PROJECT_ROOT / "tests" / "results.jsonl"
TEMPLATES_DIR = PROJECT_ROOT / "templates"

# ──────────────────────────────────────────────────────────────────────────────
# Screenshot & Visual Comparison (Reinforcement Learning QA)
# ──────────────────────────────────────────────────────────────────────────────

def _find_edge() -> str:
    """Locate Edge browser."""
    for p in [
        os.path.join(os.environ.get("ProgramFiles(x86)", ""), "Microsoft", "Edge", "Application", "msedge.exe"),
        os.path.join(os.environ.get("ProgramFiles", ""), "Microsoft", "Edge", "Application", "msedge.exe"),
    ]:
        if os.path.isfile(p):
            return p
    raise FileNotFoundError("Edge not found")


def screenshot_brochure(session_id: str, width_mm: int = 279, height_mm: int = 216) -> list[Path]:
    """Capture per-page PNG screenshots of a brochure using Edge headless.

    Returns list of screenshot paths: [session_dir/screenshot_page1.png, ...]
    """
    import subprocess
    session_dir = SESSIONS_DIR / session_id
    html_path = session_dir / "brochure.html"
    if not html_path.exists():
        print(f"  [WARN] No brochure.html for {session_id}")
        return []

    edge = _find_edge()
    # Convert mm to pixels at 96 DPI (1mm ≈ 3.7795px)
    px_w = int(width_mm * 3.7795)
    px_h = int(height_mm * 3.7795)
    file_url = "file:///" + str(html_path.resolve()).replace("\\", "/")

    # Read HTML to count pages
    with open(html_path, "r", encoding="utf-8", errors="replace") as f:
        content = f.read()
    num_pages = content.count("<section")
    if num_pages == 0:
        num_pages = 1

    # Strategy: capture full-height screenshot (all pages stacked), then crop per page with Pillow
    full_path = session_dir / "screenshot_full.png"
    try:
        subprocess.run([
            edge, "--headless=new", "--disable-gpu", "--no-sandbox",
            "--run-all-compositor-stages-before-draw",
            "--hide-scrollbars",
            "--virtual-time-budget=3000",
            f"--screenshot={full_path.resolve()}",
            f"--window-size={px_w},{px_h * num_pages}",
            file_url,
        ], capture_output=True, timeout=30)
    except Exception as e:
        print(f"  [WARN] Full screenshot failed: {e}")

    screenshots = []
    if full_path.exists() and full_path.stat().st_size > 0:
        try:
            from PIL import Image
            img = Image.open(full_path)
            w, h = img.size
            page_h = h // num_pages
            for i in range(num_pages):
                crop = img.crop((0, i * page_h, w, (i + 1) * page_h))
                pg_path = session_dir / f"screenshot_page{i + 1}.png"
                crop.save(pg_path)
                screenshots.append(pg_path)
            img.close()
        except ImportError:
            # No Pillow — use full screenshot as-is
            pg1 = session_dir / "screenshot_page1.png"
            import shutil
            shutil.copy2(full_path, pg1)
            screenshots = [pg1]

    return screenshots


def find_template_images(template_name: str = None) -> list[Path]:
    """Find template PNG reference images for comparison.

    If template_name given, search that specific template folder.
    Otherwise return all bifold templates (2-page).
    """
    results = []
    if template_name:
        for d in TEMPLATES_DIR.iterdir():
            if template_name.lower() in d.name.lower() and d.is_dir():
                for sub in d.rglob("*.png"):
                    results.append(sub)
    else:
        # Default: find all bifold template pages (Template 3, 5, 6, 7, 8)
        for tname in ["Template 3", "Template 5", "Template 6", "Template 7", "Template 8"]:
            tdir = TEMPLATES_DIR / tname
            if tdir.exists():
                for sub in tdir.rglob("*.png"):
                    results.append(sub)
    return sorted(results)


def _load_visual_audit_criteria() -> str:
    """Load visual audit criteria from brochure_roles.yaml and format for Vision prompt."""
    yaml_path = PROJECT_ROOT / "skills" / "brochure_roles.yaml"
    if not yaml_path.exists():
        return ""
    try:
        import yaml
        with open(yaml_path, "r", encoding="utf-8") as f:
            data = yaml.safe_load(f)
        audit = data.get("visual_audit", {})
        if not audit:
            return ""

        parts = []
        parts.append(audit.get("scoring_philosophy", "").strip())
        parts.append("")
        cats = audit.get("categories", {})
        for cat_name, cat_data in cats.items():
            weight = cat_data.get("weight", 0)
            parts.append(f"── {cat_name.upper()} ({weight} pts) ──")
            for c in cat_data.get("criteria", []):
                parts.append(f"  {c}")
            for fc in cat_data.get("fail_conditions", []):
                parts.append(f"  FAIL: {fc}")
            parts.append("")
        return "\n".join(parts)
    except Exception:
        return ""


def visual_compare(screenshot_path: Path, template_paths: list[Path],
                   page_num: int = 1, plan_json: dict = None) -> dict:
    """Compare a brochure screenshot against template PNGs using OpenAI Vision.

    Uses STRICT visual audit criteria from brochure_roles.yaml (300+ criteria).
    Returns structured feedback: {"visual_score": int, "issues": [...], "improvements": [...]}
    """
    import base64

    api_key = os.getenv("OPENAI_API_KEY")
    if not api_key:
        try:
            sys.path.insert(0, str(PROJECT_ROOT / "backend"))
            from brochure import OPENAI_API_KEY
            api_key = OPENAI_API_KEY
        except Exception:
            pass
    if not api_key:
        return {"error": "OPENAI_API_KEY not set", "score": 0, "issues": [], "improvements": []}

    # Encode screenshot
    with open(screenshot_path, "rb") as f:
        screenshot_b64 = base64.b64encode(f.read()).decode()

    # Encode up to 3 template images for comparison
    template_images = []
    for tp in template_paths[:3]:
        with open(tp, "rb") as f:
            template_images.append({
                "name": tp.parent.name + "/" + tp.name,
                "b64": base64.b64encode(f.read()).decode(),
            })

    if not template_images:
        return {"error": "No template images found", "score": 0, "issues": [], "improvements": []}

    # Load audit criteria from YAML
    audit_criteria = _load_visual_audit_criteria()

    # Build vision prompt
    page_context = ""
    if plan_json:
        meta = plan_json.get("meta", {})
        page_context = f"Product: {meta.get('product_name', 'N/A')}, Industry: {meta.get('target_industry', 'N/A')}"

    messages = [{"role": "developer", "content": f"""You are an EXTREMELY STRICT print design director reviewing a brochure draft.
You are comparing a GENERATED brochure against PROFESSIONAL templates designed by senior graphic designers.
Your standards are VERY HIGH — a real printed brochure must be flawless.

SCORING PHILOSOPHY:
- 90-100: Ready to print. Indistinguishable from professional templates.
- 70-89: Good draft. Needs minor tweaks but structure is solid.
- 50-69: Mediocre. Visible quality gap from templates. Needs significant work.
- 30-49: Poor. Fundamental design problems. Major revision needed.
- 0-29: Unacceptable. Would embarrass the company if shown to a client.

CRITICAL FAIL CONDITIONS (any of these → score below 40):
- Text unreadable due to low contrast or busy background
- Background is murky/foggy/washed-out (blurred photo with heavy overlay)
- Layout has no clear structure (text dumped randomly)
- Typography is chaotic (5+ different sizes competing)
- Content overflows or is cut off
- Looks like a web page, not a printed brochure

AUDIT CRITERIA:
{audit_criteria}

Be HONEST and STRICT. Real template references score 85-95. Most AI-generated output scores 25-45."""},
    ]

    content_parts = [
        {"type": "text", "text": f"""STRICT VISUAL AUDIT — Page {page_num}
{page_context}

Score this GENERATED brochure page against the template references.
Evaluate EVERY category from the audit criteria. Be brutally honest.

Output ONLY valid JSON (no markdown fences):
{{
  "visual_score": <0-100>,
  "category_scores": {{
    "background": <0-15>,
    "typography": <0-20>,
    "layout": <0-15>,
    "color": <0-10>,
    "images": <0-10>,
    "content": <0-10>,
    "print": <0-5>,
    "cards": <0-5>,
    "panels": <0-5>,
    "impression": <0-5>
  }},
  "issues": ["specific issue with criterion ID", ...],
  "improvements": ["actionable fix 1", ...],
  "failed_criteria": ["BG-01", "TY-06", ...],
  "background_assessment": "solid_clean | overlay_readable | overlay_murky | too_dark",
  "typography_assessment": "excellent | good | poor | unreadable",
  "layout_assessment": "structured | acceptable | chaotic",
  "overall": "one-line summary"
}}"""},
        {"type": "text", "text": "GENERATED BROCHURE (evaluate this):"},
        {"type": "image_url", "image_url": {
            "url": f"data:image/png;base64,{screenshot_b64}",
            "detail": "auto",
        }},
        {"type": "text", "text": "TEMPLATE REFERENCES (this is the QUALITY TARGET — score relative to these):"},
    ]

    for ti in template_images[:2]:  # Max 2 templates to avoid token overflow
        content_parts.append({"type": "text", "text": f"Template: {ti['name']}"})
        content_parts.append({"type": "image_url", "image_url": {
            "url": f"data:image/png;base64,{ti['b64']}",
            "detail": "auto",
        }})

    messages.append({"role": "user", "content": content_parts})

    try:
        from openai import OpenAI
        client = OpenAI(api_key=api_key)
        response = client.chat.completions.create(
            model="gpt-5.2",
            messages=messages,
            max_completion_tokens=16000,
        )
        raw = response.choices[0].message.content
        if not raw:
            # All tokens went to reasoning, none left for output
            return {"visual_score": 0, "issues": ["Empty response -- model reasoning consumed all tokens"], "improvements": ["Try reducing audit criteria length"]}
        raw = raw.strip()

        # Parse JSON
        if raw.startswith("```"):
            raw = raw.split(chr(10), 1)[1] if chr(10) in raw else raw[3:]
            if raw.endswith("```"):
                raw = raw[:-3]
        start = raw.find("{")
        end = raw.rfind("}") + 1
        if start >= 0 and end > start:
            result = json.loads(raw[start:end])
        else:
            result = {"visual_score": 0, "issues": ["Failed to parse vision response"], "raw": raw}

        return result

    except Exception as e:
        return {"error": str(e), "visual_score": 0, "issues": [str(e)], "improvements": []}


def run_visual_qa(session_id: str, template_name: str = None) -> dict:
    """Full visual QA: screenshot → compare with templates → return feedback.

    This is the 'reinforcement learning' step: captures what the brochure
    actually looks like and compares against real professional templates.
    """
    sep = "=" * 70
    print(f"\n{sep}\n  VISUAL QA: {session_id}\n{sep}")

    # 1. Take screenshots
    print("  Taking screenshots...")
    screenshots = screenshot_brochure(session_id)
    if not screenshots:
        print("  [ERROR] No screenshots captured")
        return {"error": "No screenshots", "pages": []}

    print(f"  Captured {len(screenshots)} page screenshot(s)")

    # 2. Find template references
    template_imgs = find_template_images(template_name)
    if not template_imgs:
        print("  [WARN] No template images found for comparison")
        return {"error": "No templates", "pages": []}

    # Group templates by page number (1.png, 2.png)
    page1_templates = [t for t in template_imgs if t.stem in ("1", "page1")]
    page2_templates = [t for t in template_imgs if t.stem in ("2", "page2")]
    # If no clear page split, use all for each
    if not page1_templates:
        page1_templates = template_imgs[:len(template_imgs)//2] or template_imgs
    if not page2_templates:
        page2_templates = template_imgs[len(template_imgs)//2:] or template_imgs

    # 3. Load plan for context
    plan = {}
    plan_path = SESSIONS_DIR / session_id / "page_plan.json"
    if plan_path.exists():
        with open(plan_path, "r", encoding="utf-8") as f:
            plan = json.load(f)

    # 4. Compare each page
    pages_feedback = []
    for i, ss_path in enumerate(screenshots):
        page_num = i + 1
        templates = page1_templates if page_num == 1 else page2_templates
        print(f"  Comparing page {page_num} against {len(templates)} template(s)...")
        feedback = visual_compare(ss_path, templates, page_num=page_num, plan_json=plan)
        feedback["page"] = page_num
        feedback["screenshot"] = str(ss_path)
        pages_feedback.append(feedback)

        vs = feedback.get("visual_score", "?")
        overall = feedback.get("overall", "")
        print(f"    Visual score: {vs}/100 — {overall}")
        for iss in feedback.get("issues", [])[:5]:
            print(f"    ✗ {iss}")
        for imp in feedback.get("improvements", [])[:3]:
            print(f"    → {imp}")

    # 5. Save feedback
    feedback_path = SESSIONS_DIR / session_id / "visual_qa.json"
    with open(feedback_path, "w", encoding="utf-8") as f:
        json.dump(pages_feedback, f, ensure_ascii=False, indent=2)
    print(f"\n  Visual QA saved to {feedback_path}")

    # 6. Summary
    avg_visual = sum(p.get("visual_score", 0) for p in pages_feedback) / len(pages_feedback) if pages_feedback else 0
    all_issues = []
    for p in pages_feedback:
        all_issues.extend(p.get("issues", []))

    summary = {
        "session_id": session_id,
        "num_pages": len(screenshots),
        "avg_visual_score": round(avg_visual, 1),
        "pages": pages_feedback,
        "all_issues": all_issues,
    }
    print(f"\n  Average visual score: {avg_visual:.0f}/100")
    print(sep)
    return summary


def generate_brochure(
    content_path=None,
    description="T\u1ea1o brochure chuy\u00ean nghi\u1ec7p",
    paper_size="bifold",
    language="vi",
    provider="openai",
    timeout=600,
):
    """Call POST /brochure/generate with multipart form data and read SSE stream."""
    url = f"{BASE_URL}/brochure/generate"
    data = {"description": description, "paper_size": paper_size, "language": language, "provider": provider}
    files = {}
    file_handle = None
    if content_path:
        abs_path = Path(content_path).resolve()
        if not abs_path.exists():
            raise FileNotFoundError(f"Content file not found: {abs_path}")
        file_handle = open(abs_path, "rb")
        files["content_file"] = (abs_path.name, file_handle, "application/octet-stream")

    sep = "=" * 70
    print(f"\n{sep}\n  BROCHURE GENERATION\n{sep}")
    print(f"  Content : {content_path or '(none)'}")
    print(f"  Paper   : {paper_size}")
    print(f"  Language: {language}")
    print(f"  Provider: {provider}")
    print(f"{sep}\n")

    start_time = time.monotonic()
    steps_log = []

    try:
        resp = requests.post(url, data=data, files=files if files else None, stream=True, timeout=timeout)
        resp.raise_for_status()
        buffer = ""
        for chunk in resp.iter_content(chunk_size=None, decode_unicode=True):
            if chunk is None:
                continue
            buffer += chunk
            while "\n\n" in buffer:
                event_text, buffer = buffer.split("\n\n", 1)
                for line in event_text.strip().split("\n"):
                    line = line.strip()
                    if not line.startswith("data: "):
                        continue
                    json_str = line[6:]
                    try:
                        payload = json.loads(json_str)
                    except json.JSONDecodeError:
                        print(f"  [WARN] Bad JSON: {json_str[:120]}")
                        continue
                    step = payload.get("step", "?")
                    status = payload.get("status", "?")
                    label = payload.get("label", "")
                    event_data = payload.get("data")
                    elapsed = time.monotonic() - start_time
                    icons = {"running": "...", "completed": "[OK]", "error": "[ERR]", "done": "[DONE]", "skipped": "[SKIP]"}
                    icon = icons.get(status, "   ")
                    print(f"  {icon} Step {step}: {label}  ({elapsed:.1f}s)")
                    steps_log.append({"step": step, "status": status, "label": label, "elapsed_s": round(elapsed, 1)})
                    if status == "error":
                        err_msg = event_data.get("error", "") if event_data else ""
                        print(f"\n  [ERROR] {err_msg}\n")
                        return {"error": err_msg, "steps": steps_log, "elapsed_s": round(elapsed, 1)}
                    if status == "done":
                        result_data = event_data or {}
                        total_elapsed = round(time.monotonic() - start_time, 1)
                        result_data["steps"] = steps_log
                        result_data["elapsed_s"] = total_elapsed
                        print(f"\n  Completed in {total_elapsed}s")
                        print(f"  Brochure ID : {result_data.get('brochure_id')}")
                        print(f"  Preview URL : {result_data.get('preview_url')}")
                        return result_data
    except requests.exceptions.ConnectionError:
        print(f"\n  [ERROR] Cannot connect to {url}")
        print("  Make sure backend is running: cd backend && python -m uvicorn main:app")
        sys.exit(1)
    except requests.exceptions.Timeout:
        print(f"\n  [ERROR] Request timed out after {timeout}s")
        return {"error": f"Timeout after {timeout}s", "steps": steps_log, "elapsed_s": round(time.monotonic() - start_time, 1)}
    except (requests.exceptions.ChunkedEncodingError, requests.exceptions.ConnectionError) as e:
        elapsed = round(time.monotonic() - start_time, 1)
        print(f"\n  [ERROR] Connection lost after {elapsed}s: {e}")
        return {"error": f"Connection lost: {e}", "steps": steps_log, "elapsed_s": elapsed}
    finally:
        if file_handle:
            file_handle.close()

    total_elapsed = round(time.monotonic() - start_time, 1)
    print(f"\n  [WARN] Stream ended without done event ({total_elapsed}s)")
    return {"error": "Stream ended without done", "steps": steps_log, "elapsed_s": total_elapsed}


def evaluate_brochure(session_id):
    """Read brochure.html and page_plan.json, analyze quality metrics."""
    session_dir = SESSIONS_DIR / session_id
    html_path = session_dir / "brochure.html"
    plan_path = session_dir / "page_plan.json"

    if not html_path.exists():
        return {"error": f"brochure.html not found in {session_dir}"}

    sep = "=" * 70
    dash = chr(9472) * 50
    print(f"\n{sep}\n  BROCHURE EVALUATION\n{sep}")
    print(f"  Session: {session_id}")
    print(f"  HTML   : {html_path}")

    plan = {}
    if plan_path.exists():
        with open(plan_path, "r", encoding="utf-8") as f:
            plan = json.load(f)
        tp = plan.get("total_pages", "?")
        print(f"  Plan   : {plan_path}  ({tp} pages)")
    else:
        print("  Plan   : (not found)")

    file_size = html_path.stat().st_size
    print(f"  HTML size: {file_size / 1024 / 1024:.1f} MB")

    with open(html_path, "r", encoding="utf-8", errors="replace") as f:
        raw_html = f.read()

    num_ai_images = len(re.findall(
        r'<img[^>]+src="data:image/[^"]*base64,[^"]*"', raw_html, re.IGNORECASE
    ))
    html = re.sub(r'(src="data:image/[^;]+;base64,)[^"]*"', r'\1__BASE64__"', raw_html)
    del raw_html

    scores = {
        "session_id": session_id,
        "file_size_mb": round(file_size / 1024 / 1024, 2),
        "timestamp": datetime.now().isoformat(),
    }

    pages_html = re.split(r'<section[^>]*class="page"', html)
    pages_html = pages_html[1:]

    page_word_counts = []
    for i, page_src in enumerate(pages_html, 1):
        text_only = re.sub(r'<[^>]+>', ' ', page_src)
        text_only = re.sub(r'&[a-z]+;', ' ', text_only)
        text_only = re.sub(r'__BASE64__', '', text_only)
        words = [w for w in text_only.split() if len(w) > 0]
        total_words = len(words)

        panels_src = re.split(r'class="panel"', page_src)
        panel_counts = []
        if len(panels_src) > 1:
            for j, psrc in enumerate(panels_src[1:]):
                pt = re.sub(r'<[^>]+>', ' ', psrc)
                pt = re.sub(r'&[a-z]+;', ' ', pt)
                pt = re.sub(r'__BASE64__', '', pt)
                pw = len([w for w in pt.split() if len(w) > 0])
                side = "left" if j == 0 else "right"
                panel_counts.append({"panel": side, "words": pw})

        page_info = {"page": i, "total_words": total_words}
        if panel_counts:
            page_info["panels"] = panel_counts
        page_word_counts.append(page_info)

    scores["word_counts"] = page_word_counts
    total_words_all = sum(p["total_words"] for p in page_word_counts)
    scores["total_words"] = total_words_all

    font_sizes_found = re.findall(
        r'font-size\s*:\s*([\d.]+(?:pt|px|em|rem|mm|%))', html, re.IGNORECASE
    )
    font_counter = Counter(font_sizes_found)
    scores["font_sizes"] = dict(font_counter.most_common(20))

    scores["ai_images_count"] = num_ai_images
    external_imgs = re.findall(r'<img[^>]+src="(?!data:)[^"]*"', html, re.IGNORECASE)
    scores["external_images_count"] = len(external_imgs)

    qr_img_tags = re.findall(r'<img[^>]+(?:qr|qrcode)[^>]*>', html, re.IGNORECASE)
    qr_text_ph = re.findall(r'\[QR\s*code\]|\[QR\]|\bQR code\b', html, re.IGNORECASE)
    scores["qr_code"] = {
        "has_qr_img": len(qr_img_tags) > 0,
        "qr_img_count": len(qr_img_tags),
        "text_placeholders": len(qr_text_ph),
    }

    visible_debug_labels = re.findall(
        r'>([^<]*(?:Outside|Inside)\s*[\u2022\u00b7]\s*(?:Back|Front|Left|Right)[^<]*)<',
        html, re.IGNORECASE,
    )
    scores["debug_labels"] = {"count": len(visible_debug_labels), "found": visible_debug_labels[:5]}

    padding_values = re.findall(r'padding\s*:\s*([^;}{]+)', html, re.IGNORECASE)
    padding_counter = Counter(p.strip() for p in padding_values)
    scores["padding_values"] = dict(padding_counter.most_common(10))

    num_sections = len(re.findall(r'<section', html, re.IGNORECASE))
    num_cards = len(re.findall(r'class="[^"]*(?:card|glass|feat(?:ure)?-?item|grid-item)[^"]*"', html, re.IGNORECASE))
    bullet_chars = '\u2022\u25cf\u25a0\u25b8\u25b9\u25ba\u25bb\u27a4\u2192\u2b95'
    num_bullets = len(re.findall('[' + bullet_chars + ']|<li', html))
    num_dividers = len(re.findall(r'class="[^"]*rule[^"]*"', html, re.IGNORECASE))
    num_headings = len(re.findall(r'class="[^"]*h[123][^"]*"', html, re.IGNORECASE))

    scores["structure"] = {
        "sections": num_sections, "cards": num_cards, "bullets": num_bullets,
        "dividers": num_dividers, "headings": num_headings,
    }

    all_classes = re.findall(r'class="([^"]*)"', html)
    class_list = []
    for cls_str in all_classes:
        class_list.extend(cls_str.split())
    class_counter = Counter(class_list)
    scores["top_css_classes"] = dict(class_counter.most_common(20))

    grow_elements = len(re.findall(r'class="[^"]*\bgrow\b[^"]*"', html, re.IGNORECASE))
    scores["spacer_elements"] = grow_elements

    score_total = 0.0
    score_max = 100.0
    issues = []

    avg_wpp = total_words_all / max(len(page_word_counts), 1)
    if avg_wpp >= 100:
        score_total += 20
    elif avg_wpp >= 50:
        score_total += 15
    else:
        score_total += 5
        issues.append(f"Low word count: avg {avg_wpp:.0f} words/page")

    if num_ai_images >= 3:
        score_total += 15
    elif num_ai_images >= 1:
        score_total += 10
    else:
        issues.append("No AI images embedded")

    if len(visible_debug_labels) == 0:
        score_total += 15
    else:
        issues.append(f"Debug labels found: {visible_debug_labels[:3]}")

    if num_cards >= 4:
        score_total += 15
    elif num_cards >= 2:
        score_total += 10
    else:
        score_total += 5
        issues.append(f"Few card elements: {num_cards}")

    if num_bullets >= 8:
        score_total += 10
    elif num_bullets >= 3:
        score_total += 7
    else:
        score_total += 3
        issues.append(f"Few bullets/list items: {num_bullets}")

    unique_font_sizes = len(font_counter)
    if unique_font_sizes >= 5:
        score_total += 10
    elif unique_font_sizes >= 3:
        score_total += 7
    else:
        score_total += 3
        issues.append(f"Limited font size variety: {unique_font_sizes} sizes")

    if grow_elements <= 4:
        score_total += 15
    elif grow_elements <= 8:
        score_total += 10
    else:
        score_total += 5
        issues.append(f"Many spacer elements: {grow_elements} (possible sparse content)")

    # ── NEW: CSS unit checks (gap/margin in mm = bad) ──
    gap_mm_matches = re.findall(r'gap\s*:\s*([\d.]+)\s*mm', html, re.IGNORECASE)
    margin_mm_matches = re.findall(r'margin(?:-bottom|-top)?\s*:\s*([\d.]+)\s*mm', html, re.IGNORECASE)
    # Filter: page-level padding (15mm) is OK, but gap/margin should be px
    bad_gap_mm = [g for g in gap_mm_matches]  # all gap:mm are bad
    scores["css_units"] = {
        "gap_mm_count": len(bad_gap_mm),
        "gap_mm_values": bad_gap_mm[:10],
        "margin_mm_count": len(margin_mm_matches),
    }
    if bad_gap_mm:
        issues.append(f"CSS gap uses mm ({len(bad_gap_mm)}x): {bad_gap_mm[:5]} — should be px")
        score_total -= 10

    # ── NEW: Placeholder text detection ──
    placeholder_patterns = [
        (r'\[Logo\]', "[Logo]"),
        (r'\[—\]|\[–\]', "[—]"),
        (r'\[Đơn vị[^\]]*\]', "[Đơn vị]"),
        (r'\[Thông tin[^\]]*\]', "[Thông tin]"),
        (r'\[Địa chỉ\]', "[Địa chỉ]"),
        (r'\[Điện thoại\]', "[Điện thoại]"),
        (r'\[Email\]', "[Email]"),
        (r'\[Website\]', "[Website]"),
    ]
    placeholder_found = []
    for pattern, label in placeholder_patterns:
        count = len(re.findall(pattern, html, re.IGNORECASE))
        if count > 0:
            placeholder_found.append(f"{label}×{count}")
    scores["placeholders"] = placeholder_found
    if placeholder_found:
        issues.append(f"Placeholder text found: {', '.join(placeholder_found)}")
        score_total -= 15

    # ── NEW: Duplicate content detection ──
    # Extract text blocks >20 chars, find duplicates
    text_blocks = re.findall(r'>([^<]{20,})<', html)
    text_blocks_clean = [re.sub(r'\s+', ' ', t.strip()) for t in text_blocks]
    block_counter = Counter(text_blocks_clean)
    duplicates = {t: c for t, c in block_counter.items() if c > 1 and len(t) > 30}
    scores["duplicate_content"] = {
        "count": len(duplicates),
        "samples": list(duplicates.keys())[:3],
    }
    if duplicates:
        issues.append(f"Duplicate content blocks: {len(duplicates)}")
        score_total -= 10

    # ── NEW: Structural labels detection ──
    structural_labels = re.findall(
        r'>([^<]*(?:VISUAL REFERENCE|OUTSIDE\s*[•·]\s*|INSIDE\s*[•·]\s*|Page \d+ of \d+)[^<]*)<',
        html, re.IGNORECASE,
    )
    scores["structural_labels"] = structural_labels[:5]
    if structural_labels:
        issues.append(f"Structural labels visible: {structural_labels[:3]}")
        score_total -= 10

    # ── AI image as background-image vs <img> ──
    bg_image_ai = len(re.findall(r'background-image\s*:\s*url\([^)]*data:image', html, re.IGNORECASE))
    img_tag_ai = num_ai_images  # already counted above
    scores["ai_image_usage"] = {
        "as_background": bg_image_ai,
        "as_img_tag": img_tag_ai,
        "total": bg_image_ai + img_tag_ai,
    }

    # ── Page fill check: detect panels with wallpaper backgrounds ──
    panel_divs = re.findall(r'<div[^>]*class="[^"]*panel[^"]*"[^>]*>', html, re.IGNORECASE)
    # Check both inline background-image AND data-wallpaper divs (injected programmatically)
    panels_with_inline_bg = len(re.findall(r'<div[^>]*class="[^"]*panel[^"]*"[^>]*style="[^"]*background-image', html, re.IGNORECASE))
    wallpaper_divs = len(re.findall(r'data-wallpaper="true"', html, re.IGNORECASE))
    panels_with_bg = max(panels_with_inline_bg, wallpaper_divs)
    panels_total = max(len(panel_divs), 1)
    bg_coverage = panels_with_bg / panels_total if panels_total > 0 else 0
    scores["page_fill"] = {
        "panels_total": len(panel_divs),
        "panels_with_wallpaper": panels_with_bg,
        "coverage_pct": round(bg_coverage * 100),
    }

    # ── Instructional placeholder text ──
    instructional_patterns = [
        (r'Vui lòng cập nhật[^<]*', "Vui lòng cập nhật"),
        (r'Gợi ý sử dụng[^<]*', "Gợi ý sử dụng"),
        (r'Tên đơn vị\s*/?\s*công ty', "Tên đơn vị / công ty"),
        (r'bổ sung địa chỉ[^<]*', "bổ sung địa chỉ"),
    ]
    instructional_found = []
    for pattern, label in instructional_patterns:
        cnt = len(re.findall(pattern, html, re.IGNORECASE))
        if cnt > 0:
            instructional_found.append(f"{label}×{cnt}")
    scores["instructional_text"] = instructional_found
    if instructional_found:
        issues.append(f"Instructional placeholder text: {', '.join(instructional_found)}")
        score_total -= 15

    # ── Theme detection: check BACKGROUND colors only ──
    bg_colors = re.findall(r'background(?:-color)?\s*:\s*[^;]*#([0-9a-fA-F]{6})', html, re.IGNORECASE)
    # Also check gradient stops
    bg_gradients = re.findall(r'gradient\([^)]*#([0-9a-fA-F]{6})', html, re.IGNORECASE)
    bg_hex = bg_colors + bg_gradients
    dark_bg = sum(1 for h in bg_hex if int(h[:2], 16) < 0x40 and int(h[2:4], 16) < 0x40)
    light_bg = sum(1 for h in bg_hex if int(h[:2], 16) > 0xA0 or int(h[2:4], 16) > 0xA0)
    # Page-level section backgrounds are most important
    page_bgs = re.findall(r'\.page[^{]*\{[^}]*background[^;]*#([0-9a-fA-F]{6})', html, re.IGNORECASE | re.DOTALL)
    for h in page_bgs:
        if int(h[:2], 16) > 0xA0:
            light_bg += 5  # Heavy weight for page backgrounds
        elif int(h[:2], 16) < 0x40:
            dark_bg += 5
    theme = "dark" if dark_bg > light_bg else "light"
    scores["theme"] = theme

    # ══════════════════════════════════════════════════════════════════════
    # NEW QUALITY CHECKS — penalize real visual problems
    # ══════════════════════════════════════════════════════════════════════

    # ── INFO: Theme detection (no penalty — both dark and light are acceptable) ──
    panel_bg_colors = re.findall(
        r'class="[^"]*panel[^"]*"[^>]*style="[^"]*background(?:-color)?\s*:\s*(?:(?:linear-gradient\([^)]*)|[^;]*)#([0-9a-fA-F]{6})',
        html, re.IGNORECASE,
    )
    section_bg_colors = re.findall(
        r'class="[^"]*page[^"]*"[^>]*style="[^"]*background(?:-color)?\s*:\s*[^;]*#([0-9a-fA-F]{6})',
        html, re.IGNORECASE,
    )
    direct_bg = panel_bg_colors + section_bg_colors
    dark_direct = sum(1 for h in direct_bg if int(h[:2], 16) < 0x30 and int(h[2:4], 16) < 0x30 and int(h[4:6], 16) < 0x40)
    scores["dark_panel_count"] = dark_direct

    # ── PENALTY: Contact panel missing real contact info (-15) ──
    # Page 1 left panel should have: address/phone/email/website
    contact_has_real_info = False
    contact_keywords_found = []
    if len(pages_html) >= 1:
        page1 = pages_html[0]
        panels_p1 = re.split(r'class="[^"]*panel[^"]*"', page1)
        left_panel_text = ""
        if len(panels_p1) > 1:
            # First panel = left
            left_raw = panels_p1[1]
            # Get text until next panel or end
            if len(panels_p1) > 2:
                left_raw = left_raw[:left_raw.find(panels_p1[2])] if panels_p1[2] in left_raw else left_raw
            left_panel_text = re.sub(r'<[^>]+>', ' ', left_raw)

        # Check for real contact info patterns
        has_phone = bool(re.search(r'(?:\+84|028|0\d{2,3})[\s\-\.]*\d', left_panel_text))
        has_email = bool(re.search(r'[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]', left_panel_text))
        has_address = bool(re.search(r'(?:đường|quận|tp\.|phường|huyện|tầng|số\s+\d|tòa\s+nhà|building)', left_panel_text, re.IGNORECASE))
        has_phone_emoji = bool(re.search(r'📞|☎|📱', left_panel_text))
        has_email_emoji = bool(re.search(r'📧|✉', left_panel_text))
        has_addr_emoji = bool(re.search(r'📍|🏠|🏢', left_panel_text))

        if has_phone or has_phone_emoji:
            contact_keywords_found.append("phone")
        if has_email or has_email_emoji:
            contact_keywords_found.append("email")
        if has_address or has_addr_emoji:
            contact_keywords_found.append("address")

        contact_has_real_info = len(contact_keywords_found) >= 2  # At least 2 of 3

    scores["contact_panel"] = {
        "has_real_info": contact_has_real_info,
        "keywords_found": contact_keywords_found,
    }
    if not contact_has_real_info:
        issues.append(f"Contact panel missing real contact info (found: {contact_keywords_found or 'none'})")
        score_total -= 15

    # ── PENALTY: Text too verbose (-10) ──
    # Check average sentence length (brochure should be concise: 15-25 words/sentence)
    # Strip style/script blocks FIRST, then strip tags
    all_text = re.sub(r'<style[^>]*>.*?</style>', ' ', html, flags=re.DOTALL | re.IGNORECASE)
    all_text = re.sub(r'<script[^>]*>.*?</script>', ' ', all_text, flags=re.DOTALL | re.IGNORECASE)
    all_text = re.sub(r'<[^>]+>', ' ', all_text)
    all_text = re.sub(r'&[a-z]+;', ' ', all_text)
    all_text = re.sub(r'__BASE64__', '', all_text)
    all_text = re.sub(r'data:image/[^"\')\s]+', '', all_text)  # strip base64 data URIs
    all_text = re.sub(r'\s+', ' ', all_text).strip()
    sentences = re.split(r'[.!?。]\s+', all_text)
    sentences = [s.strip() for s in sentences if len(s.strip().split()) >= 5]
    if sentences:
        avg_sentence_len = sum(len(s.split()) for s in sentences) / len(sentences)
        long_sentences = [s for s in sentences if len(s.split()) > 30]
        scores["text_quality"] = {
            "avg_sentence_words": round(avg_sentence_len, 1),
            "long_sentences_count": len(long_sentences),
            "total_sentences": len(sentences),
        }
        if avg_sentence_len > 30:
            issues.append(f"Text too verbose: avg {avg_sentence_len:.0f} words/sentence (target: 15-30)")
            score_total -= 10
        if len(long_sentences) > 5:
            issues.append(f"{len(long_sentences)} sentences over 30 words — not marketing copy")
            score_total -= 5

    # ── PENALTY: Content overflow (text beyond page bounds) (-10) ──
    # Proxy: if total_words > 800 for a bifold, content likely overflows
    if total_words_all > 800 and len(page_word_counts) <= 2:
        issues.append(f"Content likely overflows: {total_words_all} words for {len(page_word_counts)} pages (target: 400-600)")
        score_total -= 10

    # ── PENALTY: No content images (only wallpaper, no frame images) (-10) ──
    # Content images = <img> with data:image that are NOT inside wallpaper divs
    # Wallpaper divs have data-wallpaper="true" and use background-image (not <img>)
    # Logo is typically 1 image; content images should be additional
    content_img_count = num_ai_images  # All <img src="data:image..."> tags
    # Subtract logo images (small, typically width:50px or similar)
    logo_imgs = len(re.findall(r'<img[^>]*src="data:image[^"]*"[^>]*style="[^"]*width:\s*(?:40|50|60)px', html, re.IGNORECASE))
    frame_img_count = max(0, content_img_count - logo_imgs)
    scores["content_images"] = {
        "total_img_tags": content_img_count,
        "logo_images": logo_imgs,
        "frame_images": frame_img_count,
    }
    if frame_img_count < 2 and len(page_word_counts) >= 2:
        issues.append(f"Few content/frame images: {frame_img_count} (need individual images inside cards, not just wallpaper)")
        score_total -= 10

    # Clamp score to 0-100
    score_total = max(0, min(100, score_total))

    scores["composite_score"] = round(score_total, 1)
    scores["max_score"] = score_max
    scores["issues"] = issues

    print(f"\n  {dash}")
    print(f"  SCORE: {score_total:.0f} / {score_max:.0f}")
    print(f"  {dash}")
    print(f"  Total words     : {total_words_all}")
    print(f"  Avg words/page  : {avg_wpp:.0f}")
    print(f"  AI images       : {num_ai_images} (bg:{bg_image_ai} + img:{img_tag_ai})")
    print(f"  Theme           : {theme}")
    print(f"  Cards           : {num_cards}")
    print(f"  Bullets         : {num_bullets}")
    print(f"  Font sizes      : {unique_font_sizes} unique")
    print(f"  Spacers (.grow) : {grow_elements}")
    print(f"  Gap mm (BAD)    : {len(bad_gap_mm)}")
    print(f"  Placeholders    : {len(placeholder_found)}")
    print(f"  Instructional   : {len(instructional_found)}")
    print(f"  Duplicates      : {len(duplicates)}")
    print(f"  Struct labels   : {len(structural_labels)}")
    print(f"  Debug labels    : {len(visible_debug_labels)}")
    print(f"  Wallpaper panels: {panels_with_bg}/{len(panel_divs)}")
    print(f"  Content/frame img: {scores.get('content_images', {}).get('frame_images', '?')}")
    print(f"  Contact info     : {'YES' if scores.get('contact_panel', {}).get('has_real_info') else 'NO'} ({', '.join(scores.get('contact_panel', {}).get('keywords_found', []))})")
    print(f"  Dark panels      : {scores.get('dark_panel_count', 0)}")
    tq = scores.get("text_quality", {})
    if tq:
        print(f"  Avg sentence len : {tq.get('avg_sentence_words', '?')} words (target: 15-25)")
        print(f"  Long sentences   : {tq.get('long_sentences_count', 0)} (>30 words)")

    if issues:
        print("\n  Issues:")
        for iss in issues:
            print(f"    - {iss}")

    for pw_item in page_word_counts:
        panels_str = ""
        if "panels" in pw_item:
            parts = []
            for p in pw_item["panels"]:
                parts.append(f"{p['panel']}: {p['words']}w")
            panels_str = " | " + ", ".join(parts)
        pg = pw_item["page"]
        tw = pw_item["total_words"]
        print(f"  Page {pg}: {tw} words{panels_str}")

    print(f"  {dash}")
    return scores


def compare_with_template(session_id, template_name):
    """Compare generated brochure metrics against a reference template."""
    template_dir = PROJECT_ROOT / "templates" / template_name
    if not template_dir.exists():
        return f"Template not found: {template_dir}"

    gen_scores = evaluate_brochure(session_id)
    if "error" in gen_scores:
        err = gen_scores["error"]
        return f"Cannot evaluate: {err}"

    template_files = list(template_dir.iterdir())
    file_names = [f.name for f in template_files]

    sep = "=" * 70
    cs = gen_scores.get("composite_score", "?")
    ms = gen_scores.get("max_score", "?")
    tw = gen_scores.get("total_words", "?")
    ai = gen_scores.get("ai_images_count", "?")
    ca = gen_scores.get("structure", {}).get("cards", "?")
    bu = gen_scores.get("structure", {}).get("bullets", "?")

    lines = [
        f"\n{sep}",
        f"  COMPARISON: {session_id}  vs  {template_name}",
        sep, "",
        f"  Template files: {', '.join(file_names[:10])}",
        "",
        "  Generated brochure metrics:",
        f"    Score        : {cs} / {ms}",
        f"    Total words  : {tw}",
        f"    AI images    : {ai}",
        f"    Cards        : {ca}",
        f"    Bullets      : {bu}",
        "",
        "  Known template benchmarks (from real brochures):",
        "    Content ratio: 70-80% of page area should be content",
        "    Font hierarchy: min 4-5 distinct sizes",
        "    Images: at least 2-4 per bifold spread",
        "    Decoration/content balance: keep decorative elements < 30%",
        "",
    ]

    issues = gen_scores.get("issues", [])
    if issues:
        lines.append("  Issues to fix:")
        for iss in issues:
            lines.append(f"    - {iss}")
    else:
        lines.append("  No issues detected.")
    lines.append(sep)

    summary = "\n".join(lines)
    print(summary)
    return summary


def save_result(result):
    """Append result dict as a line to results.jsonl."""
    RESULTS_FILE.parent.mkdir(parents=True, exist_ok=True)
    with open(RESULTS_FILE, "a", encoding="utf-8") as f:
        f.write(json.dumps(result, ensure_ascii=False, default=str) + "\n")
    print(f"\n  Results saved to {RESULTS_FILE}")


def run_batch(count, content_path, paper_size, language, provider, batch_label, timeout=600):
    """Generate N brochures and evaluate each. Returns summary."""
    sep = "=" * 70
    print(f"\n{sep}\n  BATCH RUN: {batch_label} ({count} samples)\n{sep}")
    results = []
    for i in range(count):
        print(f"\n  ─── Sample {i+1}/{count} ───")
        gen_result = generate_brochure(
            content_path=content_path,
            description="Tạo brochure chuyên nghiệp",
            paper_size=paper_size,
            language=language,
            provider=provider,
            timeout=timeout,
        )
        entry = {
            "batch": batch_label,
            "sample": i + 1,
            "timestamp": datetime.now().isoformat(),
            "generation": gen_result,
        }
        if "error" in gen_result:
            entry["evaluation"] = {"error": gen_result["error"], "composite_score": 0}
            results.append(entry)
            save_result(entry)
            continue

        session_id = gen_result.get("brochure_id", "")
        entry["brochure_id"] = session_id
        if session_id and (SESSIONS_DIR / session_id).exists():
            eval_scores = evaluate_brochure(session_id)
            entry["evaluation"] = eval_scores
        results.append(entry)
        save_result(entry)

    # Print batch summary
    scores = [r.get("evaluation", {}).get("composite_score", 0) for r in results]
    valid = [s for s in scores if s > 0]
    avg = sum(valid) / len(valid) if valid else 0
    all_issues = []
    for r in results:
        all_issues.extend(r.get("evaluation", {}).get("issues", []))
    issue_counter = Counter(all_issues)

    print(f"\n{sep}\n  BATCH SUMMARY: {batch_label}\n{sep}")
    print(f"  Samples     : {count}")
    print(f"  Avg score   : {avg:.1f}/100")
    print(f"  Min score   : {min(valid) if valid else 0}")
    print(f"  Max score   : {max(valid) if valid else 0}")
    if issue_counter:
        print(f"  Common issues:")
        for iss, cnt in issue_counter.most_common(10):
            print(f"    [{cnt}x] {iss}")
    print(sep)

    return {
        "batch": batch_label,
        "count": count,
        "avg_score": round(avg, 1),
        "min_score": min(valid) if valid else 0,
        "max_score": max(valid) if valid else 0,
        "common_issues": dict(issue_counter.most_common(10)),
        "results": results,
    }


def evaluate_existing_sessions():
    """Re-evaluate all existing sessions with the latest scoring."""
    if not SESSIONS_DIR.exists():
        print("  No sessions directory found.")
        return []
    sessions = sorted([
        d.name for d in SESSIONS_DIR.iterdir()
        if d.is_dir() and (d / "brochure.html").exists()
    ])
    print(f"  Found {len(sessions)} sessions with brochure.html")
    results = []
    for sid in sessions:
        scores = evaluate_brochure(sid)
        results.append(scores)
    return results


def main():
    parser = argparse.ArgumentParser(
        description="Automated brochure generation & evaluation",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog=(
            "Examples:\n"
            "  python tests/auto_test.py contents/file.docx\n"
            "  python tests/auto_test.py --batch 5 --batch-label v1\n"
            "  python tests/auto_test.py --session SESSION_ID\n"
            "  python tests/auto_test.py --re-eval\n"
        ),
    )
    parser.add_argument("content", nargs="?", default=None, help="Path to content file (.docx/.txt)")
    parser.add_argument("--content", dest="content_flag", default=None, help="Content file path (flag)")
    parser.add_argument("--description", "-d", default="Tạo brochure chuyên nghiệp", help="Description")
    parser.add_argument("--paper-size", "-p", default="bifold", help="Paper size (default: bifold)")
    parser.add_argument("--language", "-l", default="vi", help="Language (default: vi)")
    parser.add_argument("--provider", default="openai", help="LLM provider (default: openai)")
    parser.add_argument("--session", "-s", default=None, help="Existing session ID (skip generation)")
    parser.add_argument("--template", "-t", default=None, help="Template name for comparison")
    parser.add_argument("--timeout", type=int, default=600, help="API timeout seconds (default: 600)")
    parser.add_argument("--batch", type=int, default=0, help="Generate N brochures in batch mode")
    parser.add_argument("--batch-label", default="", help="Label for batch run (e.g. v1, v2)")
    parser.add_argument("--re-eval", action="store_true", help="Re-evaluate all existing sessions")
    parser.add_argument("--visual-qa", action="store_true", help="Run visual QA (screenshot + compare with templates)")
    parser.add_argument("--visual-qa-only", default=None, help="Run visual QA on existing session (no generation)")

    args = parser.parse_args()
    content_path = args.content or args.content_flag

    # Visual QA only mode
    if args.visual_qa_only:
        vqa = run_visual_qa(args.visual_qa_only, template_name=args.template)
        save_result({"type": "visual_qa", **vqa})
        sys.exit(0 if vqa.get("avg_visual_score", 0) >= 50 else 1)

    # Re-evaluate mode
    if args.re_eval:
        results = evaluate_existing_sessions()
        scores = [r.get("composite_score", 0) for r in results if "error" not in r]
        if scores:
            print(f"\n  Re-eval: {len(scores)} sessions, avg={sum(scores)/len(scores):.1f}, min={min(scores)}, max={max(scores)}")
        sys.exit(0)

    # Batch mode
    if args.batch > 0:
        if content_path is None:
            default_content = PROJECT_ROOT / "contents" / "Báo giá_Hệ thống NacroLens.docx"
            if default_content.exists():
                content_path = str(default_content)
        label = args.batch_label or f"batch_{datetime.now().strftime('%Y%m%d_%H%M%S')}"
        summary = run_batch(
            count=args.batch,
            content_path=content_path,
            paper_size=args.paper_size,
            language=args.language,
            provider=args.provider,
            batch_label=label,
            timeout=args.timeout,
        )
        save_result({"type": "batch_summary", **summary})
        sys.exit(0 if summary["avg_score"] >= 70 else 1)

    # Single mode
    session_id = args.session
    result = {"timestamp": datetime.now().isoformat()}

    if session_id is None:
        if content_path is None:
            default_content = PROJECT_ROOT / "contents" / "Báo giá_Hệ thống NacroLens.docx"
            if default_content.exists():
                content_path = str(default_content)
                print(f"  Using default content: {content_path}")
            else:
                print("  No content file specified and default not found.")
                print("  Usage: python tests/auto_test.py <content_file>")
                sys.exit(1)

        gen_result = generate_brochure(
            content_path=content_path,
            description=args.description,
            paper_size=args.paper_size,
            language=args.language,
            provider=args.provider,
            timeout=args.timeout,
        )
        result["generation"] = gen_result

        if "error" in gen_result:
            err = gen_result["error"]
            print(f"\n  Generation failed: {err}")
            save_result(result)
            sys.exit(1)

        brochure_id = gen_result.get("brochure_id", "")
        session_id = brochure_id
        result["brochure_id"] = brochure_id

    if session_id:
        session_dir = None
        if (SESSIONS_DIR / session_id).exists():
            session_dir = session_id
        else:
            candidates = sorted(SESSIONS_DIR.iterdir())
            for c in candidates:
                if c.is_dir() and c.name.startswith(session_id):
                    session_dir = c.name
                    break

        if session_dir is None:
            print(f"\n  Session directory not found: {session_id}")
            print(f"  Looked in: {SESSIONS_DIR}")
            save_result(result)
            sys.exit(1)

        eval_scores = evaluate_brochure(session_dir)
        result["evaluation"] = eval_scores

        if args.template:
            comparison = compare_with_template(session_dir, args.template)
            result["comparison"] = comparison

        # Visual QA (if requested)
        if args.visual_qa:
            vqa = run_visual_qa(session_dir, template_name=args.template)
            result["visual_qa"] = vqa

    save_result(result)

    composite = result.get("evaluation", {}).get("composite_score", 0)
    if composite >= 70:
        print(f"\n  PASS ({composite}/100)")
        sys.exit(0)
    elif composite >= 50:
        print(f"\n  WARN ({composite}/100)")
        sys.exit(0)
    else:
        print(f"\n  FAIL ({composite}/100)")
        sys.exit(1)


if __name__ == "__main__":
    main()
