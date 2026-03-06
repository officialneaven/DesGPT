"""Generate AI images for NacroLens templates T1-T5 using DALL-E 3 and embed as base64."""
import base64
import sys
import os
import shutil
import urllib.request

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'backend'))

from openai import OpenAI

API_KEY = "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"
client = OpenAI(api_key=API_KEY)

# ── Shared reusable prompts ──────────────────────────────────────────────────
PROMPTS_SHARED = {
    "logo": "A minimalist security eye logo, clean geometric design, teal and navy blue colors on dark background, professional corporate logo for AI surveillance company, simple clean lines, no text",
    "cover_hero": "Modern security operations center with multiple monitor screens showing data dashboards and maps, dark room with blue ambient lighting, real photograph taken in a professional command center, Canon EOS R5 shot, no text no letters",
    "feat1": "Close-up of professional security analyst looking at multiple computer monitors showing social media feeds and data analytics dashboards in a dark room with blue screen glow, real photograph, no text",
    "feat2": "Law enforcement officer using a computer for digital forensics investigation, multiple screens showing database search results and network graphs, professional office setting, real photograph, no text",
    "feat3": "Video surveillance monitor wall showing multiple CCTV camera feeds in a professional security control room, real photograph, blue tinted lighting, no text",
    "feat4": "Professional audio analysis equipment with headphones and computer screen showing audio waveforms and spectrograms, forensic audio laboratory setting, real photograph, no text",
    "detail_img": "Bird's eye view of a modern cybersecurity operations center with team of analysts working at computer stations, large wall-mounted displays showing maps and data, professional office with blue ambient lighting, real photograph, no text",
}

# ── Template definitions ─────────────────────────────────────────────────────
# Each template maps placeholder name -> (cache_key, prompt_or_reuse, size)
# If prompt_or_reuse starts with "reuse:", it copies from an existing cache key

