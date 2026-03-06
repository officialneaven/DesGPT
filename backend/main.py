# ================= LOAD ENV =================
try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass  # python-dotenv optional — env vars can be set externally

# ================= IMPORT =================
from fastapi import FastAPI, UploadFile, File, Form
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from groq import Groq
import asyncio
import edge_tts
import os
import json
import uuid
import subprocess
import shutil
import tempfile
import time
from datetime import datetime
from typing import Optional, List

from brochure import (
    generate_brochure_html,
    edit_brochure_html,
    save_brochure,
    render_pdf,
    list_brochures,
    delete_brochure,
    list_skeleton_templates,
    PAPER_SIZES,
    SESSIONS_DIR,
)
from database import init_db, create_session, update_session, get_session

# Add canva_convert/ to sys.path so lazy `from template_converter import ...` works
import sys as _sys
_canva_convert_dir = os.path.join(os.path.dirname(__file__), "..", "canva_convert")
if _canva_convert_dir not in _sys.path:
    _sys.path.insert(0, _canva_convert_dir)

# Legacy alias
BROCHURE_OUTPUT_DIR = SESSIONS_DIR

# ================= INIT =================
app = FastAPI(title="AutoDocument API")

# Initialize SQLite database on import
init_db()


@app.on_event("shutdown")
async def shutdown_event():
    """Cleanup Playwright browser on shutdown."""
    try:
        from pdf_renderer import cleanup
        await cleanup()
    except Exception:
        pass

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

groq_client = Groq(api_key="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")

BASE_DIR = "music"
BG_DIR = os.path.join(BASE_DIR, "backgrounds")

os.makedirs(BASE_DIR, exist_ok=True)
os.makedirs(BG_DIR, exist_ok=True)

EDGE_VOICES = {
    "vi-female": "vi-VN-HoaiMyNeural",
    "vi-male": "vi-VN-NamMinhNeural",
    "en-us-female": "en-US-JennyNeural",
    "en-us-male": "en-US-GuyNeural",
}


# ================= UTILS =================
def generate_filename(ext):
    return f"{uuid.uuid4().hex}_{datetime.now().strftime('%Y%m%d_%H%M%S')}.{ext}"


@app.get("/")
async def root():
    return {"message": "API Running"}


@app.get("/api/vlm/health")
async def vlm_health():
    """Check if local VLM server (Qwen3-VL) is running."""
    try:
        from vlm_client import check_vlm_health
        health = check_vlm_health()
        return {
            "status": "available" if health["available"] else "unavailable",
            "provider": health.get("provider"),
            "model": health.get("model"),
            "model_loaded": health.get("model_loaded", False),
            "fallback": "gpt-5.2",
        }
    except Exception as e:
        return {"status": "error", "error": str(e), "fallback": "gpt-5.2"}


# ================= GET BACKGROUND LIST =================
@app.get("/backgrounds")
async def get_backgrounds():
    files = [f for f in os.listdir(BG_DIR) if f.endswith(".mp3")]
    return {"backgrounds": files}


# ================= GROQ + EDGE =================
class GroqEdgeRequest(BaseModel):
    prompt: str
    voice: str = "vi-female"


@app.post("/tts/edge-groq")
async def tts_edge_groq(req: GroqEdgeRequest):

    completion = groq_client.chat.completions.create(
        model="openai/gpt-oss-20b",
        messages=[
            {
                "role": "system",
                "content": "Bạn là nhân viên bán hàng chuyên nghiệp, quảng cáo ngắn gọn, không xuống dòng."
            },
            {"role": "user", "content": req.prompt}
        ],
        temperature=1,
        max_completion_tokens=200,
    )

    generated_text = completion.choices[0].message.content.strip()

    filename = generate_filename("mp3")
    filepath = os.path.join(BASE_DIR, filename)

    voice = EDGE_VOICES.get(req.voice, req.voice)
    communicate = edge_tts.Communicate(generated_text, voice)
    await communicate.save(filepath)

    return FileResponse(filepath, media_type="audio/mpeg", filename=filename)


# ================= MERGE WITH BACKGROUND =================
@app.post("/merge")
async def merge_audio_video(
    video: UploadFile = File(...),
    audio: UploadFile = File(...),
    background: str = None
):
    video_path = os.path.join(BASE_DIR, generate_filename("mp4"))
    audio_path = os.path.join(BASE_DIR, generate_filename("mp3"))
    mixed_audio_path = os.path.join(BASE_DIR, generate_filename("mp3"))
    output_path = os.path.join(BASE_DIR, generate_filename("mp4"))

    # Save files
    with open(video_path, "wb") as f:
        f.write(await video.read())

    with open(audio_path, "wb") as f:
        f.write(await audio.read())

    final_audio = audio_path

    # 🎵 Nếu có chọn nhạc nền
    if background:
        bg_path = os.path.join(BG_DIR, background)

        mix_command = [
            "ffmpeg",
            "-stream_loop", "-1",
            "-i", bg_path,
            "-i", audio_path,
            "-filter_complex",
            "[0:a]volume=0.6[a0];[a0][1:a]amix=inputs=2:duration=shortest",
            "-c:a", "mp3",
            mixed_audio_path,
            "-y"
        ]

        subprocess.run(mix_command, check=True)
        final_audio = mixed_audio_path

    # 🎬 Merge vào video
    merge_command = [
        "ffmpeg",
        "-i", video_path,
        "-i", final_audio,
        "-c:v", "copy",
        "-c:a", "aac",
        "-shortest",
        output_path,
        "-y"
    ]

    subprocess.run(merge_command, check=True)

    return FileResponse(output_path, media_type="video/mp4", filename="merged.mp4")






