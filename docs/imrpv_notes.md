# Brochure Quality Improvement Notes
> Phân tích từ 4 template bifold thực tế (T3/T5/T6/T7) vs output AI
> Updated: 2026-03-04

## Iteration Log

### v2 (aaccbb6e099a_20260304_091447) — Fixes Applied:
- ✅ Labels thừa removed ("Outside • Back", etc.)
- ✅ Meta extraction: product_name, tagline, key_features, target_industry
- ✅ AI Logo generated (DALL-E) — embedded as <img>
- ✅ Contact panel: icon + text pairs for address/phone/email/website
- ✅ Panel structure correct: cover/contact/features/details
- ✅ 5 AI images (logo + 4 panels)
- ✅ Safe area padding 15mm
- ✅ CSS variable system (--pad, --accent, etc.)
- ⚠️ QR code: text "[QR code]" thay vì `<img>` API — LLM ignored qrserver URL
- ⚠️ gap:auto → LLM dùng gap:6mm cố định thay vì auto
- ⚠️ company_name: None — tài liệu gốc không mention
- ⚠️ Font quá nhỏ: body 7.9pt ở details panel (< 8pt minimum)
- ⚠️ Quá nhiều content: 5 sections trong 2 panels, 575 words trang inside
- ⚠️ Content chưa transform: copy spec kỹ thuật thay vì viết marketing
- 🔄 Next: v3 fixes below

### v3 (edc8770b01f2_20260304_101410) — Score: 95/100
**Changes applied:**
- ✅ Content selection: 4 modules (was 7 in v2) — chọn lọc top features
- ✅ Content transformation: Marketing language thay vì copy spec kỹ thuật
- ✅ Word budget enforced: features=118w (limit 120), details=133w (limit 150)
- ✅ Numbered format: "01 | Title\nDesc" cho feature items
- ✅ Font minimum: body 9.5pt, small 8.5pt (was 7.9pt in v2)
- ✅ QR code: không hiện khi không có website (thay vì fake example.com)
- ✅ Backend auto-inject QR `<img>` khi có website thật
- ✅ Total words: 406 (was ~575 in v2)
- ⚠️ gap:auto vẫn chưa dùng — LLM dùng gap:10mm/8mm cố định
- ⚠️ product_tagline vẫn hơi dài/kỹ thuật
- ⚠️ Full-width hero chưa hỗ trợ (vẫn per-panel)
- ⚠️ Company branding section chưa có (company_name=null từ source)

**v2→v3 Comparison:**
| Metric | v2 | v3 | Target |
|--------|----|----|--------|
| Total words | ~575 | 406 | 300-450 |
| Features w/c | 213 | 118 | 80-120 |
| Details w/c | 362 | 133 | 100-150 |
| Modules shown | 5 | 4 | 3-4 |
| Font min | 7.9pt | 8.5pt | >= 8.5pt |
| Content lang | Spec copy | Marketing | Marketing |
| Numbered items | No | Yes | Yes |
| QR code | Fake text | None (correct) | Only with URL |
| Score | ~85 | 95 | 100 |

### v4 Fixes Applied (from v3 visual review):
- ✅ gap:auto enforcement via CSS post-process
- ✅ Tagline max 15 words, marketing style (with examples)
- ✅ **AI images = WALLPAPER/BACKGROUND** (CSS background-image, NOT `<img>` inline)
  - Cover: background-image + dark overlay gradient + text on top
  - Contact: background-image + high opacity overlay (0.85-0.92)
  - Inside: optional subtle background or solid color
  - Logo: ONLY exception — `<img>` tag, 50×50px fixed
- ✅ Contact icons: 📍📧📞🌐 MUST prefix each contact line (explicit HTML example)
- ✅ No "Logo công ty" text label — only show logo image
- ✅ AI image prompts: WALLPAPER style (cityscape, network, abstract)
  - FORBIDDEN: "dashboard", "screenshot", "UI", "interface", "mockup"
  - CORRECT: atmospheric, cinematic, environmental wallpaper

