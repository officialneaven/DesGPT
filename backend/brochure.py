"""
Brochure HTML Generator Module — 3-Role Parallel Architecture

Generates professional multi-page HTML brochures using specialized AI roles.

3-Role Pipeline:
  Role 1: DESIGN ANALYST (Qwen3-VL local VLM → fallback GPT-5.2 Vision)
          Input: reference images → Output: DesignMatrix JSON
  Role 2: CONTENT ANALYST (GPT-5.2)
          Input: raw content → Output: ContentPlan JSON (page structure)
  Role 3: DESIGN DEV + UI/UX (GPT-5.2)
          Input: dynamic prompt from Role 1 + Role 2 → Output: HTML pages

  Roles 1 & 2 run IN PARALLEL. Role 3 runs after both complete.
  Role 3 receives a dynamic prompt constructed from Role 1 (design) + Role 2 (content).

Post-generation phases:
  Assembly: Code merges pages + CSS + images (no LLM)
  QA: Frontend QA Developer → review & fix (1 call)

Usage:
    from brochure import generate_brochure_html, save_brochure, render_pdf
"""

import base64
import concurrent.futures
import json
import logging
import os
import re
import shutil
import uuid
from datetime import datetime
from typing import Optional, Callable

import yaml
# Groq removed — all LLM calls use OpenAI GPT-5.2

logger = logging.getLogger(__name__)


def _get_mime_type(filename: str) -> str:
    """Get MIME type from filename extension."""
    ext = os.path.splitext(filename)[1].lower()
    return {
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".png": "image/png",
        ".webp": "image/webp",
        ".gif": "image/gif",
    }.get(ext, "image/jpeg")

# ──────────────────────────────────────────────────────────────────────────────
# Configuration
# ──────────────────────────────────────────────────────────────────────────────

SESSIONS_DIR = os.path.join(os.path.dirname(__file__), "sessions")
os.makedirs(SESSIONS_DIR, exist_ok=True)

TEMPLATES_DIR = os.path.join(os.path.dirname(__file__), "..", "templates", "generate_new")
SKELETON_DIR = os.path.join(os.path.dirname(__file__), "..", "templates", "skeleton")

# Legacy alias for backward compatibility during migration
BROCHURE_OUTPUT_DIR = SESSIONS_DIR

# Default API keys (used when no key provided in request)
OPENAI_API_KEY = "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"

PAPER_SIZES = {
    "a4-portrait":  {"width": 210, "height": 297, "label": "A4 Portrait"},
    "a4-landscape": {"width": 297, "height": 210, "label": "A4 Landscape"},
    "a5":           {"width": 148, "height": 210, "label": "A5"},
    "dl":           {"width": 99,  "height": 210, "label": "DL (99×210mm)"},
    "bifold":       {"width": 279, "height": 216, "label": "Bifold (279×216mm)"},
    "trifold":      {"width": 279, "height": 216, "label": "Trifold (279×216mm)"},
}

# ──────────────────────────────────────────────────────────────────────────────
# Content Summarization
# ──────────────────────────────────────────────────────────────────────────────

SUMMARIZE_THRESHOLD = 1000  # characters — summarize if longer

def _detect_document_type(text: str) -> str:
    """Detect document type from content signals."""
    t = text.lower()
    if any(s in t for s in ['đơn giá', 'thành tiền', 'báo giá', 'bảng giá', 'vat', 'tổng cộng']):
        return "quotation"
    if any(s in t for s in ['thông số kỹ thuật', 'specifications', 'module', 'chức năng']):
        return "spec_sheet"
    if any(s in t for s in ['đề xuất', 'giải pháp', 'phương án', 'lợi ích', 'roi']):
        return "proposal"
    if any(s in t for s in ['brand', 'thương hiệu', 'usp', 'positioning', 'key message']):
        return "marketing_brief"
    return "raw_content"


def summarize_content_for_brochure(text: str, language: str = "vi") -> str:
    """Summarize long document text into structured bullet points for brochure.

    Uses Content Intelligence Engine principles:
    - Detects document type (quotation, spec, proposal, etc.)
    - Applies type-specific extraction strategy
    - Scores content by relevance (9-10: must include, 3-4: skip)
    - Filters confidential data (prices, internal codes)
    - Deduplicates semantically similar items
    """
    if len(text.strip()) < SUMMARIZE_THRESHOLD:
        return text.strip()

    doc_type = _detect_document_type(text)
    lang_instruction = "Keep the original language of the document. Do NOT translate." if language == "vi" else "Output in English."

    # Type-specific extraction instructions
    type_instructions = {
        "quotation": """DOCUMENT TYPE: Báo giá (Quotation)
• IGNORE all pricing columns (ĐƠN GIÁ, THÀNH TIỀN, VAT, tổng cộng, quantities)
• Extract PRODUCT CAPABILITIES from line item names and spec tables
• Group modules by functional domain (analytics, monitoring, tracking, etc.)
• Transform each line item → 1 marketing feature title + 1 benefit description
• Deduplicate: if table has repeated columns, use content ONCE only""",

        "spec_sheet": """DOCUMENT TYPE: Spec Sheet
• Extract CAPABILITIES and BENEFITS, not raw technical parameters
• Transform: "Hỗ trợ mp3/mp4/m4a" → "Phân tích đa phương tiện"
• Transform: "Tương thích Windows/Linux" → "Đa nền tảng"
• Group specs by user benefit domain, not technical category
• Merge overlapping capabilities into single stronger statements""",

        "proposal": """DOCUMENT TYPE: Proposal
• Extract VALUE PROPOSITIONS and BENEFITS
• Keep the problem-solution narrative structure
• Extract key metrics/ROI if available
• Use the proposal's own benefit language (already marketing-adjacent)""",

        "marketing_brief": """DOCUMENT TYPE: Marketing Brief
• Use content almost as-is (minimal transformation)
• Respect existing messaging hierarchy
• Keep exact slogans and taglines unchanged""",

        "raw_content": """DOCUMENT TYPE: General Content
• Look for: product name, features, benefits, contact info
• Transform technical language to marketing language
• Select top 3-4 most impactful points""",
    }

    prompt = f"""You are a senior content strategist preparing material for a professional brochure.
Your job is to CRYSTALLIZE — not just summarize. Think like a copywriter at a top agency.

{type_instructions.get(doc_type, type_instructions['raw_content'])}

CONTENT RELEVANCE SCORING (mentally score each item):
• 9-10: Core selling point, unique differentiator → MUST include
• 7-8: Strong feature, impressive capability → Include if space
• 5-6: Nice-to-have, expected feature → Only if content is sparse
• 3-4: Generic (export PDF, manage tasks) → SKIP
• 1-2: Operational detail (login method, file formats) → ALWAYS SKIP

CONFIDENTIAL FILTERING — NEVER include:
• Specific prices, unit costs, quantities, VAT
• Internal codes (SKU, part numbers)
• Employee names → use generic titles
• Specific payment terms or deadlines

SEMANTIC DEDUPLICATION:
• If 2 items describe the same capability in different words → MERGE into 1
• Example: "Phân tích video" + "Phân tích nội dung video" → "Phân tích video chuyên sâu"

RULES:
• Identify 3-4 major capability domains from the document
• For each domain, write 2-3 ULTRA-SHORT bullet points
• Section titles: 3-4 words ONLY (e.g. "Giám sát tập trung")
• Each bullet: 10-18 words. Complete thought, not just 2 words.
• BAD bullet: "Hệ thống cho phép người dùng theo dõi và giám sát các hoạt động đáng ngờ theo thời gian thực" (too long)
• BAD bullet: "Giám sát" (too short — meaningless)
• GOOD bullet: "Giám sát hoạt động đáng ngờ theo thời gian thực trên mạng xã hội"
• {lang_instruction}
• Do NOT invent — only TRANSFORM what exists
• Total output: MAX 250 words (brochure has very limited space)

OUTPUT FORMAT (plain text, no markdown fences):
[Domain Title 1]
• Marketing-language bullet 1
• Marketing-language bullet 2
• Marketing-language bullet 3

[Domain Title 2]
• Marketing-language bullet 1
...

DOCUMENT:
{text}"""

    try:
        from openai import OpenAI
        client = OpenAI(api_key=OPENAI_API_KEY)
        response = client.chat.completions.create(
            model="gpt-5.2",
            messages=[{"role": "developer", "content": "You are a content analyst."}, {"role": "user", "content": prompt}],
            max_completion_tokens=2000,
        )
        summary = response.choices[0].message.content.strip()
        return summary if summary else text.strip()
    except Exception as e:
        print(f"[summarize] OpenAI summarization failed: {e}, returning raw text")
        return text.strip()


# ──────────────────────────────────────────────────────────────────────────────
# YAML Multi-Role Workflow
# ──────────────────────────────────────────────────────────────────────────────

_ROLES_YAML_PATH = os.path.join(os.path.dirname(__file__), "..", "skills", "brochure_roles.yaml")
_DESIGN_SYSTEM_PROMPT_PATH = os.path.join(os.path.dirname(__file__), "..", "skills", "design_system_prompt.md")
_cached_workflow = None
_cached_workflow_mtime = 0.0
_cached_full_yaml = None
_cached_design_system_prompt = None
_cached_design_system_mtime = 0.0


def _load_workflow(yaml_path: str = None, force_reload: bool = False) -> dict:
    """Load workflow definition from YAML file. Auto-reloads when file changes."""
    global _cached_workflow, _cached_workflow_mtime, _cached_full_yaml

    path = yaml_path or _ROLES_YAML_PATH
    current_mtime = os.path.getmtime(path)

    if _cached_workflow is not None and not force_reload and current_mtime == _cached_workflow_mtime:
        return _cached_workflow

    with open(path, "r", encoding="utf-8") as f:
        data = yaml.safe_load(f)

    _cached_workflow = data["workflow"]
    _cached_full_yaml = data  # Keep full YAML for design_layer_system etc.
    _cached_workflow_mtime = current_mtime
    return _cached_workflow


def _load_design_system_prompt() -> str:
    """Load condensed 450-rule design system from skills/design_system_prompt.md.

    Auto-reloads when file changes. Returns empty string if file missing.
    """
    global _cached_design_system_prompt, _cached_design_system_mtime

    path = _DESIGN_SYSTEM_PROMPT_PATH
    if not os.path.exists(path):
        return ""

    current_mtime = os.path.getmtime(path)
    if _cached_design_system_prompt is not None and current_mtime == _cached_design_system_mtime:
        return _cached_design_system_prompt

    with open(path, "r", encoding="utf-8") as f:
        _cached_design_system_prompt = f.read().strip()
    _cached_design_system_mtime = current_mtime
    return _cached_design_system_prompt


def _get_design_layer_system() -> str:
    """Extract design_layer_system from YAML and format as LLM-ready instruction text."""
    _load_workflow()  # Ensure YAML is loaded
    dls = _cached_full_yaml.get("design_layer_system", {})
    if not dls:
        return ""

    parts = []
    parts.append("═══ DESIGN LAYER SYSTEM (CRITICAL — follow this for EVERY page) ═══")
    parts.append(dls.get("core_principle", "").strip())
    parts.append("")

    cats = dls.get("layer_categories", {})
    for key in ["category_1_background", "category_2_frame", "category_3_illustration", "category_4_text"]:
        cat = cats.get(key, {})
        if cat:
            parts.append(f"▸ {cat.get('description', key)} [{cat.get('position', '')}]")
            rules = cat.get("rules", [])
            for r in rules:
                parts.append(f"  • {r}")

    parts.append("")
    parts.append("RESULT: Every panel/page MUST have ALL 4 categories:")
    parts.append("  1. BACKGROUND layer: gradient + AI wallpaper image covering the ENTIRE panel")
    parts.append("  2. FRAME layer: card borders, dividers, accent lines")
    parts.append("  3. ILLUSTRATION layer: AI background-image as full-panel wallpaper")
    parts.append("  4. TEXT layer: headings + body ON TOP of background (z-index:1)")
    parts.append("")
    parts.append("NO EMPTY SPACE: If a panel has whitespace >15% height → add background wallpaper image")
    parts.append("═══ END DESIGN LAYER SYSTEM ═══")
    return "\n".join(parts)


def _get_content_intelligence() -> str:
    """Extract content intelligence rules from YAML for planning LLM."""
    _load_workflow()  # Ensure YAML is loaded
    ci = _cached_full_yaml.get("content_intelligence", {})
    if not ci:
        return ""

    parts = []
    parts.append("═══ CONTENT INTELLIGENCE ENGINE (follow these rules for content processing) ═══")

    # Document type detection hints
    dtd = ci.get("document_type_detection", {})
    types = dtd.get("types", {})
    if types:
        parts.append("")
        parts.append("DOCUMENT TYPE STRATEGIES:")
        for tname, tdata in types.items():
            signals = tdata.get("signals", "")
            strategy = tdata.get("strategy", "").strip()
            if signals:
                parts.append(f"  • {tname}: signals=[{signals}]")
                # Include first 2 lines of strategy
                for line in strategy.split("\n")[:2]:
                    line = line.strip()
                    if line:
                        parts.append(f"    {line}")

    # Content hierarchy scoring
    hs = ci.get("hierarchy_scoring", {})
    criteria = hs.get("criteria", {})
    if criteria:
        parts.append("")
        parts.append("CONTENT SCORING (score each feature 1-10 before including):")
        for cname, cdata in criteria.items():
            q = cdata.get("question", "")
            w = cdata.get("weight", 0)
            parts.append(f"  • {cname} (weight:{w}): {q}")

    # Semantic dedup rules
    sd = ci.get("semantic_dedup", {})
    rules = sd.get("rules", [])
    if rules:
        parts.append("")
        parts.append("SEMANTIC DEDUP:")
        for r in rules[:2]:  # First 2 rules
            rule_text = r.get("rule", "")
            if rule_text:
                parts.append(f"  • {rule_text}")

    # Elevator pitch
    ep = ci.get("elevator_pitch", {})
    ep_inst = ep.get("instruction", "").strip()
    if ep_inst:
        parts.append("")
        # Include first 6 lines
        for line in ep_inst.split("\n")[:6]:
            line = line.strip()
            if line:
                parts.append(f"  {line}")

    parts.append("")
    parts.append("═══ END CONTENT INTELLIGENCE ═══")
    return "\n".join(parts)


def _build_project_context(plan_meta: dict, design_direction: str = "", user_content_summary: str = "") -> str:
    """Build a concise project context string from planning output.

    This is the CRITICAL dynamic variable that tells every LLM call:
    'This brochure is about X, for Y, in Z industry.'

    Injected into Phase 2 (Page Gen) and Phase 4 (QA) prompts.
    """
    if not plan_meta:
        return ""

    parts = []
    parts.append("═══ PROJECT CONTEXT (dynamic — from content analysis) ═══")

    product = plan_meta.get("product_name", "")
    company = plan_meta.get("company_name", "")
    tagline = plan_meta.get("product_tagline", "")
    industry = plan_meta.get("target_industry", "")
    contact = plan_meta.get("contact_info")

    # One-line elevator pitch
    if product and tagline:
        parts.append(f"PRODUCT: {product} — {tagline}")
    elif product:
        parts.append(f"PRODUCT: {product}")

    if company:
        parts.append(f"COMPANY: {company}")

    if industry:
        parts.append(f"INDUSTRY: {industry}")

    # Contact info summary
    if contact and isinstance(contact, dict):
        contact_parts = []
        for key in ("address", "phone", "email", "website"):
            val = contact.get(key)
            if val and val.strip() and val.strip() not in ("null", "None", "N/A"):
                contact_parts.append(f"{key}: {val.strip()}")
        if contact_parts:
            parts.append(f"CONTACT: {' | '.join(contact_parts)}")
        else:
            parts.append("CONTACT: Not provided in source document")
    else:
        parts.append("CONTACT: Not provided in source document")

    if design_direction:
        parts.append(f"DESIGN: {design_direction}")

    # User content summary (condensed version of what user uploaded)
    if user_content_summary:
        words = user_content_summary.split()
        if len(words) > 200:
            summary = " ".join(words[:200]) + "..."
        else:
            summary = user_content_summary
        parts.append(f"CONTENT SUMMARY: {summary}")

    parts.append("═══ END PROJECT CONTEXT ═══")
    parts.append("")
    parts.append("IMPORTANT: ALL content in this brochure must relate to the product/company above.")
    parts.append("Do NOT invent features, company names, or contact info not in the project context.")

    return "\n".join(parts)


def _get_industry_design_preset(industry: str) -> str:
    """Get industry-specific design preset from YAML."""
    _load_workflow()  # Ensure YAML is loaded
    ind = _cached_full_yaml.get("industry_design", {})
    presets = ind.get("presets", {})
    if not presets or not industry:
        return ""

    industry_lower = industry.lower().strip()
    for preset_name, preset_data in presets.items():
        industries = preset_data.get("industries", [])
        if any(ind_tag in industry_lower for ind_tag in industries):
            parts = []
            parts.append(f"═══ INDUSTRY DESIGN PRESET: {preset_name} ═══")
            parts.append(f"Theme: {preset_data.get('theme', 'light')}")
            parts.append(f"Palette: {preset_data.get('palette_suggestion', '')}")
            parts.append(f"Accents: {preset_data.get('accent_colors', [])}")
            parts.append(f"Mood: {preset_data.get('mood', '')}")
            parts.append(f"Typography: {preset_data.get('typography', '')}")
            parts.append(f"Imagery: {preset_data.get('imagery', '')}")
            special = preset_data.get("special_rules", [])
            for sr in special:
                parts.append(f"  • {sr}")
            parts.append("═══ END INDUSTRY PRESET ═══")
            return "\n".join(parts)

    return ""


def _get_narrative_flow(panel_type: str = "") -> str:
    """Extract narrative flow guidance for a specific panel type."""
    _load_workflow()  # Ensure YAML is loaded
    nf = _cached_full_yaml.get("narrative_flow", {})
    if not nf:
        return ""

    story = nf.get("story_arc", {}).get("bifold_narrative", {})
    if not story:
        return ""

    # Map panel types to narrative keys
    type_map = {
        "cover": "cover_right",
        "contact": "contact_left",
        "features": "features_inside_left",
        "details": "details_inside_right",
    }

    key = type_map.get(panel_type, "")
    if key and key in story:
        narrative = story[key].strip()
        return f"NARRATIVE ROLE: {narrative}"

    return ""


def _get_css_components(panel_type: str = "") -> str:
    """Extract CSS component library from YAML section 13.

    Returns copy-paste-ready HTML component templates for the LLM.
    Selects relevant components based on panel type.
    """
    _load_workflow()
    comps = _cached_full_yaml.get("css_components", {})
    if not comps:
        return ""

    parts = []
    parts.append("═══ CSS COMPONENT LIBRARY (use these patterns — copy & adapt) ═══")

    # Always include design tokens (spacing, type scale)
    ts = comps.get("type_scale", {})
    if ts:
        parts.append("TYPE SCALE:")
        for level, data in ts.items():
            if isinstance(data, dict):
                parts.append(f"  {level}: {data.get('size','')} / weight:{data.get('weight','')} → {data.get('use','')}")
            elif level == "vietnamese_note":
                parts.append(f"  ⚠ {data}")

    spacing = comps.get("spacing_scale", {})
    if spacing:
        vals = [f"{k}={v}" for k, v in spacing.items() if k != "rule"]
        parts.append(f"SPACING: {', '.join(vals)}")
        if "rule" in spacing:
            parts.append(f"  ⚠ {spacing['rule']}")

    # Select relevant components by panel type
    component_map = {
        "cover": ["glass_card", "cta_button", "divider"],
        "contact": ["contact_line", "cta_button", "divider", "glass_card"],
        "features": ["feature_card", "stat_card", "bullet_item", "section_title", "glass_card"],
        "details": ["process_step", "bullet_item", "section_title", "stat_card", "glass_card"],
        "stats": ["stat_card", "section_title"],
    }
    relevant = component_map.get(panel_type, list(component_map.get("features", [])))

    for comp_name in relevant:
        comp = comps.get(comp_name, {})
        if comp and isinstance(comp, dict):
            desc = comp.get("description", comp_name)
            html = comp.get("html", "")
            if html:
                parts.append(f"\n▸ {comp_name.upper()} — {desc}")
                parts.append(html.strip())
                light = comp.get("light_variant", "")
                if light:
                    parts.append(f"  Light theme: {light.strip()}")

    parts.append("═══ END CSS COMPONENTS ═══")
    return "\n".join(parts)


def _get_a4_layout_guidance(page_type: str = "", total_pages: int = 0, paper_size_key: str = "") -> str:
    """Extract A4 layout guidance from YAML section 14.

    Returns layout structure templates and page flow guidance.
    Only applies to A4 paper sizes (not bifold/trifold).
    """
    # Only inject for A4 sizes
    if paper_size_key and "a4" not in paper_size_key:
        return ""

    _load_workflow()
    layouts = _cached_full_yaml.get("a4_layouts", {})
    if not layouts:
        return ""

    parts = []
    parts.append("═══ A4 LAYOUT GUIDANCE ═══")

    # Page type structure
    page_types = layouts.get("page_types", {})
    pt_data = page_types.get(page_type, {})
    if pt_data:
        desc = pt_data.get("description", "")
        parts.append(f"PAGE TYPE: {page_type} — {desc}")
        structure = pt_data.get("structure", "")
        if structure:
            parts.append(f"STRUCTURE:\n{structure.strip()}")
        sub_layouts = pt_data.get("layouts", {})
        if sub_layouts:
            parts.append("LAYOUT OPTIONS:")
            for lname, ldata in sub_layouts.items():
                s = ldata.get("structure", "")
                c = ldata.get("css", "")
                parts.append(f"  • {lname}: {s} → CSS: {c}")

    # Page flow narrative
    page_flow = layouts.get("page_flow", {})
    flow_key = {2: "two_page", 3: "three_page", 4: "four_page", 6: "six_page"}.get(total_pages, "")
    if flow_key and flow_key in page_flow:
        flow = page_flow[flow_key]
        parts.append(f"\nPAGE FLOW ({total_pages} pages): {flow.get('flow', '')}")

    parts.append("═══ END A4 LAYOUT ═══")
    return "\n".join(parts)


def _inject_placeholders(text: str, width_mm: int, height_mm: int, paper_label: str, language: str, **extra) -> str:
    """Replace {placeholder} tokens in YAML task text."""
    lang_full = "Vietnamese" if language == "vi" else "English"
    text = text.replace("{width_mm}", str(width_mm))
    text = text.replace("{height_mm}", str(height_mm))
    text = text.replace("{paper_label}", paper_label)
    text = text.replace("{language}", lang_full)
    for k, v in extra.items():
        text = text.replace("{" + k + "}", str(v))
    return text