# ================= UTILS (Brochure) =================
# (Pipeline/batch code removed)
def _auto_detect_logo(uploaded: list[tuple[str, bytes]]) -> bytes | None:
    """Auto-detect logo from reference images.

    Heuristic: logo is typically the smallest and most square-shaped image.
    Returns logo bytes or None.
    """
    from PIL import Image
    import io

    candidates = []
    for name, data in uploaded:
        try:
            img = Image.open(io.BytesIO(data))
            w, h = img.size
            aspect = min(w, h) / max(w, h)  # 1.0 = perfect square
            area = w * h
            # Score: prefer small + square images
            score = aspect * 10 - (area / 500_000)
            candidates.append((score, name, data, w, h))
        except Exception:
            continue

    if not candidates:
        return None

    candidates.sort(key=lambda x: x[0], reverse=True)
    best = candidates[0]
    # Only auto-detect if image is reasonably small and square-ish
    w, h = best[3], best[4]
    aspect = min(w, h) / max(w, h)
    if aspect >= 0.5 and max(w, h) < 1500:
        return best[2]

    return None


def _sse_event(step: int, status: str, label: str, data: dict = None) -> str:
    """Format a Server-Sent Event message."""
    payload = {
        "step": step,
        "status": status,
        "label": label,
        "data": data,
    }
    return f"data: {json.dumps(payload)}\n\n"




# ================= SERVE FILES =================
ALLOWED_DIRS = ["pipeline_output", "audio_output", "music", "images", "brochure_output"]

@app.get("/file")
async def serve_file(path: str):
    """Serve local files (video/audio/images) by relative path."""
    # Security: normalize and validate path
    normalized = os.path.normpath(path)
    if normalized.startswith("..") or os.path.isabs(normalized):
        return JSONResponse({"error": "Invalid path"}, status_code=400)

    # Check that the file is in an allowed directory
    top_dir = normalized.split(os.sep)[0]
    if top_dir not in ALLOWED_DIRS:
        return JSONResponse({"error": f"Access denied: {top_dir}"}, status_code=403)

    if not os.path.exists(normalized):
        return JSONResponse({"error": "File not found"}, status_code=404)

    # Determine media type
    ext = os.path.splitext(normalized)[1].lower()
    media_types = {
        ".mp4": "video/mp4",
        ".mp3": "audio/mpeg",
        ".wav": "audio/wav",
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".png": "image/png",
        ".webp": "image/webp",
        ".html": "text/html",
        ".pdf": "application/pdf",
    }
    media_type = media_types.get(ext, "application/octet-stream")

    return FileResponse(normalized, media_type=media_type)


# ================= BROCHURE =================

