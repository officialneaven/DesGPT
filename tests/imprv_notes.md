# 200 Cơ Chế Thiết Kế — Brochure Bifold
> Học tăng cường từ Neo Insights reference + 15 iterations pipeline + Behance/Canva research

---

## A. LAYOUT & SPATIAL (1–30)

1. **Flex column fill** — `flex-direction:column` + mỗi child `flex:1` → chia đều chiều cao, 0% dead space
2. **50/50 panel split** — Bifold page luôn chia 50% trái / 50% phải, dùng `width:50%` cố định
3. **Center divider** — Đường kẻ 1px dọc ở `left:50%` với gradient fade 2 đầu → tách panel rõ ràng
4. **Safe area padding** — Panel padding 10-14mm từ mép page → content không bao giờ chạm cắt xén
5. **Nested flex** — Panel (flex-column) → Section (flex-column) → Card (flex-row) → 3 cấp flex lồng nhau
6. **Gap consistency** — Dùng 1 giá trị gap xuyên suốt (3mm card-to-card, 4mm component-to-component)
7. **Min-height:0 trick** — Flex children cần `min-height:0` để overflow:hidden hoạt động đúng
8. **Flex-shrink:0 cho headers** — Section title, brand bar phải `flex-shrink:0` để không bị co
9. **Flex:1 cho content area** — Content chính `flex:1` → chiếm hết space còn lại sau headers
10. **Justify-content:space-between** — Cards trong container dùng space-between → phân bố đều
11. **Align-items:stretch** — Card children stretch hết chiều cao → ảnh và text cùng cao
12. **Two-column card layout** — Card nội bộ: text 60% + image 40%, flex-row
13. **Vertical stacking** — Features = flex-column stack, KHÔNG phải grid 2x2 (trừ khi panel details)
14. **Grid chỉ cho 2x2** — Chỉ dùng `display:grid; grid-template:1fr 1fr / 1fr 1fr` cho card nhỏ (details)
15. **Position:absolute cho decoration** — Background layers, ornaments, frame elements LUÔN absolute
16. **Z-index layering** — z:0 background → z:1 decoration → z:2 frame → z:3 content
17. **Inset:0 shorthand** — Background layers dùng `position:absolute;inset:0` cover toàn page
18. **Overflow:hidden EVERYWHERE** — Page section, panels, cards, text containers — TẤT CẢ overflow:hidden
19. **Box-sizing:border-box** — Global `* { box-sizing: border-box }` — padding không break width
20. **Page dimensions** — `width:279.4mm; height:215.9mm` cho US Letter landscape bifold
21. **Page-break-after:always** — Giữa page 1 và page 2
22. **Relative container** — Content wrapper `position:relative; z-index:3` nằm trên background layers
23. **Full-height panels** — Panel `height:100%` của parent → fill toàn page height
24. **No margin collapse** — Dùng flex/grid thay vì block → tránh margin collapse bugs
25. **Aspect ratio control** — Image containers dùng fixed width+height, KHÔNG dùng aspect-ratio CSS
26. **Max-height containment** — Cover image `max-height:55%` → không chiếm quá nhiều space
27. **Centered cover layout** — Cover panel: `align-items:center; justify-content:center` → content giữa trang
28. **Left-aligned features** — Features panel: `align-items:flex-start` → text trái, dễ đọc
29. **Panel padding asymmetry** — Contact left: `padding:10mm 10mm 10mm 14mm` (nhiều padding trái hơn vì gần mép cắt)
30. **Card border-radius** — 6px cho cards, 12px cho large containers, 50% cho circles, 16px cho pills

## B. TYPOGRAPHY (31–55)

31. **Size hierarchy 4 cấp** — 56pt product name > 24pt section title > 14pt card title > 10pt body
32. **Weight hierarchy** — 900 product name > 800 section title > 700 card title > 400 body
33. **Opacity hierarchy** — 1.0 primary > 0.88 subtitle > 0.78 muted > 0.55 faint
34. **Color hierarchy** — White titles + Accent card titles + Muted body + Faint metadata
35. **Uppercase cho titles** — `text-transform:uppercase` cho product name, section title, card title
36. **Letter-spacing cho CAPS** — `letter-spacing:1-2px` khi dùng uppercase → tránh chữ dính nhau
37. **Line-height per level** — Titles: 1.1-1.3, Body: 1.5-1.6, Small text: 1.4
38. **Font-family stack** — `'Segoe UI', -apple-system, BlinkMacSystemFont, Roboto, Arial, sans-serif`
39. **Clamp-N classes** — `.clamp-2`, `.clamp-3`, `.clamp-4` = `-webkit-line-clamp` control text overflow
40. **Text-overflow:ellipsis** — Kết hợp với clamp → text dài tự cắt có "..."
41. **Font-style:italic** — Dùng cho card header, badge label, metadata — tạo variation nhẹ
42. **Zero-padded numbers** — "01", "02", "03" chuyên nghiệp hơn "1", "2", "3"
43. **Number as visual anchor** — Số lớn (24-28pt) trong circle/rect thay thế vai trò icon image
44. **Max-width:95%** — Text containers `max-width:95%` tránh chạm sát border
45. **Text-align:center** — Chỉ cho cover panel elements và card cell elements
46. **Text-align:left** — Default cho features, details, body text — dễ đọc hơn center
47. **Word count budget** — Cover ≤20w, Features 80-150w, Details 100-180w, Contact ≤35w
48. **Title: 3-5 words** — Feature title ngắn, đủ gợi ý, KHÔNG phải câu đầy đủ
49. **Description: 15-40 words** — Đủ chi tiết nhưng không dài, 2-3 dòng là tối ưu
50. **Bullet format** — `▸` hoặc colored-dot + single-line text cho benefits list
51. **Vietnamese text** — Dùng dấu tiếng Việt đầy đủ, font sans-serif hỗ trợ Unicode
52. **No orphan words** — Tránh 1 từ lẻ trên dòng cuối (dùng `&nbsp;` hoặc adjust wording)
53. **Color-coded indicators** — Positive=green, Negative=red, Neutral=orange — semantic colors
54. **Sub-bullet indentation** — Bullet list bên trong feature card: `margin-left:5mm` + smaller font
55. **Consistent font-size per level** — KHÔNG mix 12pt và 13pt cho cùng 1 level — phải nhất quán

