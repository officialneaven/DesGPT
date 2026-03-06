# BROCHURE DESIGN SYSTEM — 450 Rules
> Tất cả cơ chế thiết kế cho bifold brochure. KHÔNG được vi phạm bất kỳ rule nào.

## A. LAYOUT (1–30)
1. `flex-direction:column` + mỗi child `flex:1` → chia đều chiều cao, 0% dead space
2. Bifold: `width:50%` cố định cho mỗi panel (trái/phải)
3. Center divider: 1px dọc `left:50%` gradient fade 2 đầu
4. Safe area: padding 10-14mm từ mép page
5. 3 cấp flex lồng: Panel(flex-col) → Section(flex-col) → Card(flex-row)
6. Gap nhất quán: 3mm card↔card, 4mm component↔component
7. `min-height:0` trên flex children → overflow:hidden hoạt động đúng
8. `flex-shrink:0` cho headers/title bars → không bị co
9. `flex:1` cho content area → chiếm hết space thừa
10. `justify-content:space-between` → cards phân bố đều
11. `align-items:stretch` → card children cùng cao
12. Card layout: text 60% + image 40%, flex-row
13. Features = flex-column stack, KHÔNG grid 2x2
14. Grid CHỈ cho 2x2 details: `grid-template:1fr 1fr / 1fr 1fr`
15. Decoration luôn `position:absolute`
16. Z-index: 0=bg → 1=deco → 2=frame → 3=content
17. BG layers: `position:absolute;inset:0`
18. `overflow:hidden` trên page, panels, cards, text containers — TẤT CẢ
19. `* { box-sizing: border-box }`
20. Page: `width:279.4mm; height:215.9mm`
21. `page-break-after:always` giữa page 1 và 2
22. Content wrapper: `position:relative; z-index:3`
23. Panel: `height:100%`
24. Dùng flex/grid, KHÔNG block → tránh margin collapse
25. Image containers: fixed width+height, KHÔNG `aspect-ratio`
26. Cover image: `max-height:55%`
27. Cover panel: `align-items:center; justify-content:center`
28. Features panel: `align-items:flex-start` (left-aligned)
29. Contact-left padding: `10mm 10mm 10mm 14mm` (nhiều trái hơn — gần mép cắt)
30. Border-radius: 6px cards, 12px containers, 50% circles, 16px pills

## B. TYPOGRAPHY (31–55)
31. Size: 56pt product > 24pt section > 14pt card title > 10pt body
32. Weight: 900 product > 800 section > 700 card > 400 body
33. Opacity: 1.0 primary > 0.88 subtitle > 0.78 muted > 0.55 faint
34. Color: white titles + accent card titles + muted body + faint metadata
35. `text-transform:uppercase` cho product name, section title, card title
36. `letter-spacing:1-2px` khi uppercase
37. Line-height: titles 1.1-1.3, body 1.5-1.6, small 1.4
38. Font: `'Segoe UI', -apple-system, BlinkMacSystemFont, Roboto, Arial, sans-serif`
39. `.clamp-2/.clamp-3/.clamp-4` = `-webkit-line-clamp` control overflow
40. `text-overflow:ellipsis` kết hợp clamp
41. `font-style:italic` cho card header, badge, metadata
42. Numbers zero-padded: "01", "02", "03"
43. Số lớn 24-28pt trong circle/rect thay icon
44. Text containers: `max-width:95%`
45. `text-align:center` CHỈ cho cover + grid cells
46. `text-align:left` default cho features, details, body
47. Word budget: Cover ≤20w, Features 80-150w, Details 100-180w, Contact ≤35w
48. Feature title: 3-5 words
49. Description: 15-40 words, 2-3 dòng
50. Bullets: `▸` hoặc colored-dot + single-line text
51. Vietnamese: dấu đầy đủ, font sans-serif Unicode
52. Tránh orphan words (1 từ lẻ dòng cuối)
53. Color-coded: green=positive, red=negative, orange=neutral
54. Sub-bullet: `margin-left:5mm` + smaller font
55. KHÔNG mix font-size cho cùng 1 level (VD: 12pt và 13pt)