TEMPLATES = {
    "test_t1_nacrolens.html": {
        "__AI_IMAGE_logo__": ("logo", None, "1024x1024"),
        "__AI_IMAGE_page1_right__": ("cover_hero", None, "1792x1024"),
        "__AI_IMAGE_content_2_left_feat1__": ("feat1", None, "1024x1024"),
        "__AI_IMAGE_content_2_left_feat2__": ("feat2", None, "1024x1024"),
        "__AI_IMAGE_content_2_left_feat3__": ("feat3", None, "1024x1024"),
        "__AI_IMAGE_content_2_left_feat4__": ("feat4", None, "1024x1024"),
        "__AI_IMAGE_content_2_right_det1__": ("detail_img", None, "1792x1024"),
    },
    "test_t2_nacrolens.html": {
        "__T2_BG_PAGE1__": ("bg_dark_tech1", "Aerial view of a large city at night with glowing blue lights, network connections visualized across buildings, dark moody atmosphere, shot from helicopter, real photograph, no text", "1792x1024"),
        "__T2_LOGO__": ("logo", None, "1024x1024"),
        "__T2_COVER_HERO__": ("cover_hero", None, "1792x1024"),
        "__T2_BG_PAGE2__": ("bg_dark_tech2", "Dark server room with rows of computer servers, blue LED lights glowing, long corridor perspective, data center infrastructure, real photograph, no text", "1792x1024"),
        "__T2_FEAT1__": ("feat1", None, "1024x1024"),
        "__T2_FEAT2__": ("feat2", None, "1024x1024"),
        "__T2_FEAT3__": ("feat3", None, "1024x1024"),
        "__T2_FEAT4__": ("feat4", None, "1024x1024"),
        "__T2_DETAIL_IMG__": ("detail_img", None, "1792x1024"),
        "__T2_HTI_LOGO__": ("hti_logo", "Professional corporate logo for HTI Group technology company, clean modern design, white text on transparent dark background, minimal geometric mark, no extra decoration", "1024x1024"),
        "__T2_ADV1__": ("adv_offline", "Minimalist icon: wifi signal with a slash through it, flat design, blue and orange on dark navy background, simple geometric shapes, no text no letters", "1024x1024"),
        "__T2_ADV2__": ("adv_security", "Minimalist icon: shield with a checkmark inside, flat design, blue and orange on dark navy background, simple geometric shapes, no text no letters", "1024x1024"),
        "__T2_ADV3__": ("adv_realtime", "Minimalist icon: pulse line chart going upward with a dot at peak, flat design, blue and orange on dark navy background, simple geometric shapes, no text no letters", "1024x1024"),
        "__T2_ADV4__": ("adv_tracking", "Minimalist icon: crosshair target reticle, flat design, blue and orange on dark navy background, simple geometric shapes, no text no letters", "1024x1024"),
        "__T2_ADV5__": ("adv_report", "Minimalist icon: document page with horizontal lines, flat design, blue and orange on dark navy background, simple geometric shapes, no text no letters", "1024x1024"),
    },
    "test_t3_nacrolens.html": {
        "__T3_LOGO__": ("logo", None, "1024x1024"),
        "__T3_COVER_HERO__": ("cover_hero_light", "Modern bright office with large screens showing security analytics dashboards, clean white interior, natural daylight from windows, professional workplace, real photograph, no text", "1792x1024"),
        "__T3_ICON1__": ("icon_command", "Close-up of a computer dashboard screen showing a map with data points, soft blue glow, minimalist clean look, real photograph, no text", "1024x1024"),
        "__T3_ICON2__": ("icon_search", "Magnifying glass over a computer screen showing search results and database entries, shallow depth of field, real photograph, no text", "1024x1024"),
        "__T3_ICON3__": ("icon_video", "Small security camera mounted on a wall with blurred office background, shallow depth of field, minimalist real photograph, no text", "1024x1024"),
        "__T3_ICON4__": ("icon_voice", "Professional microphone with audio waveform visualization on screen behind it, soft studio lighting, real photograph, no text", "1024x1024"),
        "__T3_ICON5__": ("icon_ip", "Close-up of computer screen showing IP address tracking on a world map, blue tinted, real photograph, no text", "1024x1024"),
        "__T3_ICON6__": ("icon_ops", "Tactical radio communication equipment on a desk with laptop showing coordination software, real photograph, no text", "1024x1024"),
        "__T3_ICON7__": ("icon_manage", "Organized file folders and laptop showing a case management system, clean desk setup, real photograph, no text", "1024x1024"),
        "__T3_ICON8__": ("icon_report", "Printed report pages next to a laptop screen showing charts and graphs, office desk, real photograph, no text", "1024x1024"),
        "__T3_DETAIL_IMG__": ("detail_img_light", "Bright modern office meeting room with analysts reviewing security data on a large TV screen, natural light, professional setting, real photograph, no text", "1792x1024"),
    },
    "test_t4_nacrolens.html": {
        "__T4_LOGO__": ("logo", None, "1024x1024"),
        "__T4_COVER_HERO__": ("cover_hero_light", None, "1792x1024"),
        "__T4_FEAT1__": ("feat1", None, "1024x1024"),
        "__T4_FEAT2__": ("feat2", None, "1024x1024"),
        "__T4_FEAT3__": ("feat3", None, "1024x1024"),
        "__T4_FEAT4__": ("feat4", None, "1024x1024"),
        "__T4_DETAIL_IMG__": ("detail_img_light", None, "1792x1024"),
    },
    "test_t5_nacrolens.html": {
        "__T5_BG_PAGE1__": ("bg_dark_green1", "Abstract dark green and black gradient background with subtle geometric patterns, deep forest atmosphere, cinematic lighting, real photograph of a dark forest canopy at night, no text", "1792x1024"),
        "__T5_LOGO__": ("logo", None, "1024x1024"),
        "__T5_COVER_HERO__": ("cover_hero", None, "1792x1024"),
        "__T5_BG_PAGE2__": ("bg_dark_green2", "Dark moody photograph of circuit board close-up with green LED traces, shallow depth of field, macro photography, technology background, real photograph, no text", "1792x1024"),
        "__T5_FEAT1__": ("feat1", None, "1024x1024"),
        "__T5_FEAT2__": ("feat2", None, "1024x1024"),
        "__T5_FEAT3__": ("feat3", None, "1024x1024"),
        "__T5_FEAT4__": ("feat4", None, "1024x1024"),
        "__T5_DETAIL_IMG__": ("detail_img", None, "1792x1024"),
    },
}


