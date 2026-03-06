"""
Template Converter — Convert Canva export (PDF/PNG/URL) to skeleton template.

Pipeline:
  1. PDF → images (PyMuPDF) or accept PNG directly, or URL → screenshot + DOM extraction
  2. GPT-5.2 Vision → design analysis (colors, layout, typography, layers) + DOM data
  3. GPT-5.2 → generate skeleton HTML with __PLACEHOLDER__ markers
  4. Validate skeleton HTML
  5. Register as new skeleton template
"""

import base64
import json
import logging
import os
import re
from typing import Callable, Optional

logger = logging.getLogger(__name__)

OPENAI_API_KEY = os.environ.get(
    "OPENAI_API_KEY",
    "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",
)

SKELETON_DIR = os.path.join(os.path.dirname(__file__), "..", "templates", "skeleton")

# Paper size presets (mm)
PAPER_SIZES = {
    "bifold": (279.4, 215.9),
    "a4_portrait": (210, 297),
    "a4_landscape": (297, 210),
    "a5": (148, 210),
    "dl": (99, 210),
    "trifold": (279, 216),
}

# Reference template path (golden example)
REFERENCE_TEMPLATE = os.path.join(SKELETON_DIR, "Style 1", "bifold_template_1.html")

# ──────────────────────────────────────────────────────────────────────────────
# Prompts
# ──────────────────────────────────────────────────────────────────────────────

SKELETON_ANALYSIS_PROMPT = """You are a professional UI/UX designer analyzing a brochure template for EXACT HTML/CSS recreation.

Your job: describe the design so precisely that another developer can recreate it pixel-perfect in HTML/CSS.

Analyze the brochure image(s) and return JSON:

{
  "css_variables": {
    "bg_1": "#hex — primary background",
    "bg_2": "#hex — secondary background",
    "bg_card": "rgba(...) — card bg",
    "accent_1": "#hex — primary accent",
    "accent_2": "#hex — secondary accent",
    "text": "#hex — primary text",
    "text_muted": "rgba(...)",
    "text_faint": "rgba(...)",
    "stroke": "rgba(...)",
    "glass": "rgba(...)"
  },
  "theme": "dark|light",

  "page1_layout": {
    "left": "contact|cover",
    "right": "contact|cover",
    "left_description": "Detailed description of what the left panel looks like — positions, sizes, elements from top to bottom",
    "right_description": "Detailed description of right panel layout"
  },
  "page2_layout": {
    "left": "features|details",
    "right": "features|details",
    "left_description": "Exact layout: how many cards, grid structure, image positions, text alignment, decorative shapes",
    "right_description": "Exact layout description"
  },

  "features_style": "alternating_img|text_only|grid_2x2|grid_2x3|horizontal_cards|vertical_list|icon_cards",
  "features_count": 3,
  "advantages_count": 4,

  "typography": {
    "heading_pt": 28,
    "subheading_pt": 16,
    "body_pt": 10,
    "label_pt": 9,
    "font_family": "font suggestion",
    "heading_weight": "900",
    "heading_transform": "uppercase|none"
  },

  "background_layers": [
    {"name": "layer_name", "css": "exact CSS background value", "position": "which panels/pages"}
  ],

  "decorative_elements": [
    {
      "type": "geometric_shape|diagonal_stripe|circle|triangle|wave|dot_pattern|line_pattern",
      "css_description": "How to recreate with CSS (position, size, color, rotation, clip-path, etc.)",
      "position": "top-left|bottom-right|full-width|etc.",
      "page": "page1|page2|both"
    }
  ],

  "card_style": {
    "shape": "rounded_rect|sharp_rect|circle_icon|no_border",
    "has_image": true,
    "image_position": "left|right|top|background|icon_only",
    "border": "CSS border value or none",
    "shadow": "CSS shadow value or none",
    "background": "CSS background for cards"
  },

  "cover_style": {
    "hero_position": "center|right|left|full_bleed|bottom",
    "hero_size_percent": 50,
    "title_position": "center|top|bottom",
    "title_alignment": "center|left",
    "has_geometric_shapes": true,
    "geometric_description": "describe decorative shapes on cover"
  },

  "contact_style": {
    "icon_style": "circle|square|none|inline",
    "layout": "vertical_list|horizontal|grid",
    "has_qr": true,
    "logo_position": "top|bottom|beside_brand"
  },

  "overall_visual_description": "2-3 sentences describing the overall look and feel — geometric patterns, color blocking, visual hierarchy, unique design elements that make this template distinctive"
}

Be EXTREMELY precise about:
- Decorative geometric shapes (triangles, diagonal stripes, circles, overlapping shapes)
- Color blocking areas (which sections have which background colors)
- Layout proportions (50/50 split? 40/60? asymmetric?)
- Card arrangement (grid? list? staggered?)
- Unique visual elements that distinguish this design from generic templates

Output ONLY valid JSON. No markdown fences."""