def _build_planning_prompt(
    width_mm: int, height_mm: int, paper_label: str, language: str,
    description: str, design_description: str = None, num_images: int = 0,
) -> tuple[str, str]:
    """Build system + user prompts for Phase 1: Planning.

    Returns (system_prompt, user_prompt).
    The LLM should output a JSON plan with page-by-page content allocation.
    """
    workflow = _load_workflow()
    planning_task = workflow["planning"]["task"]
    system_prompt = _inject_placeholders(planning_task, width_mm, height_mm, paper_label, language)

    # Append content intelligence rules to system prompt
    ci_rules = _get_content_intelligence()
    if ci_rules:
        system_prompt = f"{system_prompt}\n\n{ci_rules}"

    # User prompt — description may contain structured sections from frontend:
    #   === BROCHURE CONTENT ===  → actual text content for brochure pages
    #   === USER INSTRUCTIONS === → directions on HOW to build (not content)
    # If no sections present, treat entire description as content.
    desc = description.strip()
    has_structured_sections = "=== BROCHURE CONTENT" in desc or "=== USER INSTRUCTIONS" in desc

    parts = []
    if has_structured_sections:
        # Frontend already structured it — pass through with reinforcement
        parts.append(desc)
        parts.append("")
        parts.append("CRITICAL RULES:")
        parts.append("- Text inside BROCHURE CONTENT sections is the ACTUAL content to distribute across pages.")
        parts.append("- Text inside USER INSTRUCTIONS sections are DIRECTIONS — do NOT put them as brochure page content.")
        parts.append("- If no BROCHURE CONTENT section exists, the user only gave instructions — create a minimal brochure with placeholder text that clearly says [CONTENT NEEDED].")
    else:
        # Legacy / plain text — treat as content
        parts.append("=== USER CONTENT (use EXACTLY as provided, do NOT invent anything) ===")
        parts.append(desc)
        parts.append("=== END USER CONTENT ===")

    if design_description:
        parts.append("")
        parts.append("=== DESIGN REFERENCE (from analyzed reference images) ===")
        parts.append(design_description.strip())
        parts.append("=== END DESIGN REFERENCE ===")

    if num_images > 0:
        parts.append("")
        parts.append(f"{num_images} reference images were uploaded for DESIGN ANALYSIS ONLY.")
        parts.append("Do NOT place reference images in the brochure.")

    # Always instruct the planner to include ai_image descriptions
    parts.append("")
    parts.append("IMPORTANT — AI IMAGES (2 TYPES):")
    parts.append("")
    parts.append('1. BACKGROUND WALLPAPER ("ai_image" field): For EVERY page/panel,')
    parts.append('   provide an "ai_image" field describing a background wallpaper.')
    parts.append("   These fill the ENTIRE panel background. Text overlaid on top with semi-transparent overlay.")
    parts.append("")
    parts.append('2. PER-CARD IMAGES ("content_images" field): Each feature/detail card gets its OWN illustration image.')
    parts.append('   FEATURES panel (left): provide 4 images with keys "feat1", "feat2", "feat3", "feat4"')
    parts.append('   DETAILS panel (right): provide 4 images with keys "det1", "det2", "det3", "det4"')
    parts.append('   Each image illustrates the specific feature/detail it belongs to.')
    parts.append("")
    parts.append("IMAGE RULES:")
    parts.append("- Cover panel (page 1 right): 1 wallpaper AI image (hero)")
    parts.append("- Contact panel (page 1 left): NO wallpaper, NO ai_image — use CSS gradient background only")
    parts.append("- Features panel (page 2 left): NO wallpaper — ONLY 4 content images (feat1-feat4)")
    parts.append("- Details panel (page 2 right): NO wallpaper — ONLY 4 content images (det1-det4)")
    parts.append("- Total: 1 wallpaper (cover) + 8 content images = 9 AI images")
    parts.append("- CRITICAL: Only the COVER panel has an 'ai_image' field. Features/Details panels set 'ai_image': null")
    parts.append("- Each content image fills 35-40% of its card width, 100% height")
    parts.append("")
    parts.append("CRITICAL — DYNAMIC DESCRIPTIONS:")
    parts.append("   Image descriptions MUST match the SPECIFIC feature/detail in that card.")
    parts.append("   Describe something a photographer would shoot to illustrate THAT feature.")
    parts.append("")
    parts.append("EXAMPLE (for a drug monitoring platform):")
    parts.append('{')
    parts.append('  "panel": "left", "type": "features", "title": "Tính năng chính",')
    parts.append('  "ai_image": null,')
    parts.append('  "content_images": [')
    parts.append('    {"key": "feat1", "description": "Close-up of analyst hands typing at a multi-monitor workstation, dark ambient office, cyan glow on screens, 85mm lens, without any text", "size": "medium"},')
    parts.append('    {"key": "feat2", "description": "Stack of case files on a desk with a magnifying glass, subtle blue light, shallow focus, 50mm lens, without any text", "size": "medium"},')
    parts.append('    {"key": "feat3", "description": "CCTV camera mounted on building exterior, city night with bokeh lights, 85mm lens, without any text", "size": "medium"},')
    parts.append('    {"key": "feat4", "description": "Professional headset and microphone on a desk, recording studio ambient light, without any text", "size": "medium"}')
    parts.append('  ],')
    parts.append('  "content_text": "01 | Thu thập tự động\\nDữ liệu hằng ngày, phân loại theo đối tượng.\\n..."')
    parts.append('}')
    parts.append("")
    parts.append("AI IMAGE PROMPT RULES (CRITICAL):")
    parts.append("- Style: REAL PHOTOGRAPH ONLY. Like Shutterstock/Getty stock photos.")
    parts.append("- Each image: sharp focus, professional, real workplace/equipment, 35mm or 85mm lens")
    parts.append("- FORBIDDEN: 'illustration', 'icon', 'diagram', 'pipeline', 'visualization', 'concept', 'isometric', '3D', 'flat design'")
    parts.append("- Always end with: 'without any text or letters or numbers'")
    parts.append("")
    parts.append("PAGE FILL RULE: Every grid cell must be filled. No empty space.")

    parts.append("")
    parts.append("═══ BIFOLD PANEL ASSIGNMENT (CRITICAL — do NOT swap panels) ═══")
    parts.append("Page 1 (OUTSIDE when folded):")
    parts.append("  LEFT panel = CONTACT/BACK — Company name, address, phone, email, website, QR code")
    parts.append("  RIGHT panel = COVER/FRONT — Product name, tagline, hero visual, CTA")
    parts.append("Page 2 (INSIDE when opened):")
    parts.append("  LEFT panel = FEATURES — Core capabilities, feature cards with content images")
    parts.append("  RIGHT panel = DETAILS — Deeper info, specs, process steps, stats")
    parts.append("")
    parts.append("CONTACT PANEL RULES:")
    parts.append("- If contact info IS available: company name, address, phone, email, website, QR code")
    parts.append("- If contact info is NOT available: use a strong CTA layout instead:")
    parts.append("  • Large product name/logo (takes ~30% of panel height)")
    parts.append("  • 1-2 key selling phrases (large font, centered)")
    parts.append("  • A prominent CTA button ('Liên hệ ngay' / 'Tìm hiểu thêm')")
    parts.append("  • The wallpaper image should be visible — DO NOT cover it with text blocks")
    parts.append("  • NEVER write '(Không hiển thị số điện thoại...)' or any explanation about missing data")
    parts.append("  • FILL THE ENTIRE PANEL — no large empty white space")
    parts.append("")
    parts.append("COVER PANEL RULES:")
    parts.append("- Product name = BIGGEST text on entire brochure (40-60pt)")
    parts.append("- Tagline directly below product name (16-20pt)")
    parts.append("- DO NOT put content inside a floating card/box on the cover")
    parts.append("- Cover layout = centered vertically: logo on top, product name, tagline, 1-2 selling points")
    parts.append("- Let the wallpaper image be the visual — text is clean and large on the overlay")
    parts.append("═══ END BIFOLD PANEL ASSIGNMENT ═══")
    parts.append("")
    parts.append("═══ BROCHURE WRITING PHILOSOPHY (based on real brochure benchmarks) ═══")
    parts.append("A brochure is MARKETING COPY — concise, visual, focused on core value.")
    parts.append("Benchmarks from real brochures: 400-600 words total, 200-300 words/page, 3-5 core features.")
    parts.append("")
    parts.append("CONTENT STRUCTURE (MAX word counts PER PANEL — VERY SHORT):")
    parts.append("1. COVER (page 1 right): Product name + tagline (MAX 20 words)")
    parts.append("2. CONTACT (page 1 left): Company name + brief description + contact info (MAX 35 words)")
    parts.append("3. FEATURES (page 2 left): 4 numbered features, each: title (3 words) + description (6-10 words) → MAX 60 words")
    parts.append("4. DETAILS (page 2 right): 4 items in 2x2 grid, each: title (3 words) + description (6-10 words) → MAX 60 words")
    parts.append("TOTAL BROCHURE: 150-250 words. LESS IS MORE.")
    parts.append("CRITICAL: Page 2 panels have FIXED HEIGHT. Overflow HIDDEN.")
    parts.append("")
    parts.append("TEXT RULES — ULTRA CONCISE:")
    parts.append("- Feature descriptions: 6-10 words. HALF of what you'd normally write.")
    parts.append("- Every title: 3-4 words.")
    parts.append("- NEVER write text >15 words in a single block.")
    parts.append("- BAD: 'Tự động ghi nhận dữ liệu theo đối tượng/hội nhóm, phát hiện dấu hiệu mua bán, vận chuyển, sử dụng hoặc tàng trữ và đưa lên bản đồ số nghiệp vụ.'")
    parts.append("- GOOD: 'Thu thập và phân tích dữ liệu mạng xã hội hằng ngày.'")

    parts.append("")
    parts.append("THEME GUIDELINE:")
    parts.append("Follow the design_direction. For security/tech: PREFER DARK theme (dark navy + cyan accents).")
    parts.append("Dark themes with CSS gradient backgrounds look MORE professional than flat white.")
    parts.append("DARK THEME: background #081427→#0B1B33, text rgba(255,255,255,0.92), accent #00C2D1")
    parts.append("LIGHT THEME: Only if user/reference explicitly requests it.")
    parts.append("")
    parts.append("═══ PROFESSIONAL DESIGN PRINCIPLES ═══")
    parts.append("1. MULTI-LAYER BACKGROUNDS: CSS gradients + subtle grid pattern + radial glows. NOT flat color.")
    parts.append("2. NEAR-INVISIBLE CARDS: rgba(255,255,255,0.04) background, subtle border. NOT opaque blocks.")
    parts.append("3. LEFT ACCENT BAR: Feature cards with 3px left border in accent color + numbered badge.")
    parts.append("4. TYPOGRAPHY: H1 40pt/900, H2 22pt/800, Body 10pt — opacity-based text hierarchy.")
    parts.append("5. BREATHING ROOM: 20-30% negative space. justify-content:space-between fills panel naturally.")
    parts.append("6. NO EMOJI — use ▸ bullets, colored dots, circle badges. NO web UI elements.")
    parts.append("═══ END DESIGN PRINCIPLES ═══")
    parts.append("")
    parts.append("Output ONLY the JSON plan. No markdown fences, no explanation.")

    return system_prompt, "\n".join(parts)


def _parse_planning_json(raw: str) -> dict:
    """Extract JSON from LLM planning output, handling markdown fences."""
    text = raw.strip()
    # Strip markdown code fences
    if text.startswith("```"):
        first_nl = text.find("\n")
        if first_nl != -1:
            text = text[first_nl + 1:]
        if text.endswith("```"):
            text = text[:-3].rstrip()

    # Try to find JSON object in the text
    start = text.find("{")
    if start == -1:
        raise ValueError("No JSON object found in planning output")

    # Find matching closing brace
    depth = 0
    for i in range(start, len(text)):
        if text[i] == "{":
            depth += 1
        elif text[i] == "}":
            depth -= 1
            if depth == 0:
                json_str = text[start:i + 1]
                return json.loads(json_str)

    raise ValueError("Incomplete JSON in planning output")


def _build_page_prompt(
    width_mm: int, height_mm: int, paper_label: str, language: str,
    page_plan: dict, total_pages: int, design_direction: str,
    design_description: str = None, num_images: int = 0,
    paper_size_key: str = "", user_content_summary: str = "",
) -> tuple[str, str]:
    """Build system + user prompts for Phase 2: Per-page HTML generation.

    Returns (system_prompt, user_prompt).
    """
    workflow = _load_workflow()
    page_task = workflow["page_generation"]["task"]

    page_num = page_plan.get("page_num", 1)

    # Build design reference section — includes layer system from YAML
    layer_system = _get_design_layer_system()
    design_ref = ""
    if design_description:
        design_ref = f"=== DESIGN REFERENCE (from analyzed reference images) ===\n{design_description}\n=== END DESIGN REFERENCE ===\nIMPORTANT: Replicate the design style described above."
    else:
        design_ref = "No reference images. Use professional design standards from the instructions above."
    if layer_system:
        design_ref = f"{layer_system}\n\n{design_ref}"

    # Add industry-specific design preset if available
    meta = page_plan.get("meta", {})
    target_industry = meta.get("target_industry", "")
    industry_preset = _get_industry_design_preset(target_industry)
    if industry_preset:
        design_ref = f"{design_ref}\n\n{industry_preset}"

    # Add narrative flow guidance + CSS components for each panel type
    panels = page_plan.get("panels", [])
    narrative_hints = []
    css_components_block = ""
    for panel in panels:
        panel_type = panel.get("type", "")
        nf = _get_narrative_flow(panel_type)
        if nf:
            panel_label = panel.get("panel", "")
            narrative_hints.append(f"[{panel_label.upper()} panel] {nf}")
        # Get CSS components relevant to this panel type (use first panel type found)
        if not css_components_block and panel_type:
            css_components_block = _get_css_components(panel_type)
    if narrative_hints:
        design_ref = f"{design_ref}\n\n" + "\n".join(narrative_hints)

    # For single-page (A4) formats, get CSS components based on page type
    if not css_components_block:
        page_type = page_plan.get("type", "features")
        css_components_block = _get_css_components(page_type)
    if css_components_block:
        design_ref = f"{design_ref}\n\n{css_components_block}"

    # A4 layout guidance (only for A4 paper sizes)
    page_type = page_plan.get("type", "")
    a4_guidance = _get_a4_layout_guidance(page_type, total_pages, paper_size_key)
    if a4_guidance:
        design_ref = f"{design_ref}\n\n{a4_guidance}"

    # Build project context from meta (dynamic variable — tells LLM what this brochure is about)
    project_ctx = _build_project_context(meta, design_direction, user_content_summary)

    system_prompt = _inject_placeholders(
        page_task, width_mm, height_mm, paper_label, language,
        page_num=page_num,
        total_pages=total_pages,
        page_plan=json.dumps(page_plan, ensure_ascii=False, indent=2),
        design_direction=design_direction,
        design_reference=design_ref,
        project_context=project_ctx,
    )

    # Inject condensed 450-rule design system (from skills/design_system_prompt.md)
    design_system_rules = _load_design_system_prompt()
    if design_system_rules:
        system_prompt = f"{system_prompt}\n\n═══ DESIGN SYSTEM RULES (450 rules — follow ALL) ═══\n{design_system_rules}\n═══ END DESIGN SYSTEM RULES ═══"

    # User prompt: the actual content for this page
    # Handle both flat pages (content_text at top level) and panel-based pages (bifold/trifold)
    panels = page_plan.get("panels", [])
    content_text = page_plan.get("content_text", "")

    parts = []
    parts.append(f"Generate HTML for PAGE {page_num} of {total_pages}.")
    parts.append("")

    if panels and not content_text:
        # Panel-based layout (bifold/trifold) — content is inside panels
        parts.append("=== PAGE CONTENT (use EXACTLY as provided) ===")
        for pi, panel in enumerate(panels):
            panel_label = panel.get("panel", f"panel{pi}")
            panel_title = panel.get("title", "")
            panel_content = panel.get("content_text", "")
            parts.append(f"\n--- PANEL: {panel_label.upper()} ---")
            if panel_title:
                parts.append(f"Title: {panel_title}")
            parts.append(panel_content)
        parts.append("\n=== END PAGE CONTENT ===")
    else:
        parts.append("=== PAGE CONTENT (use EXACTLY as provided) ===")
        parts.append(content_text)
        parts.append("=== END PAGE CONTENT ===")

    # AI-generated image placeholders — check both top-level and panels
    # TWO TYPES: (1) wallpaper backgrounds, (2) content images inside layout
    ai_image_desc = page_plan.get("ai_image")
    if ai_image_desc:
        parts.append("")
        parts.append(f"AI WALLPAPER IMAGE for this page: {ai_image_desc}")
        parts.append("MUST use as FULL background-image covering the ENTIRE page div:")
        parts.append(f'<section class="page" style="background-image:url(\'__AI_IMAGE_page{page_num}__\');background-size:cover;background-position:center;position:relative;">')
        parts.append(f'  <div style="position:absolute;inset:0;background:rgba(0,0,0,0.45);"></div> <!-- overlay -->')
        parts.append(f'  <div style="position:relative;z-index:1;"> ... all text content here ... </div>')
        parts.append("</section>")

    if panels:
        for pi, panel in enumerate(panels):
            panel_ai = panel.get("ai_image")
            panel_label = panel.get("panel", f"panel{pi}")
            if panel_ai and isinstance(panel_ai, str) and panel_ai.strip():
                # ALL panels: NO photo backgrounds. SOLID backgrounds only.
                # Photo backgrounds behind text always create readability issues for print.
                parts.append("")
                parts.append(f"NOTE: {panel_label} panel — DO NOT use background-image or photo backgrounds.")
                parts.append(f"Use a SOLID background color (light: #FFFFFF or #F8F9FA, dark: #0F1923).")
                parts.append(f"Content images go INSIDE cards as <img> elements, NOT as panel backgrounds.")

            # Content images (individual images inside cards/sections)
            content_images = panel.get("content_images", [])
            if content_images:
                parts.append("")
                parts.append(f"CONTENT IMAGES for {panel_label} panel — use INSIDE cards, filling the image zone:")
                for ci in content_images:
                    ci_key = ci.get("key", "img")
                    ci_desc = ci.get("description", "")
                    placeholder = f"__AI_IMAGE_content_{page_num}_{panel_label}_{ci_key}__"
                    parts.append(f'  • {ci_key}: <img src="{placeholder}" style="width:100%;height:100%;object-fit:cover;display:block;">')
                    parts.append(f"    Description: {ci_desc}")
                parts.append("Each image fills its card's image zone (width:100%;height:100%;object-fit:cover).")
                parts.append("Wrap in a div with overflow:hidden. Image is NOT a background — it's an <img> element.")

    # Also check top-level content_images (non-panel pages)
    top_content_images = page_plan.get("content_images", [])
    if top_content_images:
        parts.append("")
        parts.append("CONTENT IMAGES for this page (use as <img> elements INSIDE your layout):")
        for ci in top_content_images:
            ci_key = ci.get("key", "img")
            ci_desc = ci.get("description", "")
            ci_size = ci.get("size", "medium")
            size_map = {"small": "80px", "medium": "180px", "large": "300px"}
            css_size = size_map.get(ci_size, "180px")
            placeholder = f"__AI_IMAGE_content_{page_num}_{ci_key}__"
            parts.append(f'  • {ci_key}: <img src="{placeholder}" style="width:{css_size};height:auto;border-radius:12px;object-fit:cover;" alt="{ci_desc[:50]}">')
            parts.append(f"    Description: {ci_desc}")
        parts.append("Place these images INSIDE feature cards, next to text, or as section illustrations.")

    # Reinforce image usage rules depending on page type
    if panels:
        parts.append("")
        parts.append("CRITICAL — ALL PANELS IMAGE RULES:")
        parts.append("• DO NOT use background-image on ANY panel. Use SOLID background color ONLY.")
        parts.append("• Panel background: light theme → #FFFFFF or #F8F9FA; dark theme → #0F1923")
        parts.append("• CONTENT IMAGES: Use <img> elements INSIDE cards/sections (__AI_IMAGE_content_*__).")
        parts.append("• Feature cards: SOLID background + text + optional content image inside card.")
        parts.append("• The goal is MAXIMUM TEXT READABILITY — solid backgrounds, high contrast.")
        parts.append("• NO photo backgrounds, NO overlays, NO blur, NO glass effects on ANY panel.")

    # Logo placeholder — always available
    meta = page_plan.get("meta", {})
    product_name = meta.get("product_name", "")
    if product_name:
        parts.append("")
        parts.append(f"LOGO: Use <img src=\"__AI_IMAGE_logo__\" style=\"width:50px;height:50px;border-radius:8px;\"> for the company/product logo.")
        parts.append(f"Product name: {product_name}")
        company_name = meta.get("company_name", "")
        if company_name:
            parts.append(f"Company name: {company_name}")
        contact = meta.get("contact_info")
        if contact and isinstance(contact, dict):
            parts.append(f"Contact info: {json.dumps(contact, ensure_ascii=False)}")
        parts.append("Do NOT use text as logo — always use the <img> logo placeholder.")

    # QR code for contact panels — ONLY if real website exists
    if panels:
        for panel in panels:
            if panel.get("type") == "contact":
                website = ""
                if meta.get("contact_info") and isinstance(meta["contact_info"], dict):
                    website = (meta["contact_info"].get("website") or "").strip()
                if website and website not in ("https://example.com", "example.com"):
                    parts.append("")
                    parts.append(f'QR CODE: Write text "[QR code]" where the QR should appear — backend will auto-replace with actual QR image linking to {website}.')
                else:
                    parts.append("")
                    parts.append('NO QR CODE: No website URL found. Do NOT add QR code. Use the space for company description or CTA instead.')
                break

    parts.append("")
    parts.append("IMPORTANT: Do NOT use reference images. Do NOT use __IMAGE_X__ placeholders.")
    parts.append("Only use __AI_IMAGE_* placeholders where the plan specifies an ai_image.")
    parts.append("")
    parts.append("STRICT RULES:")
    parts.append("• NO placeholder text: [Logo], [—], [Đơn vị], [Thông tin liên hệ] — omit field if no data")
    parts.append("• NO duplicate content — each piece of info appears ONCE only")
    parts.append("• NO structural labels: 'VISUAL REFERENCE', 'OUTSIDE • BACK', etc.")
    parts.append("• Internal spacing: use px (8-16px), NEVER mm for gap/margin/padding")

    # ═══════════════════════════════════════════════════════════════════
    # LAYOUT SKELETON — precise wireframe with ~100 parameters
    # Replaces hardcoded HTML templates. LLM follows skeleton structure,
    # fills content, uses <img> placeholders for ALL visuals (no SVG).
    # ═══════════════════════════════════════════════════════════════════

    skeleton = _build_layout_skeleton(
        panel_type=page_plan.get("type", "features"),
        page_num=page_num,
        total_pages=total_pages,
        width_mm=width_mm,
        height_mm=height_mm,
        paper_size_key=paper_size_key,
    )
    parts.append("")
    parts.append(skeleton)

    parts.append("")
    parts.append("IMPORTANT: Fill REAL content from the plan into the skeleton above.")
    parts.append("Replace placeholder text with actual content. Use __AI_IMAGE_*__ placeholders for ALL visuals.")
    parts.append("NEVER use SVG, emoji, or CSS shapes for icons — use <img> placeholders only.")

    parts.append("")
    parts.append("█ CRITICAL: NO OVERFLOW + NO EMPTY SPACE █")
    parts.append(f"Page dimensions: {width_mm}mm × {height_mm}mm — content MUST fit within this box.")
    parts.append("NO OVERFLOW rules:")
    parts.append("- <section> has overflow:hidden — anything outside is INVISIBLE (clipped)")
    parts.append("- Every text block: use clamp-2/clamp-3/clamp-4 to limit lines")
    parts.append("- Every flex item: flex-shrink:1 (never 0) so items compress if needed")
    parts.append("- Total content height MUST be < page height minus top+bottom padding")
    parts.append("- If unsure: reduce font sizes, tighten gaps, shorten text")
    parts.append("NO EMPTY SPACE rules:")
    parts.append("- Main content container: flex:1 to fill available height")
    parts.append("- Column layouts: justify-content:space-between to distribute evenly")
    parts.append("- Every zone must contain content — no blank areas > 15% page height")
    parts.append("- If content is sparse: enlarge images, increase letter-spacing, add subtle decorative elements")

    parts.append("")
    parts.append("Output ONLY <section class=\"page\" style=\"...\"> ... </section>")
    parts.append("No DOCTYPE, no html/head/body, no explanation.")

    return system_prompt, "\n".join(parts)