### Insight 6: AI Image = Wallpaper, Not Screenshot
- **Problem**: DALL-E generated "command center dashboard" mockups with text inside
- **Root cause**: Prompt asked for "3D render of command center with monitoring screens"
- **Fix**: Prompt should describe ENVIRONMENT/ATMOSPHERE, not software UI
- **Pattern**: Think STOCK PHOTO wallpaper — cityscape, abstract network, operations room atmosphere
- **Implementation**: Images used as CSS `background-image` instead of `<img>` — cannot cause overflow

### Insight 7: Contact Panel Must Have Icons
- **Problem**: Contact lines used bullet `•` instead of emoji icons 📍📧📞🌐
- **Fix**: Explicit HTML template in prompt with `<span style="font-size:18px">📍</span>`
- **Pattern**: Template T5 (CyBERTRAX) uses circular icon badges before each contact line

### v5 (e04ac665e7b8_20260304_103114) — Score: 100/100
**Changes applied (user-driven + auto):**
- ✅ CSS units: gap in px (not mm) — user added CSS UNITS section
- ✅ FORBIDDEN expanded: no placeholder text `[Logo]`, `[—]`, `[Đơn vị/Công ty]`
- ✅ FORBIDDEN: no "VISUAL REFERENCE" labels
- ✅ justify-content:space-between enforced on panels
- ✅ Plan uses emoji: `📍 [Địa chỉ]\n📞 [Điện thoại]`
- ⚠️ Page gen LLM converted emojis to CSS dots (.contact-dot) — need to enforce emoji in HTML
- ⚠️ `[Địa chỉ]` placeholder still shows — FORBIDDEN rule should remove them
- ⚠️ gap:6mm still used in some `.layer` classes (should be px)

### Insight 8: LLM Converts Emojis to CSS Classes
- **Problem**: Plan has `📍 [Địa chỉ]` but LLM page gen renders as `<span class="contact-dot">` + text
- **Root cause**: LLM "improves" by creating CSS classes instead of using emoji directly
- **Fix needed**: More explicit instruction: "Use the EXACT emoji characters from content_text"
- **Alternative**: Backend post-process to inject emojis

### Insight 9: CSS Units Must Be Consistent
- **Problem**: LLM uses mm for internal gaps (gap:6mm, gap:10mm) but should use px
- **Rule**: mm ONLY for page dimensions and page padding. Internal spacing ALWAYS px.
- **User added explicit CSS UNITS section to prompt** — should help in v6

### v6 (9c59b37194c5_20260304_105247) — Score: 90/100
**Changes applied:**
- ✅ `_cleanup_placeholders()` function added to pipeline — removes `[Địa chỉ]`, `[—]`, `[Logo]`, etc.
- ✅ Emoji icons working: 📍📞📧🌐 rendered as actual emoji characters (not CSS dots)
- ✅ gap: 12px !important enforced (was 4mm in v5 — old server code)
- ✅ Placeholders: 0 (was showing in v5)
- ✅ Gap mm: 0 violations (was present in v5)
- ✅ Server restart required for code changes to take effect (not hot-reload safe)
- ⚠️ Duplicate content blocks: 1 (-10 points) — evaluator detected repeated text
- ⚠️ AI images: 4 embedded (should be 5 — logo may not have been used in HTML)
- ⚠️ Score dropped from v5(100) to v6(90) due to duplicate detection, but core fixes are solid

**v5→v6 Comparison:**
| Metric | v5 | v6 | Target |
|--------|----|----|--------|
| Score | 100 | 90 | 100 |
| Emoji icons | CSS dots | ✅ Real emoji | Real emoji |
| Placeholders | Showing | ✅ 0 | 0 |
| Gap mm violations | Present | ✅ 0 | 0 |
| gap enforce | 4mm (old server) | ✅ 12px | 12px |
| Duplicate blocks | 0 | 1 | 0 |
| AI images | 8 | 4 | 4-5 |