## C. COLOR & THEME (56–80)
56. 60-30-10: 60% dominant(bg) + 30% secondary + 10% accent
57. Dual accent: cyan `#00B7C7` + gold `#FFC233`
58. CSS vars: `--bg-primary, --bg-secondary, --accent-cyan, --accent-gold, --text, --text-muted, --text-faint`
59. Dark palette: `#061A3A → #0A2A57 → #0D2550` (3 navy tones)
60. Light palette: `#FFFFFF → #F5F7FA → #E8EDF2`
61. Section titles = accent-gold, card titles = accent-cyan
62. Muted: `rgba(255,255,255,0.78)` dark / `rgba(0,0,0,0.72)` light
63. Faint: `rgba(255,255,255,0.55)` metadata, copyright
64. Card borders: accent-cyan `opacity:0.25-0.30`
65. BG: `radial-gradient(circle at 25% 30%, c1, c2, c3)`
66. Gradient stops: 0% lightest → 55% mid → 100% darkest
67. Ambient glow: accent color `opacity:0.08-0.12`
68. Gold CHỈ cho: section titles, number badges, corner ornaments, scan brackets
69. Cyan cho: card titles, icon containers, frame elements, bullet dots
70. White cho: product name, body text, descriptions
71. Không pure black → `#04122B`
72. Không pure white bg → `#F5F7FA` hoặc `#FAFBFC`
73. Card bg dark: `rgba(255,255,255,0.03)`
74. Card border: `rgba(255,255,255,0.06)`
75. Không hover/active/focus states (print)
76. Opacity system: 0.04, 0.08, 0.12, 0.18, 0.25
77. Cyan+Gold = color-blind safe
78. Icon circle gradient: `linear-gradient(135deg, #1A6BA8, #0E4D7A)`
79. Feature cards: bg gần transparent, border nhẹ
80. Section title pill: `border:1.5px solid accent` + no fill

## D. COMPONENTS (81–110)
81. Feature card: [Number badge] + [Title+Desc column] + [Optional image]
82. Number badge circle: `40px; border-radius:50%; border:2px solid accent` (outline)
83. Number badge rect: `padding:2mm 3mm; border-radius:4px; background:accent` (filled)
84. Feature card border: `1.5px solid accent-gold`
85. Feature card bg: `rgba(255,255,255,0.03)` + `border:1px solid rgba(255,255,255,0.06)`
86. Feature image: 80px wide × full height, `border-radius:6px 0 0 6px`, `object-fit:cover`
87. Contact icon circle: 38px, `background:rgba(accent,0.20); border:1px solid rgba(accent,0.30)`
88. Contact icon = inline SVG 20×20, `fill:var(--accent-cyan)` — KHÔNG external images
89. Contact item: flex-row [icon 38px] + [text], gap 4mm, center
90. QR container: 44px white square, border-radius:3px, nền #FFFFFF
91. Badge pill: `padding:2mm 4mm; border-radius:16px; linear-gradient(90deg,...)`
92. Section title pill: `border:1.5px solid accent; border-radius:8px; padding:3mm 6mm`
93. Cover frame: scan brackets SVG (4 corners) + scan line + glow
94. Scan brackets: L-shaped, `stroke:accent-gold; stroke-width:2.5; stroke-linecap:round`
95. Bullet item: dot 8px accent-cyan + text, gap 3mm
96. Card header bar: `padding:4mm 5mm; border-bottom:1px solid rgba(accent,0.15)`
97. 2×2 grid card: `grid-template:1fr 1fr / 1fr 1fr; gap:0` + thin borders
98. Grid cell: `flex-column; align-items:center; padding:4mm 3mm`
99. Grid cell borders: `border-right` + `border-bottom` → cross pattern
100. Logo: fixed 48-76px, `object-fit:contain`
101. Brand bar: flex-row [Logo 48px] + [Name 28pt] + [Edition gold], gap 4mm
102. Body text: `10pt; color:text-muted; line-height:1.6; margin-bottom:5mm`
103. Copyright: `9pt; color:text-faint; line-height:1.4`
104. Media icons: 24px dưới tagline
105. Feature image phải LIÊN QUAN đến feature đó
106. Mix variant A (text-only) + variant B (có image) → rhythm
107. Card: `flex:1` trong column → auto stretch
108. Card: `min-height:0` + flex:1 + overflow:hidden
109. Image radius match card: `6px 0 0 6px`
110. Title clamp-2, Desc clamp-3/clamp-4

