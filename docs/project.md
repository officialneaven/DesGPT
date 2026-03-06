# Project: AutoDocument — AI Design Studio

## I. Overview

### Goals
- **Primary**: AI-powered design studio tạo brochure HTML/PDF chuyên nghiệp từ text + reference images
- **Secondary**: Template Builder (Fabric.js canvas editor) — thiết kế trực tiếp, AI-assisted
- **Tertiary**: Video production pipeline (image → audio → video → merge → YouTube)
- **Current Focus**: Design AI — nâng cấp Builder thành công cụ thiết kế AI-first (swatch system, component library, AI content fill, smart color)

### Tech Stack
| Layer | Technology |
|-------|-----------|
| Backend | Python 3.11+, FastAPI, SQLite, OpenAI GPT-5.2 |
| Frontend | React 18+, TypeScript, Vite, Tailwind CSS, Fabric.js |
| VLM (Local) | Qwen3-VL-2B via Ollama (localhost:11434) |
| AI Services | GPT-5.2 (content+page gen), DALL-E 3 (images), Qwen3-VL (design analysis) |
| PDF | xhtml2pdf (pure Python), jsPDF (client-side) |
| Deployment | Docker, nginx |

### Structure
```
AutoDocument/
├── backend/                    # FastAPI server
│   ├── main.py                 # API routes (brochure, builder, VLM health)
│   ├── brochure.py             # 3-role brochure pipeline (2100+ lines)
│   ├── vlm_client.py           # Qwen3-VL local client + GPT-5.2 fallback
│   ├── database.py             # SQLite session management
│   ├── pdf_renderer.py         # HTML→PDF conversion
│   └── sessions/               # Brochure output storage + SQLite DB
│       └── {session_id}/
│           ├── brochure.html
│           ├── canvas.json
│           ├── img/            # AI-generated images (1.png, 2.png, ...)
│           └── screenshots/
├── frontend/                   # React SPA
│   └── src/
│       ├── api/                # API clients
│       │   ├── brochure.ts     # Brochure generation + builder APIs
│       │   └── client.ts       # Axios instance
│       ├── components/
│       │   ├── layout/         # MainLayout, Sidebar, PageHeader
│       │   ├── brochure/       # BrochureConfigPanel, Preview, Actions, Upload
│       │   └── shared/         # StatusBadge, GlowButton, ExpandableSection
│       ├── builder/            # Template Builder (35 files)
│       │   ├── TemplateBuilder.tsx    # Main page (3-panel layout)
│       │   ├── BuilderCanvas.tsx      # Fabric.js canvas + rulers + guides
│       │   ├── builderStore.ts        # Zustand state (canvas, tools, layers, pages)
│       │   ├── builder.types.ts       # Types (ActiveTool, PaperSize, etc.)
│       │   ├── BuilderToolbar.tsx     # 11 drawing tools + zoom + snap
│       │   ├── PropertiesPanel.tsx    # Right panel (transform, appearance, text, image)
│       │   ├── LayerPanel.tsx         # Left panel (pages + layer tree)
│       │   ├── AppearanceSection.tsx  # Fill (solid/linear/radial), Stroke, Opacity
│       │   ├── ColorPicker.tsx        # HSV picker + hex + page swatches
│       │   ├── GradientEditor.tsx     # Color stops + angle + type
│       │   ├── TextSection.tsx        # Font, size, weight, style, alignment
│       │   ├── AIImageModal.tsx       # DALL-E prompt → generate image for slot
│       │   ├── ExportModal.tsx        # Export .art/HTML/PNG/JPEG/SVG/PDF + Import
│       │   ├── canvasToHtml.ts        # Canvas→HTML converter
│       │   ├── templateIO.ts          # .art format (ZIP) + HTML import/export
│       │   └── ... (20 more support files)
│       ├── hooks/              # useBrochureGeneration (SSE pipeline)
│       ├── pages/              # BrochureGenerator, TemplateBuilder
│       ├── types/              # TypeScript interfaces
│       └── utils/              # Constants, paper sizes
├── skills/                     # Knowledge & workflow definitions
│   ├── brochure_roles.yaml     # LLM workflow (1992 lines, 12 sections)
│   ├── design_system_prompt.md # 450-rule condensed design system (injected into pipeline)
│   └── modes.bundle.v6.yaml   # Multi-agent protocol (9 roles, flow DAG)
├── templates/                  # Reference brochure templates
│   └── generate_new/          # Skeleton HTML templates
├── docs/                      # Project documentation
├── tests/                     # Test outputs + improvement notes
│   ├── imprv_notes.md         # 450 design mechanisms (A→W)
│   └── 3role_output/          # Pipeline iteration outputs
└── canvatoHTML/               # Canva→HTML conversion experiments
```

