"""
VLM Client — Role 1: Design Analyst

Calls local Qwen3-VL (via Ollama or llama-server) for visual design analysis.
Falls back to GPT-5.2 Vision if local VLM is unavailable.

API: OpenAI-compatible (both Ollama and llama-server expose /v1/chat/completions)
"""

import base64
import json
import logging
import os
from typing import Optional

import requests

logger = logging.getLogger(__name__)

# ──────────────────────────────────────────────────────────────────────────────
# Configuration (env-overridable)
# ──────────────────────────────────────────────────────────────────────────────

VLM_BASE_URL = os.environ.get("VLM_BASE_URL", "http://localhost:11434/v1")
VLM_MODEL = os.environ.get("VLM_MODEL", "qwen3-vl:2b")
VLM_TIMEOUT = int(os.environ.get("VLM_TIMEOUT", "120"))  # seconds

# Design analysis prompt — simplified for small VLMs (Qwen3-VL-2B)
# Full structured prompt is too complex for 2B models, so we use a simpler version
# and post-process to match the expected schema.
DESIGN_ANALYST_PROMPT_VLM = """Analyze this design image. Return JSON with these fields:
- dominant color hex and name
- accent color hex and name
- text color hex
- theme: "dark" or "light"
- mood: one or two words
- layout style
- summary: one sentence

Example:
{"dominant":"#1a1a2e","dominant_name":"Dark Navy","accent":"#00C2D1","accent_name":"Cyan","text":"#FFFFFF","theme":"dark","mood":"tech","layout":"grid","summary":"Dark tech design with cyan accents"}

Output ONLY valid JSON."""

# Full structured prompt for GPT-5.2 fallback
DESIGN_ANALYST_PROMPT_FULL = """Analyze these design reference images. Return a JSON object with this exact structure:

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
Output ONLY valid JSON, no markdown fences, no extra text."""

DESIGN_ANALYST_SYSTEM = "You are a UI/UX design analyst. Output ONLY valid JSON."


# ──────────────────────────────────────────────────────────────────────────────
# Health Check
# ──────────────────────────────────────────────────────────────────────────────

def check_vlm_health() -> dict:
    """Check if local VLM server is running.

    Returns:
        {"available": True/False, "provider": "ollama"|"llama-server"|None, "model": str}
    """
    # Try Ollama first
    try:
        resp = requests.get("http://localhost:11434/api/tags", timeout=3)
        if resp.status_code == 200:
            models = resp.json().get("models", [])
            model_names = [m.get("name", "") for m in models]
            has_qwen = any("qwen3-vl" in n for n in model_names)
            return {
                "available": True,
                "provider": "ollama",
                "model": VLM_MODEL,
                "model_loaded": has_qwen,
                "models": model_names,
            }
    except (requests.ConnectionError, requests.Timeout):
        pass

    # Try llama-server
    try:
        base = VLM_BASE_URL.replace("/v1", "")
        resp = requests.get(f"{base}/health", timeout=3)
        if resp.status_code == 200:
            return {
                "available": True,
                "provider": "llama-server",
                "model": VLM_MODEL,
                "model_loaded": True,
            }
    except (requests.ConnectionError, requests.Timeout):
        pass

    return {"available": False, "provider": None, "model": None}


# ──────────────────────────────────────────────────────────────────────────────
# Core: Design Analyst (Role 1)
# ──────────────────────────────────────────────────────────────────────────────

def _normalize_vlm_output(parsed: dict) -> dict:
    """Normalize simplified VLM output to full DesignMatrix schema.

    The 2B VLM returns a flat JSON like:
      {"dominant":"#1a1a2e","accent":"#00C2D1","theme":"dark",...}

    This function converts it to the full structured schema expected by
    format_design_matrix() and build_dynamic_design_spec().
    """
    # If already in full schema format, return as-is
    if "colors" in parsed and isinstance(parsed["colors"], dict):
        return parsed

    # Build full schema from flat format
    dominant_hex = parsed.get("dominant", "#1a1a2e")
    dominant_name = parsed.get("dominant_name", "Primary")
    accent_hex = parsed.get("accent", "#00C2D1")
    accent_name = parsed.get("accent_name", "Accent")
    text_hex = parsed.get("text", "#FFFFFF")
    theme = parsed.get("theme", "dark")
    mood = parsed.get("mood", "professional")
    layout_style = parsed.get("layout", "grid")
    summary = parsed.get("summary", "")

    # Derive secondary color (slightly lighter/darker than dominant)
    secondary_hex = parsed.get("secondary", dominant_hex)

    return {
        "colors": {
            "dominant": {"hex": dominant_hex, "name": dominant_name, "usage": "Main background", "css_var": "--color-bg-primary"},
            "secondary": {"hex": secondary_hex, "name": "Secondary", "usage": "Cards/sections", "css_var": "--color-bg-secondary"},
            "accent": {"hex": accent_hex, "name": accent_name, "usage": "CTAs, highlights", "css_var": "--color-accent"},
            "text_primary": {"hex": text_hex, "name": "Text", "usage": "Headings, body", "css_var": "--color-text"},
            "text_secondary": {"hex": text_hex, "name": "Muted text", "usage": "Captions", "css_var": "--color-text-muted"},
            "additional": [],
        },
        "typography": {
            "heading_style": "Bold sans-serif, ~28pt",
            "body_style": "Regular, ~10pt, 1.6 line-height",
            "hierarchy_levels": 3,
            "font_family_suggestion": "system-ui, -apple-system, sans-serif",
        },
        "layout": {
            "style": layout_style,
            "columns": 2,
            "negative_space": "25%",
            "content_density": "medium",
        },
        "theme": theme,
        "mood": mood,
        "decorative": ["gradient backgrounds", "subtle patterns"],
        "summary": summary,
    }