@app.post("/brochure/generate")
async def generate_brochure_stream(
    images: List[UploadFile] = File(default=[]),
    content_file: Optional[UploadFile] = File(None),
    logo: Optional[UploadFile] = File(None),
    description: str = Form(...),
    paper_size: str = Form("a4-portrait"),
    width_mm: Optional[int] = Form(None),
    height_mm: Optional[int] = Form(None),
    language: str = Form("en"),
    provider: str = Form("openai"),
    api_key: Optional[str] = Form(None),
    model: Optional[str] = Form(None),
    template_id: Optional[int] = Form(None),
    template_style: str = Form("Style 1"),
):
    """Generate an HTML brochure with SSE progress streaming.

    content_file: optional .docx/.txt/.md — text extracted inside the pipeline (not on upload).
    """

    # IMPORTANT: Read uploaded files BEFORE entering the async generator,
    # because request body is consumed before StreamingResponse starts iterating.
    uploaded = []
    for img in images:
        data = await img.read()
        uploaded.append((img.filename, data))

    # Read content file bytes (if any) before generator
    content_file_data = None
    content_file_name = None
    if content_file and content_file.filename:
        content_file_data = await content_file.read()
        content_file_name = content_file.filename

    # Read logo bytes (if any) before generator
    logo_bytes = None
    if logo and logo.filename:
        logo_bytes = await logo.read()

    # Auto-detect logo from reference images if no explicit logo uploaded
    if not logo_bytes and uploaded and template_id is not None:
        logo_bytes = _auto_detect_logo(uploaded)

    async def event_generator():
        import time as _time
        gen_start = _time.monotonic()

        try:
            # Step 1: Extract content from file (if uploaded)
            final_description = description
            if content_file_data and content_file_name:
                yield _sse_event(1, "running", f"Extracting text from {content_file_name}")

                from brochure import summarize_content_for_brochure, SUMMARIZE_THRESHOLD
                import io

                file_ext = os.path.splitext(content_file_name)[1].lower()
                extracted_text = ""

                if file_ext == ".docx":
                    import docx
                    doc = docx.Document(io.BytesIO(content_file_data))
                    paragraphs = [p.text for p in doc.paragraphs if p.text.strip()]
                    table_rows = []
                    for table in doc.tables:
                        for row in table.rows:
                            cells = [cell.text.strip() for cell in row.cells if cell.text.strip()]
                            if cells:
                                table_rows.append(" | ".join(cells))
                    extracted_text = "\n".join(paragraphs)
                    if table_rows:
                        extracted_text += "\n\n" + "\n".join(table_rows)
                elif file_ext in (".txt", ".md"):
                    extracted_text = content_file_data.decode("utf-8", errors="replace")

                # Auto-summarize if long
                if len(extracted_text.strip()) >= SUMMARIZE_THRESHOLD:
                    yield _sse_event(1, "running", "Summarizing content...")
                    summary = summarize_content_for_brochure(extracted_text, language)
                    extracted_text = summary or extracted_text

                # Build final description: file content + user instructions
                parts = []
                parts.append("=== BROCHURE CONTENT (use this as the actual text content) ===")
                parts.append(extracted_text.strip())
                parts.append("=== END BROCHURE CONTENT ===")
                if description and description != "(content from uploaded file)":
                    parts.append("")
                    parts.append("=== USER INSTRUCTIONS (follow these, do NOT put as content) ===")
                    parts.append(description.strip())
                    parts.append("=== END USER INSTRUCTIONS ===")
                final_description = "\n".join(parts)

                yield _sse_event(1, "completed", f"Extracted {len(extracted_text.split())} words")
            else:
                yield _sse_event(1, "completed", "No content file", {"skipped": True})

            # Step 2: Prepare reference images
            yield _sse_event(2, "running", "Preparing reference images")

            brochure_id = f"{uuid.uuid4().hex[:12]}_{datetime.now().strftime('%Y%m%d_%H%M%S')}"
            brochure_dir = os.path.join(BROCHURE_OUTPUT_DIR, brochure_id)
            os.makedirs(brochure_dir, exist_ok=True)

            # Create session in SQLite
            create_session(brochure_id, {
                "description": final_description[:500],
                "paper_size": paper_size,
                "width_mm": width_mm,
                "height_mm": height_mm,
                "language": language,
                "provider": provider,
                "model": model,
                "image_count": len(uploaded),
            })

            # Save reference images
            reference_images = []
            if uploaded:
                images_dir = os.path.join(brochure_dir, "images")
                os.makedirs(images_dir, exist_ok=True)
                for i, (orig_name, data) in enumerate(uploaded):
                    ext = os.path.splitext(orig_name)[1] or ".jpg"
                    fname = f"ref_{i}{ext}"
                    img_path = os.path.join(images_dir, fname)
                    with open(img_path, "wb") as f:
                        f.write(data)
                    reference_images.append((fname, data))

            yield _sse_event(2, "completed", "Images ready", {
                "ref_image_count": len(reference_images),
                "brochure_id": brochure_id,
            })

            # Steps 3-7: 3-Role parallel architecture with real-time SSE progress
            phase_to_step = {
                # Legacy LLM-based flow
                "design_analysis": 3,   # Role 1: Design Analyst (VLM/GPT-5.2)
                "content_analysis": 4,  # Role 2: Content Analyst (GPT-5.2)
                "vision": 3,            # Legacy alias for Role 1
                "planning": 4,          # Legacy alias for Role 2
                "page_gen": 5,          # Role 3: Design Dev (GPT-5.2)
                "visual_qa": 5,         # Visual QA (part of Role 3)
                "images": 6,            # AI Images (DALL-E)
                "assembly": 7,          # Assembly & QA
                "qa": 7,               # Assembly & QA (same step)
                # Skeleton template flow (Canva-style)
                "template": 3,          # Load skeleton template
                "content": 4,           # LLM fills text content
                "complete": 7,          # Generation complete
            }

            progress_queue = asyncio.Queue()
            loop = asyncio.get_event_loop()

            def on_progress(phase: str, detail: str):
                """Bridge sync callback → async queue for SSE streaming."""
                asyncio.run_coroutine_threadsafe(
                    progress_queue.put((phase, detail)), loop
                )

            def run_generation():
                return generate_brochure_html(
                    description=final_description,
                    reference_images=reference_images if reference_images else None,
                    paper_size=paper_size,
                    width_mm=width_mm,
                    height_mm=height_mm,
                    language=language,
                    provider=provider,
                    api_key=api_key,
                    model=model,
                    on_progress=on_progress,
                    session_id=brochure_id,
                    template_id=template_id,
                    template_style=template_style,
                    logo_bytes=logo_bytes,
                )

            # If no images, mark step 3 as skipped immediately
            if not reference_images:
                yield _sse_event(3, "completed", "No reference images", {"skipped": True})

            # Run generation in thread, stream progress via queue
            gen_task = loop.run_in_executor(None, run_generation)

            last_step = None
            gen_error = None

            while True:
                task_done = gen_task.done()
                try:
                    phase, detail = await asyncio.wait_for(progress_queue.get(), timeout=0.3)
                    step_num = phase_to_step.get(phase, 4)

                    # Mark previous step completed when transitioning to new step
                    if last_step is not None and last_step != step_num:
                        yield _sse_event(last_step, "completed", "Done")

                    yield _sse_event(step_num, "running", detail)
                    last_step = step_num

                except asyncio.TimeoutError:
                    if task_done:
                        # Drain remaining events
                        while not progress_queue.empty():
                            phase, detail = progress_queue.get_nowait()
                            step_num = phase_to_step.get(phase, 4)
                            if last_step is not None and last_step != step_num:
                                yield _sse_event(last_step, "completed", "Done")
                            yield _sse_event(step_num, "running", detail)
                            last_step = step_num
                        break
                    # Send SSE heartbeat comment to keep connection alive
                    yield ": heartbeat\n\n"

            # Get result (re-raises exception from thread if any)
            try:
                html_content = gen_task.result()
            except Exception as e:
                gen_error = e

            if gen_error:
                if last_step is not None:
                    yield _sse_event(last_step, "error", str(gen_error))
                update_session(brochure_id, status="error", error_message=str(gen_error))
                yield _sse_event(0, "error", "Generation failed", {"error": str(gen_error)})
                return

            # Mark last running step completed
            if last_step is not None:
                yield _sse_event(last_step, "completed", "Done")

            # Save HTML
            html_path = os.path.join(BROCHURE_OUTPUT_DIR, brochure_id, "brochure.html")
            with open(html_path, "w", encoding="utf-8") as f:
                f.write(html_content)

            preview_url = f"/brochure/view/{brochure_id}"

            # Update session with final results
            duration_ms = int((_time.monotonic() - gen_start) * 1000)
            update_session(brochure_id,
                status="completed",
                generation_duration_ms=duration_ms,
            )

            # Done
            yield _sse_event(0, "done", "Brochure generated", {
                "brochure_id": brochure_id,
                "preview_url": preview_url,
                "paper_size": paper_size,
            })

        except Exception as e:
            try:
                update_session(brochure_id, status="error", error_message=str(e))
            except Exception:
                pass
            yield _sse_event(0, "error", "Generation failed", {"error": str(e)})

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@app.post("/brochure/edit/{brochure_id}")
async def edit_brochure_stream(
    brochure_id: str,
    prompt: str = Form(...),
    provider: str = Form("openai"),
    api_key: Optional[str] = Form(None),
    model: Optional[str] = Form(None),
    language: str = Form("en"),
):
    """Edit an existing brochure using a prompt, with SSE progress streaming."""

    html_path = os.path.join(BROCHURE_OUTPUT_DIR, brochure_id, "brochure.html")
    if not os.path.exists(html_path):
        return JSONResponse({"error": "Brochure not found"}, status_code=404)

    with open(html_path, "r", encoding="utf-8") as f:
        existing_html = f.read()

    async def event_generator():
        try:
            yield _sse_event(1, "completed", "Reading existing brochure", {
                "brochure_id": brochure_id,
            })

            yield _sse_event(2, "running", "Applying edits via LLM")

            updated_html = edit_brochure_html(
                existing_html=existing_html,
                edit_prompt=prompt,
                provider=provider,
                api_key=api_key,
                model=model,
                language=language,
            )

            # Save updated HTML
            with open(html_path, "w", encoding="utf-8") as f:
                f.write(updated_html)

            preview_url = f"/brochure/view/{brochure_id}"

            yield _sse_event(2, "completed", "Edits applied", {
                "brochure_id": brochure_id,
                "preview_url": preview_url,
            })

            yield _sse_event(0, "done", "Brochure updated", {
                "brochure_id": brochure_id,
                "preview_url": preview_url,
                "paper_size": "a4-portrait",
            })

        except Exception as e:
            yield _sse_event(0, "error", "Edit failed", {"error": str(e)})

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@app.get("/brochure/view/{brochure_id}")
async def view_brochure(brochure_id: str):
    """Serve the brochure HTML for preview and sharing.

    Rewrites relative img/ paths to the assets endpoint so images load correctly.
    """
    html_path = os.path.join(BROCHURE_OUTPUT_DIR, brochure_id, "brochure.html")
    if not os.path.exists(html_path):
        return JSONResponse({"error": "Brochure not found"}, status_code=404)

    with open(html_path, "r", encoding="utf-8") as f:
        html = f.read()

    # Rewrite relative img/ paths to absolute assets endpoint
    # Only rewrite src="img/..." (not already absolute or data: URIs)
    import re as re_mod
    html = re_mod.sub(
        r'src="img/',
        f'src="/api/brochure/assets/{brochure_id}/img/',
        html,
    )

    from starlette.responses import HTMLResponse
    return HTMLResponse(content=html, media_type="text/html")


