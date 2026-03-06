"""Visual audit: screenshot templates, VLM analyze, compare against design principles."""
import asyncio
import base64
import json
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'backend'))
from openai import OpenAI

API_KEY = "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"
client = OpenAI(api_key=API_KEY)

# Bifold dimensions: 279.4mm × 215.9mm → at 96dpi: ~1056×816px
PAGE_W_PX = 1056
PAGE_H_PX = 816

DESIGN_CRITERIA = """
DESIGN PRINCIPLES TO AUDIT AGAINST (from real brochure analysis):

1. CONTENT FILL: Every panel (features/details) must fill 100% — no dead space >15% panel height
2. ILLUSTRATION IMAGES: EVERY feature card MUST have an illustration image (object-fit:cover)
3. SECTION FRAMES: "Tính năng chính" and "Các tính năng ưu việt" must each have visible frame/border
4. CARD TEXT LENGTH: Descriptions should fill 3-5 lines (not too short, not too long)
5. DUAL ACCENT COLORS: Always 2 accent colors (never just 1)
6. NUMBER BADGES: Features should be numbered 01-04/05
7. TYPOGRAPHY HIERARCHY: Title (bold, accent color) > Description (muted) > Caption (faint)
8. SAFE AREA: Card padding ~4-5mm, panel padding 10-14mm from page edges
9. GAP CONSISTENCY: Uniform gap between cards (~3mm), between card components (~2-4mm)
10. BACKGROUND LAYERS: Multiple layers (gradient + glow + pattern) not flat solid color
11. PAGE FILL: No large empty white/dark areas without purpose
12. PROFESSIONAL LOOK: Clean borders, consistent radius, alignment, no broken images
13. IMAGES QUALITY: All images should load properly, no broken placeholders
14. ALTERNATING LAYOUT: Image position alternates L/R between consecutive cards (if using image pattern)
15. BULLETS SECTION: "Các tính năng ưu việt" must have its own frame (border + bg + padding)
"""

TEMPLATES = [
    "test_t1_nacrolens_images.html",
    "test_t2_nacrolens_images.html",
    "test_t3_nacrolens_images.html",
    "test_t4_nacrolens_images.html",
    "test_t5_nacrolens_images.html",
]


async def screenshot_template(template_path: str, output_dir: str) -> list[str]:
    """Screenshot each page of a template using Playwright."""
    from playwright.async_api import async_playwright

    screenshots = []
    file_url = "file:///" + os.path.abspath(template_path).replace("\\", "/")

    async with async_playwright() as p:
        browser = await p.chromium.launch()
        page = await browser.new_page(viewport={"width": PAGE_W_PX, "height": PAGE_H_PX * 2})
        await page.goto(file_url, wait_until="networkidle")
        await page.wait_for_timeout(2000)  # wait for images to render

        # Find all <section class="page"> elements
        pages = await page.query_selector_all("section.page")
        for i, section in enumerate(pages):
            ss_path = os.path.join(output_dir, f"{os.path.basename(template_path).replace('.html', '')}_page{i+1}.png")
            await section.screenshot(path=ss_path)
            screenshots.append(ss_path)
            print(f"  Screenshot: {os.path.basename(ss_path)}")

        await browser.close()

    return screenshots