### 3-Role Brochure Pipeline Architecture
```
┌─────────────────────────────────────────────────┐
│ ROLE 1: Design Analyst (Qwen3-VL local)         │ ← PARALLEL
│ Input: reference_images → Output: DesignMatrix   │
│ Fallback: GPT-5.2 Vision if VLM unavailable      │
├─────────────────────────────────────────────────┤
│ ROLE 2: Content Analyst (GPT-5.2)               │ ← PARALLEL
│ Input: raw content → Output: ContentPlan JSON    │
│ Includes: doc type detection, semantic dedup     │
├─────────────────────────────────────────────────┤
│                 ↓ WAIT FOR BOTH ↓               │
├─────────────────────────────────────────────────┤
│ ROLE 3: Design Dev (GPT-5.2)                    │ ← SEQUENTIAL
│ Input: Dynamic prompt (Role1 + Role2 + 450 rules)│
│ Output: HTML pages per page_plan                 │
├─────────────────────────────────────────────────┤
│ POST-PROCESSING                                  │
│ 1. AI Images (DALL-E 3) → base64 embed          │
│ 2. Strip photo backgrounds                       │
│ 3. Inject QR code (if website)                   │
│ 4. Cleanup placeholders                          │
│ 5. Truncate long sentences                       │
│ 6. Inject missing CSS (page size, overflow)      │
└─────────────────────────────────────────────────┘
```

### Template Builder Architecture
```
┌──────────────────────────────────────────────────────┐
│                    TemplateBuilder                     │
├────────────┬─────────────────────────┬───────────────┤
│ LayerPanel │    BuilderCanvas        │ PropertiesPanel│
│ (240px)    │    (Fabric.js)          │ (280px)        │
│            │                         │                │
│ ┌────────┐ │  ┌──────────────────┐  │ ┌────────────┐│
│ │ Pages  │ │  │  Rulers          │  │ │ Transform  ││
│ │ [+]    │ │  │  ┌────────────┐  │  │ │ Alignment  ││
│ │ p1     │ │  │  │  Canvas    │  │  │ │ Appearance ││
│ │ p2     │ │  │  │  (Paper)   │  │  │ │ Text       ││
│ ├────────┤ │  │  │            │  │  │ │ Image      ││
│ │ Layers │ │  │  └────────────┘  │  │ │ Shadow     ││
│ │ [G][U] │ │  │  Smart Guides    │  │ │ Filters    ││
│ │ rect1  │ │  │  Grid Overlay    │  │ └────────────┘│
│ │ text1  │ │  └──────────────────┘  │                │
│ │ img1   │ │                         │ ┌────────────┐│
│ └────────┘ │  ┌──────────────────┐  │ │ PaperSize  ││
│            │  │ Toolbar (11 tools)│  │ │ SnapConfig ││
│            │  └──────────────────┘  │ │ ShapePreset││
│            │                         │ └────────────┘│
│            │  ┌──────────────────┐  │                │
│            │  │ PageBar (bottom) │  │                │
│            │  └──────────────────┘  │                │
└────────────┴─────────────────────────┴───────────────┘
```

### Builder Drawing Tools (11)
| Key | Tool | Description |
|-----|------|-------------|
| V | Select | Selection, move, resize, rotate |
| F | Frame | Container/artboard |
| R | Rectangle | Draw rectangles |
| E | Ellipse | Draw circles/ellipses |
| L | Line | Straight lines |
| A | Arrow | Lines with arrowheads |
| P | Polygon | Click points to draw custom shapes |
| N | Pen | Free-form drawing |
| T | Text | Add text blocks |
| I | Image | Import images/SVGs |
| H | Pan | Hand tool for canvas panning |