## E. VISUAL HIERARCHY (111–130)
111. Size → importance: 56pt > 24pt > 14pt > 10pt
112. Accent color trên dark bg → focal point
113. Weight 900 vs 400 → distinction cùng size
114. Position: top-left → bottom-right (Z cover, F features)
115. Numbers 01→02→03 → forward momentum
116. Border = unit boundary (Gestalt proximity+closure)
117. Gap giữa cards > gap trong card → 2 hierarchy levels
118. Gold number on dark bg → max contrast → eyes first
119. 5 cards cùng layout → brain nhận pattern
120. Card variant B giữa variant A → phá pattern = chú ý
121. Padding = breathing room, không phải wasted space
122. Titles cùng left-align, numbers cùng size → order
123. 4 bg layers + ornaments + content = visual depth
124. Opacity 1.0/0.78/0.55 → 3 text levels
125. 56pt vs 10pt = 5.6x ratio → dramatic scale
126. Small icon bên feature → visual cue chủ đề
127. Gold=important, Cyan=interactive, White=content, Faint=secondary
128. Section title trong bordered pill = authority
129. 4 brackets + scan line = tech/precision vibe
130. Multi-point radial gradients → organic depth

## F. SPACE MANAGEMENT (131–155)
131. Không dead space >15% chiều cao page
132. `flex:1` → tự chiếm space thừa
133. `space-between` → cards phân bố đều
134. Image: `width:100%; height:100%; object-fit:cover`
135. Text wrap → fill width tự nhiên
136. 10-14mm padding = safe area
137. Border 1.5-2px → visual weight
138. Gradient `inset:0` → không pixel blank
139. Corner ornaments fill 4 góc
140. Grid 18mm + dots 14mm → bg không trống
141. Circles/diamonds ở vị trí strategic
142. Scan brackets frame cover image
143. Badge/pill fill bottom cover
144. QR+copyright fill bottom contact
145. Section title bar fill top features
146. 2-3 paragraphs fill mid (brand↔card)
147. 7-8 bullets fill bottom details
148. Alternating heights: A shorter + B taller
149. 4-5 features, adjust theo content length
150. Sparse → enlarge; Dense → reduce font, tighten
151. Gap (giữa cards) < Padding (trong card)
152. Image 40% width fills right side card
153. Cover vertical center → space đều trên/dưới
154. Contact: `justify-content:center`
155. `space-between` hoặc `gap:3mm` → browser tính chính xác

## G. IMAGE & ICON (156–175)
156. Icons = accents ~40px, KHÔNG focal point
157. Cover image lớn 55% panel height, centered
158. Feature images: 80px, contextual, not generic
159. Contact icons = inline SVG, CSS variables cho color
160. Logo: `object-fit:contain` LUÔN
161. Icon circle: 38-46px gradient bg + 20-24px icon inside
162. Outline cho number badges, Filled gradient cho icon containers
163. Image radius match card: `6px 0 0 6px`
164. DALL-E: "flat illustration", "vector style" — KHÔNG "3D"/"isometric"
165. Feature images có thể grayscale/muted
166. TẤT CẢ icons cùng style (line art HOẶC filled)
167. SVG cho geometric: polygons, waves, circles, brackets
168. Image chứng minh feature (evidence, không decoration)
169. Portrait cho feature cards, landscape cho cover
170. HTML phải hoạt động visual kể cả images broken
171. Pipeline embeds DALL-E as `data:image/png;base64,...`
172. DALL-E 1024px cho 80px container = waste → resize
173. KHÔNG emoji (📍🔒📧) — dùng SVG hoặc DALL-E
174. Icon fill/stroke match CSS variable, không hardcode hex
175. Details top: 2 images side-by-side