## C. COLOR & THEME (56–80)

56. **60-30-10 rule** — 60% dominant (navy bg), 30% secondary (lighter navy), 10% accent (cyan/gold)
57. **Dual accent system** — Primary accent (cyan #00B7C7) + Secondary accent (gold #FFC233)
58. **CSS variables** — `:root { --bg-primary, --bg-secondary, --accent-cyan, --accent-gold, --text, --text-muted, --text-faint }`
59. **Dark theme palette** — `#061A3A` → `#0A2A57` → `#0D2550` (3 navy tones tạo depth)
60. **Light theme palette** — `#FFFFFF` → `#F5F7FA` → `#E8EDF2` (3 white-gray tones)
61. **Accent on titles** — Section titles dùng accent-gold, card titles dùng accent-cyan
62. **Muted text rgba** — `rgba(255,255,255,0.78)` cho dark theme, `rgba(0,0,0,0.72)` cho light
63. **Faint text rgba** — `rgba(255,255,255,0.55)` cho metadata, copyright, small print
64. **Border accent colors** — Card borders dùng accent-cyan ở `opacity:0.25-0.30`
65. **Gradient backgrounds** — `radial-gradient(circle at 25% 30%, color1, color2, color3)`
66. **Color stops** — Gradient stops: 0% lightest → 55% mid → 100% darkest
67. **Ambient glow** — Radial gradient với accent color opacity 0.08-0.12 → glow effect tinh tế
68. **Gold cho emphasis** — Gold chỉ dùng cho: section titles, number badges, corner ornaments, scan brackets
69. **Cyan cho interactive** — Cyan cho: card titles, icon containers, frame elements, bullet dots
70. **White cho content** — White cho: product name, body text, descriptions
71. **No pure black** — Dùng `#04122B` thay `#000000` — dark navy softer hơn pure black
72. **No pure white bg** — Dùng `#F5F7FA` hoặc `#FAFBFC` thay `#FFFFFF` cho background
73. **Card bg subtle** — `rgba(255,255,255,0.03)` cho dark theme cards — gần như invisible nhưng tạo depth
74. **Card border subtle** — `rgba(255,255,255,0.06)` — chỉ nhìn thấy khi cố ý nhìn
75. **Hover states removed** — Brochure là print — KHÔNG cần hover, active, focus states
76. **Consistent opacity system** — 0.04, 0.08, 0.12, 0.18, 0.25 — bước nhảy đều ~4-6%
77. **Color-blind safe** — Cyan + Gold là safe combination (not red-green)
78. **Icon background gradient** — `linear-gradient(135deg, #1A6BA8, #0E4D7A)` cho icon circles
79. **Transparent card bg** — Feature cards: bg gần transparent, border nhẹ — nhấn mạnh content
80. **Section header bg** — Section title pill: `border:1.5px solid accent` + no fill (outline style)

## D. COMPONENT DESIGN (81–110)

81. **Feature card anatomy** — [Number badge] + [Title + Description column] + [Optional image]
82. **Number badge circle** — `width:40px; height:40px; border-radius:50%; border:2px solid accent` (outline, not filled)
83. **Number badge rect** — `padding:2mm 3mm; border-radius:4px; background:accent` (filled variant)
84. **Feature card border** — `border:1.5px solid accent-gold` — THICK enough to see, not overwhelming
85. **Feature card bg** — `rgba(255,255,255,0.03)` + `border:1px solid rgba(255,255,255,0.06)`
86. **Feature image slot** — 80px wide × full card height, `border-radius:6px 0 0 6px`, `object-fit:cover`
87. **Contact icon circle** — 38px diameter, `background:rgba(accent,0.20); border:1px solid rgba(accent,0.30)`
88. **Contact icon SVG** — Inline SVG 20×20, `style="fill:var(--accent-cyan)"` — NOT external images
89. **Contact item layout** — `flex-row: [icon circle 38px] + [text]`, gap 4mm, align-items:center
90. **QR code container** — 44px white square, border-radius:3px, nền trắng cho contrast
91. **Badge pill** — `padding:2mm 4mm; border-radius:16px; background:linear-gradient(90deg, rgba1, rgba2)`
92. **Section title pill** — Bordered header bar: `border:1.5px solid accent; border-radius:8px; padding:3mm 6mm`
93. **Cover image frame** — Scan brackets (4 corners SVG) + horizontal scan line + radial glow overlay
94. **Scan bracket SVG** — 4 L-shaped corner brackets, `stroke:accent-gold; stroke-width:2.5; stroke-linecap:round`
95. **Bullet list item** — Colored dot (8px circle, accent-cyan fill) + single-line text, gap 3mm
96. **Card header bar** — `padding:4mm 5mm; border-bottom:1px solid rgba(accent,0.15)` — tách header/body
97. **2x2 grid card** — `display:grid; grid-template:1fr 1fr / 1fr 1fr; gap:0` với thin border giữa cells
98. **Grid cell** — `flex-column; align-items:center; padding:4mm 3mm` — centered vertical layout
99. **Grid cell border** — `border-right:1px solid rgba(255,255,255,0.06)` + `border-bottom` cho cross pattern
100. **Logo container** — Fixed width/height (48-76px), `object-fit:contain` — logo giữ tỉ lệ
101. **Brand bar** — `flex-row: [Logo 48px] + [Product Name 28pt] + [Edition accent-gold]`, gap 4mm
102. **Body text block** — `font-size:10pt; color:text-muted; line-height:1.6; margin-bottom:5mm`
103. **Copyright text** — `font-size:9pt; color:text-faint; line-height:1.4` — smallest text level
104. **Media icons** — Small functional icons (24px) dưới tagline — headphones, camera, play button
105. **Feature image contextual** — Ảnh trong feature card phải LIÊN QUAN đến feature đó, không generic
106. **Alternating card variants** — Mix text-only cards (variant A) + image cards (variant B) → visual rhythm
107. **Card flex:1** — Mỗi feature card `flex:1` trong column → auto stretch fill space
108. **Card min-height:0** — Kết hợp với flex:1 + overflow:hidden → card không vượt container
109. **Image border-radius match** — Image left side: `border-radius:6px 0 0 6px` khớp card radius
110. **Nested content clamp** — Title clamp-2, Description clamp-3 hoặc clamp-4 tùy space

## E. VISUAL HIERARCHY (111–130)

111. **Size creates importance** — 56pt > 24pt > 14pt > 10pt → mắt đọc element lớn nhất trước
112. **Color creates emphasis** — Accent color (gold/cyan) trên nền dark → instant focal point
113. **Weight creates distinction** — 900 vs 400 weight → 2 levels cùng font-size vẫn phân biệt được
114. **Position creates flow** — Top-left → bottom-right reading flow (Z-pattern cho cover, F-pattern cho features)
115. **Numbers create sequence** — 01→02→03→04→05 = forward momentum, brain muốn đọc tiếp
116. **Borders create grouping** — Card border = "đây là 1 unit" — Gestalt proximity + closure
117. **Spacing creates separation** — Gap giữa cards > gap giữa components trong card → 2 hierarchy levels
118. **Contrast creates focus** — Gold number on dark bg → maximum contrast = first thing eyes see
119. **Repetition creates pattern** — 5 cards cùng layout → brain nhận pattern, đọc nhanh hơn
120. **Break creates attention** — Card variant B (có image) giữa variant A (text-only) → phá pattern = gây chú ý
121. **Whitespace creates breathing** — Padding quanh content = breathing room, không phải wasted space
122. **Alignment creates order** — Tất cả titles cùng left-align, numbers cùng size → ordered, professional
123. **Depth creates immersion** — 4 bg layers + frame ornaments + content = visual depth
124. **Opacity creates hierarchy** — text:1.0, muted:0.78, faint:0.55 → 3 text levels chỉ bằng opacity
125. **Scale creates drama** — Product name 56pt trên cover vs 10pt body text = dramatic scale contrast
126. **Icon creates recognition** — Small icon bên cạnh feature → instant visual cue về chủ đề
127. **Color-coding creates meaning** — Gold=important, Cyan=interactive, White=content, Faint=secondary
128. **Bordered header creates authority** — "TÍNH NĂNG CHÍNH" trong bordered pill = section authority
129. **Scan brackets create tech feel** — 4 corner brackets + scan line = tech/futuristic/precision vibe
130. **Gradient creates atmosphere** — Multi-point radial gradients → organic, non-flat, depth

## F. SPACE MANAGEMENT (131–155)

131. **No dead space >15%** — Mọi vùng trống >15% chiều cao page phải có content hoặc decoration
132. **Flex:1 auto-fill** — Components dùng flex:1 tự chiếm hết space thừa
133. **Space-between distribution** — Cards tự phân bố đều, khoảng trống tự động chia cho gaps
134. **Image stretch fill** — `width:100%; height:100%; object-fit:cover` → image fill container hoàn toàn
135. **Text wrap fill** — Text tự wrap xuống dòng → fill width container tự nhiên
136. **Padding as safe area** — 10-14mm padding = vùng an toàn, content không bao giờ bị cắt khi in
137. **Border adds weight** — Card border 1.5-2px → vùng padding bên trong có visual weight
138. **Background gradient fill** — Gradient cover toàn `inset:0` → không có pixel nào blank
139. **Decoration fills corners** — Corner ornaments (line gradients) fill vùng trống ở 4 góc
140. **Pattern fills bg** — Grid pattern 18mm + dot pattern 14mm → nền không bao giờ hoàn toàn trống
141. **Ornament circles** — Small circles/diamonds ở vị trí strategic → fill empty spots decoratively
142. **Scan brackets fill cover** — 4 brackets + horizontal line → frame cover image, no empty zone
143. **Badge fills bottom** — Badge/pill dưới cover image → fill vùng trống bottom cover
144. **QR fills contact bottom** — QR + copyright → fill phần bottom contact panel
145. **Section title fills top** — Section title bar → fill phần top features panel
146. **Body text fills mid** — 2-3 đoạn body text → fill khoảng giữa brand header và card
147. **Bullet list fills bottom** — 7-8 bullet items → fill phần dưới details panel
148. **Alternating card heights** — Variant A shorter + Variant B taller → tự nhiên fill uneven space
149. **Feature count flexibility** — 4-5 features, adjust dựa trên content length → fill panel exactly
150. **Content density control** — Sparse content → enlarge elements; Dense → reduce font, tighten gaps
151. **Card gap vs card padding** — Gap (giữa cards) < Padding (trong card) → cards tight, content spacious
152. **Image in feature card** — Image 40% width → fills right side card, text fills left side → 100% filled
153. **Cover centered composition** — Product visual + name + tagline vertical center → space đều trên dưới
154. **Contact vertical center** — `justify-content:center` → contact info giữa trang, space đều
155. **Auto gap calculation** — `space-between` hoặc `gap:3mm` → browser tính gap chính xác

## G. IMAGE & ICON (156–175)

156. **Icons are accents** — ~40px, accent color, bên cạnh text — KHÔNG phải focal point
157. **Product images are heroes** — Cover image lớn (55% panel height), centered, dominant
158. **Feature images are contextual** — 80px wide, contextual screenshot/mockup, not generic
159. **Contact icons are inline SVG** — Simple vector shapes, dùng CSS variables cho color
160. **Logo preserved ratio** — `object-fit:contain` LUÔN cho logo — không bóp méo
161. **Icon in circle container** — 38-46px circle with gradient bg + 20-24px icon inside
162. **Circle outline vs filled** — Outline (border only) cho number badges, Filled (gradient) cho icon containers
163. **Image border-radius** — Match parent card radius — `6px 0 0 6px` cho left-image cards
164. **No 3D renders** — DALL-E prompt: "flat illustration", "vector style", "clean background"
165. **Grayscale mockups** — Feature images có thể grayscale/muted → không compete with text colors
166. **Consistent icon style** — TẤT CẢ icons trong 1 brochure phải cùng style (line art OR filled)
167. **SVG for geometric shapes** — Polygons, waves, circles, brackets → inline SVG, NOT images
168. **Image as evidence** — Feature images prove the feature — screenshot of the feature in action
169. **Image aspect ratio** — Portrait for feature cards (narrow tall), landscape for cover hero
170. **Broken image fallback** — Test HTML phải hoạt động visual kể cả khi images broken (gradient bg thay thế)
171. **Base64 embedding** — Pipeline embeds DALL-E images as `data:image/png;base64,...` trong final HTML
172. **Image compression** — DALL-E 1024px → resize phù hợp khi embed (không cần 1024px cho 80px container)
173. **No emoji icons** — KHÔNG dùng emoji (📍🔒📧) — dùng SVG hoặc DALL-E icon
174. **Icon color matches accent** — Icon fill/stroke phải match CSS variable, không hardcode hex
175. **Dual image in details** — Details panel top: 2 product images side-by-side → visual evidence

## H. BORDER & FRAME (176–190)

176. **Card border = unit boundary** — Border xung quanh card = "đây là 1 feature hoàn chỉnh"
177. **Gold border for cards** — Feature cards: `border:1.5px solid accent-gold` → nổi bật trên dark bg
178. **Cyan border for containers** — Grid card: `border:1.5px solid rgba(accent-cyan,0.30)` → secondary emphasis
179. **Grid internal borders** — `border-right` + `border-bottom` cho grid cells — cross pattern
180. **Corner ornaments** — 2 lines (horizontal + vertical) ở góc: `linear-gradient(to right/bottom, accent, transparent)`
181. **Horizontal rules** — Top/bottom page: `linear-gradient(to right, transparent, accent 25%, accent 75%, transparent)`
182. **Center divider** — `left:50%; width:1px; linear-gradient(to bottom, transparent, accent, transparent)`
183. **Circle ornaments** — `border:1.5px solid rgba(accent,0.25); border-radius:50%` ở vị trí strategic
184. **Diamond ornaments** — `border:1px solid rgba(accent,0.15); transform:rotate(45deg)` cho variation
185. **Glow line** — `background:linear-gradient(90deg, transparent, accent, transparent); filter:blur(0.4mm)` — subtle glow
186. **Border-bottom separator** — Card header dùng `border-bottom:1px solid rgba(accent,0.15)` tách header/body
187. **No thick borders** — Max 2px cho feature cards, 1.5px cho containers, 1px cho internal dividers
188. **Border opacity gradient** — Borders ở mép page: opacity 0.20, borders ở center: opacity 0.30
189. **Rounded vs sharp** — Cards: rounded (6px), ornaments: sharp (0px), badges: full round (50%)
190. **Consistent border style** — TẤT CẢ borders dùng `solid` — không dashed, dotted, double

## I. BACKGROUND & TEXTURE (191–205)

191. **4-layer background system** — Layer 1: base gradient + Layer 2: ambient glow + Layer 3: grid + Layer 4: dots
192. **Base gradient** — `radial-gradient(circle at 20% 20%, lighter 0%, mid 55%, darkest 100%)`
193. **Ambient glow** — `radial-gradient(circle at 75% 45%, rgba(accent,0.12) 0%, transparent 50%)`
194. **Grid pattern** — `linear-gradient(to right, rgba(white,0.06) 1px, transparent 1px)` + vertical, `size:18mm`
195. **Dot pattern** — `radial-gradient(rgba(white,0.3) 1px, transparent 1.2px)`, `size:14mm`, offset `6mm 8mm`
196. **Layer opacity cascade** — Base:1.0, Glow:1.0, Grid:0.12, Dots:0.14 — decreasing visibility
197. **Background position offset** — Dot pattern offset từ grid → không trùng intersections
198. **Wave SVG decoration** — 3 wave paths (cyan, white, teal) ở bottom page — organic feel
199. **Polygon shards** — SVG polygons (3-4 triangles) ở góc trái — geometric tech feel
200. **No photo backgrounds** — TUYỆT ĐỐI không dùng photo làm background panel — SOLID gradients only

## J. PRINT & BROCHURE SPECIFIC (201–215)

201. **Paper size CSS** — `@page { size: 279.4mm 215.9mm; margin: 0 }` cho bifold US Letter
202. **MM for page dimensions** — Page width/height dùng mm, internal elements dùng px hoặc mm
203. **No box-shadow cho print** — Shadow không in được — dùng borders thay thế
204. **Overflow:hidden critical** — Content vượt page = cắt khi in, PHẢI hidden
205. **Section.page wrapper** — Mỗi page là `<section class="page">` với fixed dimensions
206. **Page-break-after** — `page-break-after:always` cho mỗi page trừ page cuối
207. **No hover/animation** — Print không có interaction — remove mọi dynamic styles
208. **High contrast text** — Print: text phải đọc được ở 300dpi — min 9pt, high contrast
209. **Safe zone 5mm** — Printer bleed area ~3-5mm — padding 10mm+ đảm bảo safe
210. **Font stack fallback** — System fonts (Segoe UI, Arial) — không rely on Google Fonts cho print
211. **No transparency tricks** — rgba overlays render khác nhau trên mỗi printer — prefer solid colors
212. **2 pages max** — Bifold = 2 mặt giấy = 4 panels — không thêm page
213. **Consistent panel layout** — 4 panels đều cùng style system (colors, fonts, spacing)
214. **QR code white bg** — QR luôn trên nền trắng `#FFFFFF` — scanner cần high contrast
215. **Copyright nhỏ nhất** — 9pt, text-faint, góc dưới — legal requirement nhưng không gây chú ý

## K. ANTI-PATTERNS — TUYỆT ĐỐI TRÁNH (216–230)

216. **NO photo wallpaper behind text** — Photo + overlay = murky, unreadable, iter12-14 proved this
217. **NO backdrop-filter:blur** — Causes foggy haze effect, especially on print
218. **NO glassmorphism** — Translucent cards trên busy bg = unreadable text
219. **NO CSS-generated illustrations** — Pure CSS art looks amateurish — dùng real images hoặc SVG
220. **NO emoji in professional print** — 📍🔒 render khác trên mỗi device/printer
221. **NO conflicting instructions** — "MAX 12 words" ở planning + "15-25 words" ở page = confusion
222. **NO hardcoded hex in SVG** — SVG dùng `style="fill:var(--accent)"` không dùng `fill="#00B7C7"`
223. **NO orphan placeholders** — "[Logo]", "[—]", "PLACEHOLDER" KHÔNG BAO GIỜ xuất hiện trong output
224. **NO duplicate content** — Company name xuất hiện TỐI ĐA 3 lần toàn brochure
225. **NO invisible content** — Light text on light bg, dark text on dark bg → kiểm tra contrast ratio
226. **NO giant images in small containers** — 1024px DALL-E trong 80px container = waste bandwidth
227. **NO mixed alignment** — Không mix center + left trong cùng panel (trừ cover panel)
228. **NO float layout** — 2026 dùng flex/grid, float gây bugs khó debug
229. **NO important overrides** — `!important` là code smell — fix specificity thay vì override
230. **NO inline font imports** — `@import url('fonts.googleapis.com')` — fail khi offline/print

## L. RELATIONSHIP MECHANISMS (231–250)

231. **Number→Title binding** — Number và title CÙNG HÀNG → brain đọc như 1 unit
232. **Title→Description hierarchy** — Title bold+accent, Desc regular+muted → 2 info levels
233. **Image→Feature evidence** — Feature image CHỨNG MINH feature, không phải decoration
234. **Border→Content containment** — Border bao quanh content = unit boundary, padding = breathing room
235. **Sequence→Momentum** — 01→02→03 tạo reading momentum, brain muốn đọc đến cuối
236. **Repetition→Pattern recognition** — 5 cards cùng layout → brain nhận pattern, scan nhanh
237. **Variation→Attention refresh** — Card variant B phá monotony → refresh attention sau 2-3 variant A
238. **Accent color→Focal point** — Gold/cyan trên dark bg = max contrast = mắt nhìn trước
239. **Size ratio→Importance signal** — 56pt vs 10pt = 5.6x ratio → brain biết cái nào quan trọng hơn
240. **Whitespace→Content grouping** — Gap lớn = separate groups, gap nhỏ = same group (Gestalt proximity)
241. **Vertical flow→Story arc** — Top=hook (title), Middle=substance (features), Bottom=action (contact/CTA)
242. **Left panel→Right panel progression** — Cover (who) → Features (what) → Details (how) → Contact (where)
243. **Background→Mood setting** — Navy+cyan = tech/trust, Green+gold = nature/wealth, Blue+white = clean/medical
244. **Typography→Voice** — Heavy/uppercase = authoritative, Light/mixed = friendly, Italic = elegant
245. **Density→Professionalism** — Balanced density = professional, too sparse = empty, too dense = cluttered
246. **Consistency→Brand trust** — Same colors, fonts, spacing across all 4 panels = trustworthy brand
247. **Grid→Organization signal** — Grid layout = organized company, freeform = creative company
248. **Scan line→Tech precision** — Scanner overlay on cover = "chúng tôi dùng công nghệ cao"
249. **Bullet list→Clarity** — Bullets = easy to scan, paragraphs = harder to scan
250. **Icon circle→Status indicator** — Circle with icon = feature/capability indicator (like a checkpoint)

---

## M. CƠ CHẾ LẤP SPACE CHI TIẾT (251–270)

251. **Panel = flex-column container** — Panel chứa N sections, mỗi section flex:1 hoặc flex-shrink:0
252. **Top section fixed** — Title/header `flex-shrink:0` → giữ nguyên size, không bị co khi space ít
253. **Bottom section fixed** — Copyright/badge `flex-shrink:0` → anchor dưới cùng
254. **Middle section elastic** — Content chính `flex:1` → chiếm TẤT CẢ space giữa top và bottom
255. **Cards elastic** — Trong content section, cards `flex:1` → chia đều space
256. **Image elastic** — Trong card, image `height:100%` → stretch theo card height
257. **Text elastic** — Text wrap + clamp → fill width, cut khi quá dài
258. **Gap fixed** — Gap giữa cards cố định (3mm) → predictable spacing
259. **Padding fixed** — Safe area cố định (10-14mm) → predictable margins
260. **Border visual weight** — 1.5px border → padding 4mm bên trong cảm thấy "đầy" hơn
261. **Corner ornaments** — Fill 4 góc page với subtle decorative lines → corners không trống
262. **Center glow** — Ambient glow gradient → middle page không flat
263. **Wave decoration** — Bottom 20% page có wave SVG → bottom section có visual interest
264. **Polygon shards** — Left 50% page có polygon SVG → left area has depth
265. **Dot pattern overlay** — Toàn page có dots → KHÔNG CÓ pixel nào truly blank
266. **Grid pattern overlay** — Toàn page có grid lines → structured feel even in "empty" areas
267. **Badge as bottom anchor** — Cover badge dưới image → anchor visual weight ở bottom
268. **QR as bottom anchor** — Contact QR dưới cùng → visual anchor cho contact panel
269. **Section title as top anchor** — "TÍNH NĂNG CHÍNH" pill ở top → anchor cho features panel
270. **Body text as mid filler** — 2-3 paragraphs giữa brand header và card → fill mid section

## N. CONTENT INTELLIGENCE (271–295)

271. **Content hierarchy scoring** — Mỗi feature đánh điểm 1-10: 9-10=MUST include, 7-8=nên có, 5-6=nếu còn chỗ, ≤4=SKIP
272. **Document type detection** — Tự nhận diện: báo giá (có ĐVT/ĐƠN GIÁ), spec sheet, proposal, marketing brief, raw content
273. **Báo giá extraction** — Có TT/ĐVT/THÀNH TIỀN → extract CAPABILITIES, IGNORE prices/costs
274. **Spec → Marketing transform** — "Hỗ trợ mp3/mp4/m4a" → "Phân tích đa phương tiện" (benefit, not feature)
275. **Platform simplification** — "Windows/Linux/macOS" → "Đa nền tảng"
276. **Count condensation** — "Facebook, Instagram, TikTok, Twitter..." → "15+ mạng xã hội"
277. **How → What flip** — "Sử dụng AI để phân tích" → "AI phân tích tự động"
278. **Long list condensation** — 5+ bullet items → 2-3 key highlights
279. **Content compression by length** — <300w: light edit → 300-800w: select+condense → 800-2000w: heavy distill → 2000+: executive summary
280. **Elevator pitch test** — Trước khi viết: 1) Core promise (15 words), 2) Target audience, 3) Unique value
281. **Multi-level content** — Mỗi feature có 4 levels: title (3-6w) → tagline (8-15w) → short_desc (20-35w) → full_desc (40-80w)
282. **Density-based usage** — LIGHT → tagline+short_desc, NORMAL → title+short_desc, DENSE → title+tagline only
283. **Confidential filtering** — NEVER include: prices, VAT, internal codes, employee names, specific deadlines
284. **Semantic dedup** — "Phân tích video" + "Phân tích nội dung video" = SAME → merge into 1
285. **Panel ownership matrix** — product_name→cover, company_name→contact, features→features, details→details — SINGLE SOURCE OF TRUTH
286. **Feature selection limit** — Bifold: MAX 4 features (left inside) + MAX 3 details (right inside)
287. **Source module selection** — 7+ modules → SELECT top 3-4 by impact score, don't dump all
288. **Brochure writing style** — Complete sentences, marketing tone, avg 15-25 words/sentence
289. **BAD writing** — "Thu thập tự động dữ liệu mạng xã hội, phân tích hành vi nghi vấn..."
290. **GOOD writing** — "Giám sát mạng xã hội tự động. Phân tích hành vi và tổng hợp dữ liệu theo đối tượng."
291. **Cover word limit** — ≤20 words: product name + tagline + 2-3 key points
292. **Contact word limit** — ≤60 words: company + contact info ONLY
293. **Features word budget** — 80-150 words: 3-4 features × 20-40w each
294. **Details word budget** — 100-180 words: 2-3 sections × 30-60w each
295. **Total brochure budget** — 300-500 words (real brochures avg 492w total, 246w/page)