@app.post("/brochure/pdf/{brochure_id}")
async def export_brochure_pdf(
    brochure_id: str,
    paper_size: Optional[str] = Form(None),
    width_mm: Optional[int] = Form(None),
    height_mm: Optional[int] = Form(None),
):
    """Render brochure HTML to PDF using Playwright Chromium (Edge fallback)."""
    html_path = os.path.join(BROCHURE_OUTPUT_DIR, brochure_id, "brochure.html")
    if not os.path.exists(html_path):
        return JSONResponse({"error": "Brochure not found"}, status_code=404)

    # Resolve paper size — check form params first, then session metadata
    if paper_size and paper_size != "custom":
        size_info = PAPER_SIZES.get(paper_size)
        if size_info:
            width_mm = size_info["width"]
            height_mm = size_info["height"]

    if not width_mm or not height_mm:
        session = get_session(brochure_id)
        if session and session.get("paper_size"):
            size_info = PAPER_SIZES.get(session["paper_size"])
            if size_info:
                width_mm = size_info["width"]
                height_mm = size_info["height"]

    if not width_mm or not height_mm:
        width_mm, height_mm = 210, 297  # Default A4

    pdf_path = os.path.join(BROCHURE_OUTPUT_DIR, brochure_id, "brochure.pdf")

    try:
        # Try Playwright async first
        from pdf_renderer import render_pdf_async
        await render_pdf_async(html_path, pdf_path, width_mm, height_mm)
    except Exception as e:
        print(f"[PDF] Playwright failed ({e}), falling back to Edge...")
        try:
            from brochure import render_pdf_edge
            render_pdf_edge(html_path, pdf_path, width_mm, height_mm)
        except Exception as e2:
            return JSONResponse({"error": f"PDF rendering failed: {str(e2)}"}, status_code=500)

    return FileResponse(pdf_path, media_type="application/pdf", filename=f"brochure_{brochure_id}.pdf")


@app.get("/brochure/list")
async def get_brochure_list():
    """List all generated brochures."""
    return {"brochures": list_brochures()}


@app.get("/brochure/session/{session_id}")
async def get_brochure_session(session_id: str):
    """Get full session details including design analysis and page plan."""
    session = get_session(session_id)
    if not session:
        return JSONResponse({"error": "Session not found"}, status_code=404)
    return session


@app.get("/brochure/paper-sizes")
async def get_paper_sizes():
    """Return available paper sizes."""
    return {"paper_sizes": PAPER_SIZES}


@app.get("/brochure/templates")
async def get_brochure_templates(style: str = "Style 1"):
    """Return available skeleton templates for Canva-style generation."""
    try:
        templates = list_skeleton_templates(style)
        return {"templates": templates, "style": style}
    except Exception as e:
        return JSONResponse({"error": str(e)}, status_code=500)