def _assemble_html(page_sections: list[str], width_mm: int, height_mm: int) -> str:
    """Phase 3: Assemble individual page sections into a complete HTML document."""
    # Fix last page: page-break-after should be auto
    # (handled via CSS :last-child)

    css = f"""* {{ box-sizing: border-box; margin: 0; padding: 0; }}
html,body {{ height:100%; margin:0; padding:0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background:#060d1a; }}
@page {{ size: {width_mm}mm {height_mm}mm; margin: 0; }}
@media print {{ body {{ margin: 0; }} }}
section.page {{ width: {width_mm}mm; height: {height_mm}mm; overflow: hidden; position: relative; box-sizing: border-box; page-break-after: always; }}
section.page:last-child {{ page-break-after: auto; }}
.page-inner {{ width:100%; height:100%; display:flex; flex-direction:row; gap:0; }}
.panel {{ width:50%; height:100%; position:relative; overflow:hidden; padding:12mm; display:flex; flex-direction:column; justify-content:space-between; gap:6mm; }}
.media {{ border-radius:12px; overflow:hidden; }}
.media img {{ width:100%; height:100%; object-fit:cover; display:block; }}"""

    pages_html = "\n\n".join(page_sections)

    html = f"""<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Brochure</title>
<style>
{css}
</style>
</head>
<body>
{pages_html}
</body>
</html>"""

    return html


def _build_qa_prompt(
    width_mm: int, height_mm: int, language: str, total_pages: int,
    plan_meta: dict = None, design_direction: str = "",
    user_content_summary: str = "",
) -> str:
    """Build system prompt for Phase 4: QA review.

    Now includes project_context so QA knows what the brochure is about.
    """
    workflow = _load_workflow()
    qa_task = workflow["qa"]["task"]

    # Build project context for QA (so it knows what content to expect)
    project_ctx = _build_project_context(plan_meta or {}, design_direction, user_content_summary)

    return _inject_placeholders(
        qa_task, width_mm, height_mm, "", language,
        total_pages=total_pages,
        project_context=project_ctx,
    )


# ──────────────────────────────────────────────────────────────────────────────
# LLM Providers
# ──────────────────────────────────────────────────────────────────────────────

def analyze_design_structured(
    reference_images: list[tuple[str, bytes]],
    api_key: Optional[str] = None,
) -> dict:
    """Analyze reference images and return a structured Design Matrix (JSON).

    Uses OpenAI GPT-5.2 vision capabilities.

    Used by both:
    - Pipeline Phase 1 (vision analysis during brochure generation)
    - /brochure/analyze-design endpoint (live UI preview)

    Returns a dict with colors, typography, layout, theme, mood, decorative, summary.
    Falls back to a minimal dict with 'raw_text' if JSON parsing fails.
    """
    from openai import OpenAI
    client = OpenAI(api_key=api_key or OPENAI_API_KEY)

    content = []
    for filename, img_data in reference_images:
        mime = _get_mime_type(filename)
        b64 = base64.b64encode(img_data).decode("utf-8")
        content.append({
            "type": "image_url",
            "image_url": {"url": f"data:{mime};base64,{b64}", "detail": "high"},
        })

    content.append({
        "type": "text",
        "text": """Analyze these design reference images. Return a JSON object with this exact structure:

{
  "colors": {
    "dominant": {"hex": "#XXXXXX", "name": "Color Name", "usage": "Main background", "css_var": "--color-bg-primary"},
    "secondary": {"hex": "#XXXXXX", "name": "...", "usage": "Cards/sections background", "css_var": "--color-bg-secondary"},
    "accent": {"hex": "#XXXXXX", "name": "...", "usage": "CTAs, highlights, borders", "css_var": "--color-accent"},
    "text_primary": {"hex": "#XXXXXX", "name": "...", "usage": "Headings, body text", "css_var": "--color-text"},
    "text_secondary": {"hex": "#XXXXXX", "name": "...", "usage": "Captions, muted text", "css_var": "--color-text-muted"},
    "additional": [{"hex": "#XXXXXX", "name": "...", "usage": "...", "css_var": "--color-extra-N"}]
  },
  "typography": {
    "heading_style": "Bold sans-serif, ~28pt, uppercase",
    "body_style": "Regular, ~10pt, left-aligned, 1.6 line-height",
    "hierarchy_levels": 3,
    "font_family_suggestion": "system-ui, -apple-system, sans-serif"
  },
  "layout": {
    "style": "grid / z-pattern / centered / asymmetric",
    "columns": 2,
    "negative_space": "30%",
    "content_density": "medium"
  },
  "theme": "dark",
  "mood": "professional tech / corporate / playful / luxury",
  "decorative": ["gradient backgrounds", "corner accents", "subtle patterns"],
  "summary": "One-line overall design description"
}

Be precise with hex colors — estimate exact values from the images.
Output ONLY valid JSON, no markdown fences, no extra text.""",
    })

    resp = client.chat.completions.create(
        model="gpt-5.2",
        messages=[
            {"role": "developer", "content": "You are a UI/UX design analyst. Analyze visual designs and return structured JSON. Output ONLY valid JSON."},
            {"role": "user", "content": content},
        ],
        max_completion_tokens=2000,
    )
    raw = resp.choices[0].message.content.strip()

    # Parse JSON, with fallback
    try:
        # Strip markdown fences if present
        text = raw
        if text.startswith("```"):
            first_nl = text.find("\n")
            if first_nl != -1:
                text = text[first_nl + 1:]
            if text.endswith("```"):
                text = text[:-3].rstrip()

        start = text.find("{")
        if start != -1:
            depth = 0
            for i in range(start, len(text)):
                if text[i] == "{":
                    depth += 1
                elif text[i] == "}":
                    depth -= 1
                    if depth == 0:
                        return json.loads(text[start:i + 1])

        return {"raw_text": raw, "summary": raw[:200]}
    except (json.JSONDecodeError, ValueError):
        return {"raw_text": raw, "summary": raw[:200]}


def format_design_matrix(matrix: dict) -> str:
    """Format a structured Design Matrix dict into a text block for LLM prompts.

    Produces a structured reference that's much more actionable than free text.
    """
    if "raw_text" in matrix and "colors" not in matrix:
        # Fallback: unstructured text
        return matrix["raw_text"]

    lines = ["=== DESIGN REFERENCE MATRIX ==="]

    # Color palette
    colors = matrix.get("colors", {})
    if colors:
        lines.append("")
        lines.append("COLOR PALETTE:")
        for role in ("dominant", "secondary", "accent", "text_primary", "text_secondary"):
            c = colors.get(role)
            if c:
                css_var = c.get("css_var", f"--color-{role}")
                lines.append(f"  {c.get('name', role)}: {c.get('hex', '#000')} → {c.get('usage', role)} ({css_var})")
        for i, extra in enumerate(colors.get("additional", [])):
            css_var = extra.get("css_var", f"--color-extra-{i}")
            lines.append(f"  {extra.get('name', 'Extra')}: {extra.get('hex', '#000')} → {extra.get('usage', '')} ({css_var})")

    # Typography
    typo = matrix.get("typography", {})
    if typo:
        lines.append("")
        lines.append("TYPOGRAPHY:")
        lines.append(f"  Headings: {typo.get('heading_style', 'Bold sans-serif')}")
        lines.append(f"  Body: {typo.get('body_style', 'Regular, 10pt')}")
        lines.append(f"  Hierarchy: {typo.get('hierarchy_levels', 3)} levels")
        if typo.get("font_family_suggestion"):
            lines.append(f"  Font: {typo['font_family_suggestion']}")

    # Layout
    layout = matrix.get("layout", {})
    if layout:
        lines.append("")
        lines.append("LAYOUT:")
        lines.append(f"  Style: {layout.get('style', 'grid')}")
        lines.append(f"  Columns: {layout.get('columns', 2)}")
        lines.append(f"  Negative space: {layout.get('negative_space', '25%')}")
        lines.append(f"  Density: {layout.get('content_density', 'medium')}")

    # Theme + mood
    lines.append("")
    lines.append(f"THEME: {matrix.get('theme', 'light')} | MOOD: {matrix.get('mood', 'professional')}")

    # Decorative
    decorative = matrix.get("decorative", [])
    if decorative:
        lines.append(f"DECORATIVE: {', '.join(decorative)}")

    # CSS variables block
    lines.append("")
    lines.append("CSS VARIABLES (use these for consistent styling):")
    lines.append("  :root {")
    for role in ("dominant", "secondary", "accent", "text_primary", "text_secondary"):
        c = colors.get(role)
        if c:
            css_var = c.get("css_var", f"--color-{role}")
            lines.append(f"    {css_var}: {c.get('hex', '#000')};")
    lines.append("  }")

    lines.append("")
    lines.append("=== END DESIGN REFERENCE MATRIX ===")

    return "\n".join(lines)


def build_dynamic_design_spec(design_matrix: dict) -> str:
    """Build an enhanced design specification from DesignMatrix for Role 3.

    Produces a comprehensive design spec with:
    - Full CSS :root variable block
    - Color palette with roles and usage
    - Typography specification
    - Layout system details
    - Theme/mood guidance

    This is the 'dynamic prompt' that gets injected into Role 3's prompt,
    constructed from Role 1's output.
    """
    if not design_matrix or ("raw_text" in design_matrix and "colors" not in design_matrix):
        return format_design_matrix(design_matrix) if design_matrix else ""

    lines = []
    colors = design_matrix.get("colors", {})
    typo = design_matrix.get("typography", {})
    layout = design_matrix.get("layout", {})
    theme = design_matrix.get("theme", "light")
    mood = design_matrix.get("mood", "professional")

    lines.append("█ DESIGN SPECIFICATION (from Design Analyst — Role 1) █")
    lines.append("")

    # Color palette
    lines.append("COLOR PALETTE:")
    for role in ("dominant", "secondary", "accent", "text_primary", "text_secondary"):
        c = colors.get(role)
        if c:
            css_var = c.get("css_var", f"--color-{role}")
            lines.append(f"  {role.replace('_', ' ').title()}: {c.get('hex', '#000')} ({c.get('name', '')}) → {c.get('usage', '')} ({css_var})")
    for i, extra in enumerate(colors.get("additional", [])):
        css_var = extra.get("css_var", f"--color-extra-{i}")
        lines.append(f"  Extra {i+1}: {extra.get('hex', '#000')} ({extra.get('name', '')}) → {extra.get('usage', '')} ({css_var})")

    # Typography
    if typo:
        lines.append("")
        lines.append(f"TYPOGRAPHY: {typo.get('heading_style', 'Bold sans-serif')} | {typo.get('body_style', 'Regular 10pt')} | {typo.get('hierarchy_levels', 3)} levels")
        if typo.get("font_family_suggestion"):
            lines.append(f"  Font: {typo['font_family_suggestion']}")

    # Layout
    if layout:
        lines.append(f"LAYOUT: {layout.get('style', 'grid')}, {layout.get('columns', 2)} columns, {layout.get('negative_space', '25%')} negative space, {layout.get('content_density', 'medium')} density")

    lines.append(f"THEME: {theme} | MOOD: {mood}")

    # Decorative
    decorative = design_matrix.get("decorative", [])
    if decorative:
        lines.append(f"DECORATIVE: {', '.join(decorative)}")

    # Full CSS :root block for Role 3 to use directly
    lines.append("")
    lines.append("CSS VARIABLES — MUST use these exact values in your :root block:")
    lines.append("<style>")
    lines.append(":root {")
    # Map color roles to CSS vars
    var_map = {
        "dominant": ("--bg-1", "--color-bg-primary"),
        "secondary": ("--bg-2", "--color-bg-secondary"),
        "accent": ("--accent", "--color-accent"),
        "text_primary": ("--ink", "--color-text"),
        "text_secondary": ("--muted", "--color-text-muted"),
    }
    for role, (short_var, long_var) in var_map.items():
        c = colors.get(role)
        if c:
            hex_val = c.get("hex", "#000")
            lines.append(f"  {short_var}: {hex_val};  /* {c.get('usage', role)} */")
    for i, extra in enumerate(colors.get("additional", [])):
        css_var = extra.get("css_var", f"--color-extra-{i}")
        lines.append(f"  {css_var}: {extra.get('hex', '#000')};")
    lines.append("}")
    lines.append("</style>")
    lines.append("")
    lines.append("CRITICAL: Use the EXACT hex colors above. Do NOT substitute or adjust them.")
    lines.append("█ END DESIGN SPECIFICATION █")

    return "\n".join(lines)


# ──────────────────────────────────────────────────────────────────────────────
# Skeleton Template System — Canva-style: fixed layout, fill placeholders
# ──────────────────────────────────────────────────────────────────────────────

# Template metadata for each skeleton template
SKELETON_TEMPLATE_META = {
    1: {"name": "Dark Navy / Cyan + Orange", "theme": "dark", "layout": "Contact L, Cover R | Alternating img L/R"},
    2: {"name": "Dark Purple / Violet + Pink", "theme": "dark", "layout": "Cover L, Contact R | All img RIGHT"},
    3: {"name": "Light White / Blue + Sky", "theme": "light", "layout": "Contact L, Cover R | Alternating img L/R"},
    4: {"name": "Light Warm / Emerald + Amber", "theme": "light", "layout": "Cover L, Contact R | All img LEFT"},
    5: {"name": "Dark Charcoal / Gold + Bronze", "theme": "dark", "layout": "Contact L, Cover R | Text-only cards (5)"},
    6: {"name": "Light Cream / Teal + Coral", "theme": "light", "layout": "Cover L, Contact R | 2x2 Grid cards"},
    7: {"name": "Dark Forest Green / Lime", "theme": "dark", "layout": "Contact L, Cover R | All img RIGHT"},
    8: {"name": "Light Gray / Red + Dark Red", "theme": "light", "layout": "Cover L, Contact R | Alternating img L/R"},
    9: {"name": "Dark Midnight / Amber + Yellow", "theme": "dark", "layout": "Contact L, Cover R | All img LEFT"},
    10: {"name": "Light White / Navy + Teal", "theme": "light", "layout": "Contact L, Cover R | Text-only cards (5)"},
}


def _load_all_template_meta(style: str = "Style 1") -> dict:
    """Merge built-in SKELETON_TEMPLATE_META with custom_meta.json."""
    merged = dict(SKELETON_TEMPLATE_META)
    custom_path = os.path.join(SKELETON_DIR, style, "custom_meta.json")
    if os.path.exists(custom_path):
        try:
            with open(custom_path, "r", encoding="utf-8") as f:
                custom = json.load(f)
            for k, v in custom.items():
                merged[int(k)] = v
        except Exception:
            pass
    return merged


def list_skeleton_templates(style: str = "Style 1") -> list[dict]:
    """List available skeleton templates with metadata (built-in + custom)."""
    style_dir = os.path.join(SKELETON_DIR, style)
    if not os.path.isdir(style_dir):
        return []
    all_meta = _load_all_template_meta(style)
    templates = []
    for fname in sorted(os.listdir(style_dir)):
        if not fname.endswith(".html"):
            continue
        m = re.search(r'bifold_template_(\d+)', fname)
        if m:
            tid = int(m.group(1))
            meta = all_meta.get(tid, {})
            templates.append({
                "id": tid,
                "filename": fname,
                "name": meta.get("name", f"Template {tid}"),
                "theme": meta.get("theme", "unknown"),
                "layout": meta.get("layout", ""),
                "style": style,
                "source": meta.get("source", "builtin"),
            })
    return templates


def _load_skeleton_template(template_id: int, style: str = "Style 1") -> str:
    """Load a skeleton template HTML by ID."""
    path = os.path.join(SKELETON_DIR, style, f"bifold_template_{template_id}.html")
    if not os.path.exists(path):
        raise FileNotFoundError(f"Skeleton template not found: {path}")
    with open(path, "r", encoding="utf-8") as f:
        return f.read()


def _scan_skeleton_placeholders(html: str) -> tuple[list[str], list[str]]:
    """Scan skeleton HTML for text and image placeholders.

    Returns (text_placeholders, image_placeholders).
    Image placeholders: __*_IMG__, __LOGO__, __COVER_HERO__, __BG_PAGE*__, __BADGE_LOGO__, __DETAIL_IMG__
    Text placeholders: everything else matching __UPPERCASE__
    """
    all_placeholders = set(re.findall(r'__([A-Z][A-Z0-9_]+)__', html))
    image_keys = set()
    text_keys = set()
    for key in all_placeholders:
        if key.endswith("_IMG") or key in ("LOGO", "COVER_HERO", "BADGE_LOGO", "DETAIL_IMG") or key.startswith("BG_PAGE"):
            image_keys.add(f"__{key}__")
        else:
            text_keys.add(f"__{key}__")
    return sorted(text_keys), sorted(image_keys)


def _build_skeleton_content_prompt(
    description: str,
    text_placeholders: list[str],
    language: str = "vi",
) -> tuple[str, str]:
    """Build LLM prompt to extract content for skeleton placeholders.

    The LLM receives the user's description/content and must output a JSON
    mapping each placeholder to its value.
    """
    system_prompt = f"""You are a professional brochure content writer.
Your task: Extract/write content from the user's description to fill brochure placeholders.
Language: {language}

RULES:
- Use the user's ACTUAL content — extract real names, features, contact info.
- NEVER output bracket placeholders like [TÊN SẢN PHẨM] or [chưa cung cấp].
- If product name is unclear, INFER the best name from the description.
- If contact info is missing, use realistic defaults based on the brand name:
  - Address: a generic Vietnamese tech address (e.g. "Tầng 12, Tòa nhà Techno Park, Khu CNC Hòa Lạc, Hà Nội")
  - Email: contact@brandname.vn
  - Phone: 1900 xxx xxx
  - Website: https://brandname.vn
- Feature titles: 3-5 words. Feature descriptions: 15-40 words.
- Advantage titles: 3-5 words. Advantage descriptions: 10-20 words.
- Keep text concise — this is a printed brochure, not a website.
- Output ONLY valid JSON. No markdown fences, no explanation.
"""

    placeholder_list = "\n".join(f"  \"{p}\": \"...\"" for p in text_placeholders)

    user_prompt = f"""=== USER CONTENT ===
{description}
=== END USER CONTENT ===

Fill these placeholders with appropriate content from above:

{{
{placeholder_list}
}}

CRITICAL:
- NEVER use brackets like [TÊN SẢN PHẨM] or [chưa cung cấp] — always fill with REAL content.
- __BRAND_NAME__: Company/brand name extracted from content (short, uppercase)
- __TAGLINE__: Company tagline or slogan (1-2 lines)
- __PRODUCT_NAME__: Main product name (1 word or short phrase, e.g. "NACROLENS")
- __PRODUCT_SUBTITLE__: Product description (1-2 lines)
- __BADGE_TEXT__: e.g. "Một sản phẩm của" or similar
- __FEATURES_TITLE__: Section title like "Tính Năng Chính"
- __FEAT*_TITLE__: Feature name (3-5 words)
- __FEAT*_DESC__: Feature description (15-40 words, concise)
- __DETAILS_TITLE__: e.g. "Giải pháp"
- __DETAILS_TITLE_ACCENT__: accent word e.g. "toàn diện"
- __DETAILS_BODY__: 1-2 sentence overview
- __ADVANTAGES_TITLE__: e.g. "Ưu Điểm Nổi Bật"
- __ADV*_TITLE__: Advantage name (3-5 words)
- __ADV*_DESC__: Advantage description (10-20 words)
- __ADDRESS__: Real or inferred address (NEVER say "chưa cung cấp")
- __EMAIL__: Real or inferred email (e.g. contact@brand.vn)
- __PHONE__: Real or inferred phone (e.g. 1900 636 899)
- __WEBSITE__: Real or inferred website (e.g. https://brand.vn)
- __COPYRIGHT__: e.g. "© 2026 BrandName. All rights reserved."

Output ONLY the JSON object."""

    return system_prompt, user_prompt


def _build_skeleton_image_prompts(
    image_placeholders: list[str],
    content_map: dict,
    industry: str = "technology",
) -> dict[str, str]:
    """Generate DALL-E prompts for each image placeholder based on content.

    Returns dict mapping placeholder (e.g. '__FEAT1_IMG__') to DALL-E prompt string.
    """
    product_name = content_map.get("__PRODUCT_NAME__", "Product")
    brand = content_map.get("__BRAND_NAME__", "Company")

    prompts = {}
    for ph in image_placeholders:
        key = ph.strip("_")  # e.g. "FEAT1_IMG", "LOGO", "COVER_HERO"

        if key == "LOGO":
            prompts[ph] = (
                f"Modern minimalist logo icon for '{brand}', a {industry} company. "
                f"Simple geometric symbol, clean vector style, professional corporate look, "
                f"single icon on solid dark background, without any text or letters."
            )
        elif key == "BADGE_LOGO":
            prompts[ph] = prompts.get("__LOGO__", prompts.get(
                "__LOGO__",
                f"Professional corporate logo for {brand}, clean modern design, "
                f"without any text or letters."
            ))
        elif key == "COVER_HERO":
            prompts[ph] = (
                f"Professional photograph for {product_name} in {industry} industry, "
                f"modern office or technology environment, cinematic lighting, "
                f"Canon EOS R5 shot, without any text or letters or numbers."
            )
        elif key.startswith("BG_PAGE"):
            prompts[ph] = (
                f"Very dark moody background texture for {industry} industry brochure, "
                f"close-up macro of circuit board or server hardware, deep navy and dark blue tones, "
                f"dramatic low-key lighting, shallow depth of field, bokeh, "
                f"almost black with subtle highlights, real photograph, without any text or UI."
            )
        elif key == "DETAIL_IMG":
            prompts[ph] = (
                f"Bird's eye view of modern {industry} operations center, "
                f"team working at computer stations, professional office, "
                f"blue ambient lighting, real photograph, without any text."
            )
        elif key.startswith("FEAT") and key.endswith("_IMG"):
            # Use feature title/desc to build contextual prompt
            feat_num = key.replace("FEAT", "").replace("_IMG", "")
            feat_title = content_map.get(f"__FEAT{feat_num}_TITLE__", "")
            prompts[ph] = (
                f"Professional photograph illustrating '{feat_title}' for {product_name}, "
                f"{industry} industry context, real workplace or equipment, "
                f"sharp focus, 85mm lens, without any text or letters or numbers."
            )
        elif key.startswith("ADV") and key.endswith("_IMG"):
            adv_num = key.replace("ADV", "").replace("_IMG", "")
            adv_title = content_map.get(f"__ADV{adv_num}_TITLE__", "feature")
            prompts[ph] = (
                f"Minimalist icon representing '{adv_title}', flat design, "
                f"blue and orange on dark navy background, simple geometric shapes, "
                f"without any text or letters or numbers."
            )
        else:
            prompts[ph] = (
                f"Professional {industry} photograph, modern office environment, "
                f"without any text or letters or numbers."
            )

    return prompts


