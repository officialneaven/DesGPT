"""
PDF Renderer using Playwright (Chromium).

Replaces Edge headless --print-to-pdf with programmatic Chromium control.
Supports async operation, fine-grained page settings, and browser reuse.
"""

import asyncio
import logging
import os
from typing import Optional

logger = logging.getLogger(__name__)

# Module-level browser instance (lazy initialized)
_browser = None
_playwright = None


async def _get_browser():
    """Get or create a shared Chromium browser instance."""
    global _browser, _playwright
    if _browser is None or not _browser.is_connected():
        from playwright.async_api import async_playwright
        _playwright = await async_playwright().start()
        _browser = await _playwright.chromium.launch(
            headless=True,
            args=["--disable-gpu", "--no-sandbox"],
        )
        logger.info("Playwright Chromium browser launched")
    return _browser


async def render_pdf_async(
    html_path: str,
    output_path: str,
    width_mm: int,
    height_mm: int,
    print_background: bool = True,
    wait_for_fonts: bool = True,
) -> str:
    """Render HTML file to PDF using Playwright Chromium.

    Args:
        html_path: Absolute path to the HTML file.
        output_path: Absolute path for the output PDF.
        width_mm: Paper width in millimeters.
        height_mm: Paper height in millimeters.
        print_background: Include CSS backgrounds (True for dark themes).
        wait_for_fonts: Wait for web fonts / images to load.

    Returns:
        output_path on success.
    """
    browser = await _get_browser()
    page = await browser.new_page()

    try:
        file_url = "file:///" + os.path.abspath(html_path).replace("\\", "/")

        await page.goto(
            file_url,
            wait_until="networkidle" if wait_for_fonts else "load",
        )

        # Extra wait for base64 images to decode
        await page.wait_for_timeout(500)

        await page.pdf(
            path=output_path,
            width=f"{width_mm}mm",
            height=f"{height_mm}mm",
            print_background=print_background,
            margin={
                "top": "0mm",
                "right": "0mm",
                "bottom": "0mm",
                "left": "0mm",
            },
            prefer_css_page_size=True,
        )

        if not os.path.isfile(output_path) or os.path.getsize(output_path) == 0:
            raise RuntimeError("PDF rendering produced empty file")

        logger.info("PDF rendered: %s (%d×%d mm)", output_path, width_mm, height_mm)
        return output_path

    finally:
        await page.close()


async def screenshot_page_async(
    html_content: str,
    output_path: str,
    width_mm: int,
    height_mm: int,
) -> Optional[str]:
    """Take a screenshot of HTML content for visual QA."""
    browser = await _get_browser()
    page = await browser.new_page()

    try:
        w_px = int(width_mm * 96 / 25.4)
        h_px = int(height_mm * 96 / 25.4)

        await page.set_viewport_size({"width": w_px, "height": h_px})
        await page.set_content(html_content, wait_until="networkidle")
        await page.wait_for_timeout(300)
        await page.screenshot(path=output_path, full_page=False)

        return output_path if os.path.exists(output_path) else None
    finally:
        await page.close()


async def cleanup():
    """Close browser on application shutdown."""
    global _browser, _playwright
    if _browser:
        await _browser.close()
        logger.info("Playwright browser closed")
    if _playwright:
        await _playwright.stop()
    _browser = None
    _playwright = None


def render_pdf_sync(
    html_path: str,
    output_path: str,
    width_mm: int,
    height_mm: int,
) -> str:
    """Synchronous wrapper for non-async contexts."""
    try:
        loop = asyncio.get_running_loop()
    except RuntimeError:
        loop = None

    if loop and loop.is_running():
        # Already inside an async event loop — run in a new thread
        import concurrent.futures
        with concurrent.futures.ThreadPoolExecutor(max_workers=1) as pool:
            future = pool.submit(
                asyncio.run,
                render_pdf_async(html_path, output_path, width_mm, height_mm),
            )
            return future.result(timeout=120)
    else:
        return asyncio.run(
            render_pdf_async(html_path, output_path, width_mm, height_mm)
        )