## H. BORDER & FRAME (176–190)
176. Card border = unit boundary
177. Feature cards: `1.5px solid accent-gold`
178. Grid card: `1.5px solid rgba(accent-cyan,0.30)`
179. Grid internal: `border-right` + `border-bottom` cross
180. Corner ornaments: gradient lines horizontal+vertical
181. Horizontal rules: `linear-gradient(to right, transparent, accent 25%, accent 75%, transparent)`
182. Center divider: `left:50%; width:1px; linear-gradient(to bottom, transparent, accent, transparent)`
183. Circle ornaments: `1.5px solid rgba(accent,0.25); border-radius:50%`
184. Diamond ornaments: `1px solid rgba(accent,0.15); transform:rotate(45deg)`
185. Glow line: `linear-gradient(90deg, transparent, accent, transparent); filter:blur(0.4mm)`
186. Card header: `border-bottom:1px solid rgba(accent,0.15)`
187. Max: 2px feature cards, 1.5px containers, 1px internal
188. Mép page opacity 0.20, center opacity 0.30
189. Cards rounded 6px, ornaments sharp 0px, badges 50%
190. TẤT CẢ borders `solid` — không dashed/dotted/double

## I. BACKGROUND (191–200)
191. 4-layer system: base gradient + ambient glow + grid + dots
192. Base: `radial-gradient(circle at 20% 20%, lighter 0%, mid 55%, darkest 100%)`
193. Glow: `radial-gradient(circle at 75% 45%, rgba(accent,0.12) 0%, transparent 50%)`
194. Grid: `linear-gradient(to right, rgba(white,0.06) 1px, transparent 1px)`, size 18mm
195. Dots: `radial-gradient(rgba(white,0.3) 1px, transparent 1.2px)`, size 14mm, offset 6mm 8mm
196. Opacity cascade: Base 1.0, Glow 1.0, Grid 0.12, Dots 0.14
197. Dot offset từ grid → không trùng intersections
198. Wave SVG 3 paths (cyan/white/teal) ở bottom page
199. Polygon shards SVG (3-4 triangles) ở góc trái
200. TUYỆT ĐỐI không photo backgrounds — SOLID gradients only

## J. PRINT (201–215)
201. `@page { size: 279.4mm 215.9mm; margin: 0 }`
202. Page dimensions = mm, internal = px hoặc mm
203. Không box-shadow (không in được) → dùng borders
204. `overflow:hidden` — content vượt page = cắt khi in
205. Mỗi page = `<section class="page">`
206. `page-break-after:always` trừ page cuối
207. Không hover/animation (print)
208. Text min 9pt, high contrast cho 300dpi
209. Safe zone: printer bleed 3-5mm → padding 10mm+
210. System fonts only (Segoe UI, Arial) — không Google Fonts
211. rgba overlays render khác trên mỗi printer → prefer solid
212. Bifold = 2 pages = 4 panels — không thêm page
213. 4 panels cùng style system (colors, fonts, spacing)
214. QR luôn nền trắng `#FFFFFF`
215. Copyright: 9pt, text-faint, góc dưới

## K. ANTI-PATTERNS (216–230)
216. NO photo wallpaper behind text — murky, unreadable
217. NO `backdrop-filter:blur` — foggy haze
218. NO glassmorphism — unreadable text
219. NO CSS-generated illustrations — amateurish
220. NO emoji in print — render khác trên mỗi device
221. NO conflicting word counts giữa planning và page prompt
222. NO hardcoded hex trong SVG — dùng `var(--accent)`
223. NO placeholder text: "[Logo]", "[—]", "PLACEHOLDER"
224. NO duplicate content — company name TỐI ĐA 3 lần
225. NO invisible content — kiểm tra contrast ratio
226. NO 1024px images trong 80px containers
227. NO mixed alignment trong cùng panel (trừ cover)
228. NO float layout — dùng flex/grid
229. NO `!important` — fix specificity
230. NO `@import url('fonts.googleapis.com')` — fail offline/print