def _fill_skeleton_template(
    html: str,
    content_map: dict[str, str],
    image_map: dict[str, str],
) -> str:
    """Replace all placeholders in skeleton HTML with actual content and images.

    content_map: {"__BRAND_NAME__": "NacroLens", ...}
    image_map: {"__LOGO__": "data:image/png;base64,...", ...}
    """
    for placeholder, value in content_map.items():
        html = html.replace(placeholder, value)
    for placeholder, data_uri in image_map.items():
        html = html.replace(placeholder, data_uri)

    # Remove bg_wallpaper divs whose img src was never filled (still has __BG_*)
    html = re.sub(
        r'<div class="bg_wallpaper"[^>]*>.*?__BG_PAGE\d+__.*?</div>',
        '',
        html,
        flags=re.DOTALL,
    )
    return html


def _compress_image_for_embed(
    img_data: bytes,
    max_size: int = 800,
    quality: int = 82,
) -> tuple[bytes, str]:
    """Compress image to JPEG for smaller HTML embedding.

    Returns (compressed_bytes, mime_type).
    DALL-E returns 1024x1024 PNG (~2MB). Resizing to 800px + JPEG quality 82
    brings each image to ~80-150 KB → total HTML stays under 3 MB.
    """
    from PIL import Image
    import io

    img = Image.open(io.BytesIO(img_data))
    # Resize if larger than max_size
    if max(img.size) > max_size:
        img.thumbnail((max_size, max_size), Image.LANCZOS)
    # Convert to RGB (JPEG doesn't support alpha)
    if img.mode in ("RGBA", "P"):
        img = img.convert("RGB")
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=quality, optimize=True)
    return buf.getvalue(), "image/jpeg"


class SessionLogger:
    """Append-only log file per session — records prompts, inputs, outputs."""

    def __init__(self, session_id: str | None):
        self._path = None
        if session_id:
            log_dir = os.path.join(SESSIONS_DIR, session_id)
            os.makedirs(log_dir, exist_ok=True)
            self._path = os.path.join(log_dir, "pipeline.log")

    def log(self, phase: str, category: str, content: str):
        if not self._path:
            return
        import datetime as _dt
        ts = _dt.datetime.now().strftime("%H:%M:%S.%f")[:-3]
        header = f"\n{'='*60}\n[{ts}] {phase} | {category}\n{'='*60}\n"
        try:
            with open(self._path, "a", encoding="utf-8") as f:
                f.write(header + content + "\n")
        except Exception:
            pass


def generate_from_skeleton(
    template_id: int,
    description: str,
    language: str = "vi",
    provider: str = "openai",
    api_key: str | None = None,
    model: str | None = None,
    style: str = "Style 1",
    on_progress: Callable[[str, str], None] | None = None,
    session_id: str | None = None,
    logo_bytes: bytes | None = None,
) -> str:
    """Generate brochure from skeleton template — Canva-style flow.

    1. Load skeleton template
    2. Scan placeholders
    3. LLM fills text content
    4. DALL-E generates images
    5. Replace placeholders → final HTML
    """
    slog = SessionLogger(session_id)

    def _progress(phase: str, detail: str):
        if on_progress:
            on_progress(phase, detail)
        logger.info(f"[skeleton] {phase}: {detail}")

    def _update_session(**kwargs):
        if session_id:
            try:
                from database import update_session
                update_session(session_id, **kwargs)
            except Exception:
                pass

    slog.log("init", "input", json.dumps({
        "template_id": template_id,
        "style": style,
        "language": language,
        "provider": provider,
        "model": model,
        "has_logo": logo_bytes is not None,
        "description_length": len(description),
    }, ensure_ascii=False, indent=2))
    slog.log("init", "description", description)

    # ── Step 1: Load template ──
    _progress("template", f"Loading skeleton template {template_id} (style: {style})...")
    html = _load_skeleton_template(template_id, style)
    meta = SKELETON_TEMPLATE_META.get(template_id, {})
    _progress("template", f"Template loaded: {meta.get('name', f'Template {template_id}')}")
    slog.log("template", "loaded", f"Template {template_id} ({meta.get('name', '?')}), HTML length={len(html)}")

    # ── Step 2: Scan placeholders ──
    text_placeholders, image_placeholders = _scan_skeleton_placeholders(html)
    _progress("template", f"Found {len(text_placeholders)} text + {len(image_placeholders)} image placeholders")
    slog.log("scan", "text_placeholders", "\n".join(text_placeholders))
    slog.log("scan", "image_placeholders", "\n".join(image_placeholders))

    # ── Step 3: LLM fills text content ──
    _progress("content", "Generating content for placeholders...")
    _update_session(status="planning", current_phase="content")

    sys_prompt, usr_prompt = _build_skeleton_content_prompt(
        description, text_placeholders, language
    )
    slog.log("content", "system_prompt", sys_prompt)
    slog.log("content", "user_prompt", usr_prompt)

    _api_key = api_key or OPENAI_API_KEY
    content_map = {}
    for attempt in range(2):
        try:
            raw = call_llm(
                provider=provider,
                system_prompt=sys_prompt,
                user_prompt=usr_prompt,
                api_key=_api_key,
                model=model,
                temperature=0.5,
                max_tokens=4000,
            )
            slog.log("content", f"llm_raw_output (attempt {attempt+1})", raw)
            # Parse JSON from LLM output
            raw = raw.strip()
            start = raw.find("{")
            end = raw.rfind("}") + 1
            if start >= 0 and end > start:
                content_map = json.loads(raw[start:end])
            break
        except Exception as e:
            _progress("content", f"Attempt {attempt + 1} failed: {e}")
            slog.log("content", f"error (attempt {attempt+1})", str(e))
            if attempt == 1:
                logger.error(f"Content generation failed: {e}")

    _progress("content", f"Content ready: {len(content_map)} fields filled")
    slog.log("content", "content_map", json.dumps(content_map, ensure_ascii=False, indent=2))

    # Save plan to session
    if session_id:
        plan_path = os.path.join(SESSIONS_DIR, session_id, "content_map.json")
        try:
            os.makedirs(os.path.dirname(plan_path), exist_ok=True)
            with open(plan_path, "w", encoding="utf-8") as f:
                json.dump(content_map, f, ensure_ascii=False, indent=2)
        except Exception:
            pass

    # ── Step 4: Generate AI images ──
    industry = "technology"  # Could be detected from content
    image_prompts = _build_skeleton_image_prompts(image_placeholders, content_map, industry)

    # BG wallpaper images — template has dark overlay on top (opacity ~0.82)
    # so BG photos show through subtly as ambient texture.

    image_map = {}

    # Handle user-provided logo
    if logo_bytes:
        compressed_logo, logo_mime = _compress_image_for_embed(logo_bytes, max_size=200, quality=90)
        b64 = base64.b64encode(compressed_logo).decode("utf-8")
        logo_uri = f"data:{logo_mime};base64,{b64}"
        if "__LOGO__" in image_prompts:
            image_map["__LOGO__"] = logo_uri
            del image_prompts["__LOGO__"]
        if "__BADGE_LOGO__" in image_prompts:
            image_map["__BADGE_LOGO__"] = logo_uri
            del image_prompts["__BADGE_LOGO__"]

    slog.log("images", "prompts", json.dumps(image_prompts, ensure_ascii=False, indent=2))

    if image_prompts:
        _progress("images", f"Generating {len(image_prompts)} AI image(s)...")
        _update_session(status="generating_images", current_phase="images")

        product = content_map.get("__PRODUCT_NAME__", "")
        tagline = content_map.get("__PRODUCT_SUBTITLE__", "")
        project_ctx = f"{product} — {tagline} ({industry})" if product else ""

        import time as _time
        for idx, (placeholder, prompt) in enumerate(image_prompts.items()):
            try:
                if idx > 0:
                    _time.sleep(2)
                img_type = "wallpaper" if placeholder.strip("_").startswith("BG_") else "content"
                img_data = _generate_ai_image(
                    prompt, api_key=_api_key, project_context=project_ctx, image_type=img_type
                )
                if img_data:
                    # Compress for smaller HTML (2MB PNG → ~100KB JPEG)
                    compressed, mime = _compress_image_for_embed(img_data)
                    b64 = base64.b64encode(compressed).decode("utf-8")
                    image_map[placeholder] = f"data:{mime};base64,{b64}"
                    _progress("images", f"Image '{placeholder}' generated ({len(img_data)}→{len(compressed)} bytes)")
                    slog.log("images", f"generated {placeholder}", f"Original: {len(img_data)} bytes, Compressed: {len(compressed)} bytes\nPrompt: {prompt}")

                    # Save original to session
                    if session_id:
                        key = placeholder.strip("_")
                        img_path = os.path.join(SESSIONS_DIR, session_id, f"ai_{key}.png")
                        try:
                            with open(img_path, "wb") as f:
                                f.write(img_data)
                        except Exception:
                            pass
            except Exception as e:
                _progress("images", f"Image '{placeholder}' failed: {e}")
                slog.log("images", f"error {placeholder}", str(e))

    # If BADGE_LOGO not generated but LOGO was, reuse LOGO
    if "__BADGE_LOGO__" not in image_map and "__LOGO__" in image_map:
        image_map["__BADGE_LOGO__"] = image_map["__LOGO__"]

    # ── Step 5: Fill placeholders ──
    _progress("assembly", "Filling template placeholders...")
    html = _fill_skeleton_template(html, content_map, image_map)

    # ── Step 6: Post-processing ──
    # Inject QR code if website available
    website = content_map.get("__WEBSITE__", "")
    if website and website.startswith("http"):
        html = _inject_qr_code(html, {"meta": {"website": website}})

    html = _cleanup_placeholders(html)

    # Get paper dimensions from template
    width_mm, height_mm = 279, 216  # bifold default
    html = _inject_missing_css(html, width_mm, height_mm)

    _progress("complete", "Brochure generation complete!")
    _update_session(status="completed", current_phase="done")

    # Final log summary
    remaining = re.findall(r'__[A-Z0-9_]+__', html)
    slog.log("assembly", "summary", json.dumps({
        "text_fields_filled": len(content_map),
        "images_generated": len(image_map),
        "remaining_placeholders": remaining,
        "final_html_length": len(html),
    }, ensure_ascii=False, indent=2))

    # Save final HTML
    if session_id:
        final_path = os.path.join(SESSIONS_DIR, session_id, "brochure.html")
        try:
            with open(final_path, "w", encoding="utf-8") as f:
                f.write(html)
        except Exception:
            pass

    return html


# ──────────────────────────────────────────────────────────────────────────────
# Layout Skeleton System — Injected into Role 3 prompt (legacy LLM-based flow)
# ──────────────────────────────────────────────────────────────────────────────

# Inline SVGs for contact icons — use CSS variables for dynamic theming
_CONTACT_ICON_SVGS = {
    "address": '<svg viewBox="0 0 20 20" width="20" height="20"><path d="M10 2C7 2 4.5 4.5 4.5 7.5c0 4.5 5.5 10.5 5.5 10.5s5.5-6 5.5-10.5C15.5 4.5 13 2 10 2zm0 8a2.5 2.5 0 110-5 2.5 2.5 0 010 5z" style="fill:var(--accent-cyan)"/></svg>',
    "email": '<svg viewBox="0 0 20 20" width="20" height="20"><rect x="2" y="5" width="16" height="10" rx="1.5" style="fill:none;stroke:var(--accent-cyan);stroke-width:1.5"/><path d="M2 5l8 6 8-6" style="fill:none;stroke:var(--accent-cyan);stroke-width:1.5"/></svg>',
    "phone": '<svg viewBox="0 0 20 20" width="20" height="20"><path d="M5 3a1 1 0 00-1 1v1.5c0 5.5 4.5 10 10 10H15.5a1 1 0 001-1v-2.5l-3.5-1.5-1 2a8 8 0 01-5-5l2-1L7.5 3H5z" style="fill:var(--accent-cyan)"/></svg>',
    "website": '<svg viewBox="0 0 20 20" width="20" height="20"><circle cx="10" cy="10" r="7" style="fill:none;stroke:var(--accent-cyan);stroke-width:1.5"/><ellipse cx="10" cy="10" rx="3.5" ry="7" style="fill:none;stroke:var(--accent-cyan);stroke-width:1.2"/><line x1="3" y1="10" x2="17" y2="10" style="stroke:var(--accent-cyan);stroke-width:1.2"/></svg>',
}


def _skeleton_bifold(
    panel_type: str, page_num: int, total_pages: int,
    width_mm: int, height_mm: int,
) -> str:
    """Load refined template from templates/generate_new/ as layout skeleton.

    Uses professionally designed templates with:
    - Contact panel centered vertically, 76px logo, inline SVG icons
    - Cover panel with 56pt product name, scan overlay brackets
    - Features panel with 80px rectangular images, 4 feature cards
    - Details panel with 2x2 grid card, brand header
    - Multi-layer backgrounds (gradient + glow + grid + dots + waves + shards)
    - Frame ornaments (divider lines, corner accents, circles)

    Falls back to legacy skeleton if template files are missing.
    """
    template_file = "neofx_bifold_page1.html" if page_num == 1 else "neofx_bifold_page2.html"
    template_path = os.path.join(TEMPLATES_DIR, template_file)

    try:
        with open(template_path, "r", encoding="utf-8") as f:
            html = f.read()
    except FileNotFoundError:
        logger.warning(f"Template not found: {template_path}, using legacy skeleton")
        return _skeleton_bifold_legacy(panel_type, page_num, total_pages, width_mm, height_mm)

    # Extract <style> block content
    style_match = re.search(r'<style>(.*?)</style>', html, re.DOTALL)
    style_content = style_match.group(1).strip() if style_match else ""

    # Extract <section> body content
    section_match = re.search(r'(<section\b[^>]*>)(.*?)(</section>)', html, re.DOTALL)
    if not section_match:
        logger.warning(f"No <section> found in template: {template_path}")
        return _skeleton_bifold_legacy(panel_type, page_num, total_pages, width_mm, height_mm)

    section_body = section_match.group(2)

    # Rebuild <section> with inline dimensions + embedded <style>
    rebuilt = (
        f'<section class="page" style="width:{width_mm}mm;height:{height_mm}mm;'
        f'overflow:hidden;position:relative;box-sizing:border-box;page-break-after:always;'
        f'background:var(--bg-primary);">'
    )
    if style_content:
        rebuilt += "\n<style>\n" + style_content + "\n</style>\n"
    rebuilt += section_body + "</section>"

    # Namespace SVG gradient IDs to avoid conflicts between pages
    for svg_id in ('shG', 'covGlow', 'fGlow', 'logoG'):
        if f'id="{svg_id}"' in rebuilt:
            new_id = f'{svg_id}_p{page_num}'
            rebuilt = rebuilt.replace(f'id="{svg_id}"', f'id="{new_id}"')
            rebuilt = rebuilt.replace(f'url(#{svg_id})', f'url(#{new_id})')

    # Map image placeholders to __AI_IMAGE_*__ format (pipeline standard)
    image_replacements = {
        'src="{{LOGO_IMAGE}}"': 'src="__AI_IMAGE_logo__"',
        'src="{{LOGO_BADGE_IMAGE}}"': 'src="__AI_IMAGE_logo__"',
        'src="{{COVER_IMAGE}}"': f'src="__AI_IMAGE_page{page_num}_right__"',
        'src="{{IMAGE_FEATURE_1}}"': f'src="__AI_IMAGE_content_{page_num}_left_feat1__"',
        'src="{{IMAGE_FEATURE_2}}"': f'src="__AI_IMAGE_content_{page_num}_left_feat2__"',
        'src="{{IMAGE_FEATURE_3}}"': f'src="__AI_IMAGE_content_{page_num}_left_feat3__"',
        'src="{{IMAGE_FEATURE_4}}"': f'src="__AI_IMAGE_content_{page_num}_left_feat4__"',
        'src="{{ICON_CARD_1}}"': f'src="__AI_IMAGE_content_{page_num}_right_det1__"',
        'src="{{ICON_CARD_2}}"': f'src="__AI_IMAGE_content_{page_num}_right_det2__"',
        'src="{{ICON_CARD_3}}"': f'src="__AI_IMAGE_content_{page_num}_right_det3__"',
        'src="{{ICON_CARD_4}}"': f'src="__AI_IMAGE_content_{page_num}_right_det4__"',
    }
    for old_src, new_src in image_replacements.items():
        rebuilt = rebuilt.replace(old_src, new_src)

    # Replace QR image placeholder with text that _inject_qr_code() can process
    qr_img_tag = '<img src="{{QR_IMAGE}}" alt="" style="width:100%;height:100%;object-fit:cover;">'
    rebuilt = rebuilt.replace(qr_img_tag, '[QR code]')

    # Replace contact icon <img> tags with inline SVGs
    for icon_name, svg in _CONTACT_ICON_SVGS.items():
        placeholder = '{{ICON_' + icon_name.upper() + '}}'
        img_tag = f'<img src="{placeholder}" alt="" style="width:20px;height:20px;object-fit:contain;">'
        rebuilt = rebuilt.replace(img_tag, svg)

    # Convert hardcoded SVG color attributes to CSS-variable style attributes
    # so they respond to :root theme changes
    rebuilt = re.sub(
        r'fill="#00B7C7"', 'style="fill:var(--accent-cyan)"', rebuilt
    )
    rebuilt = re.sub(
        r'stroke="#00B7C7"', 'style="stroke:var(--accent-cyan)"', rebuilt
    )
    rebuilt = re.sub(
        r'fill="#FFC233"', 'style="fill:var(--accent-gold)"', rebuilt
    )
    rebuilt = re.sub(
        r'stroke="#FFC233"', 'style="stroke:var(--accent-gold)"', rebuilt
    )
    # Also handle hex in inline styles
    rebuilt = rebuilt.replace('stop-color="#00B7C7"', 'stop-color="var(--accent-cyan)"')
    rebuilt = rebuilt.replace('stop-color="#FFC233"', 'stop-color="var(--accent-gold)"')

    # Build skeleton prompt with copy-paste instructions
    skeleton = (
        "\n"
        "█ COPY-PASTE TEMPLATE — Output this HTML, replace {{PLACEHOLDERS}} with real text █\n"
        "\n"
        "WHAT YOU MUST CHANGE:\n"
        "1. Replace every {{PLACEHOLDER}} with real content from the page plan\n"
        "2. Adjust :root CSS variables to match design_direction colors:\n"
        "   - --bg-primary, --bg-secondary: main background colors\n"
        "   - --accent-gold, --accent-cyan: accent/highlight colors\n"
        "   - --text, --text-muted, --text-faint: text colors\n"
        "   When changing colors, also update rgba() values in background layers\n"
        "   and SVG decorative elements to match the new palette.\n"
        "3. If the design_direction is LIGHT theme: invert bg→white, text→dark,\n"
        "   adjust all rgba backgrounds and SVG fills accordingly.\n"
        "\n"
        "WHAT YOU MUST KEEP:\n"
        "1. KEEP every inline style= attribute structure (flex, grid, padding, sizes)\n"
        "2. KEEP every div, span, img, svg element — do NOT remove or restructure\n"
        "3. KEEP all position:absolute background layers — adjust COLORS only\n"
        "4. KEEP all SVG structural elements (waves, polygons, brackets, icons)\n"
        "5. KEEP all border-radius, gradients structure, borders, opacity patterns\n"
        "6. DO NOT create CSS classes — ALL styling must remain inline\n"
        "7. DO NOT add new <style> blocks\n"
        "8. KEEP all __AI_IMAGE_*__ src attributes — they get replaced by backend\n"
        "9. KEEP [QR code] text — auto-replaced by backend\n"
        "\n"
        + rebuilt +
        "\n\n"
        "█ FINAL CHECKLIST █\n"
        "- [ ] Every {{PLACEHOLDER}} replaced with real content\n"
        "- [ ] :root colors match design_direction (dark/light, industry palette)\n"
        "- [ ] Layout structure preserved (flex, grid, padding, sizes unchanged)\n"
        "- [ ] All SVG decorative elements preserved (shapes kept, colors adapted)\n"
        "- [ ] Background layers preserved (structure kept, colors adapted)\n"
        "- [ ] __AI_IMAGE_*__ placeholders untouched\n"
        "- [ ] Output is <section> only — no DOCTYPE/html/head/body\n"
    )

    return skeleton

def _build_layout_skeleton(
    panel_type: str,
    page_num: int,
    total_pages: int,
    width_mm: int,
    height_mm: int,
    paper_size_key: str = "bifold",
) -> str:
    """Build a detailed layout skeleton spec for a specific panel type.

    Returns ~50-100 concrete parameters that define EXACTLY how the page
    should be structured: positions, sizes, flex ratios, font sizes, max-lines,
    image slots, spacing — everything with hard numbers.

    The LLM follows this skeleton and fills content into the defined slots.
    Anything visually detailed (icons, illustrations) → <img> placeholder for DALL-E.
    """
    if paper_size_key in ("bifold", "trifold"):
        return _skeleton_bifold(panel_type, page_num, total_pages, width_mm, height_mm)
    # Default: generic single-page skeleton
    return _skeleton_single_page(panel_type, page_num, total_pages, width_mm, height_mm)