SKELETON_GENERATION_SYSTEM = """You are an expert HTML/CSS developer who recreates print brochure designs as pixel-perfect HTML templates.

You will receive:
1. Original design IMAGES — this is your PRIMARY reference for layout
2. A design analysis JSON — extracted colors, typography, layout details
3. A coding convention reference — ONLY for placeholder naming and CSS variable conventions

YOUR GOAL: Recreate the original design's EXACT visual layout in HTML/CSS.
- The HTML layout MUST match the original images — same proportions, positions, shapes, decorative elements
- DO NOT copy the reference template's layout — it's only for coding conventions

CODING CONVENTIONS (from reference — follow these, NOT its layout):
1. CSS variables in :root: --bg-1, --bg-2, --bg-card, --accent-1, --accent-2, --text, --text-muted, --text-faint, --stroke, --glass
2. @page directive with paper dimensions
3. section.page elements with overflow:hidden
4. Content in page_content div
5. Placeholder naming — CRITICAL: use NUMBERED placeholders, NOT literal N:
   - Text: __BRAND_NAME__, __TAGLINE__, __PRODUCT_NAME__, __PRODUCT_SUBTITLE__, __FEAT1_TITLE__, __FEAT1_DESC__, __FEAT2_TITLE__, __FEAT2_DESC__, __FEAT3_TITLE__, __FEAT3_DESC__ (up to FEAT5), __DETAILS_TITLE__, __DETAILS_BODY__, __ADV1_TITLE__, __ADV1_DESC__, __ADV2_TITLE__, __ADV2_DESC__ (up to ADV5), __ADDRESS__, __EMAIL__, __PHONE__, __WEBSITE__, __COPYRIGHT__, __BADGE_TEXT__, __FEATURES_TITLE__, __ADVANTAGES_TITLE__, __DETAILS_TITLE_ACCENT__
   - Images: __LOGO__, __COVER_HERO__, __BG_PAGE1__, __BG_PAGE2__, __FEAT1_IMG__, __FEAT2_IMG__, __FEAT3_IMG__ (up to FEAT5_IMG), __ADV1_IMG__, __ADV2_IMG__ (up to ADV5_IMG), __BADGE_LOGO__, __DETAIL_IMG__
   - NEVER use __FEATN_TITLE__ or __ADVN_IMG__ — always use real numbers: __FEAT1_TITLE__, __FEAT2_TITLE__, __ADV1_IMG__, __ADV2_IMG__ etc.
6. Contact icons: inline SVG with fill="var(--accent-1)"
7. All styles inline (except :root and base rules in <style>)
8. Page dimensions in mm, spacing in px/mm, typography in pt

LAYOUT RECREATION RULES:
- Geometric shapes (triangles, diagonal stripes, circles) → CSS clip-path, border, transform:rotate, or inline SVG
- Color blocking → div with position:absolute and background color
- Diagonal/angled elements → transform:skewY() or clip-path:polygon()
- Overlapping shapes → position:absolute with z-index layering
- Rounded sections → border-radius on containers
- Full-width bars/stripes → position:absolute;width:100%

CRITICAL — EXCLUDE THESE (Canva site UI, NOT part of the brochure):
- Pagination text like "1 / 2", "2 / 2"
- Footer bars with "Terms & Support", "Privacy Policy"
- Navigation arrows (< >) or page nav buttons
- Social media icon rows at the bottom
- Any element that is clearly Canva's site chrome, not the brochure content
- Black footer bars below the design canvas

ANTI-OVERLAP RULES:
- Images MUST NOT overlap each other — stack vertically with proper gaps
- Feature cards: if vertical list, each card height ≤ (available_height / num_features)
- Advantage cards: same rule applies — distribute evenly in available space
- If images are in a column, their total height+gaps must fit within the section

Output ONLY the complete HTML file. No explanations."""


def _get_skeleton_generation_prompt(analysis: dict, paper_size: str, reference_html: str) -> str:
    """Build the user prompt for skeleton HTML generation."""
    w, h = PAPER_SIZES.get(paper_size, (279.4, 215.9))

    return f"""Recreate this brochure design as a skeleton HTML template.

LOOK AT THE IMAGES CAREFULLY — your HTML must match the original design's layout, shapes, and visual structure.

## DESIGN ANALYSIS:
```json
{json.dumps(analysis, indent=2, ensure_ascii=False)}
```

## PAPER SIZE: {w}mm × {h}mm ({paper_size})

## CODING CONVENTION REFERENCE (use naming/variable conventions ONLY, NOT this layout):
```html
{reference_html}
```

## KEY INSTRUCTIONS:
1. RECREATE the layout from the original images — NOT the reference template's layout
2. Match decorative elements: geometric shapes, diagonal stripes, color blocks, circles, triangles
3. Use CSS clip-path/transform for angled/geometric elements
4. Apply exact colors from css_variables in the analysis
5. Create {analysis.get('features_count', 4)} feature cards and {analysis.get('advantages_count', 5)} advantage items
6. Card style must match: {json.dumps(analysis.get('card_style', {}), ensure_ascii=False)}
7. Cover style must match: {json.dumps(analysis.get('cover_style', {}), ensure_ascii=False)}
8. Decorative elements: {json.dumps(analysis.get('decorative_elements', []), ensure_ascii=False)}
9. All __PLACEHOLDER__ markers must be present
10. The result should look like the ORIGINAL DESIGN, not like the reference template

## CRITICAL — PLACEHOLDER NUMBERING:
Each feature card and advantage item MUST have a UNIQUE numbered placeholder. NEVER use literal "N":
- Feature 1: __FEAT1_TITLE__, __FEAT1_DESC__, __FEAT1_IMG__
- Feature 2: __FEAT2_TITLE__, __FEAT2_DESC__, __FEAT2_IMG__
- Feature 3: __FEAT3_TITLE__, __FEAT3_DESC__, __FEAT3_IMG__
- (continue up to Feature {analysis.get('features_count', 4)})
- Advantage 1: __ADV1_TITLE__, __ADV1_DESC__, __ADV1_IMG__
- Advantage 2: __ADV2_TITLE__, __ADV2_DESC__, __ADV2_IMG__
- (continue up to Advantage {analysis.get('advantages_count', 5)})

Output the complete HTML:"""


# ──────────────────────────────────────────────────────────────────────────────
# PDF → Images
# ──────────────────────────────────────────────────────────────────────────────

def _pdf_to_images(pdf_data: bytes, dpi: int = 150) -> list[tuple[str, bytes]]:
    """Convert PDF pages to PNG images using PyMuPDF.

    Returns list of (filename, png_bytes).
    """
    import fitz  # PyMuPDF

    doc = fitz.open(stream=pdf_data, filetype="pdf")
    images = []
    for i, page in enumerate(doc):
        mat = fitz.Matrix(dpi / 72, dpi / 72)
        pix = page.get_pixmap(matrix=mat)
        png_bytes = pix.tobytes("png")
        images.append((f"page_{i + 1}.png", png_bytes))
    doc.close()

    logger.info("PDF converted: %d pages at %d DPI", len(images), dpi)
    return images


# ──────────────────────────────────────────────────────────────────────────────
# URL → Screenshot + DOM Extraction
# ──────────────────────────────────────────────────────────────────────────────