def _get_mime_type(filename: str) -> str:
    ext = os.path.splitext(filename)[1].lower()
    return {
        ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
        ".png": "image/png", ".webp": "image/webp", ".gif": "image/gif",
    }.get(ext, "image/jpeg")


def _parse_json_response(raw: str) -> dict:
    """Parse JSON from VLM response, stripping markdown fences and thinking tags."""
    text = raw.strip()

    # Strip <think>...</think> tags (Qwen3 thinking mode)
    import re
    text = re.sub(r"<think>.*?</think>", "", text, flags=re.DOTALL).strip()

    # Strip markdown fences
    if text.startswith("```"):
        first_nl = text.find("\n")
        if first_nl != -1:
            text = text[first_nl + 1:]
        if text.endswith("```"):
            text = text[:-3].rstrip()

    # Find JSON object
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

    raise json.JSONDecodeError("No JSON object found", text, 0)


def call_vlm_design_analyst(
    images: list[tuple[str, bytes]],
    api_key: Optional[str] = None,
) -> dict:
    """Role 1: Design Analyst — analyze reference images via local Qwen3-VL.

    1. Check if local VLM is available
    2. If yes: call local Qwen3-VL via OpenAI-compatible API
    3. If no: fallback to GPT-5.2 Vision (existing analyze_design_structured)

    Args:
        images: List of (filename, bytes) tuples
        api_key: OpenAI API key for fallback

    Returns:
        Structured DesignMatrix dict
    """
    health = check_vlm_health()

    if health["available"]:
        logger.info(f"VLM available via {health['provider']} — using local Qwen3-VL")
        try:
            return _call_local_vlm(images, health)
        except Exception as e:
            logger.warning(f"Local VLM failed: {e} — falling back to GPT-5.2")

    # Fallback to GPT-5.2
    logger.info("Local VLM unavailable — falling back to GPT-5.2 Vision")
    from brochure import analyze_design_structured
    return analyze_design_structured(images, api_key=api_key)


def _call_local_vlm(
    images: list[tuple[str, bytes]],
    health: dict,
) -> dict:
    """Call local VLM via native Ollama API or OpenAI-compatible API."""

    if health["provider"] == "ollama":
        return _call_ollama_native(images)

    # llama-server: use OpenAI-compatible API
    return _call_openai_compatible(images)


def _call_ollama_native(images: list[tuple[str, bytes]]) -> dict:
    """Call Ollama via native /api/chat endpoint (better vision support).

    Uses simplified prompt for small VLMs, then normalizes output to full schema.
    """
    b64_images = [base64.b64encode(img_data).decode("utf-8") for _, img_data in images]

    # Use simplified prompt — 2B models can't handle the full schema prompt
    prompt = f"{DESIGN_ANALYST_SYSTEM}\n\n{DESIGN_ANALYST_PROMPT_VLM}"

    resp = requests.post(
        "http://localhost:11434/api/chat",
        json={
            "model": VLM_MODEL,
            "messages": [{
                "role": "user",
                "content": prompt,
                "images": b64_images,
            }],
            "stream": False,
            "options": {
                "temperature": 0.7,
                "top_p": 0.95,
                "num_predict": 2000,
            },
        },
        timeout=VLM_TIMEOUT,
    )
    resp.raise_for_status()

    raw = resp.json().get("message", {}).get("content", "").strip()
    logger.info(f"Ollama VLM response ({len(raw)} chars)")

    try:
        parsed = _parse_json_response(raw)
        return _normalize_vlm_output(parsed)
    except (json.JSONDecodeError, ValueError):
        logger.warning(f"VLM returned non-JSON: {raw[:200]}")
        return {"raw_text": raw, "summary": raw[:200]}


def _call_openai_compatible(images: list[tuple[str, bytes]]) -> dict:
    """Call VLM via OpenAI-compatible API (for llama-server)."""
    from openai import OpenAI

    client = OpenAI(base_url=VLM_BASE_URL, api_key="none")

    content = []
    for filename, img_data in images:
        mime = _get_mime_type(filename)
        b64 = base64.b64encode(img_data).decode("utf-8")
        content.append({
            "type": "image_url",
            "image_url": {"url": f"data:{mime};base64,{b64}"},
        })

    content.append({"type": "text", "text": DESIGN_ANALYST_PROMPT_FULL})

    resp = client.chat.completions.create(
        model=VLM_MODEL,
        messages=[
            {"role": "system", "content": DESIGN_ANALYST_SYSTEM},
            {"role": "user", "content": content},
        ],
        temperature=0.7,
        top_p=0.95,
        max_tokens=2000,
    )

    raw = resp.choices[0].message.content.strip()

    try:
        return _parse_json_response(raw)
    except (json.JSONDecodeError, ValueError):
        logger.warning(f"VLM returned non-JSON: {raw[:200]}")
        return {"raw_text": raw, "summary": raw[:200]}