### API Endpoints
| Method | Path | Description |
|--------|------|-------------|
| **Brochure Generation** | | |
| POST | /api/brochure/generate | Generate brochure (SSE streaming) |
| POST | /api/brochure/edit/{id} | Edit existing brochure via prompt |
| GET | /api/brochure/view/{id} | Preview brochure HTML |
| POST | /api/brochure/pdf/{id} | Export to PDF |
| GET | /api/brochure/list | List all brochures |
| DELETE | /api/brochure/{id} | Delete brochure |
| **Content & Design** | | |
| POST | /api/brochure/extract-text | Extract text from .docx/.txt/.md |
| POST | /api/brochure/analyze-design | Vision API analysis of reference images |
| GET | /api/brochure/templates | Fetch skeleton templates |
| **Builder (Canvas)** | | |
| GET | /api/brochure/html-content/{id} | Get HTML + canvas JSON + images |
| POST | /api/brochure/ai-image/{id} | Generate AI image for slot |
| POST | /api/brochure/ai-image-undo/{id} | Restore previous AI image |
| POST | /api/brochure/save-canvas/{id} | Save canvas state + HTML |
| **VLM** | | |
| GET | /api/vlm/health | Check local Qwen3-VL status |

### Key Functions (brochure.py)
| Function | Role | Description |
|----------|------|-------------|
| `generate_brochure_html()` | Pipeline | Main entry — orchestrates all 3 roles |
| `call_vlm_design_analyst()` | Role 1 | Qwen3-VL local → DesignMatrix JSON |
| `analyze_design_structured()` | Role 1 fallback | GPT-5.2 Vision → DesignMatrix |
| `analyze_content_structured()` | Role 2 | GPT-5.2 → ContentPlan JSON |
| `_build_dynamic_prompt_for_dev()` | Role 3 prep | Merge Role1 + Role2 → dynamic prompt |
| `_build_page_prompt()` | Role 3 | Build system + user prompt for page gen |
| `_load_design_system_prompt()` | Knowledge | Load 450-rule design system from .md |
| `_build_layout_skeleton()` | Template | Generate wireframe skeleton for page |
| `_embed_ai_images_in_html()` | Post-proc | Replace __AI_IMAGE_*__ with base64 |
| `_inject_missing_css()` | Post-proc | Enforce page size, overflow, typography |
| `_visual_qa_page()` | QA | Screenshot → Vision API → score/feedback |

### Knowledge Injection Flow
```
brochure_roles.yaml ──→ _load_workflow()
                          ├── page_generation.task → system prompt base
                          ├── _get_design_layer_system() → 4-category layers
                          ├── _get_industry_design_preset() → 8 industry presets
                          ├── _get_narrative_flow() → story arc per panel
                          └── _get_css_components() → panel-specific CSS

design_system_prompt.md ──→ _load_design_system_prompt()
                              └── 450 rules appended to system prompt

Role 1 output ──→ DesignMatrix (colors, typography, layout, mood)
Role 2 output ──→ ContentPlan (pages, panels, content, images)
                    └── build_dynamic_design_spec() → CSS variables + spec block
```

### Database
- **Engine**: SQLite via `backend/database.py`
- **Location**: `backend/sessions/brochure.db`
- **Tables**: sessions (id, paper_size, status, html, canvas_json, timestamps)
- **Sessions**: `backend/sessions/{session_id}/` — HTML, images, screenshots, canvas state

### Export Formats (Builder)
| Format | Method | Status |
|--------|--------|--------|
| .art (ZIP) | saveArtFile() — manifest + canvas JSON + pages + assets | ✅ Working |
| HTML | canvasToHtml() — absolute-positioned elements | ⚠️ Gradient bug |
| PNG | exportRasterDataURL() — canvas rasterize | ✅ Working |
| JPEG | exportRasterDataURL() — with quality control | ✅ Working |
| SVG | canvas.toSVG() — Fabric.js native | ✅ Working |
| PDF | jsPDF + raster image | ⚠️ Not vector |
| ZIP | HTML + assets folder | ✅ Working |

