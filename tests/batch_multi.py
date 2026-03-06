#!/usr/bin/env python3
"""Run multi-industry brochure generation batch."""
import sys, json, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from auto_test import generate_brochure, evaluate_brochure, save_result, SESSIONS_DIR
from datetime import datetime
from collections import Counter

DESCRIPTIONS = [
    # 1. Fintech
    "SecurePay Pro - Giải pháp thanh toán điện tử bảo mật cho doanh nghiệp. Tích hợp cổng thanh toán đa kênh, xác thực sinh trắc học, mã hóa end-to-end. Hỗ trợ VNPAY, MoMo, ZaloPay, thẻ Visa/Mastercard. Dashboard quản lý giao dịch real-time. Công ty TNHH Fintech Việt Nam, 88 Nguyễn Huệ, Q1, TP.HCM. Email: info@securepay.vn, Hotline: 1900 8888, Website: www.securepay.vn",
    # 2. Logistics
    "LogiTrack 360 - Hệ thống quản lý vận tải thông minh. Theo dõi đội xe GPS real-time, tối ưu lộ trình AI, quản lý kho bãi, xuất báo cáo tự động. Tích hợp ERP/WMS. Giảm 30% chi phí vận chuyển. Công ty CP Logistics Thông Minh, 45 Lê Văn Việt, Q9, TP.HCM. Điện thoại: 028 7300 9999, Email: sales@logitrack.vn",
    # 3. EdTech
    "EduSmart LMS - Nền tảng học trực tuyến thế hệ mới cho trường đại học và doanh nghiệp. Hỗ trợ video streaming 4K, bài tập tương tác, AI chấm bài tự động, gamification. Tích hợp Zoom/Teams. Quản lý 50.000+ học viên đồng thời. Công ty EduTech Solutions, 123 Trần Đại Nghĩa, Q.Hai Bà Trưng, Hà Nội. Website: www.edusmart.edu.vn",
    # 4. Smart City
    "CityOS Platform - Nền tảng quản lý đô thị thông minh. Giám sát giao thông AI, quản lý chiếu sáng IoT, cảnh báo ngập lụt, thu gom rác thông minh. Dashboard tổng hợp dữ liệu thành phố real-time. UBND TP có thể triển khai trong 90 ngày. Công ty CP Smart City Việt Nam, Tòa nhà Landmark, 72 Lê Thánh Tôn, Q1, TP.HCM. Hotline: 1900 2468",
    # 5. Cybersecurity
    "ShieldNet SOC - Trung tâm giám sát an ninh mạng 24/7. Phát hiện xâm nhập real-time, phân tích mối đe dọa AI, ứng phó sự cố tự động, báo cáo tuân thủ ISO 27001. Bảo vệ hạ tầng IT doanh nghiệp. Đội ngũ 50+ chuyên gia CISSP/CEH. Công ty An Ninh Mạng Quốc Gia, 15 Nguyễn Du, Q.Hoàn Kiếm, Hà Nội. Email: soc@shieldnet.vn, Tel: 024 3825 9999",
    # 6. Healthcare Device
    "MediScan X200 - Thiết bị chẩn đoán hình ảnh di động cho phòng khám. Siêu âm 3D/4D, AI hỗ trợ đọc kết quả, kết nối PACS/HIS, pin 8 giờ. Màn hình cảm ứng 15 inch. Đạt chứng nhận FDA, CE. Công ty TNHH Thiết Bị Y Tế Việt, 200 Pasteur, Q3, TP.HCM. Hotline: 1800 6789, Website: www.mediscan.com.vn",
    # 7. Agriculture IoT
    "FarmSense Pro - Hệ thống nông nghiệp thông minh IoT. Giám sát đất/nước/thời tiết real-time, tưới tiêu tự động, cảnh báo sâu bệnh AI, drone khảo sát. Tiết kiệm 40% nước, tăng 25% năng suất. Phù hợp trang trại 5-500 ha. Công ty Nông Nghiệp Số, 78 Quốc lộ 1A, Long An. Điện thoại: 0272 123 4567, Email: info@farmsense.vn",
]

def main():
    batch_label = "v11_multi_industry"
    results = []
    sep = "=" * 70
    print(f"\n{sep}\n  MULTI-INDUSTRY BATCH: {batch_label} ({len(DESCRIPTIONS)} samples)\n{sep}")

    for i, desc in enumerate(DESCRIPTIONS):
        name = desc.split(" - ")[0].strip()
        print(f"\n  ─── Sample {i+1}/{len(DESCRIPTIONS)}: {name} ───")
        gen_result = generate_brochure(
            content_path=None,
            description=desc,
            paper_size="bifold",
            language="vi",
            provider="openai",
            timeout=600,
        )
        entry = {
            "batch": batch_label,
            "sample": i + 1,
            "industry": name,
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

    # Summary
    scores = [r.get("evaluation", {}).get("composite_score", 0) for r in results]
    valid = [s for s in scores if s > 0]
    avg = sum(valid) / len(valid) if valid else 0
    all_issues = []
    for r in results:
        all_issues.extend(r.get("evaluation", {}).get("issues", []))
    issue_counter = Counter(all_issues)

    print(f"\n{sep}\n  BATCH SUMMARY: {batch_label}\n{sep}")
    print(f"  Samples     : {len(DESCRIPTIONS)}")
    print(f"  Avg score   : {avg:.1f}/100")
    print(f"  Min score   : {min(valid) if valid else 0}")
    print(f"  Max score   : {max(valid) if valid else 0}")
    for r in results:
        name = r.get("industry", "?")
        score = r.get("evaluation", {}).get("composite_score", 0)
        theme = r.get("evaluation", {}).get("theme", "?")
        issues = r.get("evaluation", {}).get("issues", [])
        iss_str = ", ".join(issues) if issues else "None"
        print(f"    {name}: {score}/100 [{theme}] — {iss_str}")
    if issue_counter:
        print(f"  Common issues:")
        for iss, cnt in issue_counter.most_common(10):
            print(f"    [{cnt}x] {iss}")
    print(sep)

    summary = {
        "type": "batch_summary",
        "batch": batch_label,
        "count": len(DESCRIPTIONS),
        "avg_score": round(avg, 1),
        "min_score": min(valid) if valid else 0,
        "max_score": max(valid) if valid else 0,
        "common_issues": dict(issue_counter.most_common(10)),
    }
    save_result(summary)

if __name__ == "__main__":
    main()