## O. READING FLOW & NARRATIVE (296–315)

296. **Story arc HOOK→TRUST→WHAT→HOW** — Cover=curiosity → Contact=credibility → Features=capabilities → Details=depth+proof
297. **Cover emotion** — curiosity + authority, color_intensity HIGH, typography BOLD+LARGE
298. **Features emotion** — confidence + clarity, color_intensity MEDIUM, typography STRUCTURED+SCANNABLE
299. **Details emotion** — understanding + trust, color_intensity MEDIUM-LOW, typography READABLE+DETAILED
300. **Contact emotion** — action + reassurance, color_intensity CALM, typography CLEAN+DIRECT
301. **Z-pattern reading** — Feature-heavy content: eye moves top-left → top-right → bottom-left → bottom-right
302. **F-pattern reading** — Text-heavy content: eye scans top bar → left column → occasional right glances
303. **Gutenberg reading** — Brand/lifestyle: primary (top-left) → strong fallow → weak fallow → terminal (bottom-right)
304. **Centered reading** — Single product: hero center, info radiates outward
305. **Visual weight scale** — Product name:10, Hero:9, Section title:7, Feature card:5, Body text:3, Contact:2, Decoration:1
306. **Cover weight balance** — 60% weight top half (hero+title), 40% bottom (tagline+bullets)
307. **Features weight balance** — Even distribution — each card ≈ same visual weight
308. **Details weight balance** — 30% top (section title), 70% distributed across content
309. **Contact weight balance** — 40% top (logo+company), 30% mid (contact), 30% bottom (QR+CTA)
310. **Cross-page balance** — Page 1 visual weight ≈ Page 2 visual weight (no lopsided brochure)
311. **Vertical flow** — Top=hook (title), Middle=substance (features), Bottom=action (contact/CTA)
312. **Panel progression** — Cover (WHO) → Features (WHAT) → Details (HOW) → Contact (WHERE)
313. **Numbered sequence momentum** — 01→02→03 tạo forward momentum, brain muốn đọc đến cuối
314. **Scan bracket tech feel** — 4 corner brackets + scan line = tech/futuristic/precision vibe
315. **Gradient atmosphere** — Multi-point radial gradients → organic, non-flat, immersive depth