@app.get("/brochure/template-preview/{style}/{template_id}")
async def get_template_preview(style: str, template_id: int):
    """Serve skeleton template HTML for iframe preview (placeholders stripped)."""
    import re as _re
    skeleton_dir = os.path.join(os.path.dirname(__file__), "..", "templates", "skeleton")
    path = os.path.join(skeleton_dir, style, f"bifold_template_{template_id}.html")
    if not os.path.exists(path):
        return JSONResponse({"error": "Template not found"}, status_code=404)
    with open(path, "r", encoding="utf-8") as f:
        html = f.read()
    # Replace image placeholders with a transparent pixel so iframes don't show broken imgs
    html = _re.sub(
        r'src\s*=\s*"__[A-Z0-9_]+__"',
        'src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"',
        html,
    )
    # Replace text placeholders with non-breaking space so layout doesn't collapse
    html = _re.sub(r'__[A-Z][A-Z0-9_]*__', '\u00a0', html)
    from fastapi.responses import HTMLResponse
    return HTMLResponse(content=html)


@app.post("/brochure/convert-template")
async def convert_canva_template(
    file: UploadFile = File(...),
    paper_size: str = Form("bifold"),
    style: str = Form("Style 1"),
    api_key: Optional[str] = Form(None),
):
    """Convert an exported Canva design (PDF/PNG/JPG) into a skeleton template."""
    from template_converter import convert_canva_export

    filename = file.filename or ""
    ext = os.path.splitext(filename)[1].lower().lstrip(".")
    if ext not in ("pdf", "png", "jpg", "jpeg"):
        return JSONResponse({"error": f"Unsupported file type: .{ext}. Use PDF, PNG, or JPG."}, status_code=400)

    file_type = "jpg" if ext == "jpeg" else ext
    data = await file.read()

    try:
        result = await convert_canva_export(
            file_data=data, file_type=file_type, paper_size=paper_size,
            style=style, api_key=api_key,
        )
        return {
            "template_id": result["template_id"],
            "placeholders": result["placeholders"],
            "validation": result["validation"],
            "design_analysis": result["design_analysis"],
        }
    except Exception as e:
        return JSONResponse({"error": f"Conversion failed: {str(e)}"}, status_code=500)


@app.post("/brochure/convert-template/preview")
async def preview_canva_template(
    file: UploadFile = File(...),
    paper_size: str = Form("bifold"),
    api_key: Optional[str] = Form(None),
):
    """Preview a Canva template conversion without saving."""
    from template_converter import preview_canva_export

    filename = file.filename or ""
    ext = os.path.splitext(filename)[1].lower().lstrip(".")
    if ext not in ("pdf", "png", "jpg", "jpeg"):
        return JSONResponse({"error": f"Unsupported file type: .{ext}"}, status_code=400)

    file_type = "jpg" if ext == "jpeg" else ext
    data = await file.read()

    try:
        result = await preview_canva_export(
            file_data=data, file_type=file_type, paper_size=paper_size,
            api_key=api_key,
        )
        return result
    except Exception as e:
        return JSONResponse({"error": f"Preview failed: {str(e)}"}, status_code=500)


@app.post("/brochure/convert-url")
async def convert_canva_url_endpoint(
    url: str = Form(...),
    paper_size: str = Form("bifold"),
    clone_only: bool = Form(False),
    api_key: Optional[str] = Form(None),
):
    """Convert a Canva published URL to skeleton template.

    Extracts DOM structure + screenshot for pixel-perfect recreation.
    If clone_only=True, returns just the cloned HTML without skeleton conversion.
    """
    from template_converter import scrape_canva_url, convert_canva_url

    try:
        if clone_only:
            result = await scrape_canva_url(url)
            return {
                "cloned_html": result["cloned_html"],
                "dom_stats": result["dom_data"].get("stats", {}),
            }

        result = await convert_canva_url(
            url=url, paper_size=paper_size, api_key=api_key,
        )
        return result
    except Exception as e:
        return JSONResponse({"error": f"URL conversion failed: {str(e)}"}, status_code=500)


@app.post("/brochure/extract-text")
async def extract_text_from_file(
    file: UploadFile = File(...),
    language: str = Form("vi"),
):
    """Extract text content from uploaded .docx or .txt file.

    If extracted text exceeds the summarization threshold, auto-summarizes
    into structured bullet points using OpenAI GPT-5.2.
    Returns both original text and summary (if summarized).
    """
    from brochure import summarize_content_for_brochure, SUMMARIZE_THRESHOLD

    filename = file.filename or ""
    ext = os.path.splitext(filename)[1].lower()

    data = await file.read()

    if ext == ".docx":
        try:
            import docx
            import io
            doc = docx.Document(io.BytesIO(data))

            parts = []

            # Extract paragraphs (body text, headings)
            for p in doc.paragraphs:
                if p.text.strip():
                    parts.append(p.text.strip())

            # Extract tables (many docx files store ALL content in tables)
            for table in doc.tables:
                for row in table.rows:
                    row_texts = []
                    seen = set()  # dedupe merged cells
                    for cell in row.cells:
                        cell_text = cell.text.strip()
                        if cell_text and cell_text not in seen:
                            seen.add(cell_text)
                            row_texts.append(cell_text)
                    if row_texts:
                        parts.append(" | ".join(row_texts))

            text = "\n".join(parts)
        except Exception as e:
            return JSONResponse({"error": f"Failed to parse .docx: {e}"}, status_code=400)
    elif ext in (".txt", ".md"):
        try:
            text = data.decode("utf-8")
        except UnicodeDecodeError:
            text = data.decode("latin-1")
    else:
        return JSONResponse(
            {"error": f"Unsupported file type: {ext}. Use .docx, .txt, or .md"},
            status_code=400,
        )

    # Auto-summarize if content is long
    was_summarized = len(text.strip()) >= SUMMARIZE_THRESHOLD
    summary = summarize_content_for_brochure(text, language) if was_summarized else None

    return {
        "text": text,
        "summary": summary,
        "was_summarized": was_summarized,
        "filename": filename,
        "length": len(text),
    }