def generate_image(prompt: str, size: str = "1024x1024") -> bytes | None:
    try:
        response = client.images.generate(
            model="dall-e-3",
            prompt=prompt + " ZERO text, ZERO letters, ZERO numbers anywhere in the image.",
            n=1,
            size=size,
            quality="standard",
        )
        image_url = response.data[0].url
        with urllib.request.urlopen(image_url) as resp:
            return resp.read()
    except Exception as e:
        print(f"  ERROR: {e}")
        return None


def get_or_generate(cache_key: str, prompt: str | None, size: str, cache_dir: str) -> bytes | None:
    """Get image from cache or generate it."""
    cache_file = os.path.join(cache_dir, cache_key + ".png")

    if os.path.exists(cache_file):
        print(f"  [CACHED] {cache_key}")
        with open(cache_file, "rb") as f:
            return f.read()

    if prompt is None:
        # Use shared prompt
        prompt = PROMPTS_SHARED.get(cache_key)
        if prompt is None:
            print(f"  [SKIP] No prompt for {cache_key}")
            return None

    print(f"  [GENERATING] {cache_key} ...")
    img_data = generate_image(prompt, size)
    if img_data is None:
        print(f"  [FAILED] {cache_key}")
        return None

    with open(cache_file, "wb") as f:
        f.write(img_data)
    print(f"  [OK] {cache_key} ({len(img_data)} bytes)")
    return img_data


def process_template(template_name: str, placeholders: dict, cache_dir: str):
    """Process a single template: generate images and embed as base64."""
    tests_dir = os.path.dirname(__file__)
    template_path = os.path.join(tests_dir, template_name)

    if not os.path.exists(template_path):
        print(f"\n[SKIP] {template_name} not found")
        return

    with open(template_path, "r", encoding="utf-8") as f:
        html = f.read()

    print(f"\n{'='*60}")
    print(f"Processing: {template_name}")
    print(f"{'='*60}")

    for placeholder, (cache_key, prompt, size) in placeholders.items():
        img_data = get_or_generate(cache_key, prompt, size, cache_dir)
        if img_data is None:
            continue

        b64 = base64.b64encode(img_data).decode("ascii")
        data_uri = f"data:image/png;base64,{b64}"
        html = html.replace(placeholder, data_uri)

    # Write output
    output_name = template_name.replace(".html", "_images.html")
    output_path = os.path.join(tests_dir, output_name)
    with open(output_path, "w", encoding="utf-8") as f:
        f.write(html)
    print(f"  Output: {output_path}")


def main():
    cache_dir = os.path.join(os.path.dirname(__file__), "image_cache")
    os.makedirs(cache_dir, exist_ok=True)

    # Migrate T1 cache files to new naming (if they exist with old names)
    old_to_new = {
        "AI_IMAGE_logo": "logo",
        "AI_IMAGE_page1_right": "cover_hero",
        "AI_IMAGE_content_2_left_feat1": "feat1",
        "AI_IMAGE_content_2_left_feat2": "feat2",
        "AI_IMAGE_content_2_left_feat3": "feat3",
        "AI_IMAGE_content_2_left_feat4": "feat4",
        "AI_IMAGE_content_2_right_det1": "detail_img",
    }
    for old_name, new_name in old_to_new.items():
        old_file = os.path.join(cache_dir, old_name + ".png")
        new_file = os.path.join(cache_dir, new_name + ".png")
        if os.path.exists(old_file) and not os.path.exists(new_file):
            shutil.copy2(old_file, new_file)
            print(f"[MIGRATE] {old_name} -> {new_name}")

    # Process only templates specified on command line, or all if none specified
    targets = sys.argv[1:] if len(sys.argv) > 1 else list(TEMPLATES.keys())

    for template_name in targets:
        if template_name in TEMPLATES:
            process_template(template_name, TEMPLATES[template_name], cache_dir)
        else:
            print(f"[SKIP] Unknown template: {template_name}")

    print(f"\nAll done!")


if __name__ == "__main__":
    main()
