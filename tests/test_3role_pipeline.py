"""Test 3-role pipeline: generate 2 brochures with different content/style."""
import os
import sys
import json
import time

# Add backend to path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "backend"))

from brochure import generate_brochure_html, save_brochure, SESSIONS_DIR

OUTPUT_DIR = os.path.join(os.path.dirname(__file__), "3role_output")
os.makedirs(OUTPUT_DIR, exist_ok=True)

# ── Test 1: Dark tech brochure (reference = DEMO_01 cyberint dark) ──
TEST1_CONTENT = """=== BROCHURE CONTENT ===
NeoGuard — Hệ thống giám sát an ninh mạng thế hệ mới

Công ty: CyberShield Vietnam
Ngành: An ninh mạng / Cybersecurity

Tính năng chính:
1. Phát hiện xâm nhập realtime — AI phân tích 10,000 events/giây
2. Threat Intelligence — Cập nhật IOC toàn cầu mỗi 15 phút
3. SOAR Automation — Tự động phản ứng sự cố theo playbook
4. Dark Web Monitoring — Quét dark web phát hiện rò rỉ dữ liệu

Chi tiết:
- Dashboard realtime với heatmap tấn công
- API tích hợp SIEM/EDR/Firewall
- Compliance: ISO 27001, PCI-DSS, GDPR

Liên hệ:
- Email: contact@cybershield.vn
- Phone: 028 3823 9999
- Website: https://cybershield.vn
=== END BROCHURE CONTENT ===
"""

# ── Test 2: Light corporate brochure (reference = DEMO_04 magazine light) ──
TEST2_CONTENT = """=== BROCHURE CONTENT ===
EduSmart — Nền tảng học trực tuyến thông minh

Công ty: EduTech Solutions
Ngành: Giáo dục / EdTech

Tính năng chính:
1. AI Tutor — Trợ lý học tập cá nhân hóa theo trình độ
2. Live Class — Lớp học trực tuyến tương tác nhóm nhỏ
3. Smart Quiz — Bài kiểm tra thích ứng, tự điều chỉnh độ khó
4. Progress Tracking — Theo dõi tiến độ chi tiết cho phụ huynh

Chi tiết:
- 500+ khóa học từ lớp 1-12
- Đội ngũ 200+ giáo viên chuyên môn
- Chứng chỉ công nhận bởi Bộ GD&ĐT

Liên hệ:
- Email: hello@edusmart.vn
- Phone: 1900 8888
- Website: https://edusmart.vn
=== END BROCHURE CONTENT ===
"""

TESTS = [
    {
        "name": "test1_neoguard_dark",
        "content": TEST1_CONTENT,
        "ref_image": os.path.join("..", "templates", "templates", "Template 3", "CYBERINT BRO", "Cover.png"),
        "desc": "Dark cybersecurity brochure",
    },
    {
        "name": "test2_edusmart_light",
        "content": TEST2_CONTENT,
        "ref_image": os.path.join("..", "templates", "templates", "Template 6", "EDUCAM AI_GIA", "1.png"),
        "desc": "Light education brochure",
    },
]


def run_test(test: dict):
    """Run a single brochure generation test."""
    name = test["name"]
    ref_path = os.path.join(os.path.dirname(__file__), test["ref_image"])

    print(f"\n{'='*60}")
    print(f"  {name}: {test['desc']}")
    print(f"{'='*60}")

    # Load reference image
    ref_images = []
    if os.path.isfile(ref_path):
        with open(ref_path, "rb") as f:
            ref_images = [("reference.png", f.read())]
        print(f"  Reference: {ref_path} ({len(ref_images[0][1])} bytes)")
    else:
        print(f"  WARNING: Reference image not found: {ref_path}")

    session_id = f"test3role_{name}_{int(time.time())}"
    start = time.time()

    try:
        html = generate_brochure_html(
            description=test["content"],
            reference_images=ref_images if ref_images else None,
            paper_size="bifold",
            language="vi",
            provider="openai",
            max_retries=2,
            on_progress=lambda phase, detail: print(f"    [{phase}] {detail}"),
            session_id=session_id,
        )

        elapsed = time.time() - start
        out_path = os.path.join(OUTPUT_DIR, f"{name}.html")
        with open(out_path, "w", encoding="utf-8") as f:
            f.write(html)

        print(f"\n  DONE in {elapsed:.1f}s — {len(html)} chars")
        print(f"  Output: {out_path}")
        return True

    except Exception as e:
        elapsed = time.time() - start
        print(f"\n  FAILED in {elapsed:.1f}s: {e}")
        import traceback
        traceback.print_exc()
        return False


if __name__ == "__main__":
    print("3-Role Pipeline Test")
    print(f"Output dir: {OUTPUT_DIR}")

    # Check VLM health
    from vlm_client import check_vlm_health
    health = check_vlm_health()
    print(f"VLM: {'✓ ' + health['provider'] if health['available'] else '✗ unavailable (fallback GPT-5.2)'}")

    results = {}
    for test in TESTS:
        ok = run_test(test)
        results[test["name"]] = ok

    print(f"\n{'='*60}")
    print("Results:")
    for name, ok in results.items():
        print(f"  {'✓' if ok else '✗'} {name}")