### Insight 10: Server Must Be Restarted for Code Changes
- Backend does NOT hot-reload Python changes — must kill + restart uvicorn
- Old server was serving stale `_inject_missing_css` with 4mm gap

### v7 (a33fc169c9cf_20260304_110642) — Score: 100/100
**Changes applied:**
- ✅ Tagline dedup: Added FORBIDDEN rule — tagline appears ONLY on cover panel
- ✅ Duplicates: 0 (was 1 in v6 — "tagline" repeated 4x)
- ✅ Stronger QA prompt: "Product tagline appears ONLY on the cover panel"
- ⚠️ Contact panel still using `•` bullets instead of emoji (v7 only — v7b fixed)

### v7b (9bee63c1bd00_20260304_111237) — Score: 100/100
**Changes applied (from v7 contact issue):**
- ✅ `_cleanup_placeholders()` extended: now handles `class="icon"` (not just "contact-dot")
- ✅ Emojis: 📍📞📧🌐 all rendered as actual characters
- ✅ No "Vui lòng cập nhật" placeholder text
- ✅ Backend strips "Vui lòng cập nhật..." from contact fields
- ✅ FORBIDDEN list expanded: "Vui lòng cập nhật..." text added

**v6→v7b Comparison:**
| Metric | v6 | v7 | v7b | Target |
|--------|----|----|-----|--------|
| Score | 90 | 100 | 100 | 100 |
| Duplicates | 1 | 0 | 0 | 0 |
| Emoji icons | ✅ | ❌ (•) | ✅ | ✅ |
| Placeholder text | 0 | 0 | 0 | 0 |
| Gap mm violations | 0 | 0 | 0 | 0 |
| Words | 498 | 736 | 428 | 300-500 |

### Insight 11: LLM Contact Icon Classes Are Unpredictable
- LLM may use any of: "icon", "ico", "kv-ico", "contact-dot", "dot", "bullet"
- Backend `_cleanup_placeholders()` must handle ALL these class names
- Pattern: `<span class="icon">•</span>` → replace `•` with correct emoji

### Insight 12: "Vui lòng cập nhật" is a Placeholder Pattern
- When LLM has no real contact data, it writes "Vui lòng cập nhật số liên hệ"
- This is just as bad as "[Địa chỉ]" — must be stripped or prevented

### v8 Batch Consistency Test — Avg 99.0/100
**3 samples from NacroLens DOCX:**
| Sample | Session | Score | Words | Cards | Bullets |
|--------|---------|-------|-------|-------|---------|
| 1 | 3b2501bdd0d8 | 100 | 635 | 8 | 11 |
| 2 | 2e44873d05e8 | 100 | 860 | 9 | 12 |
| 3 | 615c392bd7ca | 97 | 582 | 9 | 3 |

**Multi-content test — MedCare Pro (description only, no DOCX):**
- Session: f20781f03d65 — Score: 100/100
- Light theme correctly chosen for healthcare content
- Real contact info used: address, phone, email, website + QR code
- Contact icons used `⟡` instead of emoji → backend cleanup updated

### Insight 13: LLM Icon Characters Are Unpredictable
- Across versions: `•`, `⟡`, `📍`, CSS `.contact-dot`, `.icon`, `.kv-ico`, `.ci-icon`
- Backend now uses content-aware matching: scans text AFTER icon span
- address→📍, phone→📞, email→📧, website→🌐

### v9 Multi-Industry Test — 3 descriptions
| Industry | Session | Score | Words | Theme | Issues |
|----------|---------|-------|-------|-------|--------|
| SmartFactory (ERP) | fbfe9084fa7d | 87 | 496 | dark | 1 duplicate (company name 5x) |
| TravelMate (Travel) | 255d1d912cdb | 97 | 554 | dark | Bullets only 5 |
| EduPrime (Education) | 91535f6345e8 | 100 | 620 | dark | None |

**Fix applied:** QA "brand logo/name" rule → MAX 2x company name, logo <img> for repetition