@app.post("/brochure/analyze-design")
async def analyze_design_images(
    images: List[UploadFile] = File(...),
):
    """Analyze uploaded reference images using OpenAI GPT-5.2 Vision.

    Uses the shared analyze_design_structured() function from brochure.py.
    Returns structured design analysis: color palette, typography, layout, etc.
    """
    from brochure import analyze_design_structured

    uploaded = []
    for img in images:
        data = await img.read()
        uploaded.append((img.filename or "image.jpg", data))

    if not uploaded:
        return JSONResponse({"error": "No images provided"}, status_code=400)

    try:
        analysis = analyze_design_structured(uploaded)
        return {"analysis": analysis, "raw": json.dumps(analysis, ensure_ascii=False)}
    except Exception as e:
        return JSONResponse({"error": f"Vision analysis failed: {e}"}, status_code=500)


# Catch-all DELETE must be AFTER all specific /brochure/... routes
# to avoid matching paths like /brochure/extract-text as {brochure_id}
@app.delete("/brochure/{brochure_id}")
async def remove_brochure(brochure_id: str):
    """Delete a brochure."""
    if delete_brochure(brochure_id):
        return {"status": "deleted", "brochure_id": brochure_id}
    return JSONResponse({"error": "Brochure not found"}, status_code=404)


# ================= TEMPLATE BUILDER =================

@app.post("/builder/generate-image")
async def builder_generate_image(
    prompt: str = Form(...),
    size: str = Form("1024x1024"),
    api_key: Optional[str] = Form(None),
):
    """Generate an AI image using DALL-E 3 for the template builder."""
    import base64

    try:
        from brochure import _generate_ai_image

        image_bytes = _generate_ai_image(
            description=prompt,
            api_key=api_key,
            size=size,
            project_context="",
            image_type="content",
        )

        if not image_bytes:
            return JSONResponse(
                status_code=500,
                content={"error": "Image generation failed"},
            )

        b64 = base64.b64encode(image_bytes).decode()
        return JSONResponse(content={
            "image": f"data:image/png;base64,{b64}",
            "size": size,
        })
    except Exception as e:
        return JSONResponse(
            status_code=500,
            content={"error": str(e)},
        )


# ================= BUILDER: SAVE TEMPLATE =================

BUILDER_TEMPLATES_DIR = os.path.join(os.path.dirname(__file__), "sessions", "builder_templates")
os.makedirs(BUILDER_TEMPLATES_DIR, exist_ok=True)