def _skeleton_bifold_legacy(
    panel_type: str, page_num: int, total_pages: int,
    width_mm: int, height_mm: int,
) -> str:
    """Legacy layout skeleton for bifold brochure — fallback if template files missing.

    Instead of text descriptions, provides exact HTML that the LLM copies
    and fills with real content. This ensures styling is pixel-perfect.
    """

    # ── PAGE 2: FEATURES (LEFT) + DETAILS (RIGHT) ──
    page2_html = f"""
█ COPY-PASTE TEMPLATE — Output this HTML VERBATIM, only replace {{{{PLACEHOLDERS}}}} with real text █

CRITICAL RULES (violations = rejected output):
1. KEEP every inline style= attribute EXACTLY as written — do NOT move to <style> or CSS classes
2. KEEP every div, span, img element — do NOT remove, merge, or restructure
3. KEEP all position:absolute background layers — do NOT combine or simplify
4. KEEP all linear-gradient(135deg,...) on icon circles — do NOT replace with solid colors
5. KEEP all 1.5px borders — do NOT change to 1px or 2px
6. KEEP grid-template-columns — do NOT replace grid with flexbox
7. DO NOT create CSS classes — ALL styling must remain inline on each element
8. DO NOT add <style> blocks beyond the :root variables shown below
9. ONLY change the text inside {{{{PLACEHOLDER}}}} markers and :root color values

<section class="page" style="width:{width_mm}mm;height:{height_mm}mm;overflow:hidden;position:relative;background:var(--bg-1);">
<style>
  :root {{
    --bg-1: #061A3A;
    --bg-2: #0A2B63;
    --bg-card: #0D2550;
    --icon-bg: #1A5A9A;
    --accent: #00B7C7;
    --accent-gold: #FFC233;
    --ink: #FFFFFF;
    --muted: rgba(255,255,255,0.78);
    --faint: rgba(255,255,255,0.55);
    --stroke: rgba(255,255,255,0.10);
  }}
  .clamp-2 {{ display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;text-overflow:ellipsis; }}
  .clamp-3 {{ display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;text-overflow:ellipsis; }}
  .clamp-4 {{ display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden;text-overflow:ellipsis; }}
</style>

  <!-- BG Layer 1: base gradient -->
  <div style="position:absolute;inset:0;z-index:0;background:radial-gradient(circle at 25% 30%,var(--bg-2) 0%,var(--bg-1) 55%,#04122B 100%);"></div>
  <!-- BG Layer 2: accent glow -->
  <div style="position:absolute;inset:0;z-index:0;background:radial-gradient(circle at 75% 40%,rgba(0,183,199,0.08) 0%,transparent 50%);"></div>
  <!-- BG Layer 3: grid lines -->
  <div style="position:absolute;inset:0;z-index:0;opacity:0.12;background-image:linear-gradient(to right,rgba(255,255,255,0.05) 1px,transparent 1px),linear-gradient(to bottom,rgba(255,255,255,0.03) 1px,transparent 1px);background-size:18mm 18mm;"></div>
  <!-- BG Layer 4: dot pattern -->
  <div style="position:absolute;inset:0;z-index:0;opacity:0.14;background-image:radial-gradient(rgba(255,255,255,0.25) 1px,transparent 1.2px);background-size:14mm 14mm;background-position:6mm 8mm;"></div>

  <!-- Frame ornaments -->
  <div style="position:absolute;left:50%;top:6%;height:88%;width:1px;background:linear-gradient(to bottom,transparent,rgba(0,190,255,0.22) 15%,rgba(0,190,255,0.22) 85%,transparent);z-index:2;opacity:0.5;"></div>
  <div style="position:absolute;left:10mm;top:8mm;width:16mm;height:1px;background:linear-gradient(to right,var(--accent),transparent);z-index:2;opacity:0.25;"></div>
  <div style="position:absolute;left:10mm;top:8mm;width:1px;height:12mm;background:linear-gradient(to bottom,var(--accent),transparent);z-index:2;opacity:0.25;"></div>
  <div style="position:absolute;right:10mm;bottom:8mm;width:16mm;height:1px;background:linear-gradient(to left,var(--accent-gold),transparent);z-index:2;opacity:0.20;"></div>
  <div style="position:absolute;right:10mm;bottom:8mm;width:1px;height:12mm;background:linear-gradient(to top,var(--accent-gold),transparent);z-index:2;opacity:0.20;"></div>

  <!-- Content -->
  <div style="position:relative;z-index:3;width:100%;height:100%;display:flex;flex-direction:row;">

    <!-- LEFT: FEATURES -->
    <div style="width:50%;height:100%;display:flex;flex-direction:column;padding:10mm 8mm 10mm 14mm;overflow:hidden;">
      <div style="font-size:24pt;font-weight:800;color:var(--accent-gold);text-transform:uppercase;letter-spacing:0.5px;margin-bottom:7mm;flex-shrink:0;">
        {{{{SECTION_TITLE}}}}
      </div>
      <div style="flex:1;display:flex;flex-direction:column;gap:2mm;justify-content:space-between;overflow:hidden;">

        <!-- Feature 1 (repeat this block for features 2-5, changing feat1→feat2, etc.) -->
        <div style="display:flex;gap:4.5mm;align-items:flex-start;flex-shrink:0;">
          <div style="width:46px;height:46px;min-width:46px;border-radius:50%;background:linear-gradient(135deg,#1A6BA8,#0E4D7A);border:1.5px solid rgba(0,183,199,0.30);display:flex;align-items:center;justify-content:center;flex-shrink:0;overflow:hidden;">
            <img src="__AI_IMAGE_content_{page_num}_left_feat1__" alt="" style="width:24px;height:24px;object-fit:contain;">
          </div>
          <div style="flex:1;min-width:0;padding-top:1mm;">
            <div class="clamp-2" style="font-size:13pt;font-weight:800;color:var(--accent);text-transform:uppercase;line-height:1.3;margin-bottom:1.5mm;">{{{{FEATURE_TITLE_1}}}}</div>
            <div class="clamp-3" style="font-size:10pt;color:var(--muted);line-height:1.5;">{{{{FEATURE_DESC_1}}}}</div>
          </div>
        </div>

        <!-- Feature 2 -->
        <div style="display:flex;gap:4.5mm;align-items:flex-start;flex-shrink:0;">
          <div style="width:46px;height:46px;min-width:46px;border-radius:50%;background:linear-gradient(135deg,#1A6BA8,#0E4D7A);border:1.5px solid rgba(0,183,199,0.30);display:flex;align-items:center;justify-content:center;flex-shrink:0;overflow:hidden;">
            <img src="__AI_IMAGE_content_{page_num}_left_feat2__" alt="" style="width:24px;height:24px;object-fit:contain;">
          </div>
          <div style="flex:1;min-width:0;padding-top:1mm;">
            <div class="clamp-2" style="font-size:13pt;font-weight:800;color:var(--accent);text-transform:uppercase;line-height:1.3;margin-bottom:1.5mm;">{{{{FEATURE_TITLE_2}}}}</div>
            <div class="clamp-3" style="font-size:10pt;color:var(--muted);line-height:1.5;">{{{{FEATURE_DESC_2}}}}</div>
          </div>
        </div>

        <!-- Feature 3 -->
        <div style="display:flex;gap:4.5mm;align-items:flex-start;flex-shrink:0;">
          <div style="width:46px;height:46px;min-width:46px;border-radius:50%;background:linear-gradient(135deg,#1A6BA8,#0E4D7A);border:1.5px solid rgba(0,183,199,0.30);display:flex;align-items:center;justify-content:center;flex-shrink:0;overflow:hidden;">
            <img src="__AI_IMAGE_content_{page_num}_left_feat3__" alt="" style="width:24px;height:24px;object-fit:contain;">
          </div>
          <div style="flex:1;min-width:0;padding-top:1mm;">
            <div class="clamp-2" style="font-size:13pt;font-weight:800;color:var(--accent);text-transform:uppercase;line-height:1.3;margin-bottom:1.5mm;">{{{{FEATURE_TITLE_3}}}}</div>
            <div class="clamp-3" style="font-size:10pt;color:var(--muted);line-height:1.5;">{{{{FEATURE_DESC_3}}}}</div>
          </div>
        </div>

        <!-- Feature 4 -->
        <div style="display:flex;gap:4.5mm;align-items:flex-start;flex-shrink:0;">
          <div style="width:46px;height:46px;min-width:46px;border-radius:50%;background:linear-gradient(135deg,#1A6BA8,#0E4D7A);border:1.5px solid rgba(0,183,199,0.30);display:flex;align-items:center;justify-content:center;flex-shrink:0;overflow:hidden;">
            <img src="__AI_IMAGE_content_{page_num}_left_feat4__" alt="" style="width:24px;height:24px;object-fit:contain;">
          </div>
          <div style="flex:1;min-width:0;padding-top:1mm;">
            <div class="clamp-2" style="font-size:13pt;font-weight:800;color:var(--accent);text-transform:uppercase;line-height:1.3;margin-bottom:1.5mm;">{{{{FEATURE_TITLE_4}}}}</div>
            <div class="clamp-3" style="font-size:10pt;color:var(--muted);line-height:1.5;">{{{{FEATURE_DESC_4}}}}</div>
          </div>
        </div>

        <!-- Feature 5 -->
        <div style="display:flex;gap:4.5mm;align-items:flex-start;flex-shrink:0;">
          <div style="width:46px;height:46px;min-width:46px;border-radius:50%;background:linear-gradient(135deg,#1A6BA8,#0E4D7A);border:1.5px solid rgba(0,183,199,0.30);display:flex;align-items:center;justify-content:center;flex-shrink:0;overflow:hidden;">
            <img src="__AI_IMAGE_content_{page_num}_left_feat5__" alt="" style="width:24px;height:24px;object-fit:contain;">
          </div>
          <div style="flex:1;min-width:0;padding-top:1mm;">
            <div class="clamp-2" style="font-size:13pt;font-weight:800;color:var(--accent);text-transform:uppercase;line-height:1.3;margin-bottom:1.5mm;">{{{{FEATURE_TITLE_5}}}}</div>
            <div class="clamp-3" style="font-size:10pt;color:var(--muted);line-height:1.5;">{{{{FEATURE_DESC_5}}}}</div>
          </div>
        </div>

      </div>
    </div>

    <!-- RIGHT: DETAILS -->
    <div style="width:50%;height:100%;display:flex;flex-direction:column;padding:10mm 12mm 10mm 10mm;overflow:hidden;">
      <!-- Brand header -->
      <div style="display:flex;align-items:center;gap:4mm;margin-bottom:5mm;flex-shrink:0;">
        <div style="width:48px;height:48px;flex-shrink:0;overflow:hidden;">
          <img src="__AI_IMAGE_logo__" alt="" style="width:100%;height:100%;object-fit:contain;">
        </div>
        <div style="line-height:1.1;">
          <span style="font-size:28pt;font-weight:900;color:var(--ink);letter-spacing:1px;">{{{{PRODUCT_NAME}}}}</span>
        </div>
      </div>

      <!-- Body text -->
      <div style="font-size:10pt;color:var(--muted);line-height:1.6;margin-bottom:3mm;flex-shrink:0;">{{{{BODY_TEXT_1}}}}</div>
      <div class="clamp-4" style="font-size:10pt;color:var(--muted);line-height:1.6;margin-bottom:5mm;flex-shrink:0;">{{{{BODY_TEXT_2}}}}</div>

      <!-- Feature Card (2x2 grid) -->
      <div style="flex:1;display:flex;flex-direction:column;background:var(--bg-card);border-radius:12px;overflow:hidden;border:1.5px solid rgba(0,183,199,0.30);box-shadow:0 4px 20px rgba(0,0,0,0.30);min-height:0;">
        <div style="padding:4mm 5mm;flex-shrink:0;border-bottom:1px solid rgba(0,183,199,0.15);">
          <div style="font-size:16pt;font-weight:800;color:var(--accent-gold);text-transform:uppercase;letter-spacing:0.5px;font-style:italic;">{{{{CARD_TITLE}}}}</div>
        </div>
        <div style="flex:1;display:grid;grid-template-columns:1fr 1fr;grid-template-rows:1fr 1fr;gap:0;min-height:0;">

          <!-- Cell 1 -->
          <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2.5mm;overflow:hidden;padding:4mm 3mm;border-right:1px solid rgba(255,255,255,0.06);border-bottom:1px solid rgba(255,255,255,0.06);">
            <div style="width:44px;height:44px;min-width:44px;border-radius:50%;background:linear-gradient(135deg,#1A6BA8,#0E4D7A);border:1.5px solid rgba(0,183,199,0.25);display:flex;align-items:center;justify-content:center;flex-shrink:0;overflow:hidden;">
              <img src="__AI_IMAGE_content_{page_num}_right_det1__" alt="" style="width:22px;height:22px;object-fit:contain;">
            </div>
            <div class="clamp-2" style="font-size:10.5pt;font-weight:700;color:var(--accent);text-align:center;line-height:1.25;">{{{{DETAIL_TITLE_1}}}}</div>
            <div class="clamp-3" style="font-size:8.5pt;color:var(--muted);line-height:1.4;text-align:center;">{{{{DETAIL_DESC_1}}}}</div>
          </div>

          <!-- Cell 2 -->
          <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2.5mm;overflow:hidden;padding:4mm 3mm;border-bottom:1px solid rgba(255,255,255,0.06);">
            <div style="width:44px;height:44px;min-width:44px;border-radius:50%;background:linear-gradient(135deg,#1A6BA8,#0E4D7A);border:1.5px solid rgba(0,183,199,0.25);display:flex;align-items:center;justify-content:center;flex-shrink:0;overflow:hidden;">
              <img src="__AI_IMAGE_content_{page_num}_right_det2__" alt="" style="width:22px;height:22px;object-fit:contain;">
            </div>
            <div class="clamp-2" style="font-size:10.5pt;font-weight:700;color:var(--accent);text-align:center;line-height:1.25;">{{{{DETAIL_TITLE_2}}}}</div>
            <div class="clamp-3" style="font-size:8.5pt;color:var(--muted);line-height:1.4;text-align:center;">{{{{DETAIL_DESC_2}}}}</div>
          </div>

          <!-- Cell 3 -->
          <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2.5mm;overflow:hidden;padding:4mm 3mm;border-right:1px solid rgba(255,255,255,0.06);">
            <div style="width:44px;height:44px;min-width:44px;border-radius:50%;background:linear-gradient(135deg,#1A6BA8,#0E4D7A);border:1.5px solid rgba(0,183,199,0.25);display:flex;align-items:center;justify-content:center;flex-shrink:0;overflow:hidden;">
              <img src="__AI_IMAGE_content_{page_num}_right_det3__" alt="" style="width:22px;height:22px;object-fit:contain;">
            </div>
            <div class="clamp-2" style="font-size:10.5pt;font-weight:700;color:var(--accent);text-align:center;line-height:1.25;">{{{{DETAIL_TITLE_3}}}}</div>
            <div class="clamp-3" style="font-size:8.5pt;color:var(--muted);line-height:1.4;text-align:center;">{{{{DETAIL_DESC_3}}}}</div>
          </div>

          <!-- Cell 4 -->
          <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2.5mm;overflow:hidden;padding:4mm 3mm;">
            <div style="width:44px;height:44px;min-width:44px;border-radius:50%;background:linear-gradient(135deg,#1A6BA8,#0E4D7A);border:1.5px solid rgba(0,183,199,0.25);display:flex;align-items:center;justify-content:center;flex-shrink:0;overflow:hidden;">
              <img src="__AI_IMAGE_content_{page_num}_right_det4__" alt="" style="width:22px;height:22px;object-fit:contain;">
            </div>
            <div class="clamp-2" style="font-size:10.5pt;font-weight:700;color:var(--accent);text-align:center;line-height:1.25;">{{{{DETAIL_TITLE_4}}}}</div>
            <div class="clamp-3" style="font-size:8.5pt;color:var(--muted);line-height:1.4;text-align:center;">{{{{DETAIL_DESC_4}}}}</div>
          </div>

        </div>
      </div>
    </div>

  </div>
</section>

█ FINAL CHECKLIST (verify before outputting) █
- [ ] Every {{{{PLACEHOLDER}}}} replaced with real content text
- [ ] :root CSS variables adjusted to match design_direction colors
- [ ] ALL inline style= attributes preserved EXACTLY (not moved to classes)
- [ ] ALL linear-gradient(135deg,...) on icon circles preserved
- [ ] ALL 1.5px borders preserved
- [ ] grid-template-columns:1fr 1fr preserved in the card
- [ ] 4 background layers + frame ornaments preserved
- [ ] NO new <style> blocks or CSS classes added
- [ ] __AI_IMAGE_*__ placeholders left untouched
- [ ] Output is <section> only — no DOCTYPE/html/head/body
"""

    # ── PAGE 1: CONTACT (LEFT) + COVER (RIGHT) ──
    page1_html = f"""
█ COPY-PASTE TEMPLATE — Output this HTML VERBATIM, only replace {{{{PLACEHOLDERS}}}} with real text █

CRITICAL RULES (violations = rejected output):
1. KEEP every inline style= attribute EXACTLY as written — do NOT move to <style> or CSS classes
2. KEEP every div, span, img element — do NOT remove, merge, or restructure
3. KEEP all position:absolute background layers — do NOT combine or simplify
4. KEEP all linear-gradient(135deg,...) on icon circles — do NOT replace with solid colors
5. KEEP all 1.5px borders — do NOT change to 1px or 2px
6. DO NOT create CSS classes — ALL styling must remain inline on each element
7. DO NOT add <style> blocks beyond the :root variables shown below
8. ONLY change the text inside {{{{PLACEHOLDER}}}} markers and :root color values

<section class="page" style="width:{width_mm}mm;height:{height_mm}mm;overflow:hidden;position:relative;background:var(--bg-1);">
<style>
  :root {{
    --bg-1: #061A3A;
    --bg-2: #0A2B63;
    --bg-card: #0D2550;
    --icon-bg: #1A5A9A;
    --accent: #00B7C7;
    --accent-gold: #FFC233;
    --ink: #FFFFFF;
    --muted: rgba(255,255,255,0.78);
    --faint: rgba(255,255,255,0.55);
    --stroke: rgba(255,255,255,0.10);
  }}
  .clamp-2 {{ display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;text-overflow:ellipsis; }}
  .clamp-3 {{ display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;text-overflow:ellipsis; }}
</style>

  <!-- BG layers (same 4-layer system) -->
  <div style="position:absolute;inset:0;z-index:0;background:radial-gradient(circle at 25% 30%,var(--bg-2) 0%,var(--bg-1) 55%,#04122B 100%);"></div>
  <div style="position:absolute;inset:0;z-index:0;background:radial-gradient(circle at 75% 40%,rgba(0,183,199,0.08) 0%,transparent 50%);"></div>
  <div style="position:absolute;inset:0;z-index:0;opacity:0.12;background-image:linear-gradient(to right,rgba(255,255,255,0.05) 1px,transparent 1px),linear-gradient(to bottom,rgba(255,255,255,0.03) 1px,transparent 1px);background-size:18mm 18mm;"></div>
  <div style="position:absolute;inset:0;z-index:0;opacity:0.14;background-image:radial-gradient(rgba(255,255,255,0.25) 1px,transparent 1.2px);background-size:14mm 14mm;background-position:6mm 8mm;"></div>

  <!-- Frame ornaments -->
  <div style="position:absolute;left:50%;top:6%;height:88%;width:1px;background:linear-gradient(to bottom,transparent,rgba(0,190,255,0.22) 15%,rgba(0,190,255,0.22) 85%,transparent);z-index:2;opacity:0.5;"></div>
  <div style="position:absolute;left:10mm;top:8mm;width:16mm;height:1px;background:linear-gradient(to right,var(--accent),transparent);z-index:2;opacity:0.25;"></div>
  <div style="position:absolute;left:10mm;top:8mm;width:1px;height:12mm;background:linear-gradient(to bottom,var(--accent),transparent);z-index:2;opacity:0.25;"></div>

  <!-- Content -->
  <div style="position:relative;z-index:3;width:100%;height:100%;display:flex;flex-direction:row;">

    <!-- LEFT: CONTACT -->
    <div style="width:50%;height:100%;display:flex;flex-direction:column;justify-content:space-between;padding:10mm 8mm 10mm 14mm;overflow:hidden;">

      <!-- Company block -->
      <div style="flex-shrink:0;">
        <div style="width:64px;height:64px;margin-bottom:5mm;overflow:hidden;border-radius:8px;">
          <img src="__AI_IMAGE_logo__" alt="" style="width:100%;height:100%;object-fit:contain;">
        </div>
        <div style="font-size:14pt;font-weight:700;color:var(--accent);text-transform:uppercase;letter-spacing:1px;margin-bottom:2mm;">{{{{BRAND_NAME}}}}</div>
        <div style="font-size:18pt;font-weight:800;color:var(--ink);margin-bottom:3mm;">{{{{COMPANY_NAME}}}}</div>
        <div style="font-size:10pt;color:var(--muted);line-height:1.5;">{{{{TAGLINE}}}}</div>
      </div>

      <!-- Contact list -->
      <div style="display:flex;flex-direction:column;gap:5mm;flex:1;justify-content:center;">
        <!-- Phone -->
        <div style="display:flex;gap:4mm;align-items:center;">
          <div style="width:38px;height:38px;min-width:38px;border-radius:50%;background:linear-gradient(135deg,#1A6BA8,#0E4D7A);border:1.5px solid rgba(0,183,199,0.30);display:flex;align-items:center;justify-content:center;flex-shrink:0;">
            <img src="__AI_IMAGE_icon_phone__" alt="" style="width:20px;height:20px;object-fit:contain;">
          </div>
          <span style="font-size:11pt;color:var(--muted);line-height:1.5;">{{{{PHONE}}}}</span>
        </div>
        <!-- Email -->
        <div style="display:flex;gap:4mm;align-items:center;">
          <div style="width:38px;height:38px;min-width:38px;border-radius:50%;background:linear-gradient(135deg,#1A6BA8,#0E4D7A);border:1.5px solid rgba(0,183,199,0.30);display:flex;align-items:center;justify-content:center;flex-shrink:0;">
            <img src="__AI_IMAGE_icon_email__" alt="" style="width:20px;height:20px;object-fit:contain;">
          </div>
          <span style="font-size:11pt;color:var(--muted);line-height:1.5;">{{{{EMAIL}}}}</span>
        </div>
        <!-- Website -->
        <div style="display:flex;gap:4mm;align-items:center;">
          <div style="width:38px;height:38px;min-width:38px;border-radius:50%;background:linear-gradient(135deg,#1A6BA8,#0E4D7A);border:1.5px solid rgba(0,183,199,0.30);display:flex;align-items:center;justify-content:center;flex-shrink:0;">
            <img src="__AI_IMAGE_icon_website__" alt="" style="width:20px;height:20px;object-fit:contain;">
          </div>
          <span style="font-size:11pt;color:var(--muted);line-height:1.5;">{{{{WEBSITE}}}}</span>
        </div>
        <!-- Address -->
        <div style="display:flex;gap:4mm;align-items:flex-start;">
          <div style="width:38px;height:38px;min-width:38px;border-radius:50%;background:linear-gradient(135deg,#1A6BA8,#0E4D7A);border:1.5px solid rgba(0,183,199,0.30);display:flex;align-items:center;justify-content:center;flex-shrink:0;">
            <img src="__AI_IMAGE_icon_address__" alt="" style="width:20px;height:20px;object-fit:contain;">
          </div>
          <span class="clamp-3" style="font-size:10.5pt;color:var(--muted);line-height:1.55;">{{{{ADDRESS}}}}</span>
        </div>
      </div>

      <!-- QR + Copyright -->
      <div style="display:flex;align-items:center;gap:5mm;flex-shrink:0;margin-top:5mm;">
        <div style="width:56px;height:56px;background:#fff;border-radius:4px;padding:2px;flex-shrink:0;">[QR code]</div>
        <div style="font-size:9pt;color:var(--faint);line-height:1.4;">{{{{COPYRIGHT}}}}</div>
      </div>
    </div>

    <!-- RIGHT: COVER -->
    <div style="width:50%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:10mm;overflow:hidden;">
      <!-- Hero image -->
      <div style="width:55%;aspect-ratio:1/1;overflow:hidden;border-radius:12px;margin-bottom:6mm;flex-shrink:0;">
        <img src="__AI_IMAGE_page{page_num}_right__" alt="" style="width:100%;height:100%;object-fit:contain;">
      </div>
      <!-- Product name -->
      <div style="background:rgba(0,0,0,0.35);padding:3mm 6mm;border-radius:6px;margin-bottom:4mm;flex-shrink:0;">
        <div style="font-size:36pt;font-weight:900;color:var(--ink);letter-spacing:2px;text-align:center;">{{{{PRODUCT_NAME}}}}</div>
      </div>
      <!-- Tagline -->
      <div class="clamp-3" style="font-size:12pt;font-weight:600;color:var(--muted);text-transform:uppercase;text-align:center;line-height:1.6;max-width:90%;margin-bottom:6mm;flex-shrink:0;">{{{{COVER_TAGLINE}}}}</div>
    </div>

  </div>
</section>

█ FINAL CHECKLIST (verify before outputting) █
- [ ] Every {{{{PLACEHOLDER}}}} replaced with real content text
- [ ] :root CSS variables adjusted to match design_direction colors
- [ ] ALL inline style= attributes preserved EXACTLY (not moved to classes)
- [ ] ALL linear-gradient(135deg,...) on icon circles preserved
- [ ] ALL 1.5px borders preserved
- [ ] 4 background layers + frame ornaments preserved
- [ ] NO new <style> blocks or CSS classes added
- [ ] __AI_IMAGE_*__ placeholders left untouched
- [ ] If no contact info → replace with CTA text
- [ ] If no website → REMOVE the QR block entirely
- [ ] Output is <section> only — no DOCTYPE/html/head/body
"""

    if page_num == 1:
        return page1_html
    elif page_num == 2:
        return page2_html
    else:
        return page2_html  # fallback