## P. FIGMA → HTML MAPPING (316–330)

316. **Auto Layout horizontal → flex** — `display:flex; gap:Xpx` — giữ nguyên gap value
317. **Auto Layout vertical → flex-column** — `display:flex; flex-direction:column; gap:Xpx`
318. **Grid layout → CSS grid** — `display:grid; grid-template-columns; grid-template-rows`
319. **Fixed position → absolute** — `position:absolute; top:Xpx; left:Xpx` — giữ exact coordinates
320. **Fill container → 100%** — `width:100%; height:100%` — stretch to parent
321. **Hug contents → fit-content** — `width:fit-content` hoặc `display:inline-flex`
322. **Clip content → overflow:hidden** — Figma "Clip content" = CSS overflow:hidden
323. **Constraints → position props** — Figma constraints map to top/right/bottom/left or flex-grow/shrink
324. **Padding → CSS padding** — Figma padding values → CSS padding EXACT same values
325. **Component instance → HTML template** — Figma component = reusable HTML structure
326. **Layer tree → DOM nesting** — HTML nesting MIRRORS Figma layer tree exactly
327. **Frame = div** — Figma Frame = HTML `<div>` with layout properties
328. **CSS achievable** — gradients, borders, shadows, simple shapes = CSS only
329. **Needs real images** — photos, 3D, complex icons, charts, illustrations = `<img>` or SVG
330. **Designer mindset** — KHÔNG đo pixel — hiểu design INTENT: eye flow, mood, hierarchy, grouping, depth

