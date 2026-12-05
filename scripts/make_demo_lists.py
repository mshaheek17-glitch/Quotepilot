"""Generate QuotePilot's reproducible handwritten grocery-list demo images."""
from __future__ import annotations

import random
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont


ROOT = Path(__file__).resolve().parents[1]
OUTPUT_DIR = ROOT / "demo" / "grocery_lists"
WIDTH, HEIGHT = 700, 800
SEED = 20261205
PAGES = {
    "list1.png": ("Ghar ka saman", ["2 kg aatta", "1 pkt dhudh", "1 tell", "6 andaa", "1 kg cheeni"]),
    "list2.png": ("Weekly list", ["5 kg chaawl", "1 L oyl", "2 pkt chay pati", "1 daal", "3 saabun"]),
    "list3.png": ("Shop order", ["10 pkt biskit", "2 kg nammak", "1 haldee", "4 magi", "1 dudh"]),
}


def handwriting_font(size: int) -> ImageFont.FreeTypeFont:
    candidates = (
        Path("C:/Windows/Fonts/comic.ttf"),
        Path("C:/Windows/Fonts/segoepr.ttf"),
        Path("/usr/share/fonts/truetype/comic/ComicSansMS.ttf"),
    )
    for path in candidates:
        if path.exists():
            return ImageFont.truetype(str(path), size)
    raise RuntimeError("A handwriting-style font is required (Comic Sans MS or Segoe Print).")


def draw_rotated_line(page: Image.Image, text: str, position: tuple[int, int], font: ImageFont.FreeTypeFont,
                      angle: float) -> None:
    bounds = font.getbbox(text)
    width, height, padding = bounds[2] - bounds[0], bounds[3] - bounds[1], 8
    ink = Image.new("RGBA", (width + padding * 2, height + padding * 2), (0, 0, 0, 0))
    ImageDraw.Draw(ink).text((padding - bounds[0], padding - bounds[1]), text,
                             font=font, fill=(26, 43, 112, 255))
    rotated = ink.rotate(angle, resample=Image.Resampling.BICUBIC, expand=True)
    page.alpha_composite(rotated, (position[0], position[1] - (rotated.height - ink.height) // 2))


def make_page(title: str, lines: list[str], rng: random.Random) -> Image.Image:
    page = Image.new("RGBA", (WIDTH, HEIGHT), (247, 240, 210, 255))
    draw = ImageDraw.Draw(page)
    for y in range(121, HEIGHT, 60):
        draw.line((30, y, WIDTH - 30, y), fill=(127, 173, 224, 210), width=2)
    draw.line((90, 0, 90, HEIGHT), fill=(220, 88, 88, 230), width=2)
    draw_rotated_line(page, title, (110, 38), handwriting_font(48), rng.uniform(-4, 4))
    for index, text in enumerate(lines):
        draw_rotated_line(page, text, (110, 130 + index * 60), handwriting_font(42), rng.uniform(-4, 4))
    return page.convert("RGB")


def main() -> None:
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    rng = random.Random(SEED)
    for filename, (title, lines) in PAGES.items():
        make_page(title, lines, rng).save(OUTPUT_DIR / filename, format="PNG", optimize=True)


if __name__ == "__main__":
    main()