@app.post("/builder/save-template")
async def builder_save_template(
    html: str = Form(...),
    canvas_json: str = Form(...),
    paper_width_mm: float = Form(210),
    paper_height_mm: float = Form(297),
    paper_label: str = Form("A4"),
    images: List[UploadFile] = File(default=[]),
):
    """Save a builder template for use in the brochure generation pipeline."""
    session_id = uuid.uuid4().hex[:12]
    template_id = f"tpl_{session_id}"
    template_dir = os.path.join(BUILDER_TEMPLATES_DIR, template_id)
    os.makedirs(template_dir, exist_ok=True)
    assets_dir = os.path.join(template_dir, "assets")
    os.makedirs(assets_dir, exist_ok=True)

    # Save HTML
    with open(os.path.join(template_dir, "index.html"), "w", encoding="utf-8") as f:
        f.write(html)

    # Save canvas JSON (for re-editing)
    with open(os.path.join(template_dir, "canvas.json"), "w", encoding="utf-8") as f:
        f.write(canvas_json)

    # Save manifest
    manifest = {
        "template_id": template_id,
        "session_id": session_id,
        "paper_size": {
            "label": paper_label,
            "widthMm": paper_width_mm,
            "heightMm": paper_height_mm,
        },
        "created_at": datetime.now().isoformat(),
        "image_count": len(images),
    }
    with open(os.path.join(template_dir, "manifest.json"), "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2)

    # Save uploaded images
    for img_file in images:
        img_bytes = await img_file.read()
        img_path = os.path.join(assets_dir, img_file.filename or f"image_{uuid.uuid4().hex[:6]}.png")
        with open(img_path, "wb") as f:
            f.write(img_bytes)

    return JSONResponse(content={
        "session_id": session_id,
        "template_id": template_id,
        "template_dir": template_dir,
        "message": "Template saved successfully",
    })


@app.get("/builder/templates")
async def list_builder_templates():
    """List all saved builder templates."""
    templates = []
    if os.path.exists(BUILDER_TEMPLATES_DIR):
        for name in sorted(os.listdir(BUILDER_TEMPLATES_DIR), reverse=True):
            manifest_path = os.path.join(BUILDER_TEMPLATES_DIR, name, "manifest.json")
            if os.path.exists(manifest_path):
                with open(manifest_path, "r", encoding="utf-8") as f:
                    templates.append(json.load(f))
    return JSONResponse(content={"templates": templates})


@app.get("/builder/template/{template_id}")
async def get_builder_template(template_id: str):
    """Get a specific builder template's HTML."""
    template_dir = os.path.join(BUILDER_TEMPLATES_DIR, template_id)
    html_path = os.path.join(template_dir, "index.html")
    if not os.path.exists(html_path):
        return JSONResponse(status_code=404, content={"error": "Template not found"})
    with open(html_path, "r", encoding="utf-8") as f:
        html_content = f.read()
    manifest_path = os.path.join(template_dir, "manifest.json")
    manifest = {}
    if os.path.exists(manifest_path):
        with open(manifest_path, "r", encoding="utf-8") as mf:
            manifest = json.load(mf)
    return JSONResponse(content={"html": html_content, "manifest": manifest})


# ================= BUILDER: BROCHURE EDITING =================

def _migrate_brochure_to_img_folder(brochure_id: str) -> int:
    """Migrate old brochure (base64 images) to img/ folder structure.

    Extracts base64 <img src="data:image/..."> from brochure.html,
    saves each as img/1.png, img/2.png, ... and replaces src in HTML.
    Returns the number of images extracted.
    """
    import base64 as b64mod
    import re as re_mod

    brochure_dir = os.path.join(BROCHURE_OUTPUT_DIR, brochure_id)
    html_path = os.path.join(brochure_dir, "brochure.html")
    img_dir = os.path.join(brochure_dir, "img")

    if not os.path.exists(html_path):
        return 0

    # If img/ already has files, skip migration
    if os.path.isdir(img_dir) and any(
        f.endswith(".png") or f.endswith(".jpg") for f in os.listdir(img_dir)
    ):
        return len([f for f in os.listdir(img_dir) if f.endswith((".png", ".jpg"))])

    os.makedirs(img_dir, exist_ok=True)
    os.makedirs(os.path.join(img_dir, "-old"), exist_ok=True)

    with open(html_path, "r", encoding="utf-8") as f:
        html = f.read()

    # Find all base64 image sources
    pattern = r'src="(data:image/(png|jpeg|jpg);base64,([A-Za-z0-9+/=\s]+))"'
    matches = list(re_mod.finditer(pattern, html))

    if not matches:
        return 0

    slot = 0
    for match in matches:
        slot += 1
        full_data_uri = match.group(1)
        img_format = match.group(2)
        b64_data = match.group(3).replace("\n", "").replace(" ", "")
        ext = "png" if img_format == "png" else "jpg"
        filename = f"{slot}.{ext}"
        filepath = os.path.join(img_dir, filename)

        try:
            img_bytes = b64mod.b64decode(b64_data)
            with open(filepath, "wb") as img_f:
                img_f.write(img_bytes)
            # Replace base64 src with relative path
            html = html.replace(full_data_uri, f"img/{filename}")
        except Exception as e:
            print(f"[Migration] Failed to extract image {slot}: {e}")

    # Save updated HTML
    with open(html_path, "w", encoding="utf-8") as f:
        f.write(html)

    # Also save as index.html for new convention
    index_path = os.path.join(brochure_dir, "index.html")
    if not os.path.exists(index_path):
        shutil.copy2(html_path, index_path)

    return slot


@app.get("/brochure/html-content/{brochure_id}")
async def get_brochure_html_content(brochure_id: str):
    """Return brochure HTML as raw content + session metadata for builder editing."""
    brochure_dir = os.path.join(BROCHURE_OUTPUT_DIR, brochure_id)
    html_path = os.path.join(brochure_dir, "brochure.html")
    if not os.path.exists(html_path):
        return JSONResponse({"error": "Brochure not found"}, status_code=404)

    # Auto-migrate old base64 brochures to img/ folder
    _migrate_brochure_to_img_folder(brochure_id)

    with open(html_path, "r", encoding="utf-8") as f:
        html_content = f.read()

    # Read canvas.json if exists (for perfect re-edit)
    canvas_json = None
    canvas_path = os.path.join(brochure_dir, "canvas.json")
    if os.path.exists(canvas_path):
        with open(canvas_path, "r", encoding="utf-8") as f:
            canvas_json = f.read()

    # List images in img/
    img_dir = os.path.join(brochure_dir, "img")
    images = []
    if os.path.isdir(img_dir):
        images = sorted(
            [f for f in os.listdir(img_dir) if f.endswith((".png", ".jpg")) and not f.startswith(".")],
            key=lambda x: int(x.split(".")[0]) if x.split(".")[0].isdigit() else 0,
        )

    # Get paper size from session metadata
    session = get_session(brochure_id)
    paper_size = "a4-portrait"
    width_mm = 210
    height_mm = 297

    if session:
        paper_size = session.get("paper_size", "a4-portrait")
        if session.get("width_mm") and session.get("height_mm"):
            width_mm = session["width_mm"]
            height_mm = session["height_mm"]
        elif paper_size in PAPER_SIZES:
            width_mm = PAPER_SIZES[paper_size]["width"]
            height_mm = PAPER_SIZES[paper_size]["height"]

    return {
        "html": html_content,
        "brochure_id": brochure_id,
        "paper_size": paper_size,
        "width_mm": width_mm,
        "height_mm": height_mm,
        "canvas_json": canvas_json,
        "images": images,
    }


@app.get("/brochure/assets/{brochure_id}/{path:path}")
async def serve_brochure_asset(brochure_id: str, path: str):
    """Serve static assets (images) from a brochure session folder."""
    file_path = os.path.join(BROCHURE_OUTPUT_DIR, brochure_id, path)
    if not os.path.exists(file_path):
        return JSONResponse({"error": "Asset not found"}, status_code=404)

    # Determine media type
    ext = os.path.splitext(file_path)[1].lower()
    media_types = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".svg": "image/svg+xml"}
    media_type = media_types.get(ext, "application/octet-stream")

    return FileResponse(file_path, media_type=media_type)


class AiImageRequest(BaseModel):
    prompt: str
    slot: int
    size: str = "1024x1024"


@app.post("/brochure/ai-image/{brochure_id}")
async def generate_brochure_ai_image(brochure_id: str, req: AiImageRequest):
    """Generate AI image for a specific slot in the brochure.

    If slot image already exists, moves it to img/-old/ before generating new one.
    """
    brochure_dir = os.path.join(BROCHURE_OUTPUT_DIR, brochure_id)
    if not os.path.isdir(brochure_dir):
        return JSONResponse({"error": "Brochure not found"}, status_code=404)

    img_dir = os.path.join(brochure_dir, "img")
    old_dir = os.path.join(img_dir, "-old")
    os.makedirs(img_dir, exist_ok=True)
    os.makedirs(old_dir, exist_ok=True)

    slot_file = os.path.join(img_dir, f"{req.slot}.png")
    old_version = None

    # Move existing image to -old/ if it exists
    if os.path.exists(slot_file):
        # Find next version number
        existing_versions = [
            f for f in os.listdir(old_dir)
            if f.startswith(f"{req.slot}_v") and f.endswith(".png")
        ]
        next_version = len(existing_versions) + 1
        old_filename = f"{req.slot}_v{next_version}.png"
        old_path = os.path.join(old_dir, old_filename)
        shutil.move(slot_file, old_path)
        old_version = f"img/-old/{old_filename}"

    # Generate new image via DALL-E
    from brochure import _generate_ai_image

    image_bytes = _generate_ai_image(
        description=req.prompt,
        size=req.size,
        project_context="",
        image_type="content",
    )

    if not image_bytes:
        # Restore old version if generation failed
        if old_version:
            old_path = os.path.join(brochure_dir, old_version)
            if os.path.exists(old_path):
                shutil.copy2(old_path, slot_file)
        return JSONResponse({"error": "Image generation failed"}, status_code=500)

    with open(slot_file, "wb") as f:
        f.write(image_bytes)

    return {
        "image_url": f"img/{req.slot}.png",
        "old_version": old_version,
        "slot": req.slot,
    }