## Q. DESIGN TOKENS (331–345)

331. **Spacing xs=4px** — Micro gaps: icon↔label, inline elements
332. **Spacing sm=8px** — Small gaps: bullet↔text, compact card padding
333. **Spacing md=12px** — Medium gaps: card↔card, component spacing
334. **Spacing lg=16px** — Large gaps: section↔section, heading↔content
335. **Spacing xl=24px** — Extra large: major section separators
336. **Spacing xxl=32px** — Panel padding inner
337. **Spacing xxxl=48px** — Page-level margins
338. **No arbitrary values** — NEVER use 13px, 17px, 23px — stick to token scale
339. **Shadow sm** — `0 1px 3px rgba(0,0,0,0.08)` — subtle card elevation
340. **Shadow md** — `0 4px 12px rgba(0,0,0,0.1)` — feature card
341. **Shadow lg** — `0 8px 24px rgba(0,0,0,0.15)` — hero image
342. **Shadow xl** — `0 12px 32px rgba(0,0,0,0.2)` — cover elements
343. **Shadow glow** — `0 0 20px rgba(accent,0.3)` — accent highlight
344. **Border radius scale** — sm=4px (buttons) → md=8px (cards) → lg=12px (panels) → xl=16px (heroes) → pill=999px
345. **Type scale tokens** — Display 44-50pt → H1 28-36pt → H2 18-22pt → H3 13-16pt → Body 10-11pt → Caption 8.5-9pt → Mini 7.5-8pt