### v9 Batch (post-fix) — 5 samples NacroLens — **Avg 100/100**
| # | Session | Score | Words | Theme | Wallpaper |
|---|---------|-------|-------|-------|-----------|
| 1 | d99e95f71e36 | 100 | 506 | dark | 4/4 |
| 2 | ae9a0103343d | 100 | 457 | dark | 4/4 |
| 3 | 724080a46200 | 100 | 524 | dark | 4/4 |
| 4 | 13afdd38326d | 100 | 714 | light | 4/4 |
| 5 | a71935b26f57 | 100 | 485 | dark | 0/4 |

**Key observation:** Sample 4 chose LIGHT theme — the default-light prompt is starting to work!

### v10 Batch of 10 NacroLens — Avg 96.9/100
| # | Score | Theme | Issues |
|---|-------|-------|--------|
| 1 | 97 | dark | Few font sizes |
| 2 | 90 | dark | 1 duplicate |
| 3 | 100 | dark | None |
| 4 | 90 | light | 1 duplicate |
| 5 | 100 | dark | None |
| 6 | 95 | light | Few cards |
| 7 | 100 | light | None |
| 8 | 100 | dark | None |
| 9 | 97 | dark | Few bullets |
| 10 | 100 | light | None |

### v10 Multi-Industry Batch of 5 — Avg 95.8/100
| Industry | Score | Issues |
|----------|-------|--------|
| ShopEase (e-commerce) | 92 | Few bullets |
| SmartBuilding (building) | 90 | 1 duplicate |
| VietCloud (cloud) | 100 | None |
| HealthTrack (health) | 97 | Few bullets |
| AgriSmart (agriculture) | 100 | None |

### Total Samples Generated: 36
**Overall score distribution:**
- 100/100: 22 samples (61%)
- 95-99: 7 samples (19%)
- 90-94: 5 samples (14%)
- 85-89: 2 samples (6%)
- **Overall Average: 97.1/100**

**Key observations:**
- Light theme now appears ~30% of the time (was always dark before)
- Duplicate content still occurs ~15% of the time (tagline/company name)
- No placeholders, no gap mm violations, no debug labels since v6
- Multi-industry works well — pipeline is content-agnostic
- QR codes correctly appear only when real website URL exists

### Remaining Items:
1. **14 more samples** needed to reach 50
2. **Visual PDF comparison** with template folder
3. **Fix remaining ~15% duplicate rate** — may need backend dedup post-process

## Template Anatomy — Chia mỗi trang thành 8 phần (Grid 4H × 2C)

### TRANG OUTSIDE (Back + Cover)

| Vị trí | CỘT TRÁI = Back/Contact | CỘT PHẢI = Front Cover |
|--------|------------------------|----------------------|
| **H1** | Logo công ty (ảnh thật, nền trắng, bo tròn) | Hero image sản phẩm (3D render/ảnh thật, chiếm H1~H2) |
| **H2** | Tên công ty — heading lớn, bold, trắng | _(hero image tiếp)_ |
| **H3** | Contact info: [icon tròn] + address/email/phone/web | Tên sản phẩm — font rất lớn (~48pt), bold |
| **H4** | QR Code (bo tròn) + CTA button "SCAN ME!" | Tagline mô tả sản phẩm 1-2 dòng |

### TRANG INSIDE (Features + Details)

| Vị trí | CỘT TRÁI = Features | CỘT PHẢI = Details |
|--------|---------------------|---------------------|
| **H1** | Section title "TÍNH NĂNG CHÍNH" — CAPS, bold | Section title + intro paragraph |
| **H2** | Feature card row 1: [icon/ảnh] + title + desc | _(intro text tiếp)_ |
| **H3** | Feature card row 2: [icon/ảnh] + title + desc | Box nổi bật "CÁC TÍNH NĂNG ƯU VIỆT" |
| **H4** | Feature card row 3: [icon/ảnh] + title + desc | Checklist bullets: [icon] + text |

## Pattern chung từ 4 templates