## L. RELATIONSHIPS (231–250)
231. Number+Title CÙNG HÀNG → 1 unit
232. Title bold+accent → Desc regular+muted → 2 info levels
233. Image CHỨNG MINH feature, không decoration
234. Border = unit boundary, padding = breathing room
235. 01→02→03 → reading momentum
236. 5 cards cùng layout → pattern recognition
237. Card B phá monotony → refresh attention
238. Gold/cyan trên dark = max contrast → eyes first
239. 56pt vs 10pt = 5.6x ratio → importance signal
240. Gap lớn = separate groups, gap nhỏ = same group (Gestalt)
241. Top=hook, Middle=substance, Bottom=action
242. Cover(who) → Features(what) → Details(how) → Contact(where)
243. Navy+cyan=tech, Green+gold=nature, Blue+white=medical
244. Heavy/uppercase=authoritative, Light=friendly, Italic=elegant
245. Balanced density=professional, sparse=empty, dense=cluttered
246. Same colors+fonts+spacing = brand trust
247. Grid=organized, freeform=creative
248. Scanner overlay = "công nghệ cao"
249. Bullets=easy scan, paragraphs=harder
250. Circle with icon = capability indicator

## M. SPACE FILL DETAILS (251–270)
251. Panel = flex-col container, sections flex:1 hoặc shrink:0
252. Top(title) fixed `flex-shrink:0`
253. Bottom(copyright) fixed `flex-shrink:0`
254. Middle(content) elastic `flex:1` → chiếm TẤT CẢ giữa top/bottom
255. Cards `flex:1` trong content → chia đều
256. Image `height:100%` → stretch theo card
257. Text wrap + clamp → fill width, cut khi dài
258. Gap cố định 3mm → predictable spacing
259. Safe area cố định 10-14mm
260. Border 1.5px + padding 4mm → "đầy" hơn
261. Corner ornaments fill 4 góc page
262. Ambient glow → middle page không flat
263. Wave SVG bottom 20% → visual interest
264. Polygon shards left 50% → depth
265. Dot overlay → không pixel truly blank
266. Grid overlay → structured feel
267. Badge dưới cover image → bottom anchor
268. QR dưới contact → bottom anchor
269. Section title ở top → top anchor
270. Body text giữa brand header và card → mid filler

## N. CONTENT INTELLIGENCE (271–295)
271. Feature scoring 1-10: 9-10=MUST, 7-8=nên, 5-6=nếu chỗ, ≤4=SKIP
272. Auto detect: báo giá(ĐVT/ĐƠN GIÁ), spec, proposal, marketing, raw
273. Báo giá → extract capabilities, IGNORE prices
274. Spec→Marketing: "Hỗ trợ mp3/mp4" → "Phân tích đa phương tiện"
275. Platform: "Win/Linux/macOS" → "Đa nền tảng"
276. Lists: "FB, IG, TikTok, Twitter..." → "15+ mạng xã hội"
277. How→What: "Sử dụng AI để..." → "AI phân tích tự động"
278. 5+ bullets → 2-3 key highlights
279. Compress: <300w light edit, 300-800w condense, 800-2000w distill, 2000+ executive summary
280. Elevator pitch: 1) Core promise 15w, 2) Audience, 3) Unique value
281. 4 levels: title(3-6w) → tagline(8-15w) → short(20-35w) → full(40-80w)
282. LIGHT→tagline+short, NORMAL→title+short, DENSE→title+tagline
283. NEVER include: prices, VAT, codes, employee names, deadlines
284. "Phân tích video" = "Phân tích nội dung video" → merge
285. Panel ownership: product_name→cover, company→contact, features→features, details→details
286. Bifold MAX: 4 features (left) + 3 details (right)
287. 7+ modules → SELECT top 3-4 by impact
288. Marketing tone, avg 15-25 words/sentence
289. BAD: "Thu thập tự động dữ liệu mạng xã hội, phân tích hành vi nghi vấn..."
290. GOOD: "Giám sát mạng xã hội tự động. Phân tích hành vi theo đối tượng."
291. Cover ≤20w: product name + tagline + 2-3 key points
292. Contact ≤60w: company + contact info ONLY
293. Features 80-150w: 3-4 features × 20-40w
294. Details 100-180w: 2-3 sections × 30-60w
295. Total brochure 300-500w (real avg 492w, 246w/page)