# JavaScript to extract layout elements from Canva's rendered DOM
_DOM_EXTRACT_JS = """
() => {
    const results = {
        viewport: { w: window.innerWidth, h: document.documentElement.scrollHeight },
        texts: [],
        images: [],
        backgrounds: [],
        shapes: [],
        canvasRect: null
    };

    // === STEP 1: Find the actual design canvas area (exclude Canva site chrome) ===
    // Canva published sites have: design canvas + site footer/nav/pagination
    // The canvas is typically the largest content area with position:relative or overflow:hidden
    let canvasTop = 0;
    let canvasBottom = window.innerHeight;
    let canvasLeft = 0;
    let canvasRight = window.innerWidth;

    // Look for the design container — usually a large div with overflow:hidden
    const candidates = document.querySelectorAll('div');
    let bestCanvas = null;
    let bestCanvasArea = 0;
    for (const div of candidates) {
        const r = div.getBoundingClientRect();
        const cs = getComputedStyle(div);
        // Design canvas: large, has overflow hidden, width > 60% viewport
        if (r.width > window.innerWidth * 0.6 && r.height > window.innerHeight * 0.5
            && r.height < window.innerHeight * 0.98
            && (cs.overflow === 'hidden' || cs.overflowY === 'hidden')
            && cs.position !== 'fixed') {
            const area = r.width * r.height;
            if (area > bestCanvasArea) {
                bestCanvas = div;
                bestCanvasArea = area;
            }
        }
    }

    if (bestCanvas) {
        const cr = bestCanvas.getBoundingClientRect();
        canvasTop = Math.round(cr.top + window.scrollY);
        canvasBottom = Math.round(cr.bottom + window.scrollY);
        canvasLeft = Math.round(cr.left);
        canvasRight = Math.round(cr.right);
        results.canvasRect = {
            x: canvasLeft, y: canvasTop,
            w: Math.round(cr.width), h: Math.round(cr.height)
        };
    }

    // Canva UI text patterns to exclude
    const uiPatterns = [
        /^\\d+\\s*\\/\\s*\\d+$/,          // "1 / 2" pagination
        /^terms/i, /^privacy/i,          // footer links
        /^cookie/i, /^support/i,
        /^powered by/i, /^made with/i,
        /^\\s*[‹›<>←→]\\s*$/,            // nav arrows
    ];

    function isCanvaUI(text) {
        return uiPatterns.some(p => p.test(text.trim()));
    }

    function isInsideCanvas(pos) {
        // Element center must be within canvas bounds (with small margin)
        const cx = pos.x + pos.w / 2;
        const cy = pos.y + pos.h / 2;
        const margin = 30;
        return cx >= canvasLeft - margin && cx <= canvasRight + margin
            && cy >= canvasTop - margin && cy <= canvasBottom + margin;
    }

    // === STEP 2: Extract elements (only inside design canvas) ===
    const allElements = document.querySelectorAll('*');

    for (const el of allElements) {
        const rect = el.getBoundingClientRect();
        if (rect.width < 8 || rect.height < 8) continue;

        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden') continue;
        // Skip fixed-position elements (Canva overlays, toolbars)
        if (cs.position === 'fixed') continue;

        const pos = {
            x: Math.round(rect.left),
            y: Math.round(rect.top + window.scrollY),
            w: Math.round(rect.width),
            h: Math.round(rect.height)
        };

        // Skip elements outside design canvas
        if (bestCanvas && !isInsideCanvas(pos)) continue;

        // TEXT — leaf nodes with text content
        if (el.children.length === 0 && el.textContent && el.textContent.trim().length > 0) {
            const text = el.textContent.trim();
            if (text.length > 0 && text.length < 500 && !isCanvaUI(text)) {
                results.texts.push({
                    ...pos,
                    text: text,
                    fontSize: cs.fontSize,
                    fontWeight: cs.fontWeight,
                    color: cs.color,
                    fontFamily: cs.fontFamily.split(',')[0].replace(/['\"]/g, '').trim(),
                    textTransform: cs.textTransform !== 'none' ? cs.textTransform : undefined,
                    textAlign: cs.textAlign,
                    letterSpacing: cs.letterSpacing !== 'normal' ? cs.letterSpacing : undefined,
                    lineHeight: cs.lineHeight
                });
            }
        }

        // IMAGE elements
        if (el.tagName === 'IMG' && el.src) {
            results.images.push({
                ...pos,
                src: el.src.startsWith('data:') ? 'data:...(embedded)' : el.src.substring(0, 200),
                objectFit: cs.objectFit,
                borderRadius: cs.borderRadius !== '0px' ? cs.borderRadius : undefined
            });
        }

        // SVG elements
        if (el.tagName === 'svg' || el.tagName === 'SVG') {
            const fill = el.getAttribute('fill') || '';
            results.shapes.push({
                ...pos,
                type: 'svg',
                fill: fill || undefined,
                viewBox: el.getAttribute('viewBox') || undefined
            });
        }

        // DIV with backgrounds (sections, cards, color blocks)
        if (el.tagName === 'DIV' && pos.w > 50 && pos.h > 30) {
            const bg = cs.backgroundColor;
            const hasBg = bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent';
            const hasBgImg = cs.backgroundImage && cs.backgroundImage !== 'none';
            const hasBorder = cs.borderWidth && !cs.borderWidth.startsWith('0');
            const hasRadius = cs.borderRadius && cs.borderRadius !== '0px';
            const hasShadow = cs.boxShadow && cs.boxShadow !== 'none';

            if (hasBg || hasBgImg || hasBorder || hasRadius || hasShadow) {
                const entry = { ...pos };
                if (hasBg) entry.color = bg;
                if (hasBgImg) {
                    const bgStr = cs.backgroundImage;
                    entry.bgType = bgStr.includes('gradient') ? 'gradient' : 'image';
                    if (entry.bgType === 'gradient') {
                        entry.gradient = bgStr.substring(0, 300);
                    }
                }
                if (hasBorder) entry.border = cs.border;
                if (hasRadius) entry.borderRadius = cs.borderRadius;
                if (hasShadow) entry.shadow = cs.boxShadow.substring(0, 150);
                if (cs.opacity !== '1') entry.opacity = parseFloat(cs.opacity);
                if (cs.transform !== 'none') entry.transform = cs.transform;
                if (cs.clipPath && cs.clipPath !== 'none') entry.clipPath = cs.clipPath;
                results.backgrounds.push(entry);
            }
        }
    }

    // Sort and deduplicate
    results.texts.sort((a, b) => a.y - b.y || a.x - b.x);
    results.images.sort((a, b) => a.y - b.y || a.x - b.x);
    results.backgrounds.sort((a, b) => (b.w * b.h) - (a.w * a.h));

    // Dedup texts at same position
    const uniqueTexts = [];
    for (const t of results.texts) {
        const isDup = uniqueTexts.some(u =>
            Math.abs(u.x - t.x) < 5 && Math.abs(u.y - t.y) < 5 && u.text === t.text
        );
        if (!isDup) uniqueTexts.push(t);
    }
    results.texts = uniqueTexts;

    // Limit to avoid token overload
    results.texts = results.texts.slice(0, 60);
    results.images = results.images.slice(0, 30);
    results.backgrounds = results.backgrounds.slice(0, 30);
    results.shapes = results.shapes.slice(0, 20);

    // Summary stats
    results.stats = {
        textCount: results.texts.length,
        imageCount: results.images.length,
        bgCount: results.backgrounds.length,
        shapeCount: results.shapes.length
    };

    return results;
}
"""