class AiImageUndoRequest(BaseModel):
    slot: int


@app.post("/brochure/ai-image-undo/{brochure_id}")
async def undo_brochure_ai_image(brochure_id: str, req: AiImageUndoRequest):
    """Undo the last AI image generation for a slot — restore from -old/."""
    brochure_dir = os.path.join(BROCHURE_OUTPUT_DIR, brochure_id)
    img_dir = os.path.join(brochure_dir, "img")
    old_dir = os.path.join(img_dir, "-old")

    if not os.path.isdir(old_dir):
        return JSONResponse({"error": "No history found"}, status_code=404)

    # Find latest version for this slot
    versions = sorted(
        [f for f in os.listdir(old_dir) if f.startswith(f"{req.slot}_v") and f.endswith(".png")],
        key=lambda x: int(x.split("_v")[1].split(".")[0]),
        reverse=True,
    )

    if not versions:
        return JSONResponse({"error": f"No history for slot {req.slot}"}, status_code=404)

    latest = versions[0]
    old_path = os.path.join(old_dir, latest)
    slot_file = os.path.join(img_dir, f"{req.slot}.png")

    # Restore
    shutil.copy2(old_path, slot_file)
    os.remove(old_path)

    return {
        "image_url": f"img/{req.slot}.png",
        "restored_from": f"img/-old/{latest}",
        "slot": req.slot,
    }


class SaveCanvasRequest(BaseModel):
    canvas_json: str
    html: str


@app.post("/brochure/save-canvas/{brochure_id}")
async def save_brochure_canvas(brochure_id: str, req: SaveCanvasRequest):
    """Save builder canvas state + updated HTML back to brochure session."""
    brochure_dir = os.path.join(BROCHURE_OUTPUT_DIR, brochure_id)
    if not os.path.isdir(brochure_dir):
        return JSONResponse({"error": "Brochure not found"}, status_code=404)

    # Save canvas JSON (for re-editing in builder)
    with open(os.path.join(brochure_dir, "canvas.json"), "w", encoding="utf-8") as f:
        f.write(req.canvas_json)

    # Save HTML
    with open(os.path.join(brochure_dir, "brochure.html"), "w", encoding="utf-8") as f:
        f.write(req.html)

    # Also update index.html
    with open(os.path.join(brochure_dir, "index.html"), "w", encoding="utf-8") as f:
        f.write(req.html)

    return {"ok": True, "brochure_id": brochure_id}


@app.get("/brochure/screenshot/{brochure_id}/{page_num}")
async def screenshot_brochure_page(brochure_id: str, page_num: int = 1):
    """Render a specific page of the brochure as a PNG screenshot.

    Uses Playwright to render the HTML and capture a single page.
    """
    brochure_dir = os.path.join(BROCHURE_OUTPUT_DIR, brochure_id)
    html_path = os.path.join(brochure_dir, "brochure.html")
    if not os.path.exists(html_path):
        return JSONResponse({"error": "Brochure not found"}, status_code=404)

    # Get paper size
    session = get_session(brochure_id)
    width_mm = 279
    height_mm = 216
    if session:
        ps = session.get("paper_size", "bifold")
        if ps in PAPER_SIZES:
            width_mm = PAPER_SIZES[ps]["width"]
            height_mm = PAPER_SIZES[ps]["height"]

    screenshot_path = os.path.join(brochure_dir, f"screenshot_p{page_num}.png")

    try:
        from playwright.async_api import async_playwright

        async with async_playwright() as p:
            browser = await p.chromium.launch()
            context = await browser.new_context(
                viewport={"width": int(width_mm * 3.78), "height": int(height_mm * 3.78)},
                device_scale_factor=2,
            )
            page = await context.new_page()

            # Load HTML with file:// protocol so relative img/ paths work
            await page.goto(f"file:///{html_path.replace(os.sep, '/')}", wait_until="networkidle")
            await page.wait_for_timeout(1000)

            # Find the Nth section.page element and screenshot it
            pages = await page.query_selector_all("section.page")
            if page_num > len(pages) or page_num < 1:
                await browser.close()
                return JSONResponse({"error": f"Page {page_num} not found (total: {len(pages)})"}, status_code=404)

            target_page = pages[page_num - 1]
            await target_page.screenshot(path=screenshot_path)
            await browser.close()

        return FileResponse(screenshot_path, media_type="image/png")

    except Exception as e:
        return JSONResponse({"error": f"Screenshot failed: {str(e)}"}, status_code=500)


# ================= SERVE FRONTEND (PRODUCTION) =================
# Uncomment to serve built React frontend
# if os.path.exists("frontend/dist"):
#     app.mount("/", StaticFiles(directory="frontend/dist", html=True), name="frontend")


if __name__ == "__main__":
    import uvicorn

    host = os.environ.get("HOST", "0.0.0.0")
    port = int(os.environ.get("PORT", "8000"))
    uvicorn.run("main:app", host=host, port=port, reload=True)