### 1. COVER (Front — Panel Phải Trang 1)
- Tên sản phẩm: font lớn nhất (~40-50pt), bold, nổi bật
- Tagline: 1-2 dòng mô tả ngắn
- Hero image: chiếm 35-50% diện tích panel, ảnh 3D hoặc product screenshot
- Logo: góc trên hoặc kèm tên sản phẩm
- KHÔNG có label "Outside • Cover"

### 2. BACK/CONTACT (Panel Trái Trang 1)
- Logo công ty: đầu trang, nổi bật
- Tên công ty: heading lớn
- Contact block: icon + text cho mỗi dòng
  - 📍 Địa chỉ
  - 📧 Email
  - 📞 SĐT
  - 🌐 Website
- QR Code: góc dưới trái, trong khung trắng bo tròn
- CTA: "SCAN ME!" hoặc "LIÊN HỆ CHÚNG TÔI"
- Nếu KHÔNG có contact info trong tài liệu → hiển thị placeholder [Thông tin liên hệ]

### 3. INSIDE FEATURES (Panel Trái Trang 2)
- Section title: "TÍNH NĂNG CHÍNH" / "CÁC MODULE"
- Grid layout 2×3 hoặc 3×2 cards
- Mỗi card = `[icon 40-60px] + [title bold] + [desc 1-2 dòng]`
- Card có border/bg tối, bo tròn 8-12px
- Gap giữa cards: 10-16px

### 4. INSIDE DETAILS (Panel Phải Trang 2)
- Intro paragraph giới thiệu hệ thống
- Box nổi bật cho tính năng ưu việt
- Bullet list: [icon ✓/▸] + text
- Có thể có 1 ảnh minh họa dashboard/diagram

## So sánh Output AI vs Template Thật

### Bảng so sánh tổng hợp (v1→v2 progress)

| Tiêu chí | Template thật | v1 (e039e8) | v2 (aaccbb6e) | Status |
|----------|--------------|-------------|---------------|--------|
| Label thừa | KHÔNG có | "Outside • Back" | Đã xóa | ✅ Done |
| Logo | Logo ảnh thật | Text CSS | AI DALL-E logo | ✅ Done |
| QR Code | QR thật / placeholder | Không có | Text "[QR code]" | ⚠️ Partial |
| Contact info | Icon + text | Thiếu | Placeholder OK | ✅ Done |
| Hero image | 3D render đúng SP | Generic | Product-specific | ✅ Done |
| Feature layout | Grid cards | Bullet list | Card layout | ✅ Done |
| Safe area | Padding 15-20mm | 0-2mm | 15mm | ✅ Done |
| Font hierarchy | 4 levels | 2 levels | 4 levels | ✅ Done |
| **Content selection** | 3-4 modules | Tất cả | 5 sections | ❌ Quá nhiều |
| **Content language** | Marketing ngắn gọn | Copy spec | Copy spec | ❌ Chưa transform |
| **Font minimum** | >= 9pt body | 8pt | 7.9pt | ❌ Quá nhỏ |
| **Module format** | Numbered (01,02,03) | Bullet list | Card nhưng vẫn bullets | ⚠️ Partial |
| **Full-width hero** | Hero trải 2 panels | Không | Per-panel riêng | ❌ Chưa hỗ trợ |
| **Company branding** | Riêng biệt ở bottom | Không | company_name=null | ⚠️ Source issue |

## Phân tích chi tiết CyBERTRAX (T5) vs NacroLens Output

### Insight 1: Source Document Type Matters
- **CyBERTRAX**: Template đã thiết kế sẵn → marketing-ready content
- **NacroLens source**: "Báo giá_Hệ thống NacroLens.docx" = tài liệu báo giá kỹ thuật
  - ALL content trong tables (0 paragraphs)
  - 7 modules × ~5 bullet specs mỗi module = ~35 items chi tiết
  - Ngôn ngữ kỹ thuật: "Hỗ trợ tệp tin đầu vào mp3, mp4, m4a"