async def scrape_canva_url(
    url: str,
    cookies_file: Optional[str] = None,
    output_dir: Optional[str] = None,
) -> dict:
    """Screenshot + DOM extraction + full HTML clone from ALL pages of a Canva URL.

    Navigates through all pages (Canva published sites have pagination).

    Returns:
        {
            "images": [(filename, bytes), ...],         # screenshot per page
            "dom_data": {...merged layout from all pages...},
            "cloned_html": str,                          # standalone HTML clone
            "page_clones": [str, ...],                   # per-page HTML clones
        }
    """
    from playwright.async_api import async_playwright

    if output_dir:
        os.makedirs(output_dir, exist_ok=True)

    is_editor = "canva.com/design/" in url

    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=not is_editor)

        if is_editor and cookies_file:
            context = await browser.new_context(viewport={"width": 1400, "height": 1080})
            with open(cookies_file, "r") as f:
                cookies_raw = json.load(f)
            pw_cookies = []
            for c in cookies_raw:
                cookie = {
                    "name": c["name"],
                    "value": c["value"],
                    "domain": c.get("domain", ".canva.com"),
                    "path": c.get("path", "/"),
                }
                if c.get("sameSite") == "no_restriction":
                    cookie["sameSite"] = "None"
                elif c.get("sameSite"):
                    cookie["sameSite"] = c["sameSite"].capitalize()
                pw_cookies.append(cookie)
            await context.add_cookies(pw_cookies)
            page = await context.new_page()
            timeout = 60000
            wait_extra = 8000
        else:
            page = await browser.new_page()
            await page.set_viewport_size({"width": 1400, "height": 1080})
            timeout = 30000
            wait_extra = 3000

        await page.goto(url, wait_until="networkidle", timeout=timeout)
        await page.wait_for_timeout(wait_extra)

        # === Detect page count from "X / Y" pagination text ===
        page_info = await page.evaluate("""
        () => {
            const allText = document.body.innerText;
            const match = allText.match(/(\\d+)\\s*\\/\\s*(\\d+)/);
            if (match) return { current: parseInt(match[1]), total: parseInt(match[2]) };
            return { current: 1, total: 1 };
        }
        """)
        total_pages = page_info.get("total", 1)
        logger.info("Canva site: %d page(s) detected", total_pages)

        all_images = []
        all_dom_pages = []
        page_clones = []

        for page_num in range(total_pages):
            if page_num > 0:
                # Navigate to next page — click the right side of the design or find next button
                navigated = await page.evaluate("""
                () => {
                    // Try 1: click a "next" or "arrow" button
                    const nextBtn = document.querySelector('[aria-label="Next page"]')
                        || document.querySelector('[aria-label="next"]')
                        || document.querySelector('button[aria-label*="Next"]')
                        || document.querySelector('button[aria-label*="next"]');
                    if (nextBtn) { nextBtn.click(); return 'button'; }

                    // Try 2: find pagination links/buttons
                    const pageLinks = document.querySelectorAll('a, button');
                    for (const el of pageLinks) {
                        const text = el.textContent.trim();
                        if (text === '›' || text === '>' || text === '→' || text === 'Next') {
                            el.click();
                            return 'link';
                        }
                    }

                    return null;
                }
                """)

                if not navigated:
                    # Fallback: click right side of viewport to advance
                    viewport_size = page.viewport_size
                    if viewport_size:
                        await page.mouse.click(
                            viewport_size["width"] - 50,
                            viewport_size["height"] // 2,
                        )
                        logger.info("Page %d: clicked right side to navigate", page_num + 1)

                await page.wait_for_timeout(2000)  # wait for page transition

            # === DOM Extraction for this page ===
            dom_data = await page.evaluate(_DOM_EXTRACT_JS)
            all_dom_pages.append(dom_data)
            logger.info(
                "Page %d DOM: %d texts, %d images, %d backgrounds",
                page_num + 1,
                dom_data.get("stats", {}).get("textCount", 0),
                dom_data.get("stats", {}).get("imageCount", 0),
                dom_data.get("stats", {}).get("bgCount", 0),
            )

            # === Clone this page's HTML ===
            clone_html = await _clone_page_html(page)
            page_clones.append(clone_html)

            # === Screenshot this page ===
            ss_bytes = await page.screenshot(full_page=False)  # viewport only
            all_images.append((f"canva_page_{page_num + 1}.png", ss_bytes))

            if output_dir:
                ss_path = os.path.join(output_dir, f"canva_page_{page_num + 1}.png")
                with open(ss_path, "wb") as f:
                    f.write(ss_bytes)

        # === Merge DOM data from all pages ===
        merged_dom = _merge_page_doms(all_dom_pages)

        # === Build combined clone ===
        combined_clone = _combine_page_clones(page_clones)

        if output_dir:
            dom_path = os.path.join(output_dir, "canva_dom.json")
            with open(dom_path, "w", encoding="utf-8") as f:
                json.dump(merged_dom, f, indent=2, ensure_ascii=False)
            clone_path = os.path.join(output_dir, "canva_clone.html")
            with open(clone_path, "w", encoding="utf-8") as f:
                f.write(combined_clone)
            # Also save per-page clones
            for i, pc in enumerate(page_clones):
                pc_path = os.path.join(output_dir, f"canva_clone_page_{i + 1}.html")
                with open(pc_path, "w", encoding="utf-8") as f:
                    f.write(pc)

        await browser.close()

    return {
        "images": all_images,
        "dom_data": merged_dom,
        "cloned_html": combined_clone,
        "page_clones": page_clones,
    }


def _merge_page_doms(page_doms: list[dict]) -> dict:
    """Merge DOM data from multiple pages into a single structure."""
    if len(page_doms) == 1:
        return page_doms[0]

    merged = {
        "viewport": page_doms[0].get("viewport", {}),
        "pages": [],
        "texts": [],
        "images": [],
        "backgrounds": [],
        "shapes": [],
        "stats": {"textCount": 0, "imageCount": 0, "bgCount": 0, "shapeCount": 0},
    }

    for i, dom in enumerate(page_doms):
        # Add page label to each element
        page_label = f"page_{i + 1}"
        page_entry = {
            "page_num": i + 1,
            "texts": dom.get("texts", []),
            "images": dom.get("images", []),
            "backgrounds": dom.get("backgrounds", []),
            "shapes": dom.get("shapes", []),
        }
        merged["pages"].append(page_entry)

        # Also add to flat lists with page annotation
        for t in dom.get("texts", []):
            t_copy = dict(t)
            t_copy["page"] = i + 1
            merged["texts"].append(t_copy)
        for img in dom.get("images", []):
            img_copy = dict(img)
            img_copy["page"] = i + 1
            merged["images"].append(img_copy)
        for bg in dom.get("backgrounds", []):
            bg_copy = dict(bg)
            bg_copy["page"] = i + 1
            merged["backgrounds"].append(bg_copy)
        for s in dom.get("shapes", []):
            s_copy = dict(s)
            s_copy["page"] = i + 1
            merged["shapes"].append(s_copy)

        stats = dom.get("stats", {})
        merged["stats"]["textCount"] += stats.get("textCount", 0)
        merged["stats"]["imageCount"] += stats.get("imageCount", 0)
        merged["stats"]["bgCount"] += stats.get("bgCount", 0)
        merged["stats"]["shapeCount"] += stats.get("shapeCount", 0)

    return merged


