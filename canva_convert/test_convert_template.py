"""
Quick test for Canva → Skeleton Template conversion.

Usage:
    python tests/test_convert_template.py <path_to_canva_export.pdf>
    python tests/test_convert_template.py <path_to_canva_export.png>

Example:
    python tests/test_convert_template.py "D:/Downloads/my_canva_design.pdf"
"""

import asyncio
import json
import sys
import os

# Add backend to path
sys.path.insert(0, os.path.dirname(__file__))


async def main():
    if len(sys.argv) < 2:
        print("Usage: python test_convert_template.py <file.pdf|png|jpg>")
        print("\nExport from Canva: Share → Download → PDF Print or PNG")
        sys.exit(1)

    file_path = sys.argv[1]
    if not os.path.exists(file_path):
        print(f"File not found: {file_path}")
        sys.exit(1)

    ext = os.path.splitext(file_path)[1].lower().lstrip(".")
    if ext == "jpeg":
        ext = "jpg"
    if ext not in ("pdf", "png", "jpg"):
        print(f"Unsupported format: .{ext}. Use PDF, PNG, or JPG.")
        sys.exit(1)

    paper_size = "bifold"
    if len(sys.argv) >= 3:
        paper_size = sys.argv[2]

    print(f"{'='*60}")
    print(f"  Canva → Skeleton Template Converter")
    print(f"{'='*60}")
    print(f"  File: {file_path}")
    print(f"  Type: {ext}")
    print(f"  Paper: {paper_size}")
    print(f"{'='*60}\n")

    with open(file_path, "rb") as f:
        file_data = f.read()
    print(f"File size: {len(file_data) / 1024:.1f} KB\n")

    from template_converter import convert_canva_export

    def on_progress(step, msg):
        print(f"  [{step.upper():>10}] {msg}")

    result = await convert_canva_export(
        file_data=file_data,
        file_type=ext,
        paper_size=paper_size,
        on_progress=on_progress,
    )

    print(f"\n{'='*60}")
    print(f"  RESULT")
    print(f"{'='*60}")
    print(f"  Template ID: {result['template_id']}")
    print(f"  Path: {result['template_path']}")
    print(f"  Valid: {result['validation']['valid']}")
    if result['validation']['issues']:
        print(f"  Issues: {result['validation']['issues']}")
    print(f"  Pages: {result['validation']['page_count']}")
    print(f"  HTML size: {result['validation']['char_count']} chars")
    print(f"\n  Text placeholders ({len(result['placeholders']['text'])}):")
    for ph in result['placeholders']['text']:
        print(f"    {ph}")
    print(f"\n  Image placeholders ({len(result['placeholders']['image'])}):")
    for ph in result['placeholders']['image']:
        print(f"    {ph}")

    print(f"\n  Design analysis:")
    analysis = result['design_analysis']
    print(f"    Theme: {analysis.get('theme')}")
    print(f"    Features: {analysis.get('features_count')}")
    css = analysis.get('css_variables', {})
    print(f"    Colors: bg={css.get('bg_1')}, accent={css.get('accent_1')}/{css.get('accent_2')}")

    # Save analysis to JSON for debugging
    debug_path = os.path.splitext(file_path)[0] + "_analysis.json"
    with open(debug_path, "w", encoding="utf-8") as f:
        json.dump(result['design_analysis'], f, indent=2, ensure_ascii=False)
    print(f"\n  Analysis saved: {debug_path}")

    print(f"\n{'='*60}")
    print(f"  Template ready! Use template_id={result['template_id']} in brochure generation.")
    print(f"{'='*60}")


if __name__ == "__main__":
    asyncio.run(main())