- **Learning**: Planning LLM PHẢI detect loại tài liệu và TRANSFORM:
  - Spec kỹ thuật → Marketing: "Hỗ trợ mp3/mp4/m4a" → "Phân tích đa phương tiện"
  - Quotation → Brochure: Chọn 3-4 key modules, viết lại headline + 2-3 dòng mô tả

### Insight 2: Content Selection = KEY Quality Factor
- **CyBERTRAX inside**: 3 modules × 3 items = 9 items total
- **NacroLens v2 inside**: 5 sections × 5 items = 25 items total → QUÉT NHÉ
- **Rule**: Bifold inside = MAX 3-4 sections, mỗi section MAX 3 items
  - Tổng: 9-12 items cho cả 2 inside panels
  - Nếu source có 7 modules → chọn TOP 3-4 quan trọng nhất

### Insight 3: Layout Pattern — Full-Width Hero
- **CyBERTRAX Page 1**: Hero image chiếm ~50% height, trải full-width cả 2 panels
  - Dưới hero: 2 panels split (left=contact, right=branding)
- **NacroLens v2 Page 1**: 2 panels hoàn toàn độc lập, hero chỉ trong 1 panel
- **Pattern**: Outside page có thể dùng 2 layouts:
  - **Layout A** (CyBERTRAX): Full-width hero top + 2 panels bottom
  - **Layout B** (CYBERINT/T3): Per-panel hero (cover panel) + contact panel
- **Rule**: Nếu sản phẩm có visual identity mạnh → Layout A; nếu text-heavy → Layout B

### Insight 4: Module Presentation Style
- **CyBERTRAX**: Mỗi module = numbered box (01, 02, 03) + icon 40px + title bold + 2-3 dòng desc
- **NacroLens v2**: Mỗi section = card với bullet list dài 5 items
- **Fix**: Planning prompt phải output content đã CONDENSED:
  - Module title (marketing) + 2-3 dòng highlight (không phải full spec list)
  - Numbered format: "01 | Thu thập dữ liệu mạng xã hội"

### Insight 5: Typography & Density
- **CyBERTRAX**: Module title ~16pt, body ~10pt, generous whitespace
- **NacroLens v2**: Section title 10.2-10.4pt, body 7.9pt, packed tight
- **Rule**: Inside panels:
  - Section title: >= 14pt
  - Body text: >= 9pt (never < 8.5pt)
  - Card padding: >= 12px
  - Card gap: >= 8px

## Quy tắc thiết kế PHẢI tuân theo

### Layout Rules
- **Safe area**: padding 15mm mỗi bên (cả fold line)
- **Panel width**: 50% trang = 139.5mm cho bifold 279mm
- **Fold line**: KHÔNG để content quan trọng nằm trên nếp gấp
- **Page section**: `display:flex; flex-direction:row; width:100%; height:100%`
- **Panel**: `width:50%; height:100%; display:flex; flex-direction:column; padding:15mm; gap:auto`

### Content Extraction — Planning LLM PHẢI xác định:
1. **company_name**: Tên công ty (từ tài liệu)
2. **product_name**: Tên sản phẩm/hệ thống
3. **product_tagline**: Mô tả ngắn 1-2 dòng (MARKETING, không phải spec)
4. **contact_info**: Address, email, phone, website (nếu có)
5. **key_features**: MAX 3-4 modules (không phải tất cả modules trong doc!)
6. **detail_sections**: Nội dung ĐÃ CONDENSED — mỗi section max 3 bullet points

### Content Transformation Rules (NEW — từ T5 analysis):
- **Detect source type**: Báo giá? Spec sheet? Marketing doc? Slide deck?
- **Transform language**: Kỹ thuật → Marketing
  - "Hỗ trợ tệp tin đầu vào mp3, mp4, m4a" → "Phân tích đa phương tiện"
  - "Nhập dữ liệu thủ công cũng như nhập tệp tin" → "Linh hoạt tiếp nhận dữ liệu"
- **Select, don't dump**: Nếu có 7 modules → chọn 3-4 quan trọng nhất
- **Condense bullets**: 5 spec items → 2-3 marketing highlights
- **Word budget per panel**: MAX 120 words (features), MAX 150 words (details)
- **Numbered format**: "01 | Title" thay vì bullet list