def _combine_page_clones(page_clones: list[str]) -> str:
    """Combine per-page HTML clones into a single multi-page document."""
    if len(page_clones) == 1:
        return page_clones[0]

    # Extract CSS from first page (shared across pages)
    # Extract body content from each page
    import re as _re

    all_css = ""
    bodies = []

    for i, html in enumerate(page_clones):
        # Extract <style> content
        style_match = _re.search(r'<style>(.*?)</style>', html, _re.DOTALL)
        if style_match and i == 0:
            all_css = style_match.group(1)

        # Extract <body> content
        body_match = _re.search(r'<body>(.*?)</body>', html, _re.DOTALL)
        if body_match:
            bodies.append(f'<div class="canva-page" id="page-{i + 1}" '
                         f'style="margin-bottom:20px;border:1px solid #ccc;">'
                         f'{body_match.group(1)}</div>')

    title = "Canva Clone — All Pages"
    title_match = _re.search(r'<title>(.*?)</title>', page_clones[0])
    if title_match:
        title = title_match.group(1)

    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>{title}</title>
<style>
* {{ margin: 0; padding: 0; box-sizing: border-box; }}
body {{ overflow-x: hidden; background: #f0f0f0; padding: 20px; }}
.canva-page {{ background: white; margin: 0 auto 20px auto; max-width: 1400px; }}
{all_css}
</style>
</head>
<body>
{"".join(bodies)}
</body>
</html>"""


# JavaScript: clone page with all CSS + inline computed styles on key elements
_CLONE_PAGE_JS = """
async () => {
    // 1. Collect ALL CSS from stylesheets
    const allCSS = [];
    for (const sheet of document.styleSheets) {
        try {
            for (const rule of sheet.cssRules) {
                allCSS.push(rule.cssText);
            }
        } catch (e) {
            // Cross-origin stylesheet — skip (CORS)
        }
    }
    // Also get inline <style> tags
    document.querySelectorAll('style').forEach(s => {
        allCSS.push(s.textContent);
    });

    // 2. Find the design container
    // Canva published sites: look for the main content wrapper
    // Try several selectors common in Canva published sites
    let container = document.querySelector('[data-cid]')
        || document.querySelector('main')
        || document.querySelector('[role="main"]')
        || document.querySelector('#root > div > div');

    // Fallback: find the biggest absolutely-positioned container
    if (!container || container === document.body) {
        let best = null;
        let bestArea = 0;
        document.querySelectorAll('div').forEach(div => {
            const r = div.getBoundingClientRect();
            const cs = getComputedStyle(div);
            if (r.width > 400 && r.height > 400 && cs.position !== 'static') {
                const area = r.width * r.height;
                if (area > bestArea && div.children.length > 3) {
                    best = div;
                    bestArea = area;
                }
            }
        });
        if (best) container = best;
    }

    if (!container) container = document.body;

    // 3. Convert images to data URIs
    const imgElements = container.querySelectorAll('img');
    const imageMap = {};
    for (const img of imgElements) {
        if (!img.src || img.src.startsWith('data:')) continue;
        try {
            const resp = await fetch(img.src);
            const blob = await resp.blob();
            const dataUri = await new Promise((resolve) => {
                const reader = new FileReader();
                reader.onloadend = () => resolve(reader.result);
                reader.readAsDataURL(blob);
            });
            imageMap[img.src] = dataUri;
        } catch (e) {
            // Can't fetch image — keep original URL
        }
    }

    // Replace img src with data URIs
    imgElements.forEach(img => {
        if (imageMap[img.src]) {
            img.setAttribute('src', imageMap[img.src]);
        }
    });

    // 4. Handle background-image URLs in inline styles
    container.querySelectorAll('[style*="background-image"]').forEach(el => {
        const style = el.getAttribute('style') || '';
        // Extract url(...) from background-image
        const urlMatch = style.match(/url\\(["']?(https?:[^"')]+)["']?\\)/);
        if (urlMatch && imageMap[urlMatch[1]]) {
            el.setAttribute('style',
                style.replace(urlMatch[0], `url(${imageMap[urlMatch[1]]})`)
            );
        }
    });

    // 5. Get the container HTML
    const containerHTML = container.outerHTML;

    // 6. Get viewport info
    const viewport = {
        w: window.innerWidth,
        h: document.documentElement.scrollHeight
    };

    return {
        css: allCSS.join('\\n'),
        containerHTML: containerHTML,
        viewport: viewport,
        title: document.title,
        imageCount: Object.keys(imageMap).length,
        containerTag: container.tagName,
        containerClasses: container.className
    };
}
"""


async def _clone_page_html(page) -> str:
    """Clone the current Playwright page into a standalone HTML file.

    Extracts all CSS rules, the design container's HTML, and embeds
    images as data URIs. Returns a self-contained HTML string.
    """
    clone_data = await page.evaluate(_CLONE_PAGE_JS)

    css = clone_data.get("css", "")
    container_html = clone_data.get("containerHTML", "")
    viewport = clone_data.get("viewport", {})
    title = clone_data.get("title", "Canva Clone")

    # Build standalone HTML
    standalone = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>{title}</title>
<style>
/* Reset */
* {{ margin: 0; padding: 0; box-sizing: border-box; }}
body {{ overflow-x: hidden; }}

/* Canva original CSS rules */
{css}
</style>
</head>
<body>
{container_html}
</body>
</html>"""

    logger.info(
        "Clone built: %d chars, %d images embedded, container: %s.%s",
        len(standalone),
        clone_data.get("imageCount", 0),
        clone_data.get("containerTag", "?"),
        clone_data.get("containerClasses", "?")[:50],
    )

    return standalone


def _format_dom_for_prompt(dom_data: dict) -> str:
    """Convert extracted DOM data into a concise text description for the LLM prompt.

    Handles both single-page and multi-page DOM data.
    """
    if not dom_data:
        return ""

    vp = dom_data.get("viewport", {})
    lines = []

    # Check if multi-page (has "pages" key from _merge_page_doms)
    pages = dom_data.get("pages", None)
    if pages:
        lines.append(f"## DOM-EXTRACTED LAYOUT ({len(pages)} pages, viewport {vp.get('w', '?')}px)")
        lines.append("")
        for page_entry in pages:
            page_num = page_entry["page_num"]
            lines.append(f"### === PAGE {page_num} ===")
            lines.append("")
            _format_single_page(page_entry, lines)
            lines.append("")
    else:
        # Single page
        lines.append(f"## DOM-EXTRACTED LAYOUT (viewport {vp.get('w', '?')}×{vp.get('h', '?')}px)")
        lines.append("")
        _format_single_page(dom_data, lines)

    return "\n".join(lines)


def _format_single_page(data: dict, lines: list):
    """Format DOM elements from a single page into text lines."""
    # --- Backgrounds ---
    bgs = data.get("backgrounds", [])
    if bgs:
        lines.append("BACKGROUND LAYERS:")
        for bg in bgs[:15]:
            desc = f"  [{bg['x']},{bg['y']} {bg['w']}×{bg['h']}]"
            if bg.get("color"):
                desc += f" bg={bg['color']}"
            if bg.get("gradient"):
                desc += f" gradient={bg['gradient'][:80]}"
            if bg.get("borderRadius"):
                desc += f" radius={bg['borderRadius']}"
            if bg.get("border"):
                desc += f" border={bg['border']}"
            if bg.get("shadow"):
                desc += f" shadow"
            if bg.get("clipPath"):
                desc += f" clip={bg['clipPath']}"
            if bg.get("transform"):
                desc += f" transform={bg['transform']}"
            if bg.get("opacity"):
                desc += f" opacity={bg['opacity']}"
            lines.append(desc)

    # --- Text elements ---
    texts = data.get("texts", [])
    if texts:
        lines.append("TEXT ELEMENTS:")
        for t in texts:
            size_info = f'{t.get("fontSize", "?")} {t.get("fontWeight", "")}'.strip()
            color_info = t.get("color", "")
            font_info = t.get("fontFamily", "")
            transform = f' transform={t["textTransform"]}' if t.get("textTransform") else ""
            align = f' align={t["textAlign"]}' if t.get("textAlign") not in (None, "start", "left") else ""
            spacing = f' spacing={t["letterSpacing"]}' if t.get("letterSpacing") else ""

            text_preview = t["text"][:80] + ("..." if len(t["text"]) > 80 else "")
            lines.append(
                f'  [{t["x"]},{t["y"]} {t["w"]}×{t["h"]}] '
                f'"{text_preview}" — {size_info} {font_info} color={color_info}{transform}{align}{spacing}'
            )

    # --- Images ---
    imgs = data.get("images", [])
    if imgs:
        lines.append("IMAGES:")
        for img in imgs:
            desc = f'  [{img["x"]},{img["y"]} {img["w"]}×{img["h"]}]'
            if img.get("objectFit"):
                desc += f' fit={img["objectFit"]}'
            if img.get("borderRadius"):
                desc += f' radius={img["borderRadius"]}'
            src = img.get("src", "")
            if src and not src.startswith("data:"):
                desc += f' src={src[:60]}'
            elif img.get("bgType"):
                desc += f' type={img["bgType"]}'
            lines.append(desc)

    # --- SVG/Shapes ---
    shapes = data.get("shapes", [])
    if shapes:
        lines.append("SHAPES/SVG:")
        for s in shapes:
            desc = f'  [{s["x"]},{s["y"]} {s["w"]}×{s["h"]}] type={s.get("type", "?")}'
            if s.get("fill"):
                desc += f' fill={s["fill"]}'
            if s.get("viewBox"):
                desc += f' viewBox={s["viewBox"]}'
            lines.append(desc)


# ──────────────────────────────────────────────────────────────────────────────
# VLM Design Analysis
# ──────────────────────────────────────────────────────────────────────────────

def _analyze_for_skeleton(
    images: list[tuple[str, bytes]],
    paper_size: str,
    dom_data: Optional[dict] = None,
    api_key: Optional[str] = None,
) -> dict:
    """Analyze design images with GPT-5.2 Vision for skeleton generation.

    If dom_data is provided, includes exact element positions/sizes/text from DOM extraction.
    Returns SkeletonAnalysis dict.
    """
    from openai import OpenAI

    client = OpenAI(api_key=api_key or OPENAI_API_KEY)

    # Build image content blocks
    image_content = []
    for fname, img_bytes in images:
        b64 = base64.b64encode(img_bytes).decode()
        image_content.append({
            "type": "image_url",
            "image_url": {
                "url": f"data:image/png;base64,{b64}",
                "detail": "high",
            },
        })

    # Build analysis instruction with optional DOM data
    dom_section = ""
    if dom_data:
        dom_text = _format_dom_for_prompt(dom_data)
        dom_section = f"""

IMPORTANT: You also have EXACT DOM data extracted from the live page below.
Use this for PRECISE positions, sizes, font sizes, colors, and text content.
The screenshot is for visual context; the DOM data is for exact values.

{dom_text}
"""

    user_text = f"""Analyze this {paper_size} brochure template. Extract all design details for HTML recreation.
{dom_section}
Use the DOM data (if provided) to get EXACT pixel positions, font sizes, and colors rather than guessing from the image."""

    messages = [
        {"role": "developer", "content": SKELETON_ANALYSIS_PROMPT},
        {"role": "user", "content": [
            {"type": "text", "text": user_text},
            *image_content,
        ]},
    ]

    resp = client.chat.completions.create(
        model="gpt-5.2",
        messages=messages,
        max_completion_tokens=4000,
    )

    raw = (resp.choices[0].message.content or "").strip()
    logger.info("Design analysis response: %d chars", len(raw))

    # Parse JSON
    start = raw.find("{")
    end = raw.rfind("}") + 1
    if start >= 0 and end > start:
        return json.loads(raw[start:end])

    raise ValueError(f"Failed to parse design analysis JSON: {raw[:300]}")


# ──────────────────────────────────────────────────────────────────────────────
# Skeleton HTML Generation
# ──────────────────────────────────────────────────────────────────────────────

def _generate_skeleton_html(
    analysis: dict,
    paper_size: str,
    images: list[tuple[str, bytes]] = None,
    dom_data: Optional[dict] = None,
    api_key: Optional[str] = None,
) -> str:
    """Generate skeleton template HTML using GPT-5.2 Vision.

    Passes ORIGINAL design images so GPT can see the actual layout
    and recreate it faithfully. If dom_data is provided, includes exact
    element positions and text content for pixel-perfect recreation.
    """
    from openai import OpenAI

    client = OpenAI(api_key=api_key or OPENAI_API_KEY)

    # Load reference template (for coding conventions only)
    ref_html = ""
    if os.path.exists(REFERENCE_TEMPLATE):
        with open(REFERENCE_TEMPLATE, "r", encoding="utf-8") as f:
            ref_html = f.read()

    user_prompt = _get_skeleton_generation_prompt(analysis, paper_size, ref_html)

    # Append DOM data section if available
    if dom_data:
        dom_text = _format_dom_for_prompt(dom_data)
        user_prompt += f"""

## EXACT DOM DATA (from live page — use for precise positioning):
{dom_text}

IMPORTANT: Use the DOM data above for:
- EXACT element positions (x, y in pixels) → convert to mm or % for the template
- EXACT font sizes, weights, families → use in CSS
- EXACT colors (rgb values) → use in CSS variables
- EXACT text content → these are the placeholder locations
- Background layers and their stacking → recreate with CSS
- Image positions and sizes → place __PLACEHOLDER_IMG__ markers there
- Viewport width={dom_data.get('viewport', {}).get('w', 1400)}px maps to {PAPER_SIZES.get(paper_size, (279.4, 215.9))[0]}mm paper width
"""

    # Build multimodal content: text prompt + original design images
    user_content = []

    # Add original design images FIRST so GPT sees them
    if images:
        user_content.append({
            "type": "text",
            "text": "ORIGINAL DESIGN IMAGES (recreate this layout exactly):"
        })
        for fname, img_bytes in images:
            b64 = base64.b64encode(img_bytes).decode()
            user_content.append({
                "type": "image_url",
                "image_url": {
                    "url": f"data:image/png;base64,{b64}",
                    "detail": "high",
                },
            })

    # Add the text prompt
    user_content.append({"type": "text", "text": user_prompt})

    messages = [
        {"role": "developer", "content": SKELETON_GENERATION_SYSTEM},
        {"role": "user", "content": user_content},
    ]

    resp = client.chat.completions.create(
        model="gpt-5.2",
        messages=messages,
        max_completion_tokens=16000,
    )

    html = (resp.choices[0].message.content or "").strip()

    # Strip markdown code fences if present
    if html.startswith("```"):
        lines = html.split("\n")
        if lines[-1].strip() == "```":
            lines = lines[1:-1]
        else:
            lines = lines[1:]
        html = "\n".join(lines)

    logger.info("Skeleton HTML generated: %d chars", len(html))
    return html


# ──────────────────────────────────────────────────────────────────────────────
# Validation
# ──────────────────────────────────────────────────────────────────────────────

def _validate_skeleton(html: str) -> dict:
    """Validate generated skeleton HTML.

    Returns {"valid": bool, "issues": [...], "placeholder_count": int}.
    """
    issues = []

    # Check basic structure
    if "<!DOCTYPE html>" not in html and "<!doctype html>" not in html:
        issues.append("Missing <!DOCTYPE html>")
    if ":root" not in html:
        issues.append("Missing :root CSS variables")
    if "@page" not in html:
        issues.append("Missing @page directive")
    if "section" not in html or 'class="page"' not in html:
        issues.append("Missing section.page elements")

    # Check required CSS variables
    required_vars = ["--bg-1", "--bg-2", "--accent-1", "--accent-2", "--text"]
    for var in required_vars:
        if var not in html:
            issues.append(f"Missing CSS variable: {var}")

    # Check placeholders
    all_placeholders = set(re.findall(r'__([A-Z][A-Z0-9_]+)__', html))
    required_placeholders = {"BRAND_NAME", "PRODUCT_NAME"}
    missing = required_placeholders - all_placeholders
    if missing:
        issues.append(f"Missing required placeholders: {missing}")

    # Check page count
    page_count = html.count('class="page"')
    if page_count < 2:
        issues.append(f"Expected at least 2 pages, found {page_count}")

    # Check character count (templates are typically 15K-30K chars)
    char_count = len(html)
    if char_count < 5000:
        issues.append(f"HTML too short ({char_count} chars, expected 5000+)")

    return {
        "valid": len(issues) == 0,
        "issues": issues,
        "placeholder_count": len(all_placeholders),
        "page_count": page_count,
        "char_count": char_count,
    }


# ──────────────────────────────────────────────────────────────────────────────
# Template Registration
# ──────────────────────────────────────────────────────────────────────────────

def _next_template_id(style: str) -> int:
    """Find next available custom template ID (starting from 100)."""
    style_dir = os.path.join(SKELETON_DIR, style)
    if not os.path.isdir(style_dir):
        os.makedirs(style_dir, exist_ok=True)
        return 100

    existing_ids = []
    for fname in os.listdir(style_dir):
        m = re.search(r'bifold_template_(\d+)', fname)
        if m:
            existing_ids.append(int(m.group(1)))

    # Custom IDs start from 100
    custom_ids = [i for i in existing_ids if i >= 100]
    if not custom_ids:
        return 100
    return max(custom_ids) + 1


def _load_custom_meta(style: str) -> dict:
    """Load custom template metadata from JSON file."""
    meta_path = os.path.join(SKELETON_DIR, style, "custom_meta.json")
    if os.path.exists(meta_path):
        with open(meta_path, "r", encoding="utf-8") as f:
            return json.load(f)
    return {}


def _save_custom_meta(style: str, meta: dict):
    """Save custom template metadata to JSON file."""
    meta_path = os.path.join(SKELETON_DIR, style, "custom_meta.json")
    with open(meta_path, "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2, ensure_ascii=False)


def _register_template(
    html: str,
    analysis: dict,
    style: str,
) -> int:
    """Save skeleton HTML and register metadata.

    Returns the new template_id.
    """
    tid = _next_template_id(style)
    style_dir = os.path.join(SKELETON_DIR, style)
    os.makedirs(style_dir, exist_ok=True)

    # Save HTML
    html_path = os.path.join(style_dir, f"bifold_template_{tid}.html")
    with open(html_path, "w", encoding="utf-8") as f:
        f.write(html)

    # Build metadata
    theme = analysis.get("theme", "unknown")
    css_vars = analysis.get("css_variables", {})
    accent_1 = css_vars.get("accent_1", "")
    accent_2 = css_vars.get("accent_2", "")

    p1 = analysis.get("page1_layout", {})
    p2 = analysis.get("page2_layout", {})
    layout_desc = (
        f"{p1.get('left', '?').title()} L, {p1.get('right', '?').title()} R | "
        f"{analysis.get('features_style', 'mixed')}"
    )

    meta_entry = {
        "name": f"Custom — {theme.title()} / {accent_1} + {accent_2}",
        "theme": theme,
        "layout": layout_desc,
        "source": "canva_export",
    }

    # Update custom_meta.json
    custom_meta = _load_custom_meta(style)
    custom_meta[str(tid)] = meta_entry
    _save_custom_meta(style, custom_meta)

    logger.info("Template registered: ID=%d, path=%s", tid, html_path)
    return tid


# ──────────────────────────────────────────────────────────────────────────────
# Main Pipeline
# ──────────────────────────────────────────────────────────────────────────────

async def convert_canva_export(
    file_data: bytes,
    file_type: str,
    paper_size: str = "bifold",
    style: str = "Style 1",
    api_key: Optional[str] = None,
    dom_data: Optional[dict] = None,
    extra_images: Optional[list[tuple[str, bytes]]] = None,
    on_progress: Optional[Callable[[str, str], None]] = None,
) -> dict:
    """Full pipeline: Canva export file → skeleton template.

    Args:
        file_data: Raw bytes of the uploaded file (PDF or PNG/JPG).
        file_type: "pdf", "png", or "jpg".
        paper_size: Paper size key (bifold, a4_portrait, etc.).
        style: Template style directory name.
        api_key: OpenAI API key override.
        dom_data: Optional DOM extraction data (from scrape_canva_url).
        extra_images: Additional page screenshots [(filename, bytes), ...].
        on_progress: Optional callback (step_name, message).

    Returns:
        {
            "template_id": int,
            "template_path": str,
            "design_analysis": dict,
            "placeholders": {"text": [...], "image": [...]},
            "validation": dict,
        }
    """

    def _progress(step: str, msg: str):
        if on_progress:
            on_progress(step, msg)
        logger.info("[%s] %s", step, msg)

    # Step 1: Convert to images
    _progress("convert", "Converting file to images...")
    if file_type == "pdf":
        images = _pdf_to_images(file_data)
    else:
        # PNG/JPG — single image
        images = [(f"page_1.{file_type}", file_data)]

    # Append extra page screenshots (from multi-page URL scraping)
    if extra_images:
        for ei in extra_images:
            if ei not in images:
                images.append(ei)

    _progress("convert", f"Got {len(images)} page image(s)")

    if dom_data:
        stats = dom_data.get("stats", {})
        _progress("dom", f"DOM data: {stats.get('textCount', 0)} texts, {stats.get('imageCount', 0)} images, {stats.get('bgCount', 0)} backgrounds")

    # Step 2: Analyze design
    _progress("analyze", "Analyzing design with GPT-5.2 Vision" + (" + DOM data" if dom_data else "") + "...")
    analysis = _analyze_for_skeleton(images, paper_size, dom_data, api_key)
    _progress("analyze", f"Theme: {analysis.get('theme')}, Features: {analysis.get('features_count')}")

    # Step 3: Generate skeleton HTML
    _progress("generate", "Generating skeleton HTML" + (" with DOM precision" if dom_data else "") + "...")
    html = _generate_skeleton_html(analysis, paper_size, images, dom_data, api_key)

    # Step 4: Validate
    _progress("validate", "Validating skeleton...")
    validation = _validate_skeleton(html)

    if not validation["valid"]:
        _progress("validate", f"Validation issues: {validation['issues']}")
        # Retry once
        _progress("generate", "Retrying HTML generation...")
        html = _generate_skeleton_html(analysis, paper_size, images, dom_data, api_key)
        validation = _validate_skeleton(html)
        if not validation["valid"]:
            _progress("validate", f"Still has issues after retry: {validation['issues']}")

    # Extract placeholders
    all_ph = set(re.findall(r'__([A-Z][A-Z0-9_]+)__', html))
    image_phs = []
    text_phs = []
    for key in sorted(all_ph):
        full = f"__{key}__"
        if key.endswith("_IMG") or key in ("LOGO", "COVER_HERO", "BADGE_LOGO", "DETAIL_IMG") or key.startswith("BG_PAGE"):
            image_phs.append(full)
        else:
            text_phs.append(full)

    # Step 5: Register template
    _progress("register", "Saving template...")
    tid = _register_template(html, analysis, style)
    template_path = os.path.join(SKELETON_DIR, style, f"bifold_template_{tid}.html")

    _progress("done", f"Template ID={tid} created successfully!")

    return {
        "template_id": tid,
        "template_path": template_path,
        "design_analysis": analysis,
        "placeholders": {"text": text_phs, "image": image_phs},
        "validation": validation,
    }


async def convert_canva_url(
    url: str,
    paper_size: str = "bifold",
    style: str = "Style 1",
    cookies_file: Optional[str] = None,
    api_key: Optional[str] = None,
    on_progress: Optional[Callable[[str, str], None]] = None,
) -> dict:
    """Full pipeline: Canva URL → screenshot + DOM extraction → skeleton template.

    Combines visual screenshot with exact DOM element positions for
    pixel-perfect template recreation.
    """

    def _progress(step: str, msg: str):
        if on_progress:
            on_progress(step, msg)
        logger.info("[%s] %s", step, msg)

    output_dir = os.path.join(SKELETON_DIR, "..", "canva_captures")

    # Step 1: Screenshot + DOM extraction
    _progress("scrape", f"Loading {url}...")
    result = await scrape_canva_url(url, cookies_file, output_dir)
    images = result["images"]
    dom_data = result["dom_data"]

    stats = dom_data.get("stats", {})
    _progress("scrape", (
        f"Extracted: {stats.get('textCount', 0)} texts, "
        f"{stats.get('imageCount', 0)} images, "
        f"{stats.get('bgCount', 0)} backgrounds, "
        f"{stats.get('shapeCount', 0)} shapes"
    ))

    # Step 2-5: Run through main pipeline with DOM data + ALL page screenshots
    extra = images[1:] if len(images) > 1 else None
    return await convert_canva_export(
        file_data=images[0][1],
        file_type="png",
        paper_size=paper_size,
        style=style,
        api_key=api_key,
        dom_data=dom_data,
        extra_images=extra,
        on_progress=on_progress,
    )


async def preview_canva_export(
    file_data: bytes,
    file_type: str,
    paper_size: str = "bifold",
    api_key: Optional[str] = None,
) -> dict:
    """Analysis + HTML preview only (no save).

    Returns:
        {
            "design_analysis": dict,
            "html_preview": str,
            "placeholders": {"text": [...], "image": [...]},
            "validation": dict,
        }
    """
    if file_type == "pdf":
        images = _pdf_to_images(file_data)
    else:
        images = [(f"page_1.{file_type}", file_data)]

    analysis = _analyze_for_skeleton(images, paper_size, api_key)
    html = _generate_skeleton_html(analysis, paper_size, images, api_key)
    validation = _validate_skeleton(html)

    all_ph = set(re.findall(r'__([A-Z][A-Z0-9_]+)__', html))
    image_phs = []
    text_phs = []
    for key in sorted(all_ph):
        full = f"__{key}__"
        if key.endswith("_IMG") or key in ("LOGO", "COVER_HERO", "BADGE_LOGO", "DETAIL_IMG") or key.startswith("BG_PAGE"):
            image_phs.append(full)
        else:
            text_phs.append(full)

    return {
        "design_analysis": analysis,
        "html_preview": html,
        "placeholders": {"text": text_phs, "image": image_phs},
        "validation": validation,
    }