## R. INDUSTRY PRESETS (346–360)

346. **Security preset** — Dark theme, Dark Teal/Navy, Space Grotesk, sharp corners 4-8px, minimal decoration
347. **Healthcare preset** — Light theme, Light Clean, DM Sans, rounded 12-16px, generous whitespace
348. **Education preset** — Light theme, Light Warm, DM Sans/Outfit, brighter accents, medium rounded 8-12px
349. **Technology preset** — Light DEFAULT (tech ≠ dark!), Light Clean/Navy, Space Grotesk/Inter, clean minimal
350. **Finance preset** — Light theme, Navy Corporate, Montserrat/Playfair, trustworthy stable premium
351. **Travel preset** — Light theme, Light Warm, Outfit/DM Sans, adventurous warm inviting
352. **Agriculture preset** — Light theme, Light Warm, DM Sans, natural sustainable growth
353. **E-commerce preset** — Light theme, Light Clean, Inter/DM Sans, dynamic accessible modern
354. **Dark Teal palette** — #040c1c → #0d2645, accent #00d4c0
355. **Dark Blue palette** — #050a1a → #0a1e4a, accent #3b82f6
356. **Light Clean palette** — #f8fafc → #ffffff, accent #0ea5e9
357. **Light Warm palette** — #fffbeb → #ffffff, accent #d97706
358. **Navy Corporate palette** — #0f172a → #1e293b, accent #06b6d4
359. **Default = LIGHT** — UNLESS user explicitly requests dark OR industry is security/military
360. **Industry detection** — Keywords in content auto-select preset: "bảo mật"→security, "y tế"→healthcare, etc.