### Import Formats (Builder)
| Format | Method | Status |
|--------|--------|--------|
| .art | loadArtFile() — full restore | ✅ Working |
| HTML | parseHtmlToElements() — basic parser | ⚠️ Limited (flat elements only) |
| SVG | fabric loadSVGFromString() | ✅ Working |
| JSON | canvas.loadFromJSON() | ✅ Working |

### Paper Sizes
| Key | Label | Dimensions (mm) |
|-----|-------|-----------------|
| a4-portrait | A4 Portrait | 210×297 |
| a4-landscape | A4 Landscape | 297×210 |
| a5 | A5 | 148×210 |
| dl | DL | 99×210 |
| bifold | Bifold | 279×216 |
| trifold | Trifold | 279×216 |
| custom | Custom | User-defined |

### Pipeline Protocol (v6.2)
- **Flow DAG**: BA → PM → [BE Dev, FE Dev] (parallel) → Integration → Vision Parser → QC → Reviewer → Deliver → PM close
- **Retry**: max 3 QC retries per pipeline, linear strategy
- **Safety**: Role isolation (BE≠FE), contract immutability, authorized signals only
- **Scaling**: PM auto-skips stages for simple tasks (L0-L2)
- **Loop control**: max 10 stage transitions, 30min stuck timeout

---

## II. Versions

### v1.0.0 — Brochure Generation Pipeline
**Status**: SHIPPED

**Features**:
- UNDERSTAND: Full brochure generation from text description + reference images
- ANALYZE: Vision analysis extracts design matrix (colors, typography, layout, mood)
- REASON: Planning LLM creates page-by-page content allocation
- SYNTHESIZE: Per-page HTML generation with AI images (DALL-E 3)
- CONCLUDE: Post-processing pipeline (6 stages), PDF export, session management