def _skeleton_single_page(
    panel_type: str, page_num: int, total_pages: int,
    width_mm: int, height_mm: int,
) -> str:
    """Layout skeleton for single-page formats (A4, A5, DL)."""
    return f"""
█ LAYOUT SKELETON — SINGLE PAGE █
  Page: {width_mm}mm × {height_mm}mm, overflow:hidden
  Layout: flex-direction:column, padding:15mm
  Background: 3 absolute layers (gradient + glow + grid-pattern)
  Content: position:relative, z-index:3, flex:1

  Structure depends on page type/content — use grid or flex column.
  Every element: explicit size, color from CSS vars, overflow:hidden.
  Icons/illustrations: <img> placeholders for DALL-E.
  Text: pt sizes, clamp for overflow, explicit color.
█ END LAYOUT SKELETON █
"""


def _call_openai(
    api_key: str,
    system_prompt: str,
    user_prompt: str,
    reference_images: list[tuple[str, bytes]] = None,
    model: str = "gpt-5.2",
    temperature: float = 0.7,
    max_tokens: int = 8000,
) -> str:
    """Call OpenAI LLM with optional vision support."""
    from openai import OpenAI
    client = OpenAI(api_key=api_key)

    has_images = reference_images and len(reference_images) > 0

    if has_images:
        content = []
        for filename, img_data in reference_images:
            mime = _get_mime_type(filename)
            b64 = base64.b64encode(img_data).decode("utf-8")
            content.append({
                "type": "image_url",
                "image_url": {"url": f"data:{mime};base64,{b64}", "detail": "high"},
            })
        content.append({"type": "text", "text": user_prompt})
        user_message = {"role": "user", "content": content}
    else:
        user_message = {"role": "user", "content": user_prompt}

    # GPT-5+ and o-series models: use max_completion_tokens, no temperature
    is_reasoning = model.startswith("gpt-5") or model.startswith("o")
    extra_params = {}
    if is_reasoning:
        extra_params["max_completion_tokens"] = max_tokens
        # Reasoning models don't support temperature, top_p, etc.
    else:
        extra_params["max_tokens"] = max_tokens
        extra_params["temperature"] = temperature

    # For reasoning models, system message goes as "developer" role
    if is_reasoning:
        messages = [
            {"role": "developer", "content": system_prompt},
            user_message,
        ]
    else:
        messages = [
            {"role": "system", "content": system_prompt},
            user_message,
        ]

    resp = client.chat.completions.create(
        model=model,
        messages=messages,
        **extra_params,
    )
    return resp.choices[0].message.content.strip()


def _call_anthropic(
    api_key: str,
    system_prompt: str,
    user_prompt: str,
    reference_images: list[tuple[str, bytes]] = None,
    model: str = "claude-opus-4-6",
    temperature: float = 0.7,
    max_tokens: int = 8000,
) -> str:
    """Call Anthropic LLM with optional vision support."""
    import anthropic
    client = anthropic.Anthropic(api_key=api_key)

    has_images = reference_images and len(reference_images) > 0

    if has_images:
        content = []
        for filename, img_data in reference_images:
            mime = _get_mime_type(filename)
            b64 = base64.b64encode(img_data).decode("utf-8")
            content.append({
                "type": "image",
                "source": {"type": "base64", "media_type": mime, "data": b64},
            })
        content.append({"type": "text", "text": user_prompt})
    else:
        content = [{"type": "text", "text": user_prompt}]

    resp = client.messages.create(
        model=model,
        max_tokens=max_tokens,
        temperature=temperature,
        system=system_prompt,
        messages=[{"role": "user", "content": content}],
    )
    return resp.content[0].text.strip()


def call_llm(
    provider: str,
    system_prompt: str,
    user_prompt: str,
    reference_images: list[tuple[str, bytes]] = None,
    api_key: Optional[str] = None,
    model: Optional[str] = None,
    temperature: float = 0.7,
    max_tokens: int = 8000,
) -> str:
    """Unified LLM call supporting openai / anthropic with optional vision."""
    if provider == "openai":
        key = api_key or OPENAI_API_KEY
        if not key:
            raise ValueError("api_key required for provider='openai'")
        return _call_openai(key, system_prompt, user_prompt, reference_images, model or "gpt-5.2", temperature, max_tokens)
    elif provider == "anthropic":
        if not api_key:
            raise ValueError("api_key required for provider='anthropic'")
        return _call_anthropic(api_key, system_prompt, user_prompt, reference_images, model or "claude-opus-4-6", temperature, max_tokens)
    else:
        raise ValueError(f"Unknown provider: {provider}. Supported: openai, anthropic")



# ──────────────────────────────────────────────────────────────────────────────
# AI Image Generation (DALL-E)
# ──────────────────────────────────────────────────────────────────────────────

def _sanitize_image_description(description: str) -> str:
    """Strip words that push DALL-E toward 3D/illustration style.

    LLM planning often uses 'illustration', 'diagram', 'pipeline' etc.
    which causes DALL-E to generate 3D renders instead of real photos.
    """
    # Words that trigger 3D/illustration style in DALL-E
    bad_words = [
        'illustration', 'icon', 'icons', 'diagram', 'pipeline', 'flowchart',
        'visualization', 'UI', 'UX', 'dashboard', 'concept', 'flat design',
        'isometric', '3D', '3d', 'render', 'rendered', 'abstract',
        'infographic', 'schematic', 'wireframe', 'mockup', 'mock-up',
        'graphic', 'vector', 'digital art', 'artistic', 'stylized',
        'futuristic', 'holographic', 'neon', 'glowing',
    ]
    result = description
    for word in bad_words:
        result = re.sub(rf'\b{re.escape(word)}\b', '', result, flags=re.IGNORECASE)
    # Clean up extra spaces
    result = re.sub(r'\s+', ' ', result).strip()
    return result


def _generate_ai_image(
    description: str,
    api_key: Optional[str] = None,
    size: str = "1024x1024",
    project_context: str = "",
    image_type: str = "wallpaper",
) -> Optional[bytes]:
    """Generate an AI image using OpenAI DALL-E based on a text description.

    Returns PNG image bytes, or None if generation fails.
    project_context: brief summary of what the project/product is about (industry, domain).
    image_type: "wallpaper" (full-panel background) or "content" (individual image inside layout).
    """
    from openai import OpenAI
    import urllib.request

    client = OpenAI(api_key=api_key or OPENAI_API_KEY)

    # Sanitize description — strip words that trigger 3D/illustration style
    clean_desc = _sanitize_image_description(description)

    # Build prompt with project context so DALL-E knows the domain
    context_line = f"Context: this brochure is about {project_context}. " if project_context else ""

    if image_type == "content":
        # Content image: REAL PHOTOGRAPH of physical objects
        enhanced_prompt = (
            f"{context_line}"
            f"Photograph: {clean_desc}. "
            "Shot with a Canon EOS R5, 50mm lens, f/2.8, natural window light. "
            "Real physical scene photographed in a real room. "
            "NO computer-generated imagery. NO 3D renders. NO illustrations. NO cartoons. NO digital art. "
            "This must look like a photograph taken by a professional photographer with a real camera. "
            "ZERO text, ZERO letters, ZERO numbers anywhere in the image."
        )
    else:
        # Wallpaper: REAL PHOTOGRAPH for background
        enhanced_prompt = (
            f"{context_line}"
            f"Editorial photograph: {clean_desc}. "
            "Shot on 35mm film, soft bokeh, natural daylight. "
            "Real location photographed with a real camera — like a Getty Images editorial photo. "
            "NO computer-generated imagery. NO 3D renders. NO illustrations. NO digital art. "
            "Soft, slightly out of focus, with space for text overlay. "
            "ZERO text, ZERO letters, ZERO numbers anywhere in the image."
        )

    try:
        response = client.images.generate(
            model="dall-e-3",
            prompt=enhanced_prompt,
            n=1,
            size=size,
            quality="standard",
        )
        image_url = response.data[0].url
        # Download the image
        with urllib.request.urlopen(image_url) as resp:
            return resp.read()
    except Exception as e:
        print(f"[AI Image] DALL-E generation failed: {e}")
        return None


# ──────────────────────────────────────────────────────────────────────────────
# HTML Validation & Cleanup
# ──────────────────────────────────────────────────────────────────────────────

def _clean_html_response(raw: str) -> str:
    """Strip markdown code fences and unwanted <img> tags.

    Preserves <img> tags with __AI_IMAGE__ placeholders (AI-generated images).
    Strips any other <img> tags the LLM might have added (including reference image refs).
    """
    text = raw.strip()
    if text.startswith("```"):
        first_newline = text.find("\n")
        if first_newline != -1:
            text = text[first_newline + 1:]
        if text.endswith("```"):
            text = text[:-3].rstrip()

    # Strip <img> tags EXCEPT __AI_IMAGE__ placeholders and data: URIs
    def _strip_unwanted_img(match):
        tag = match.group(0)
        if "__AI_IMAGE_" in tag or "data:" in tag:
            return tag  # Keep AI image placeholders and data URI images
        return ""  # Strip everything else (including old __IMAGE_X__ refs)

    text = re.sub(r'<img[^>]*/?>', _strip_unwanted_img, text, flags=re.IGNORECASE)

    # Remove any literal [Image X] text — these are reference image refs, not allowed
    text = re.sub(r'\[Image\s*\d+\]', '', text)

    return text


def _embed_ai_images_in_html(html: str, ai_images: dict[str, bytes]) -> str:
    """Replace __AI_IMAGE_pageN__ placeholders AND inject wallpaper backgrounds.

    Two-phase approach:
    1. Replace any __AI_IMAGE_* placeholders the LLM included (in both src="" and url() contexts)
    2. For panel divs WITHOUT background-image, inject AI wallpapers programmatically

    ai_images: dict mapping placeholder names (e.g., "page1_right", "logo") to image bytes.
    """
    if not ai_images:
        # Remove any remaining AI image <img> placeholders
        html = re.sub(r'<img[^>]*src="__AI_IMAGE_[^"]*__"[^>]*/?\s*>', '', html, flags=re.IGNORECASE)
        html = re.sub(r"url\(['\"]?__AI_IMAGE_[^'\"]*__['\"]?\)", "url()", html, flags=re.IGNORECASE)
        html = re.sub(r'<img[^>]*src="__IMAGE_\d+__"[^>]*/?\s*>', '', html, flags=re.IGNORECASE)
        return html

    # Build data URIs for all images
    data_uris = {}
    for key, img_data in ai_images.items():
        b64 = base64.b64encode(img_data).decode("utf-8")
        data_uris[key] = f"data:image/png;base64,{b64}"

    # Phase 1: Replace any __AI_IMAGE_* placeholders the LLM wrote
    for key, data_uri in data_uris.items():
        html = html.replace(f"__AI_IMAGE_{key}__", data_uri)

    # Phase 2: Inject wallpaper backgrounds into panels using absolute-positioned image divs
    # This approach works even when panels have CSS `background:` shorthand (which resets background-image)
    # Strategy: insert image + overlay divs right after the panel opening tag,
    #           and ensure the panel has position:relative and overflow:hidden.
    panel_keys = [k for k in data_uris if k.startswith("page")]
    print(f"[Wallpaper] Phase 2: {len(panel_keys)} panel images available: {panel_keys}")
    for _pass in range(8):  # Multiple passes since we modify HTML each time
        page_sections = list(re.finditer(r'<section[^>]*class="[^"]*page[^"]*"', html, re.IGNORECASE))
        injected = False

        for page_idx, page_match in enumerate(page_sections):
            page_num = page_idx + 1
            start = page_match.start()
            end = page_sections[page_idx + 1].start() if page_idx + 1 < len(page_sections) else len(html)
            page_html = html[start:end]

            panel_matches = list(re.finditer(
                r'(<div[^>]*class="[^"]*panel[^"]*"[^>]*)(>)',
                page_html, re.IGNORECASE
            ))

            for panel_idx, pm in enumerate(panel_matches):
                panel_tag = pm.group(0)
                # Skip panels that already have a wallpaper image div injected
                after_tag = page_html[pm.end():pm.end() + 100]
                if 'data-wallpaper="true"' in after_tag:
                    continue

                panel_label = "left" if panel_idx == 0 else "right"
                img_key = f"page{page_num}_{panel_label}"
                if img_key not in data_uris:
                    continue

                data_uri = data_uris[img_key]

                # SKIP ALL wallpaper injection — solid backgrounds produce cleaner results
                # Photo backgrounds behind text ALWAYS create readability issues
                # Content images (inside cards) are still used, just not as panel backgrounds
                print(f"[Wallpaper] SKIP {img_key} — all panels use solid backgrounds for print readability.")
                continue

                # Detect panel type for overlay intensity (page 1 only now)
                panel_content = page_html[pm.end():pm.end() + 500]
                is_contact = (panel_idx == 0)  # Page 1 left = contact
                is_cover = (panel_idx == 1 or panel_idx == 0 and len(panel_matches) == 1)  # Page 1 right = cover

                # Detect theme from page HTML — check MULTIPLE signals
                # 1. Direct hex in background properties
                is_dark_theme = bool(re.search(r'background(?:-color)?:\s*#(?:[0-3][0-9a-f]){3}', page_html[:500], re.IGNORECASE))
                # 2. CSS variables defining dark backgrounds (--bg:#0F1923, --bg-primary:#1a1a2e, etc.)
                if not is_dark_theme:
                    # Search the FULL page HTML for CSS variable definitions (they're in <style> block)
                    is_dark_theme = bool(re.search(r'--(?:bg|background|color-bg)[^:]*:\s*#(?:[0-3][0-9a-f]){3}', html[:3000], re.IGNORECASE))
                # 3. Class names
                if not is_dark_theme:
                    is_dark_theme = bool(re.search(r'dark-theme|theme-dark|dark-mode', page_html[:500], re.IGNORECASE))
                # 4. Text color is light (implies dark bg)
                if not is_dark_theme:
                    is_dark_theme = bool(re.search(r'--text:\s*#(?:[cC-fF][0-9a-fA-F]){3}', html[:3000], re.IGNORECASE))
                # 5. var(--bg) in section.page style + --bg is dark in :root
                if not is_dark_theme:
                    is_dark_theme = bool(re.search(r'background:\s*var\(--bg\)', page_html[:500], re.IGNORECASE) and
                                        re.search(r'--bg:\s*#[0-3]', html[:3000], re.IGNORECASE))

                # Theme-aware overlays — NEARLY SOLID for print-quality text readability
                # Wallpaper image provides subtle texture visible through 2-4% transparency
                # Cover gets slightly more transparency to show the hero image
                if is_dark_theme:
                    if is_cover:
                        overlay_css = "background:linear-gradient(180deg,rgba(10,15,30,0.92) 0%,rgba(12,18,30,0.97) 100%);"
                    else:
                        overlay_css = "background:rgba(12,18,30,0.97);"
                else:
                    if is_cover:
                        overlay_css = "background:linear-gradient(180deg,rgba(255,255,255,0.90) 0%,rgba(255,255,255,0.97) 100%);"
                    else:
                        overlay_css = "background:rgba(255,255,255,0.97);"

                # Ensure panel has position:relative and overflow:hidden
                tag_open = pm.group(1)
                tag_close = pm.group(2)
                if 'style="' in tag_open:
                    if 'position:' not in tag_open.lower():
                        tag_open = tag_open.replace('style="', 'style="position:relative;overflow:hidden;')
                    elif 'overflow:' not in tag_open.lower():
                        tag_open = tag_open.replace('style="', 'style="overflow:hidden;')
                else:
                    tag_open += ' style="position:relative;overflow:hidden;"'

                # Inject: wallpaper image div (z-index:-1) + overlay div (z-index:0)
                # Content stays at default z-index (auto) which is above both
                wallpaper_div = (
                    f'<div data-wallpaper="true" style="position:absolute;inset:0;z-index:0;'
                    f'background-image:url(\'{data_uri}\');background-size:cover;background-position:center;">'
                    f'<!-- wallpaper --></div>'
                )
                overlay_div = (
                    f'<div data-overlay="true" style="position:absolute;inset:0;z-index:1;'
                    f'{overlay_css}">'
                    f'<!-- overlay --></div>'
                )

                replacement = f"{tag_open}{tag_close}{wallpaper_div}{overlay_div}"

                abs_pos = start + pm.start()
                old_len = len(html)
                html = html[:abs_pos] + replacement + html[abs_pos + len(pm.group(0)):]
                print(f"[Wallpaper] Injected {img_key} into panel {panel_idx} (page {page_num}), HTML {old_len}->{len(html)}")
                injected = True
                break  # Restart scan since offsets changed

            if injected:
                break

        if not injected:
            break  # All panels processed

    # Cleanup any remaining placeholders
    html = re.sub(r'<img[^>]*src="__AI_IMAGE_[^"]*__"[^>]*/?\s*>', '', html, flags=re.IGNORECASE)
    html = re.sub(r"url\(['\"]?__AI_IMAGE_[^'\"]*__['\"]?\)", "url()", html, flags=re.IGNORECASE)
    html = re.sub(r'<img[^>]*src="__IMAGE_\d+__"[^>]*/?\s*>', '', html, flags=re.IGNORECASE)

    return html


def _validate_html(html: str) -> tuple[bool, list[str]]:
    """Validate generated HTML meets brochure requirements.

    Number of pages is NOT validated — the LLM decides based on content volume.
    """
    errors = []

    if not html.strip().lower().startswith("<!doctype html"):
        errors.append("Missing <!DOCTYPE html>")

    section_count = len(re.findall(r'<section[^>]*class=["\'][^"\']*page[^"\']*["\']', html, re.IGNORECASE))
    if section_count == 0:
        errors.append("No <section class='page'> elements found")

    if "page-break-after" not in html:
        errors.append("Missing page-break-after CSS rule")

    if "@page" not in html:
        errors.append("Missing @page CSS rule")

    return (len(errors) == 0, errors)


def _inject_qr_code(html: str, plan: dict) -> str:
    """Post-process: replace QR placeholder text with actual QR code <img> tag.

    QR code ONLY appears when a real website URL exists in contact_info.
    If no website → remove QR placeholders entirely (no fake example.com).
    """
    meta = plan.get("meta", {})
    website = ""
    contact = meta.get("contact_info")
    if contact and isinstance(contact, dict):
        website = (contact.get("website") or "").strip()

    import re as _re
    patterns = [
        r'\[QR\s*[Cc]ode\]',          # [QR code] or [QR Code]
        r'\[QR\]',                      # [QR]
        r'QR\s*code\s*placeholder',     # QR code placeholder
    ]

    if website and website not in ("", "https://example.com", "example.com"):
        # Real website exists → inject QR code linking to it
        qr_img = (
            f'<img src="https://api.qrserver.com/v1/create-qr-code/?size=150x150&data={website}" '
            f'alt="QR Code" style="width:80px;height:80px;border-radius:8px;background:#fff;padding:4px;">'
        )
        for pat in patterns:
            html = _re.sub(pat, qr_img, html, flags=_re.IGNORECASE)
    else:
        # No website → remove QR placeholders entirely
        for pat in patterns:
            html = _re.sub(pat, '', html, flags=_re.IGNORECASE)

    return html