## O. READING FLOW (296–315)
296. Story arc: Cover=HOOK → Contact=TRUST → Features=WHAT → Details=HOW
297. Cover: curiosity+authority, HIGH intensity, BOLD+LARGE
298. Features: confidence+clarity, MEDIUM intensity, STRUCTURED
299. Details: understanding+trust, MEDIUM-LOW, READABLE
300. Contact: action+reassurance, CALM, CLEAN+DIRECT
301. Z-pattern: feature-heavy → TL→TR→BL→BR
302. F-pattern: text-heavy → top bar → left col → occasional right
303. Gutenberg: brand/lifestyle → primary→strong fallow→weak fallow→terminal
304. Centered: single product → hero center, info radiates outward
305. Visual weight: product name:10, hero:9, section:7, card:5, body:3, contact:2, deco:1
306. Cover balance: 60% top (hero+title), 40% bottom (tagline+bullets)
307. Features balance: even — each card ≈ same weight
308. Details balance: 30% top (title), 70% content
309. Contact balance: 40% top (logo), 30% mid (info), 30% bottom (QR)
310. Cross-page: P1 weight ≈ P2 weight
311. Vertical: Top=hook → Middle=substance → Bottom=action
312. Panel progression: Cover(WHO) → Features(WHAT) → Details(HOW) → Contact(WHERE)
313. 01→02→03 → forward momentum
314. Scan brackets = tech/precision vibe
315. Multi-point radial gradients → organic depth

## P. FIGMA→HTML (316–330)
316. Auto Layout horizontal → `display:flex; gap:Xpx`
317. Auto Layout vertical → `display:flex; flex-direction:column; gap:Xpx`
318. Grid → `display:grid; grid-template-columns/rows`
319. Fixed position → `position:absolute; top:X; left:X`
320. Fill container → `width:100%; height:100%`
321. Hug contents → `width:fit-content` / `inline-flex`
322. Clip content → `overflow:hidden`
323. Constraints → `top/right/bottom/left` or `flex-grow/shrink`
324. Padding → CSS padding EXACT same values
325. Component instance → reusable HTML structure
326. Layer tree → DOM nesting mirrors exactly
327. Frame = `<div>` with layout properties
328. CSS achievable: gradients, borders, shadows, simple shapes
329. Needs real images: photos, 3D, complex icons, charts
330. Designer mindset: hiểu INTENT — eye flow, mood, hierarchy, grouping

## Q. DESIGN TOKENS (331–345)
331. Spacing xs=4px: icon↔label, inline
332. Spacing sm=8px: bullet↔text, compact padding
333. Spacing md=12px: card↔card, components
334. Spacing lg=16px: section↔section, heading↔content
335. Spacing xl=24px: major separators
336. Spacing xxl=32px: panel padding inner
337. Spacing xxxl=48px: page-level margins
338. NEVER arbitrary values (13px, 17px, 23px) — stick to scale
339. Shadow sm: `0 1px 3px rgba(0,0,0,0.08)` (subtle)
340. Shadow md: `0 4px 12px rgba(0,0,0,0.1)` (cards)
341. Shadow lg: `0 8px 24px rgba(0,0,0,0.15)` (hero)
342. Shadow xl: `0 12px 32px rgba(0,0,0,0.2)` (cover)
343. Shadow glow: `0 0 20px rgba(accent,0.3)` (highlight)
344. Border-radius: sm=4px, md=8px, lg=12px, xl=16px, pill=999px
345. Type scale: Display 44-50pt → H1 28-36pt → H2 18-22pt → H3 13-16pt → Body 10-11pt → Caption 8.5-9pt → Mini 7.5-8pt