def vlm_audit(screenshot_path: str, template_name: str, page_num: int) -> dict:
    """Send screenshot to GPT-5.2 Vision for detailed audit."""
    with open(screenshot_path, "rb") as f:
        img_b64 = base64.b64encode(f.read()).decode()

    prompt = f"""You are a SENIOR print design QA expert auditing a bifold brochure template.

Template: {template_name}, Page {page_num} ({"Outside: Contact+Cover" if page_num == 1 else "Inside: Features+Details"})

{DESIGN_CRITERIA}

AUDIT THIS SCREENSHOT THOROUGHLY. For EACH of the 15 criteria above, score it 0-10 and explain.

Then provide:
1. Overall score (0-100)
2. TOP 5 most critical issues (be SPECIFIC — reference exact panel, card, section)
3. TOP 5 actionable fixes (specific CSS/HTML changes)
4. What this template does WELL (2-3 points)

Output ONLY valid JSON:
{{
  "template": "{template_name}",
  "page": {page_num},
  "overall_score": <0-100>,
  "criteria_scores": {{
    "content_fill": {{"score": <0-10>, "note": "..."}},
    "illustration_images": {{"score": <0-10>, "note": "..."}},
    "section_frames": {{"score": <0-10>, "note": "..."}},
    "card_text_length": {{"score": <0-10>, "note": "..."}},
    "dual_accent": {{"score": <0-10>, "note": "..."}},
    "number_badges": {{"score": <0-10>, "note": "..."}},
    "typography_hierarchy": {{"score": <0-10>, "note": "..."}},
    "safe_area": {{"score": <0-10>, "note": "..."}},
    "gap_consistency": {{"score": <0-10>, "note": "..."}},
    "background_layers": {{"score": <0-10>, "note": "..."}},
    "page_fill": {{"score": <0-10>, "note": "..."}},
    "professional_look": {{"score": <0-10>, "note": "..."}},
    "images_quality": {{"score": <0-10>, "note": "..."}},
    "alternating_layout": {{"score": <0-10>, "note": "..."}},
    "bullets_frame": {{"score": <0-10>, "note": "..."}}
  }},
  "critical_issues": ["issue 1", "issue 2", "issue 3", "issue 4", "issue 5"],
  "actionable_fixes": ["fix 1", "fix 2", "fix 3", "fix 4", "fix 5"],
  "strengths": ["strength 1", "strength 2"]
}}"""

    try:
        resp = client.chat.completions.create(
            model="gpt-5.2",
            messages=[
                {"role": "developer", "content": "You are a strict print design QA expert. Output only valid JSON."},
                {"role": "user", "content": [
                    {"type": "text", "text": prompt},
                    {"type": "image_url", "image_url": {"url": f"data:image/png;base64,{img_b64}", "detail": "high"}},
                ]},
            ],
            max_completion_tokens=8000,
        )
        raw = (resp.choices[0].message.content or "").strip()
        start = raw.find("{")
        end = raw.rfind("}") + 1
        if start >= 0 and end > start:
            return json.loads(raw[start:end])
        return {"error": "Parse failed", "raw": raw[:500]}
    except Exception as e:
        return {"error": str(e)}


async def main():
    tests_dir = os.path.dirname(__file__)
    ss_dir = os.path.join(tests_dir, "audit_screenshots")
    os.makedirs(ss_dir, exist_ok=True)

    targets = sys.argv[1:] if len(sys.argv) > 1 else TEMPLATES
    all_results = []

    for tpl_name in targets:
        tpl_path = os.path.join(tests_dir, tpl_name)
        if not os.path.exists(tpl_path):
            print(f"\n[SKIP] {tpl_name} not found")
            continue

        print(f"\n{'='*60}")
        print(f"Auditing: {tpl_name}")
        print(f"{'='*60}")

        # Screenshot
        screenshots = await screenshot_template(tpl_path, ss_dir)

        # VLM audit each page
        for i, ss_path in enumerate(screenshots):
            print(f"\n  VLM auditing page {i+1}...")
            result = vlm_audit(ss_path, tpl_name, i + 1)
            all_results.append(result)

            score = result.get("overall_score", "?")
            print(f"  Score: {score}/100")

            if "critical_issues" in result:
                print(f"  Issues:")
                for issue in result["critical_issues"][:3]:
                    print(f"    - {issue}")

            if "actionable_fixes" in result:
                print(f"  Fixes:")
                for fix in result["actionable_fixes"][:3]:
                    print(f"    - {fix}")

    # Save full results
    report_path = os.path.join(tests_dir, "audit_report.json")
    with open(report_path, "w", encoding="utf-8") as f:
        json.dump(all_results, f, indent=2, ensure_ascii=False)
    print(f"\nFull report saved: {report_path}")

    # Summary
    print(f"\n{'='*60}")
    print("SUMMARY")
    print(f"{'='*60}")
    for r in all_results:
        tpl = r.get("template", "?")
        pg = r.get("page", "?")
        score = r.get("overall_score", "?")
        print(f"  {tpl} page {pg}: {score}/100")

        # Show lowest scoring criteria
        criteria = r.get("criteria_scores", {})
        low_scores = sorted(criteria.items(), key=lambda x: x[1].get("score", 10))
        for name, data in low_scores[:3]:
            print(f"    LOW: {name} = {data.get('score', '?')}/10 — {data.get('note', '')[:80]}")


if __name__ == "__main__":
    asyncio.run(main())