**Mods**: backend/main.py, backend/brochure.py, frontend/* (all components)

### v1.1.0 — Template Builder (Canvas Editor)
**Status**: SHIPPED

**Features**:
- UNDERSTAND: Fabric.js-based canvas editor with 11 drawing tools
- ANALYZE: Layer management (visibility, lock, reorder, group/ungroup)
- REASON: Properties panel (transform, appearance, text, image, shadow, filters)
- SYNTHESIZE: Multi-page support, page thumbnails, undo/redo (50 levels)
- CONCLUDE: Export 7 formats (.art, HTML, PNG, JPEG, SVG, PDF, ZIP), import 4 formats

**Mods**: frontend/src/builder/* (35 files), frontend/src/api/brochure.ts

### v1.2.0 — 3-Role Pipeline + VLM
**Status**: SHIPPED

**Features**:
- UNDERSTAND: Tách pipeline thành 3 roles (Design Analyst, Content Analyst, Design Dev)
- ANALYZE: Role 1 + Role 2 chạy song song (ThreadPoolExecutor), Role 3 sequential
- REASON: Qwen3-VL-2B local (Ollama) cho design analysis, GPT-5.2 fallback
- SYNTHESIZE: Dynamic prompt builder merges Role1 + Role2 output cho Role 3
- CONCLUDE: VLM health endpoint, graceful fallback, SSE progress updates

**Mods**: backend/vlm_client.py (NEW), backend/brochure.py (refactor), backend/main.py

### v1.3.0 — Design System Injection
**Status**: SHIPPED

**Features**:
- UNDERSTAND: 450 design mechanisms tổng hợp từ 15+ iterations, reference templates, YAML rules
- ANALYZE: Condensed format cho system prompt (~5500 tokens, giữ hết 450 ý)
- REASON: Auto-reload khi file thay đổi (file mtime cache)
- SYNTHESIZE: Inject vào _build_page_prompt() → system prompt cho Role 3
- CONCLUDE: Design rules enforce trực tiếp trong LLM prompt

**Mods**: skills/design_system_prompt.md (NEW), backend/brochure.py (loader + inject), tests/imprv_notes.md

### v1.4.0 — Design AI Studio [PLANNED]
**Status**: IN_PROGRESS

**Features** (planned):
- Swatch System: 400 solid colors + 400 gradient presets (all CSS gradient types)
- Component Library: Save groups → reuse across templates via drag-drop
- AI Content Fill: Select text/group → popup → AI generates content
- AI Image for shapes: Select Rectangle → AI generate → convert to image
- Smart Color Fill: AI suggests colors based on context + harmony rules
- Color Palette management: Named palettes, brand colors, industry presets
- Builder Sessions: 1 template = 1 session/file in builder_templates/
- "+" add-new pattern on ALL lists (pages, layers, swatches, shapes, fonts, strokes)
- Fix: Gradient export bug in canvasToHtml.ts
- Fix: Multi-page HTML export
- Fix: Font embedding in exports

**Known Bugs**:
- canvasToHtml.ts `colorToString()` returns '#cccccc' for ALL gradient objects
- HTML import only parses flat elements (no nested div, no CSS classes, no flex/grid)
- PDF export is raster-only (not vector — text not selectable)
- Group export rasterizes to PNG instead of preserving structure

---

## III. Task Board

### Active Pipelines

#### Pipeline: WF-004 / Design AI Studio v1.4.0 / Status: IN_PROGRESS / 2026-03-06 / AutoDocument

**Request**: Xây dựng hệ thống Design AI toàn diện cho Builder — swatch system (400+400), component library, AI content fill, smart color, builder sessions, fix export bugs. Ưu tiên: làm cái khó nhất, kết quả tốt nhất.

| Stage | Role | Status | Notes |
|-------|------|--------|-------|
| 1 | BA Analysis | ✅ DONE | Full audit 54 frontend files, 10 builder components deep-read, feature gap vs Figma/Canva, 14-item priority matrix |
| 2 | PM Planning | ✅ DONE | project.md updated, pipeline created, architecture designed |
| 3 | BE Dev | ⏳ PENDING | Fix canvasToHtml gradient bug, builder session API |
| 4 | FE Dev | ⏳ PENDING | SwatchData + SwatchPanel + Component Library + AI Content Fill |
| 5 | QC Review | 🔒 BLOCKED | Waiting for Dev stages |
| 6 | PM Review | 🔒 BLOCKED | Waiting for QC |

**Architecture Decisions**:
- Swatch data: Material Design + Tailwind palettes + curated gradients, stored in `swatchData.ts`
- Component library: JSON snapshots in `builder_templates/components/`, loaded from panel
- AI Content Fill: New modal (AIContentModal.tsx), calls GPT-5.2 for text generation
- Smart Color: Extract canvas colors → harmony algorithm → suggest 5-8 options
- Sessions: SQLite table `builder_sessions` or JSON files in `builder_templates/sessions/`

---

### Completed Pipelines

#### Pipeline: WF-003 / CYBERINT Continuous Listener Until 21:00 / Status: COMPLETED / 2026-03-03 17:51

**Request**: Dừng ở v400, tiếp tục bới lỗi toàn bộ versions và ghi cải thiện liên tục vào `tests/improvements.md` đến 21:00 ngày 03/03/2026.

| Stage | Role | Status | Notes |
|-------|------|--------|-------|
| 1-5 | All | ✅ DONE | Listener completed on schedule |

#### Pipeline: WF-002 / CYBERINT 400x2 Automated Recreation Harness / Status: COMPLETED / 2026-03-03

**Request**: 800 automated iterations (400 CODEX + 400 Qwen), self-scoring harness.

**Results**: CODEX best=100.00 (iter 001), Qwen best=98.08 (iter 366).

#### Pipeline: WF-001 / Self-Learning Reinforcement / Status: COMPLETED / 2026-03-03

**Request**: 50 iterations deep analysis, extract design patterns, create improvement roadmap.

**Deliverables**: 5 docs in docs_codex/, 7 critical failures identified, 15 priority fixes.

---

*Updated: 2026-03-06 by PM*