## R. INDUSTRY PRESETS (346–360)
346. Security: dark, Dark Teal/Navy, Space Grotesk, sharp 4-8px, minimal deco
347. Healthcare: light, Light Clean, DM Sans, rounded 12-16px, whitespace
348. Education: light, Light Warm, DM Sans/Outfit, bright accents, 8-12px
349. Technology: LIGHT DEFAULT (tech≠dark!), Light Clean/Navy, Space Grotesk/Inter
350. Finance: light, Navy Corporate, Montserrat/Playfair, stable premium
351. Travel: light, Light Warm, Outfit/DM Sans, warm inviting
352. Agriculture: light, Light Warm, DM Sans, sustainable
353. E-commerce: light, Light Clean, Inter/DM Sans, dynamic
354. Dark Teal: #040c1c→#0d2645, accent #00d4c0
355. Dark Blue: #050a1a→#0a1e4a, accent #3b82f6
356. Light Clean: #f8fafc→#ffffff, accent #0ea5e9
357. Light Warm: #fffbeb→#ffffff, accent #d97706
358. Navy Corporate: #0f172a→#1e293b, accent #06b6d4
359. Default = LIGHT trừ khi user yêu cầu dark hoặc industry=security
360. Auto-detect keywords: "bảo mật"→security, "y tế"→healthcare, etc.

## S. VARIATION (361–375)
361. 10 palettes: Dark Teal/Blue/Purple/Red/Gold, Light Clean/Warm, Dark Green, Navy, Midnight
362. 8 layouts: Standard, Centered Hero, Full-bleed, Split, Top Hero, Asymmetric, Minimal, Magazine
363. 6 fonts: Inter, Playfair+Source Sans, Space Grotesk, Montserrat, DM Sans, Outfit
364. 10×8×6 = 480 unique combinations
365. Mỗi variation PHẢI khác ≥2 trong: palette, layout, typography
366. NEVER 2 versions chỉ khác opacity/size nhỏ
367. Validate diversity mỗi 50 iterations
368. Standard: text-left hero-right / cards-left text-right
369. Centered Hero: hero-center text-bottom / cards-grid-3x2
370. Full-bleed: hero-fullbleed overlay / text-top cards-bottom
371. Split 50/50: left-dark right-light
372. Asymmetric: hero-60 text-40 / sidebar-30 content-70
373. Minimal: center-all large-type / single-column
374. Magazine: full-image overlay-text / masonry-grid
375. Selection: image-rich→B, text-heavy→A, many short→C(icon grid)

## T. AI IMAGE (376–395)
376. Style = Shutterstock/Getty photography, NOT AI art
377. Specify lens: "85mm", "35mm wide", "Canon EOS R5"
378. Specify lighting: "golden hour", "soft natural", "blue ambient"
379. Specify composition: "shallow DOF", "clean composition", "top-down"
380. AVOID: "cinematic", "futuristic", "abstract digital", "glowing"
381. FORBIDDEN: "dashboard", "screenshot", "UI", "interface", "mockup"
382. FORBIDDEN: "showing text", "with labels", "with data"
383. End prompt: "without any text or letters"
384. Logo: "[product] logo, modern minimalist, [colors], vector, transparent bg"
385. Hero: atmospheric scene, NOT product mockup
386. Feature icon: "flat icon, single concept, clean bg, [colors]"
387. Content image: "product photography, clean bg, studio lighting"
388. KHÔNG "3D", "isometric", "render" → "flat illustration", "vector style"
389. 1024px cho 80px container = waste → resize trước embed
390. Final HTML: `data:image/png;base64,...`
391. HTML phải hoạt động kể cả images broken (gradient bg fallback)
392. ALL wallpaper DISABLED — solid gradients only
393. DALL-E images as `<img>` INSIDE cards, NOT panel backgrounds
394. Placeholders: `__AI_IMAGE_logo__`, `__AI_IMAGE_page1_left__`, etc.
395. QR CHỈ khi real website URL exists