def _cleanup_placeholders(html: str) -> str:
    """Post-process: remove placeholder text that LLM failed to replace.

    Also ensures contact lines use emoji icons instead of CSS dot classes.
    """
    # Remove bracketed placeholders like [Địa chỉ], [Logo], [Email], [—], [CONTENT NEEDED], etc.
    html = re.sub(r'\[(?:Địa chỉ|Điện thoại|Email|Website|Logo|Tên đơn vị|—|\.\.\.|CONTENT NEEDED|Content Needed|INSERT .+?|ADD .+?|YOUR .+?)\]', '', html, flags=re.IGNORECASE)

    # Remove "Logo công ty" text that LLM sometimes generates
    html = re.sub(r'Logo\s+công\s+ty', '', html, flags=re.IGNORECASE)

    # Replace bullet/dot contact icons with actual emoji characters
    # Matches: <span class="icon ...">ANY_CHAR</span> near contact fields
    # Use a generic pattern — LLM uses •, ⟡, ●, ◆, or any glyph
    icon_class_pat = r'<span[^>]*class="[^"]*(?:contact-dot|dot|bullet|icon|ci-icon)[^"]*"[^>]*>[^<]{0,5}</span>'

    # Process contact items by scanning for contact-item blocks
    # Replace icon spans followed by contact text with proper emojis
    def _replace_contact_icons(html_str: str) -> str:
        """Replace icon spans in contact items with proper emojis based on content."""
        # Find all contact-item blocks and replace icons based on following text
        def _icon_for_text(text: str) -> str:
            t = text.lower()
            if any(k in t for k in ['địa chỉ', 'address', 'đường', 'quận', 'tp.', 'phố']):
                return '📍 '
            if any(k in t for k in ['điện thoại', 'phone', 'hotline', 'tel', '028', '+84']):
                return '📞 '
            if any(k in t for k in ['email', 'e-mail', '@']):
                return '📧 '
            if any(k in t for k in ['website', 'www.', '.com', '.vn', 'http']):
                return '🌐 '
            return ''

        # Match: contact-item div containing icon span + text span
        pattern = re.compile(
            r'(<div[^>]*class="[^"]*contact-item[^"]*"[^>]*>\s*)'
            r'<span[^>]*class="[^"]*(?:icon|dot|bullet|ci-icon)[^"]*"[^>]*>[^<]*</span>'
            r'(\s*(?:<\w+[^>]*>)?\s*)(.{5,80}?)(?=</)',
            re.IGNORECASE | re.DOTALL
        )

        def _replacer(m):
            prefix = m.group(1)
            spacing = m.group(2)
            text = m.group(3)
            emoji = _icon_for_text(text)
            return f'{prefix}{emoji}{spacing}{text}'

        return pattern.sub(_replacer, html_str)

    html = _replace_contact_icons(html)

    # Also handle standalone icon spans not inside contact-item
    html = re.sub(
        icon_class_pat + r'(\s*<span[^>]*>.*?(?:Địa chỉ|address|đường|quận|thành phố))',
        '📍 \\1', html, flags=re.IGNORECASE | re.DOTALL
    )
    html = re.sub(
        icon_class_pat + r'(\s*<span[^>]*>.*?(?:Điện thoại|phone|hotline|028|\\+84))',
        '📞 \\1', html, flags=re.IGNORECASE | re.DOTALL
    )
    html = re.sub(
        icon_class_pat + r'(\s*<span[^>]*>.*?(?:Email|e-mail|@))',
        '📧 \\1', html, flags=re.IGNORECASE | re.DOTALL
    )
    html = re.sub(
        icon_class_pat + r'(\s*<span[^>]*>.*?(?:Website|www\\.|https?://|\\.com|\\.vn))',
        '🌐 \\1', html, flags=re.IGNORECASE | re.DOTALL
    )

    # Catch remaining icon/dot spans
    html = re.sub(
        r'<span[^>]*class="[^"]*(?:contact-dot|dot|bullet|icon|ci-icon)[^"]*"[^>]*>[^<]{0,5}</span>',
        '', html, flags=re.IGNORECASE
    )

    # Remove "please update" placeholder text in contact fields
    html = re.sub(r'Vui lòng cập nhật[^<]*', '', html, flags=re.IGNORECASE)

    # Remove instructional/placeholder text patterns
    html = re.sub(r'Gợi ý sử dụng[^<]*', '', html, flags=re.IGNORECASE)
    html = re.sub(r'Tên đơn vị\s*/?\s*công ty', '', html, flags=re.IGNORECASE)
    html = re.sub(r'bổ sung địa chỉ đơn vị[^<]*', '', html, flags=re.IGNORECASE)
    html = re.sub(r'đầu mối trực ban[^<]*', '', html, flags=re.IGNORECASE)
    html = re.sub(r'đảm bảo thông tin thống nhất[^<]*', '', html, flags=re.IGNORECASE)
    # Remove meta-instructions the LLM sometimes writes as content
    html = re.sub(r'Phần này trả lời[^<]*', '', html, flags=re.IGNORECASE)
    html = re.sub(r'Phần [a-zà-ỹ]+ trả lời[^<]*', '', html, flags=re.IGNORECASE)
    html = re.sub(r'Mục [a-zà-ỹ]+ liệt kê[^<]*', '', html, flags=re.IGNORECASE)
    # Common LLM meta-text about the document itself (not product content)
    html = re.sub(r'Tài liệu (?:này )?(?:không kèm|giới thiệu|mô tả|trình bày)[^<]*', '', html, flags=re.IGNORECASE)
    html = re.sub(r'Vui lòng (?:sử dụng|liên hệ|bổ sung)[^<]*', '', html, flags=re.IGNORECASE)
    html = re.sub(r'Nội dung (?:chỉ )?bao gồm[^<]*', '', html, flags=re.IGNORECASE)
    html = re.sub(r'Yêu cầu demo[^<]*', '', html, flags=re.IGNORECASE)
    html = re.sub(r'(?:Thông tin|Dữ liệu) (?:liên hệ )?(?:sẽ được |chưa được )?(?:bổ sung|cập nhật)[^<]*', '', html, flags=re.IGNORECASE)

    # Remove page numbers (brochures under 5 pages should NOT have page numbers)
    # Pattern: standalone "01", "02", "Page 1", "Trang 1", etc. in small divs/spans
    html = re.sub(r'<(?:div|span)[^>]*class="[^"]*page.?num[^"]*"[^>]*>[^<]*</(?:div|span)>', '', html, flags=re.IGNORECASE)
    html = re.sub(r'<(?:div|span)[^>]*class="[^"]*page.?number[^"]*"[^>]*>[^<]*</(?:div|span)>', '', html, flags=re.IGNORECASE)
    html = re.sub(r'<(?:div|span)[^>]*>\s*(?:Page|Trang)\s*\d+\s*(?:of|/|trên)\s*\d+\s*</(?:div|span)>', '', html, flags=re.IGNORECASE)

    # Remove spacer divs like <div class="small">&nbsp;</div>
    html = re.sub(r'<div[^>]*>\s*&nbsp;\s*</div>', '', html, flags=re.IGNORECASE)

    # Remove empty paragraphs or divs that are just whitespace
    # Exclude wallpaper/overlay/bg-img divs (they are intentionally empty content-wise)
    html = re.sub(r'<(?:p|div)(?![^>]*(?:data-wallpaper|data-overlay|bg-img))[^>]*>\s*</(?:p|div)>', '', html, flags=re.IGNORECASE)

    return html


def _truncate_long_sentences(html: str) -> str:
    """Post-process: aggressively shorten long text blocks in brochure HTML.

    Works at text-node level: splits HTML by tags, truncates any text segment
    that exceeds MAX_WORDS. This catches text in ANY element (div, span, p, etc.)
    regardless of what tag the LLM chose.
    """
    MAX_WORDS = 20  # Feature descriptions ~15-20 words — meaningful but concise

    # Split HTML into tags and text segments
    parts = re.split(r'(<[^>]+>)', html)
    in_skip = 0  # depth counter for style/script tags

    for i, part in enumerate(parts):
        # Track style/script blocks — never truncate inside them
        if part.startswith('<'):
            lower = part.lower()
            if re.match(r'<(style|script)\b', lower):
                in_skip += 1
            elif re.match(r'</(style|script)>', lower):
                in_skip = max(0, in_skip - 1)
            continue

        if in_skip > 0:
            continue

        # This is a text node — check word count
        text = part.strip()
        if not text:
            continue

        words = text.split()
        if len(words) <= MAX_WORDS:
            continue

        # Truncate to MAX_WORDS
        truncated = ' '.join(words[:MAX_WORDS])
        if not truncated.endswith(('.', '!', '?', '。', ':')):
            truncated += '.'

        # Preserve leading/trailing whitespace from original
        leading = part[:len(part) - len(part.lstrip())]
        trailing = part[len(part.rstrip()):]
        parts[i] = leading + truncated + trailing

    return ''.join(parts)


def _enforce_light_theme(html: str) -> str:
    """Post-process: forcibly replace dark backgrounds with light ones.

    LLM consistently ignores light theme instructions. This function
    programmatically fixes dark panel/page backgrounds.
    """
    # Dark hex colors commonly used by LLM (backgrounds)
    dark_colors = {
        '#0d1117': '#FFFFFF', '#0a0a0a': '#FFFFFF', '#000000': '#FFFFFF',
        '#0D1117': '#FFFFFF', '#0A0A0A': '#FFFFFF',
        '#1a1a2e': '#F0F4FF', '#16213e': '#F0F4FF', '#0f3460': '#E8F0FE',
        '#1A1A2E': '#F0F4FF', '#16213E': '#F0F4FF', '#0F3460': '#E8F0FE',
        '#111111': '#FFFFFF', '#1a1a1a': '#FAFAFA', '#222222': '#FAFAFA',
        '#111': '#FFFFFF', '#1a1a': '#FAFAFA', '#222': '#FAFAFA',
        '#2d2d2d': '#F5F5F5', '#333333': '#F5F5F5', '#2D2D2D': '#F5F5F5',
        '#1e1e2f': '#F0F4FF', '#1E1E2F': '#F0F4FF',
        '#0b0c10': '#FFFFFF', '#0B0C10': '#FFFFFF',
        '#121212': '#FFFFFF', '#151515': '#FFFFFF',
        '#1c1c1c': '#FAFAFA', '#1C1C1C': '#FAFAFA',
        '#0e1525': '#F0F4FF', '#0E1525': '#F0F4FF',
        '#101820': '#F0F4FF', '#101820': '#F0F4FF',
    }

    for dark, light in dark_colors.items():
        html = html.replace(dark, light)

    # Fix dark gradient backgrounds: rgba(0-50, ...) → rgba(240-255, ...)
    # Match: background:linear-gradient(...rgba(low,low,low,...) in panel/page styles
    def _fix_dark_rgba_bg(match):
        full = match.group(0)
        # Only fix background/background-color contexts, not overlay divs
        if 'data-overlay' in full or 'data-wallpaper' in full:
            return full
        # Replace dark rgba in gradients
        def _lighten_rgba(m):
            r, g, b, a = int(m.group(1)), int(m.group(2)), int(m.group(3)), m.group(4)
            if r < 60 and g < 60 and b < 80:
                # Dark color → light
                return f'rgba(245,248,255,{a})'
            return m.group(0)
        return re.sub(r'rgba\((\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([\d.]+)\)', _lighten_rgba, full)

    # Apply to panel and page style attributes (not overlay/wallpaper)
    html = re.sub(
        r'(<(?:div|section)[^>]*class="[^"]*(?:panel|page)[^"]*"[^>]*style="[^"]*background[^"]*")',
        _fix_dark_rgba_bg, html, flags=re.IGNORECASE
    )

    # Fix text color: if background is now light, text should be dark
    # Add CSS override at the end
    return html


def _strip_page2_photo_backgrounds(html: str) -> str:
    """Remove background-image from ALL panel divs.

    Photo backgrounds behind text ALWAYS create readability issues for print.
    Content images inside cards are preserved — only panel-level background-image is stripped.
    """
    # Find all <section class="page" ...> boundaries
    page_sections = list(re.finditer(r'<section[^>]*class="[^"]*page[^"]*"', html, re.IGNORECASE))
    if not page_sections:
        return html

    # Process ALL page sections
    for page_idx in range(len(page_sections)):
        start = page_sections[page_idx].start()
        end = page_sections[page_idx + 1].start() if page_idx + 1 < len(page_sections) else len(html)
        page_html = html[start:end]

        # Find panel divs with background-image in their style
        # Match: style="...background-image:url(...)..." on panel divs
        def _remove_bg_image(m):
            tag = m.group(0)
            # Remove background-image:url(...) from style attribute
            cleaned = re.sub(
                r'background-image\s*:\s*url\([^)]*\)\s*;?\s*',
                '', tag, flags=re.IGNORECASE
            )
            # Also remove background-size and background-position if orphaned
            cleaned = re.sub(r'background-size\s*:\s*[^;]+;?\s*', '', cleaned, flags=re.IGNORECASE)
            cleaned = re.sub(r'background-position\s*:\s*[^;]+;?\s*', '', cleaned, flags=re.IGNORECASE)
            if cleaned != tag:
                print(f"[Strip BG] Removed photo background from page {page_idx + 1} panel")
            return cleaned

        new_page = re.sub(
            r'<div[^>]*class="[^"]*panel[^"]*"[^>]*style="[^"]*background-image[^"]*"[^>]*>',
            _remove_bg_image, page_html, flags=re.IGNORECASE
        )

        # Also remove data-wallpaper divs that shouldn't be here
        new_page = re.sub(
            r'<div\s+data-wallpaper="true"[^>]*>.*?</div>',
            '', new_page, flags=re.IGNORECASE | re.DOTALL
        )
        # And their corresponding overlay divs
        new_page = re.sub(
            r'<div\s+data-overlay="true"[^>]*>.*?</div>',
            '', new_page, flags=re.IGNORECASE | re.DOTALL
        )

        if new_page != page_html:
            html = html[:start] + new_page + html[end:]

    return html


def _inject_missing_css(html: str, width_mm: int, height_mm: int) -> str:
    """Post-process: inject critical CSS if LLM missed it."""
    inject = ""

    if "@page" not in html:
        inject += f"@page {{ size: {width_mm}mm {height_mm}mm; margin: 0; }}\n"

    if "page-break-after" not in html:
        inject += "section.page { page-break-after: always; }\n"
        inject += "section.page:last-child { page-break-after: auto; }\n"

    # Always enforce section.page dimensions to prevent LLM from overriding
    inject += f"section.page {{ width: {width_mm}mm !important; height: {height_mm}mm !important; overflow: hidden !important; }}\n"
    # Prevent Edge headless from generating extra pages
    inject += f"@media print {{ html, body {{ width: {width_mm}mm; height: auto; margin: 0; padding: 0; }} }}\n"
    inject += "section.page * { overflow: hidden; }\n"

    # Panel layout — minimal overrides, let grid templates control layout
    inject += ".page-inner { width:100%; height:100%; display:flex; flex-direction:row; gap:0; }\n"
    inject += ".panel { width:50%; height:100%; position:relative; overflow:hidden; }\n"
    # Overlay: remove blur (causes haze)
    inject += "[data-overlay] { backdrop-filter: none !important; -webkit-backdrop-filter: none !important; }\n"
    # Images: fill their containers — CRITICAL: both parent and child need height:100%
    inject += ".media { border-radius:12px; overflow:hidden; height:100%; }\n"
    inject += ".media img { width:100%; height:100%; object-fit:cover; display:block; }\n"
    # Feature/detail card image containers: force height:100% on BOTH parent div and img
    inject += ".feat .img, .detail-row .img, [class*='card'] .img, [class*='feature'] .img { height:100% !important; overflow:hidden; }\n"
    inject += ".feat .img img, .detail-row .img img, [class*='card'] img, [class*='feature'] img { width:100% !important; height:100% !important; object-fit:cover !important; display:block; border-radius:0; }\n"
    # Any div wrapping an img inside a grid cell: force height:100%
    inject += "[style*='grid'] > div { overflow:hidden; }\n"
    inject += "[style*='grid'] img { width:100%; height:100%; object-fit:cover; display:block; }\n"

    if inject:
        if "</style>" in html:
            html = html.replace("</style>", f"\n/* Auto-injected print rules */\n{inject}</style>", 1)
        elif "</head>" in html:
            html = html.replace("</head>", f"<style>\n{inject}</style>\n</head>", 1)

    return html


# ──────────────────────────────────────────────────────────────────────────────
# Core Functions
# ──────────────────────────────────────────────────────────────────────────────

