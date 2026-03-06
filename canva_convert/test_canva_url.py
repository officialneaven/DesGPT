"""
Test: Canva URL → Clone HTML + DOM Extract → Skeleton Template.

Supports:
  - Published Canva sites (*.canva.site) — no auth needed
  - Canva editor URLs — needs cookies.json

Usage:
    python tests/test_canva_url.py https://anhtutran.my.canva.site/
    python tests/test_canva_url.py https://anhtutran.my.canva.site/blue-red-geometric-finance-consult-bifold-brochure
    python tests/test_canva_url.py https://www.canva.com/design/XXX/edit --cookies cookies.json

Options:
    --clone-only   Only clone the HTML (don't generate skeleton template)
    --paper SIZE   Paper size (default: bifold)
    --cookies FILE Cookie file for editor URLs
"""

import asyncio
import json
import os
import sys
import webbrowser

sys.path.insert(0, os.path.dirname(__file__))


async def main():
    if len(sys.argv) < 2:
        print("Usage:")
        print("  python test_canva_url.py <canva_url> [--clone-only] [--paper SIZE]")
        sys.exit(1)

    url = sys.argv[1]
    cookies_file = None
    paper_size = "bifold"
    clone_only = "--clone-only" in sys.argv

    for i, arg in enumerate(sys.argv):
        if arg == "--cookies" and i + 1 < len(sys.argv):
            cookies_file = sys.argv[i + 1]
        if arg == "--paper" and i + 1 < len(sys.argv):
            paper_size = sys.argv[i + 1]

    output_dir = os.path.join(os.path.dirname(__file__), "..", "templates", "canva_captures")
    is_editor = "canva.com/design/" in url

    print(f"{'='*60}")
    print(f"  Canva URL → {'Clone' if clone_only else 'Clone + Skeleton Template'}")
    print(f"{'='*60}")
    print(f"  URL: {url}")
    print(f"  Mode: {'Editor (needs cookies)' if is_editor else 'Published site'}")
    print(f"  Paper: {paper_size}")
    print(f"{'='*60}\n")

    from template_converter import scrape_canva_url, convert_canva_url

    # Step 1: Scrape — screenshot + DOM extraction + HTML clone
    print("[1/3] Scraping Canva page (screenshot + DOM + clone)...")
    scrape_result = await scrape_canva_url(url, cookies_file, output_dir)

    images = scrape_result["images"]
    dom_data = scrape_result["dom_data"]
    cloned_html = scrape_result["cloned_html"]

    page_clones = scrape_result.get("page_clones", [])
    stats = dom_data.get("stats", {})
    total_ss = sum(len(img[1]) for img in images)
    print(f"  Pages scraped: {len(images)}")
    print(f"  Screenshots: {total_ss / 1024:.1f} KB total")
    print(f"  DOM: {stats.get('textCount', 0)} texts, {stats.get('imageCount', 0)} images, "
          f"{stats.get('bgCount', 0)} backgrounds, {stats.get('shapeCount', 0)} shapes")
    print(f"  Clone HTML: {len(cloned_html) / 1024:.1f} KB")

    clone_path = os.path.join(output_dir, "canva_clone.html")
    print(f"\n  Clone saved: {clone_path}")

    # Show text elements per page
    pages = dom_data.get("pages", None)
    if pages:
        for pg in pages:
            pg_texts = pg.get("texts", [])
            print(f"\n  Page {pg['page_num']} texts ({len(pg_texts)}):")
            for t in pg_texts[:10]:
                text_preview = t["text"][:60] + ("..." if len(t["text"]) > 60 else "")
                print(f'    [{t["x"]},{t["y"]} {t["w"]}x{t["h"]}] {t.get("fontSize", "?")} — "{text_preview}"')
            if len(pg_texts) > 10:
                print(f"    ... and {len(pg_texts) - 10} more")
    else:
        texts = dom_data.get("texts", [])
        if texts:
            print(f"\n  Text elements ({len(texts)}):")
            for t in texts[:15]:
                text_preview = t["text"][:60] + ("..." if len(t["text"]) > 60 else "")
                print(f'    [{t["x"]},{t["y"]} {t["w"]}x{t["h"]}] {t.get("fontSize", "?")} — "{text_preview}"')
            if len(texts) > 15:
                print(f"    ... and {len(texts) - 15} more")

    if clone_only:
        # Just open the clone in browser
        abs_path = os.path.abspath(clone_path)
        webbrowser.open("file:///" + abs_path.replace("\\", "/"))
        print(f"\n  Opened clone in browser: {clone_path}")
        print(f"{'='*60}")
        return

    # Step 2+3: Convert to skeleton template (with DOM data for precision)
    print("\n[2/3] Analyzing design + generating skeleton (with DOM data)...")

    def on_progress(step, msg):
        print(f"  [{step.upper():>10}] {msg}")

    from template_converter import convert_canva_export

    extra = images[1:] if len(images) > 1 else None
    result = await convert_canva_export(
        file_data=images[0][1],
        file_type="png",
        paper_size=paper_size,
        dom_data=dom_data,
        extra_images=extra,
        on_progress=on_progress,
    )

    print(f"\n{'='*60}")
    print(f"  RESULT")
    print(f"{'='*60}")
    print(f"  Template ID: {result['template_id']}")
    print(f"  Valid: {result['validation']['valid']}")
    print(f"  Pages: {result['validation']['page_count']}")
    print(f"  HTML: {result['validation']['char_count']} chars")
    print(f"  Text placeholders: {len(result['placeholders']['text'])}")
    print(f"  Image placeholders: {len(result['placeholders']['image'])}")
    print(f"  Theme: {result['design_analysis'].get('theme')}")

    # Open both clone and template
    template_path = result["template_path"]
    webbrowser.open("file:///" + os.path.abspath(clone_path).replace("\\", "/"))
    webbrowser.open("file:///" + os.path.abspath(template_path).replace("\\", "/"))
    print(f"\n  Clone: {clone_path}")
    print(f"  Template: {template_path}")
    print(f"{'='*60}")


if __name__ == "__main__":
    asyncio.run(main())