## U. VISUAL QA (396–415)
396. 12 categories: Background, Typography, Layout, Color, Images, Content, Print, Cards, Panel, Overall, Design Patterns, Comparative
397. 300+ criteria total, 10-25 per category
398. Scoring: BG 15 + Typo 20 + Layout 15 + Color 10 + Images 10 + Content 10 + Print 5 + Cards 5 + Panel 5 + Overall 5 = 100
399. WCAG AA: body 4.5:1, headings 3:1 — NEVER gray-on-gray
400. ALL cards SAME height, width, text length (±1 line)
401. Grid alignment: elements snap to common vertical lines
402. First impression: "professional" not "amateur"
403. Client test: hand to CLIENT without embarrassment?
404. Benchmark: pass as Canva Pro template
405. No element screams "AI-generated"
406. Every design choice feels deliberate
407. VQA before DALL-E = broken images = penalized score
408. VQA token: max_completion_tokens 4000-16000
409. RL loop: page N screenshot → Vision → feed into page N+1
410. Auto score ≠ visual quality (auto 85 nhưng visual 30)
411. Density: `(words×100)/area` → target 70-80%
412. Vietnamese: `line-height ≥ 1.5` cho body (dấu cần space)
413. Font min: NEVER <8pt body, NEVER <7.5pt anywhere
414. Same margins all edges
415. Section separators: all borders OR all space OR all lines — NOT mixed

## V. POST-PROCESSING (416–430)
416. Step 1: `_embed_ai_images()` → replace `__AI_IMAGE_*__` with base64
417. Step 2: `_strip_photo_backgrounds()` → remove background-image ALL panels
418. Step 3: `_inject_qr_code()` → QR from qrserver (if real URL)
419. Step 4: `_cleanup_placeholders()` → strip "[Logo]", "[—]", "Vui lòng cập nhật"
420. Step 5: `_truncate_sentences()` → cap to brochure length
421. Step 6: `_inject_missing_css()` → page size, overflow, typography (LAST)
422. Steps MUST run in this EXACT sequence
423. Wallpaper injection SKIPPED for ALL panels
424. Dark theme detection: check `--bg:` CSS vars in `:root`, NOT inline hex
425. Empty div protection: `<!-- wallpaper -->` comment prevents cleanup
426. Icon normalization: •, ⟡, 📍, CSS classes → backend handles ALL
427. Placeholder patterns: "Vui lòng cập nhật", "Phần này trả lời" → stripped
428. CSS units: internal=px, page=mm — NEVER gap:6mm
429. (Planned) SVG injection: scan icon containers → inject SVG by content type
430. (Planned) Dual accent: if 1 accent → inject second on section titles

## W. EVIDENCE-BASED LEARNINGS (431–450)
431. GPT-5.2 ALWAYS refactors inline→CSS classes (~40-49). Text instructions CANNOT prevent.
432. CSS class count ≠ quality: 15c(49 classes)=54pts, 15d(39)=52pts
433. SVG = #1 quality gap: reference=14 SVGs, outputs=0
434. Gold accent always lost: LLM uses only cyan → monotone
435. Gradient circles missing: reference=8, outputs=0-1 → flat icons
436. Feature illustrations absent: reference has 80px SVG scenes, output=empty
437. Solid bg >> photo bg: EVERY iteration proves this
438. VQA before DALL-E = unfair: broken `<img>` → -10-20 pts
439. Balanced content density → higher scores
440. Template engine best fix: LLM→JSON only, Python→HTML
441. "COPY VERBATIM" + 9 rules → 49→39 classes. Minimal effect.
442. 3-role pipeline works: Role1+2 parallel → Role3 sequential
443. Fixed grid templates + per-card DALL-E = best results
444. Features=4 images + Details=3 images → visual interest
445. Iter15c breakthrough: fixed grid + per-card images + dark gradients = VQA +42%
446. No wallpaper ANY panel: solid bg + content `<img>` inside cards
447. Dark theme detection bug: CSS vars not matched by old hex regex
448. SSE heartbeat required: DALL-E timeout → ConnectionResetError
449. Python module caching: code changes require server restart
450. Print: no box-shadow → borders for depth