def generate_brochure_html(
    description: str,
    reference_images: list[tuple[str, bytes]] = None,
    paper_size: str = "a4-portrait",
    width_mm: Optional[int] = None,
    height_mm: Optional[int] = None,
    language: str = "en",
    provider: str = "openai",
    api_key: Optional[str] = None,
    model: Optional[str] = None,
    max_retries: int = 2,
    on_progress: Optional[Callable[[str, str], None]] = None,
    session_id: Optional[str] = None,
    template_id: Optional[int] = None,
    template_style: str = "Style 1",
    logo_bytes: bytes | None = None,
) -> str:
    """Generate a complete HTML brochure.

    If template_id is provided → Canva-style skeleton flow (fast, no LLM layout).
    Otherwise → full multi-phase LLM pipeline (legacy).

    on_progress: optional callback(phase_name, detail_message) for SSE streaming.
    session_id: optional session ID for persisting intermediate results to DB.
    Returns the HTML string.
    """
    # ── Skeleton template flow (Canva-style) ──
    if template_id is not None:
        return generate_from_skeleton(
            template_id=template_id,
            description=description,
            language=language,
            provider=provider,
            api_key=api_key,
            model=model,
            style=template_style,
            on_progress=on_progress,
            session_id=session_id,
            logo_bytes=logo_bytes,
        )

    # ── Legacy LLM-based flow ──
    def _progress(phase: str, detail: str = ""):
        if on_progress:
            on_progress(phase, detail)
        print(f"[Brochure] {phase}: {detail}")

    def _update_session(**fields):
        """Update session in DB if session_id is provided."""
        if session_id:
            try:
                from database import update_session
                update_session(session_id, **fields)
            except Exception:
                pass

    # Resolve paper size
    if paper_size == "custom":
        if not width_mm or not height_mm:
            raise ValueError("width_mm and height_mm required for custom paper size")
        paper_label = f"Custom ({width_mm}×{height_mm}mm)"
    else:
        size_info = PAPER_SIZES.get(paper_size)
        if not size_info:
            raise ValueError(f"Unknown paper size: {paper_size}")
        width_mm = size_info["width"]
        height_mm = size_info["height"]
        paper_label = size_info["label"]

    has_images = reference_images and len(reference_images) > 0
    num_images = len(reference_images) if reference_images else 0

    # ══════════════════════════════════════════════════════════════════
    # 3-ROLE PARALLEL ARCHITECTURE
    #   Role 1: Design Analyst (Qwen3-VL local → fallback GPT-5.2)
    #   Role 2: Content Analyst (GPT-5.2) — runs PARALLEL with Role 1
    #   Role 3: Design Dev (GPT-5.2) — runs AFTER 1+2 complete
    # ══════════════════════════════════════════════════════════════════

    design_description = None
    design_matrix = None
    plan = None

    # ── Role 1: Design Analyst (VLM or GPT-5.2 fallback) ──
    def _role1_design_analyst():
        """Analyze reference images via local VLM (Qwen3-VL) with GPT-5.2 fallback."""
        from vlm_client import call_vlm_design_analyst, check_vlm_health
        health = check_vlm_health()
        vlm_provider = health.get("provider", "GPT-5.2 fallback")
        if health["available"]:
            _progress("design_analysis", f"Role 1: Design Analyst via {vlm_provider}...")
        else:
            _progress("design_analysis", "Role 1: Design Analyst via GPT-5.2 (VLM unavailable)...")
        _update_session(status="analyzing", current_phase="design_analysis")
        result = call_vlm_design_analyst(reference_images, api_key=api_key)
        return result

    # ── Role 2: Content Analyst (GPT-5.2) ──
    def _role2_content_analyst():
        """Analyze content structure → page plan JSON. No design info needed."""
        _progress("content_analysis", "Role 2: Content Analyst — structuring content...")
        _update_session(status="planning", current_phase="content_analysis")
        # Role 2 does NOT see design reference — it only structures content
        plan_sys, plan_usr = _build_planning_prompt(
            width_mm, height_mm, paper_label, language,
            description, None, num_images,
        )
        for attempt in range(max_retries):
            try:
                raw_plan = call_llm(
                    provider=provider,
                    system_prompt=plan_sys,
                    user_prompt=plan_usr,
                    api_key=api_key,
                    model=model,
                    temperature=0.5,
                    max_tokens=8000,
                )
                return _parse_planning_json(raw_plan)
            except Exception as e:
                _progress("content_analysis", f"Attempt {attempt + 1} failed: {e}")
                if attempt == max_retries - 1:
                    raise RuntimeError(f"Content analysis failed after {max_retries} attempts: {e}")

    # ── Execute Role 1 + Role 2 in PARALLEL ──
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as executor:
        futures = {}
        if has_images:
            futures["design"] = executor.submit(_role1_design_analyst)
        futures["content"] = executor.submit(_role2_content_analyst)

        # Wait for Design Analyst (Role 1)
        if "design" in futures:
            try:
                design_matrix = futures["design"].result(timeout=120)
                # Build dynamic design spec for Role 3 (enhanced prompt with CSS vars)
                design_description = build_dynamic_design_spec(design_matrix)
                _update_session(design_analysis=design_matrix)

                # Save to session folder
                if session_id:
                    analysis_path = os.path.join(SESSIONS_DIR, session_id, "design_analysis.json")
                    try:
                        os.makedirs(os.path.dirname(analysis_path), exist_ok=True)
                        with open(analysis_path, "w", encoding="utf-8") as f:
                            json.dump(design_matrix, f, ensure_ascii=False, indent=2)
                    except Exception:
                        pass

                _progress("design_analysis", "Role 1 complete — DesignMatrix ready")
            except Exception as e:
                _progress("design_analysis", f"Role 1 failed, continuing without design: {e}")
                logger.warning(f"Design Analyst failed: {e}")

        # Wait for Content Analyst (Role 2)
        try:
            plan = futures["content"].result(timeout=180)
            total_pages = plan.get("total_pages", len(plan.get("pages", [])))
            _progress("content_analysis", f"Role 2 complete — {total_pages} pages planned")

            # Save plan to session
            _update_session(page_plan=plan, total_pages=total_pages)
            if session_id:
                plan_path = os.path.join(SESSIONS_DIR, session_id, "page_plan.json")
                try:
                    with open(plan_path, "w", encoding="utf-8") as f:
                        json.dump(plan, f, ensure_ascii=False, indent=2)
                except Exception:
                    pass
        except Exception as e:
            _update_session(status="error", error_message=str(e))
            raise RuntimeError(f"Content analysis failed: {e}")

    pages = plan.get("pages", [])
    total_pages = len(pages)
    # Design direction: prefer DesignMatrix from Role 1, fallback to plan's design_direction
    if design_matrix and "theme" in design_matrix:
        dm_theme = design_matrix.get("theme", "light")
        dm_mood = design_matrix.get("mood", "professional")
        dm_summary = design_matrix.get("summary", "")
        dm_accent = design_matrix.get("colors", {}).get("accent", {}).get("hex", "#1A5276")
        design_direction = f"{dm_theme.capitalize()} {dm_mood} theme. {dm_summary}. Accent: {dm_accent}"
    else:
        design_direction = plan.get("design_direction", "Light professional theme, white background, dark text, blue accent #1A5276")
    plan_meta = plan.get("meta", {})

    if total_pages == 0:
        _update_session(status="error", error_message="Planning produced 0 pages")
        raise RuntimeError("Planning produced 0 pages")

    # ── Extract user content summary (dynamic variable for project context) ──
    # Pull condensed content from the structured description so every LLM call
    # knows what the brochure is actually about.
    user_content_summary = ""
    if "=== BROCHURE CONTENT" in description:
        match = re.search(
            r"=== BROCHURE CONTENT.*?===\s*\n(.*?)\n=== END BROCHURE CONTENT",
            description, re.DOTALL,
        )
        if match:
            user_content_summary = match.group(1).strip()
    elif description.strip():
        # No structured sections — use the raw description (truncate if long)
        words = description.strip().split()
        user_content_summary = " ".join(words[:300]) if len(words) > 300 else description.strip()

    # ── Role 3: Design Dev + UI/UX (GPT-5.2) — PER-PAGE HTML with Visual QA ──
    _progress("page_gen", "Role 3: Design Dev — generating HTML pages...")
    _update_session(status="generating", current_phase="page_gen")
    page_sections = []
    visual_feedback_history = []  # Accumulate visual QA feedback for reinforcement learning

    for page_plan in pages:
        page_num = page_plan.get("page_num", len(page_sections) + 1)
        _progress("page_gen", f"Generating page {page_num}/{total_pages}...")

        # Inject meta info so page generator knows company/product names
        if plan_meta:
            page_plan["meta"] = plan_meta

        page_system, page_user = _build_page_prompt(
            width_mm, height_mm, paper_label, language,
            page_plan, total_pages, design_direction,
            design_description, num_images,
            paper_size_key=paper_size,
            user_content_summary=user_content_summary,
        )

        # ── REINFORCEMENT LEARNING: Inject visual feedback from previous pages ──
        if visual_feedback_history:
            feedback_block = "\n\n██ VISUAL QA FEEDBACK FROM PREVIOUS PAGE(S) — LEARN FROM THESE ISSUES ██\n"
            feedback_block += "A visual QA system screenshot the previous page and found these problems.\n"
            feedback_block += "You MUST avoid these same issues on this page:\n\n"
            for fb in visual_feedback_history:
                feedback_block += f"Page {fb['page']} (scored {fb.get('score', '?')}/100):\n"
                for issue in fb.get("issues", [])[:5]:
                    feedback_block += f"  ✗ {issue}\n"
                for fix in fb.get("improvements", [])[:3]:
                    feedback_block += f"  → FIX: {fix}\n"
                feedback_block += f"  Background: {fb.get('bg_quality', '?')} | Text readable: {fb.get('text_readable', '?')} | Layout: {fb.get('layout_quality', '?')}\n\n"
            feedback_block += "██ END VISUAL FEEDBACK — Apply these lessons to this page ██\n"
            page_user = page_user + feedback_block

        page_html = None
        for attempt in range(max_retries):
            try:
                raw_page = call_llm(
                    provider=provider,
                    system_prompt=page_system,
                    user_prompt=page_user,

                    api_key=api_key,
                    model=model,
                    temperature=0.6,
                    max_tokens=16000,
                )
                page_html = _clean_html_response(raw_page)

                # Extract just the <section> if LLM wrapped it in extra HTML
                section_match = re.search(
                    r'<section[^>]*class=["\'][^"\']*page[^"\']*["\'][^>]*>.*?</section>',
                    page_html,
                    re.DOTALL | re.IGNORECASE,
                )
                if section_match:
                    page_html = section_match.group(0)

                # Validate the section has content
                if len(page_html.strip()) < 50:
                    raise ValueError(f"Page {page_num} HTML too short ({len(page_html)} chars)")

                _progress("page_gen", f"Page {page_num} done ({len(page_html)} chars)")
                break

            except Exception as e:
                _progress("page_gen", f"Page {page_num} attempt {attempt + 1} failed: {e}")
                if attempt == max_retries - 1:
                    # Use a minimal fallback page
                    page_html = f'<section class="page" style="width:{width_mm}mm;height:{height_mm}mm;overflow:hidden;position:relative;box-sizing:border-box;padding:15mm;page-break-after:always;"><p style="color:red;">Page {page_num} generation failed: {e}</p></section>'

        page_sections.append(page_html)

        # ── VISUAL QA: Screenshot this page and capture feedback for next page ──
        if page_num < total_pages and session_id:
            try:
                _progress("visual_qa", f"Visual QA for page {page_num}...")
                ss_path = os.path.join(SESSIONS_DIR, session_id, f"page{page_num}_draft.png")
                os.makedirs(os.path.dirname(ss_path), exist_ok=True)
                screenshot = _screenshot_page_html(page_html, width_mm, height_mm, ss_path)
                if screenshot:
                    feedback = _visual_qa_page(screenshot, page_num, api_key=api_key)
                    feedback["page"] = page_num
                    visual_feedback_history.append(feedback)
                    score = feedback.get("score", 0)
                    _progress("visual_qa", f"Page {page_num} visual score: {score}/100")

                    # Save feedback
                    fb_path = os.path.join(SESSIONS_DIR, session_id, f"visual_qa_page{page_num}.json")
                    with open(fb_path, "w", encoding="utf-8") as f:
                        json.dump(feedback, f, ensure_ascii=False, indent=2)
            except Exception as e:
                _progress("visual_qa", f"Visual QA failed for page {page_num}: {e}")

    # ── PHASE 3: ASSEMBLY ──
    _progress("assembly", "Assembling pages into HTML document...")
    _update_session(status="assembling", current_phase="assembly")

    html = _assemble_html(page_sections, width_mm, height_mm)
    # NOTE: Do NOT inject CSS here — QA LLM rewrites the entire HTML and strips overrides.
    # _inject_missing_css is called ONCE at the very end, after QA + AI images.

    _progress("assembly", f"Assembly complete ({len(html)} chars, {total_pages} pages)")

    # ── PHASE 4: QA ──
    _progress("qa", "Running QA review...")
    _update_session(status="qa", current_phase="qa")

    qa_system = _build_qa_prompt(width_mm, height_mm, language, total_pages, plan_meta, design_direction, user_content_summary)
    qa_user = f"Review and fix this HTML brochure:\n\n{html}"

    try:
        qa_result = call_llm(
            provider=provider,
            system_prompt=qa_system,
            user_prompt=qa_user,
            api_key=api_key,
            model=model,
            temperature=0.3,
            max_tokens=32000,
        )
        qa_html = _clean_html_response(qa_result)

        # Validate QA output is better
        is_valid, errors = _validate_html(qa_html)
        if is_valid and len(qa_html) > len(html) * 0.5:
            html = qa_html
            _progress("qa", "QA fixes applied")
        else:
            _progress("qa", f"QA output invalid ({errors}), keeping original")
    except Exception as e:
        _progress("qa", f"QA failed: {e}, keeping assembled HTML")

    # Final validation (informational only — CSS fix applied at the very end)
    is_valid, errors = _validate_html(html)
    if not is_valid:
        _progress("qa", f"Warning: final HTML has issues: {errors}")

    # ── PHASE 5: GENERATE & EMBED AI IMAGES ──
    # Collect ai_image descriptions from the plan (check both top-level and panels)
    ai_image_requests = {}

    # Generate logo if meta has product_name
    if plan_meta.get("product_name"):
        product = plan_meta["product_name"]
        industry = plan_meta.get("target_industry", "technology")
        ai_image_requests["logo"] = (
            f"Modern minimalist logo icon for '{product}', a {industry} company. "
            f"Simple geometric symbol, clean vector style, professional corporate look, "
            f"single icon on solid dark background, without any text or letters."
        )

    for page_plan_item in pages:
        pnum = page_plan_item.get("page_num", 0)
        # Check top-level ai_image (wallpaper)
        ai_desc = page_plan_item.get("ai_image")
        if ai_desc and isinstance(ai_desc, str) and ai_desc.strip():
            ai_image_requests[f"page{pnum}"] = ai_desc.strip()
        # Check top-level content_images (individual frame images)
        for ci in page_plan_item.get("content_images", []):
            ci_key = ci.get("key", "img")
            ci_desc = ci.get("description", "")
            if ci_desc and ci_desc.strip():
                ai_image_requests[f"content_{pnum}_{ci_key}"] = ci_desc.strip()
        # Check panel-level ai_image + content_images (bifold/trifold layouts)
        for pi, panel in enumerate(page_plan_item.get("panels", [])):
            panel_ai = panel.get("ai_image")
            panel_label = panel.get("panel", f"panel{pi}")
            if panel_ai and isinstance(panel_ai, str) and panel_ai.strip():
                ai_image_requests[f"page{pnum}_{panel_label}"] = panel_ai.strip()
            # Content images (individual frame images inside panels)
            for ci in panel.get("content_images", []):
                ci_key = ci.get("key", "img")
                ci_desc = ci.get("description", "")
                if ci_desc and ci_desc.strip():
                    ai_image_requests[f"content_{pnum}_{panel_label}_{ci_key}"] = ci_desc.strip()

    # Save intermediate HTML (before AI images) so it's preserved even if DALL-E crashes
    if session_id:
        _pre_img_path = os.path.join(SESSIONS_DIR, session_id, "brochure_pre_images.html")
        try:
            with open(_pre_img_path, "w", encoding="utf-8") as f:
                f.write(html)
        except Exception:
            pass

    ai_images = {}
    if ai_image_requests:
        _progress("images", f"Generating {len(ai_image_requests)} AI image(s)...")
        _update_session(status="generating_images", current_phase="images")

        # Build project context for DALL-E — tells it what domain/industry the brochure is about
        _product = plan_meta.get("product_name", "")
        _tagline = plan_meta.get("product_tagline", "")
        _industry = plan_meta.get("target_industry", "")
        _project_ctx = f"{_product} — {_tagline} ({_industry})" if _product else ""

        for idx, (key, desc) in enumerate(ai_image_requests.items()):
            try:
                # Small delay between DALL-E calls to avoid rate limiting
                if idx > 0:
                    import time as _time
                    _time.sleep(2)
                _img_type = "content" if key.startswith("content_") else "wallpaper"
                img_data = _generate_ai_image(desc, api_key=api_key, project_context=_project_ctx, image_type=_img_type)
                if img_data:
                    ai_images[key] = img_data
                    _progress("images", f"AI image '{key}' generated ({len(img_data)} bytes)")

                    # Save to session folder immediately (free memory sooner)
                    if session_id:
                        img_path = os.path.join(SESSIONS_DIR, session_id, f"ai_{key}.png")
                        try:
                            with open(img_path, "wb") as f:
                                f.write(img_data)
                        except Exception:
                            pass
            except Exception as e:
                _progress("images", f"AI image '{key}' failed: {e}")

    html = _embed_ai_images_in_html(html, ai_images)

    # Strip photo backgrounds from page 2+ panels (text-heavy — need SOLID backgrounds)
    html = _strip_page2_photo_backgrounds(html)

    # Inject QR code image (replace placeholder text with actual <img> from qrserver API)
    html = _inject_qr_code(html, plan)

    # Clean up placeholder text that LLM failed to replace
    html = _cleanup_placeholders(html)

    # Theme enforcement disabled — both dark and light themes are acceptable
    # html = _enforce_light_theme(html)

    # Truncate overly long sentences — brochure text should be concise
    html = _truncate_long_sentences(html)

    # FINAL STEP: enforce page dimensions — must be LAST to survive QA rewrite
    html = _inject_missing_css(html, width_mm, height_mm)

    # Save final HTML to session folder (safety net — SSE client may disconnect before main.py saves it)
    if session_id:
        _final_path = os.path.join(SESSIONS_DIR, session_id, "brochure.html")
        try:
            with open(_final_path, "w", encoding="utf-8") as f:
                f.write(html)
        except Exception:
            pass

    _update_session(status="completed", current_phase="done")
    return html


def edit_brochure_html(
    existing_html: str,
    edit_prompt: str,
    provider: str = "openai",
    api_key: Optional[str] = None,
    model: Optional[str] = None,
    language: str = "en",
) -> str:
    """Edit an existing brochure HTML based on a user prompt.

    Sends the current HTML + edit instruction to LLM, returns updated HTML.
    """
    lang_full = "Vietnamese" if language == "vi" else "English"

    system_prompt = f"""You are an expert HTML/CSS brochure editor. You will receive an existing HTML brochure and an edit instruction from the user.

Your task:
1. Read the existing HTML carefully
2. Apply the user's edit instruction precisely
3. Keep everything else unchanged — do NOT redesign or rewrite sections that the user didn't mention
4. Maintain the same page structure, CSS styles, and overall design
5. Output ONLY the complete modified HTML document (no explanations, no markdown fences)

Language: {lang_full}
CRITICAL: Output the FULL HTML document, not just the changed parts."""

    user_prompt = f"""=== EXISTING HTML BROCHURE ===
{existing_html}
=== END EXISTING HTML ===

=== EDIT INSTRUCTION ===
{edit_prompt}
=== END EDIT INSTRUCTION ===

Apply the edit instruction above to the HTML. Output the COMPLETE updated HTML document."""

    raw = call_llm(
        provider=provider,
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        api_key=api_key,
        model=model,
        temperature=0.5,
        max_tokens=32000,
    )

    html = _clean_html_response(raw)
    return html


def save_brochure(
    html_content: str,
    image_files: list[tuple[str, bytes]] = None,
    brochure_id: Optional[str] = None,
) -> dict:
    """Save brochure HTML and images to output directory."""
    if not brochure_id:
        brochure_id = f"{uuid.uuid4().hex[:12]}_{datetime.now().strftime('%Y%m%d_%H%M%S')}"

    brochure_dir = os.path.join(SESSIONS_DIR, brochure_id)
    images_dir = os.path.join(brochure_dir, "images")
    os.makedirs(images_dir, exist_ok=True)

    image_paths = []
    if image_files:
        for filename, data in image_files:
            img_path = os.path.join(images_dir, filename)
            with open(img_path, "wb") as f:
                f.write(data)
            image_paths.append(img_path)

    html_path = os.path.join(brochure_dir, "brochure.html")
    with open(html_path, "w", encoding="utf-8") as f:
        f.write(html_content)

    return {
        "brochure_id": brochure_id,
        "html_path": html_path,
        "image_paths": image_paths,
        "created_at": datetime.now().isoformat(),
    }


def _find_edge_binary() -> str:
    """Locate Microsoft Edge executable on Windows."""
    candidates = [
        os.path.join(os.environ.get("ProgramFiles(x86)", ""), "Microsoft", "Edge", "Application", "msedge.exe"),
        os.path.join(os.environ.get("ProgramFiles", ""), "Microsoft", "Edge", "Application", "msedge.exe"),
        os.path.join(os.environ.get("LOCALAPPDATA", ""), "Microsoft", "Edge", "Application", "msedge.exe"),
    ]
    for p in candidates:
        if os.path.isfile(p):
            return p
    raise FileNotFoundError("Microsoft Edge not found. Install Edge or add to PATH.")


def _screenshot_page_html(page_section_html: str, width_mm: int, height_mm: int,
                          output_path: str) -> Optional[str]:
    """Take a screenshot of a single page section using Edge headless.

    Creates a temp HTML file, screenshots it, returns the PNG path.
    Used by the visual QA feedback loop during page generation.
    """
    import subprocess as _sp
    import tempfile

    # Build minimal HTML with the page section
    css = f"""* {{ box-sizing: border-box; margin: 0; padding: 0; }}
html, body {{ margin: 0; padding: 0; overflow: hidden; width: {width_mm}mm; height: {height_mm}mm; }}
body {{ font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; }}
section.page {{ width: {width_mm}mm; height: {height_mm}mm; overflow: hidden; position: relative; box-sizing: border-box; }}
.panel {{ justify-content: space-between; gap: 12px; }}
.panel > *:not([data-wallpaper]):not([data-overlay]) {{ position: relative; z-index: 2; }}
[data-overlay] {{ backdrop-filter: none; -webkit-backdrop-filter: none; }}"""

    temp_html = f"""<!DOCTYPE html><html><head><meta charset="UTF-8">
<style>{css}</style></head><body>{page_section_html}</body></html>"""

    # Write temp HTML
    try:
        tmp_file = os.path.join(os.path.dirname(output_path), "_temp_page.html")
        with open(tmp_file, "w", encoding="utf-8") as f:
            f.write(temp_html)

        edge = _find_edge_binary()
        file_url = "file:///" + os.path.abspath(tmp_file).replace("\\", "/")

        # Calculate pixel dimensions for viewport (96 DPI)
        w_px = int(width_mm * 96 / 25.4)
        h_px = int(height_mm * 96 / 25.4)

        cmd = [
            edge, "--headless=new", "--disable-gpu", "--no-sandbox",
            "--run-all-compositor-stages-before-draw",
            "--hide-scrollbars",
            "--virtual-time-budget=3000",
            f"--window-size={w_px},{h_px}",
            f"--screenshot={os.path.abspath(output_path)}",
            file_url,
        ]
        _sp.run(cmd, capture_output=True, text=True, timeout=30)

        if os.path.isfile(output_path) and os.path.getsize(output_path) > 0:
            return output_path
    except Exception as e:
        print(f"[Visual QA] Screenshot failed: {e}")
    finally:
        try:
            os.remove(tmp_file)
        except Exception:
            pass
    return None


def _visual_qa_page(screenshot_path: str, page_num: int, api_key: Optional[str] = None) -> dict:
    """Quick visual QA of a single page screenshot using OpenAI Vision.

    Returns dict with 'issues' and 'improvements' lists for reinforcement learning.
    Lighter prompt than the full audit — focuses on actionable fixes.
    """
    from openai import OpenAI

    client = OpenAI(api_key=api_key or OPENAI_API_KEY)

    with open(screenshot_path, "rb") as f:
        screenshot_b64 = base64.b64encode(f.read()).decode()

    messages = [
        {"role": "developer", "content": """You are a strict print design QA reviewer.
Evaluate this brochure page screenshot and identify the TOP 5 most critical visual issues.

Focus on:
1. Text readability (contrast, size, placement)
2. Background quality (murky? clean? appropriate?)
3. Layout structure (aligned? balanced? professional?)
4. Card/component consistency
5. Overall professional impression

Output ONLY valid JSON (no markdown fences):
{
  "score": <0-100>,
  "issues": ["specific issue 1", "specific issue 2", ...],
  "improvements": ["fix 1: exact CSS/HTML change needed", "fix 2: ...", ...],
  "bg_quality": "clean|murky|busy|solid",
  "text_readable": true|false,
  "layout_quality": "professional|acceptable|amateur"
}"""},
        {"role": "user", "content": [
            {"type": "text", "text": f"Evaluate this brochure page {page_num}:"},
            {"type": "image_url", "image_url": {
                "url": f"data:image/png;base64,{screenshot_b64}",
                "detail": "auto",
            }},
        ]},
    ]

    try:
        resp = client.chat.completions.create(
            model="gpt-5.2",
            messages=messages,
            max_completion_tokens=4000,
        )
        raw = (resp.choices[0].message.content or "").strip()
        if not raw:
            return {"score": 0, "issues": ["Empty response"], "improvements": []}

        # Parse JSON
        start = raw.find("{")
        end = raw.rfind("}") + 1
        if start >= 0 and end > start:
            return json.loads(raw[start:end])
        return {"score": 0, "issues": ["Parse failed"], "improvements": [], "raw": raw}
    except Exception as e:
        return {"score": 0, "issues": [str(e)], "improvements": []}


def render_pdf_edge(
    html_path: str,
    output_path: str,
    width_mm: int,
    height_mm: int,
) -> str:
    """Render HTML to PDF using Edge headless --print-to-pdf (legacy fallback)."""
    import subprocess as _sp

    edge = _find_edge_binary()
    html_abs = os.path.abspath(html_path)
    pdf_abs = os.path.abspath(output_path)

    w_inch = round(width_mm / 25.4, 4)
    h_inch = round(height_mm / 25.4, 4)

    file_url = "file:///" + html_abs.replace("\\", "/")

    cmd = [
        edge,
        "--headless=new",
        "--disable-gpu",
        "--no-sandbox",
        "--run-all-compositor-stages-before-draw",
        "--disable-features=TranslateUI",
        f"--print-to-pdf={pdf_abs}",
        "--no-pdf-header-footer",
        "--print-to-pdf-no-header",
        f"--paper-width={w_inch}",
        f"--paper-height={h_inch}",
        file_url,
    ]

    result = _sp.run(cmd, capture_output=True, text=True, timeout=60)

    if not os.path.isfile(pdf_abs) or os.path.getsize(pdf_abs) == 0:
        raise RuntimeError(
            f"Edge PDF rendering failed.\nstdout: {result.stdout[:500]}\nstderr: {result.stderr[:500]}"
        )

    return output_path


def render_pdf(
    html_path: str,
    output_path: str,
    width_mm: int,
    height_mm: int,
) -> str:
    """Render HTML to PDF. Uses Playwright (Chromium), falls back to Edge."""
    try:
        from pdf_renderer import render_pdf_sync
        return render_pdf_sync(html_path, output_path, width_mm, height_mm)
    except Exception as e:
        print(f"[PDF] Playwright failed ({e}), falling back to Edge...")
        return render_pdf_edge(html_path, output_path, width_mm, height_mm)


def list_brochures() -> list[dict]:
    """List all generated brochures from SQLite database.

    Falls back to filesystem scan for sessions not yet in DB.
    """
    from database import list_sessions as db_list_sessions, init_db

    try:
        init_db()
        db_sessions = db_list_sessions(limit=100)
    except Exception:
        db_sessions = []

    db_ids = {s["id"] for s in db_sessions}

    # Convert DB sessions to brochure list format
    brochures = []
    for s in db_sessions:
        session_dir = os.path.join(SESSIONS_DIR, s["id"])
        pdf_path = os.path.join(session_dir, "brochure.pdf")
        brochures.append({
            "brochure_id": s["id"],
            "created_at": s["created_at"],
            "has_pdf": os.path.exists(pdf_path),
            "image_count": s.get("image_count", 0),
            "status": s.get("status", "completed"),
            "provider": s.get("provider"),
            "total_pages": s.get("total_pages"),
        })

    # Also scan filesystem for legacy entries not in DB
    if os.path.exists(SESSIONS_DIR):
        for entry in sorted(os.listdir(SESSIONS_DIR), reverse=True):
            if entry in db_ids or entry == "brochure.db" or entry.endswith((".db-wal", ".db-shm")):
                continue
            brochure_dir = os.path.join(SESSIONS_DIR, entry)
            html_path = os.path.join(brochure_dir, "brochure.html")
            if os.path.isdir(brochure_dir) and os.path.exists(html_path):
                mtime = os.path.getmtime(html_path)
                created_at = datetime.fromtimestamp(mtime).isoformat()
                pdf_path = os.path.join(brochure_dir, "brochure.pdf")
                images_dir = os.path.join(brochure_dir, "images")
                image_count = len(os.listdir(images_dir)) if os.path.exists(images_dir) else 0
                brochures.append({
                    "brochure_id": entry,
                    "created_at": created_at,
                    "has_pdf": os.path.exists(pdf_path),
                    "image_count": image_count,
                    "status": "completed",
                    "provider": None,
                    "total_pages": None,
                })

    # Sort by created_at descending
    brochures.sort(key=lambda b: b["created_at"], reverse=True)
    return brochures


def delete_brochure(brochure_id: str) -> bool:
    """Delete a brochure — both DB record and filesystem."""
    from database import delete_session

    # Delete from DB
    db_deleted = False
    try:
        db_deleted = delete_session(brochure_id)
    except Exception:
        pass

    # Delete from filesystem (delete_session also does this, but handle legacy)
    brochure_dir = os.path.join(SESSIONS_DIR, brochure_id)
    if os.path.exists(brochure_dir):
        shutil.rmtree(brochure_dir)
        return True

    return db_deleted