## S. VARIATION & DIVERSITY (361–375)

361. **10 color palettes** — Dark Teal, Dark Blue, Dark Purple, Dark Red, Dark Gold, Light Clean, Light Warm, Dark Green, Navy Corporate, Midnight
362. **8 layout options** — Standard, Centered Hero, Full-bleed, Split 50/50, Top Hero, Asymmetric, Minimal, Magazine
363. **6 typography sets** — Inter, Playfair+Source Sans, Space Grotesk, Montserrat, DM Sans, Outfit
364. **480 combinations** — 10×8×6 = 480 unique design variations possible
365. **Diversity rule** — Mỗi variation PHẢI khác ≥2 trong: palette, layout, typography
366. **No micro-tweaks** — NEVER create 2 versions chỉ khác opacity/size nhỏ — phải VISUALLY DISTINCT
367. **Diversity validation** — Mỗi 50 iterations: count unique palettes, layouts, fonts
368. **Standard layout** — text-left hero-right / cards-left text-right
369. **Centered Hero layout** — hero-center text-bottom / cards-grid-3x2
370. **Full-bleed layout** — hero-fullbleed text-overlay / text-top cards-bottom
371. **Split 50/50 layout** — left-dark right-light / cards-left text-right
372. **Asymmetric layout** — hero-60 text-40 / sidebar-30 content-70
373. **Minimal layout** — center-all large-type / single-column
374. **Magazine layout** — full-image overlay-text / masonry-grid
375. **Pattern selection by content** — Image-rich → Pattern B (alternating), Text-heavy → Pattern A (numbered), Many short features → Pattern C (icon grid)

## T. AI IMAGE RULES (376–395)

376. **Think Shutterstock/Getty** — Real photography style, NOT AI art
377. **Specify lens** — "85mm lens", "35mm wide angle", "Canon EOS R5" → realistic look
378. **Specify lighting** — "golden hour", "soft natural light", "blue ambient" → mood control
379. **Specify composition** — "shallow depth of field", "clean composition", "top-down" → professional framing
380. **AVOID AI trigger words** — "cinematic", "futuristic", "abstract digital", "glowing" → generic AI art
381. **FORBIDDEN in prompts** — "dashboard", "screenshot", "UI", "interface", "mockup" → NEVER
382. **FORBIDDEN text in images** — "showing text", "with labels", "with data" → text rendered poorly
383. **Always end prompt** — "without any text or letters" → prevent text in generated images
384. **Logo prompt formula** — "[product] logo, modern minimalist, [colors], vector style, transparent bg"
385. **Hero prompt formula** — Atmospheric scene, NOT product mockup, NOT app screenshot
386. **Feature icon prompt** — "flat icon, single concept, clean background, [color scheme]"
387. **Content image prompt** — "product photography, clean background, studio lighting"
388. **No 3D renders** — "flat illustration", "vector style" — NEVER "3D", "isometric", "render"
389. **Image size awareness** — 1024px DALL-E output cho 80px container = waste → resize trước khi embed
390. **Base64 embedding** — Final HTML embeds images as `data:image/png;base64,...`
391. **Broken image fallback** — HTML phải hoạt động visual kể cả khi images broken (gradient bg thay thế)
392. **Wallpaper DISABLED** — ALL wallpaper injection disabled — solid gradients only
393. **Content images preserved** — DALL-E images as `<img>` INSIDE cards — not as panel backgrounds
394. **AI image placeholders** — `__AI_IMAGE_logo__`, `__AI_IMAGE_page1_left__`, `__AI_IMAGE_page1_right__`, etc.
395. **QR code conditional** — ONLY show QR if real website URL exists in contact info

## U. VISUAL QA SYSTEM (396–415)