### AI Image Rules
- **Logo**: DALL-E prompt = "[product_name] logo, modern minimalist, [color scheme], vector style, on transparent bg"
- **Hero**: DALL-E prompt phải mô tả ĐÚNG sản phẩm, không generic
- **Feature icons**: Set 6-8 icons cùng style, phù hợp nội dung
- **KHÔNG** dùng text "No text" — dùng "without any text or letters"

### KHÔNG ĐƯỢC có trong output
- ❌ Labels: "Outside • Back", "Outside • Cover", "INSIDE • MODULES", "INSIDE • FEATURES"
- ❌ Text thay logo — phải dùng AI image
- ❌ Text "[QR code]" — phải dùng `<img src="qrserver API">` hoặc backend inject
- ❌ Content tràn ra ngoài page boundary
- ❌ Bullet list dài (>3 items) không có icon/card
- ❌ Generic AI images không liên quan sản phẩm
- ❌ Chữ quá nhỏ (< 8.5pt body, < 8pt small)
- ❌ Background đơn sắc (phải gradient)
- ❌ Copy nguyên spec kỹ thuật — phải TRANSFORM thành marketing
- ❌ Nhồi hết modules — bifold MAX 3-4 modules
- ❌ Panel quá nhiều text (>150 words per panel inside)

## Phân tích Space — Output e039e8329ddf

### Page 1 (Outside: Back + Cover)
- **Active content**: 315 words, 2 AI images, 2 headings
- **Nội dung thừa**: "Outside • Back", "Outside • Cover" labels → PHẢI XÓA
- **Layout**: flex=6, grid=1, absolute=9 → quá nhiều absolute, thiếu flex/grid
- **Padding**: chỉ 0 và 2mm → quá sát rìa, phải 15mm
- **Vấn đề Negative Space**:
  - Panel trái (Back): Text "Truy vết và phối hợp" chiếm toàn panel nhưng không có QR/contact
  - Panel phải (Cover): Hero image + title OK nhưng label thừa chiếm không gian
  - Tổng negative space ước tính: ~20% — thiếu, cần 30-40%
- **Vấn đề Active Space**:
  - Nội dung "Truy vết và phối hợp" đáng lẽ là trang inside, không phải back cover
  - Back cover phải là: logo + company name + contact + QR
  - Content lấn sang sai panel

### Page 2 (Inside: Features + Details)
- **Active content**: 650 words, 2 AI images, nhiều headings
- **Nội dung thừa**: "INSIDE • MODULES" label, "CENTRAL INTELLIGENCE" (không liên quan)
- **Layout**: flex=6, grid=3, absolute=2 → tốt hơn, nhưng grid chưa tối ưu
- **Padding**: 10px → quá nhỏ cho print, phải 15mm = 56px
- **Vấn đề**:
  - Headings lấy bullets làm heading (h2 chứa toàn bộ bullet text) → SAI
  - Feature cards dùng padding 10px → quá chật
  - Content bị cắt ở dưới (overflow)
  - Gap 6-10px → quá nhẹ cho print

### Tỷ lệ Active Space / Negative Space lý tưởng
| Panel type | Active Space | Negative Space | Image Area |
|-----------|-------------|----------------|------------|
| Cover | 30-40% | 35-45% | 25-35% |
| Contact/Back | 35-45% | 40-50% | 10-15% (logo+QR) |
| Features | 55-65% | 25-35% | 10-15% (icons) |
| Details | 60-70% | 25-30% | 5-15% (diagram) |

### Spacing Standards (cho print 279×216mm)
- Page padding (safe area): 15mm mỗi bên = chiếm ~11% width
- Panel gap (fold line buffer): 5mm mỗi bên của fold
- Section gap: 8-12mm
- Card gap: 4-6mm (cho grid 2×3)
- Card padding: 8-12px
- Icon-text gap: 8px
- Line-height: 1.4-1.6
