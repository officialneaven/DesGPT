# AutoDocument Project Instructions

## Single Source of Truth
All brochure design knowledge is in **`skills/brochure_roles.yaml`**.
That file contains: layer system, Figma mapping, workflow, design standards,
variations, quality metrics, image extraction, and page fill rules.

## Quick Reference — Design Layer System
Every design = 4 CATEGORIES of layers (can have 138+ total layers):
```
Category 4 (top):    TEXT        — titles, body, labels, captions
Category 3:          IMAGES      — Real .png/.jpg: heroes, icons, charts
Category 2:          FRAMES      — CSS borders, dividers, grids
Category 1 (bottom): BACKGROUND  — gradients, textures, patterns
```

### Core Rules
- **NEVER** recreate photos/3D renders with pure CSS — use real images
- **ALWAYS** fill the page — no dead space >15% page height
- Figma Frame = HTML div (flex/grid/absolute)
- Complex decorative shapes = inline SVG at position:absolute
- Real variations = different palettes + layouts + typography (not micro-tweaks)
- See `skills/brochure_roles.yaml` for complete spec

## Project Architecture
- Backend: FastAPI (`backend/main.py`) + brochure pipeline (`backend/brochure.py`)
- Frontend: React + Vite + TypeScript (`frontend/`)
- Design workflow + knowledge: `skills/brochure_roles.yaml`
- Test outputs: `tests/` folder

## User Preferences
- Language: Vietnamese (vi)
- YOLO mode: proceed without asking for permission
- Quality-focused: compare against real templates
- Use images, not CSS, for illustrations