396. **12 audit categories** — Background, Typography, Layout, Color, Images, Content, Print, Cards, Panel-specific, Overall, Design Patterns, Comparative
397. **300+ criteria total** — Mỗi category có 10-25 criteria cụ thể
398. **Scoring 0-100** — Background 15pts + Typography 20pts + Layout 15pts + Color 10pts + Images 10pts + Content 10pts + Print 5pts + Cards 5pts + Panel 5pts + Overall 5pts
399. **WCAG AA contrast** — Body text 4.5:1 minimum, headings 3:1 minimum — NEVER gray-on-gray
400. **Card consistency check** — ALL cards SAME height, SAME width, SAME text length (±1 line)
401. **Grid alignment check** — Elements snap to common vertical lines
402. **First impression test** — "Professional" not "amateur" at first glance
403. **Client handover test** — Would you hand this to a CLIENT without embarrassment?
404. **Canva Pro benchmark** — Would pass as a Canva Pro template at first glance
405. **No AI-generated feel** — No element that screams "AI-generated" or "template default"
406. **Deliberate design** — Every design choice feels deliberate, not random
407. **VQA timing issue** — Visual QA runs BEFORE DALL-E → broken images → score penalized
408. **VQA token budget** — GPT-5.2 Vision: max_completion_tokens 4000-16000 (reasoning consumes most)
409. **VQA reinforcement loop** — Page N screenshot → Vision API → feed issues into Page N+1 prompt
410. **Automated score ≠ quality** — Auto 85/100 nhưng visual 30/100 → chỉ tin visual QA
411. **Content density formula** — `(content_words × 100) / total_page_area` → target 70-80%
412. **Vietnamese diacritics** — `line-height >= 1.5` cho body text tiếng Việt (dấu cần space)
413. **Font minimum** — NEVER < 8pt in body text, NEVER < 7.5pt anywhere in brochure
414. **Margin consistency** — Same margins on all edges of page/panel
415. **Section separator consistency** — All borders, all space, or all lines — NOT mixed

## V. POST-PROCESSING PIPELINE (416–430)

416. **Step 1: Embed AI images** — `_embed_ai_images_in_html()` replaces `__AI_IMAGE_*__` with base64 data
417. **Step 2: Strip photo backgrounds** — `_strip_page2_photo_backgrounds()` removes background-image from ALL panel divs
418. **Step 3: Inject QR code** — `_inject_qr_code()` from qrserver API (only if real website URL)
419. **Step 4: Cleanup placeholders** — `_cleanup_placeholders()` strips "[Logo]", "[—]", "Vui lòng cập nhật..."
420. **Step 5: Truncate sentences** — `_truncate_long_sentences()` caps to brochure-appropriate length
421. **Step 6: Inject CSS (LAST)** — `_inject_missing_css()` enforces page size, overflow:hidden, typography, print rules
422. **Order matters** — Steps MUST run in this exact sequence — inject CSS LAST
423. **Wallpaper skip** — Wallpaper injection SKIPPED for ALL panels (solid bg only)
424. **Dark theme detection** — Check `--bg:` CSS variable definitions in `:root`, NOT inline hex
425. **Empty div protection** — Wallpaper/overlay divs use `<!-- wallpaper -->` comment to prevent cleanup regex
426. **Icon character normalization** — LLM produces •, ⟡, 📍, CSS classes — backend handles ALL variants
427. **Placeholder patterns** — "Vui lòng cập nhật", "Phần này trả lời", "[Logo]" → auto-stripped
428. **CSS unit enforcement** — Internal gaps use px, page dimensions use mm — NEVER gap:6mm
429. **SVG icon injection (planned)** — Post-process: scan for icon containers → inject pre-built SVG by content type
430. **Dual accent injection (planned)** — If only 1 accent found → inject second accent on section titles

## W. PIPELINE LEARNINGS — EVIDENCE-BASED (431–450)

431. **LLM always refactors** — GPT-5.2 ALWAYS extracts inline styles to CSS classes (~40-49 classes). PROVEN across 4 iterations. Text instructions CANNOT prevent this.
432. **CSS classes ≠ quality problem** — 15c (49 classes) scored 54, 15d (39 classes) scored 52. Class count doesn't correlate with visual quality.
433. **SVG = #1 quality gap** — Reference has 14 inline SVGs, all pipeline outputs have 0. This is THE biggest visual quality difference.
434. **Gold accent always lost** — LLM uses only 1 accent color (cyan). Reference uses 2 (cyan + gold). Result is monotone.
435. **Gradient circles missing** — Reference has 8 icon circles with linear-gradient(135deg). Pipeline: 0-1. Icons look flat.
436. **Feature illustrations absent** — Reference has 80px SVG scenes per feature. Pipeline: empty `<img>` or colored divs.
437. **Solid bg >> photo bg** — EVERY iteration proves solid CSS gradients score higher than photo wallpapers
438. **VQA before DALL-E = unfair** — VQA screenshots have broken `<img>` → scores always penalized 10-20 points
439. **Content density matters** — Pages with balanced content score higher. Page 2 often has 2x content of Page 1.
440. **Template engine = best fix** — LLM returns JSON only, Python builds HTML. Eliminates CSS restructuring entirely.
441. **Stronger text instructions minimal effect** — "COPY VERBATIM" + 9-point rules → 49 classes dropped to 39. Not worth the effort.
442. **3-role pipeline works** — Role 1+2 parallel (design+content analysis) → Role 3 (generation). Better than monolithic.
443. **Fixed grid templates work** — Pre-defined CSS grids with percentage rows → LLM fills content into cells
444. **Per-card DALL-E images help** — Features=4 images, Details=3 images → visual interest per card
445. **Key breakthrough iter15c** — Fixed grid + per-card images + dark CSS gradients = VQA 38→54 (+42%)
446. **No wallpaper for ANY panel** — Solid bg + content `<img>` inside cards = best approach (iter14f+)
447. **Dark theme detection bug** — LLM uses CSS vars, old regex matched inline hex only → white overlay on dark theme
448. **SSE heartbeat required** — Without heartbeat, DALL-E long processing → ConnectionResetError 10054
449. **Server module caching** — Python caches imported modules → code changes require server restart
450. **Print: no box-shadow** — Shadow doesn't print well → use borders instead for depth

---

> **Tổng: 450 cơ chế thiết kế**
> Phân loại: Layout(30) + Typography(25) + Color(25) + Component(30) + Hierarchy(20) + Space(25) + Image(20) + Border(15) + Background(15) + Print(15) + Anti-pattern(15) + Relationship(20) + Space-detail(20) + Content Intelligence(25) + Reading Flow(20) + Figma Mapping(15) + Design Tokens(15) + Industry Presets(15) + Variation(15) + AI Image(20) + Visual QA(20) + Post-processing(15) + Pipeline Learnings(20)
