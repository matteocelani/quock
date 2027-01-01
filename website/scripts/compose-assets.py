"""Builds the site's committed images (device shots, icons, share card) from the repo's own captures.
Run `pnpm assets` from website/. The captures are exports of design/quock.fig, whose sample account shows initials."""

import math
import re
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[2]
SHOTS = ROOT / "docs" / "screenshots"
# Apple's bezel is never committed: design/README.md (Bezels) says where to download it.
FRAME = ROOT / "design" / "bezels" / "iphone-18-pro-max" / "iPhone 18 Pro Max - Black - Portrait.png"
# The App Store slide the Mac windows are cut from, and where they sit in it.
MAC_SLIDE = ROOT / "docs" / "store" / "mac" / "2.png"
MAC_WINDOW_ORIGIN = (408, 434)
MAC_WINDOW_RADIUS = 42
# The chat and Models windows inside that cut, as left, top, right, bottom: the slide's 1280 x 800 points at 1.6125.
MAC_WINDOWS = ((0, 0, 1806, 1129), (548, 306, 2064, 1290))
ICON = ROOT / "assets" / "images" / "icon-light.png"
PUBLIC = ROOT / "website" / "public"
APP = ROOT / "website" / "src" / "app"
SRC = ROOT / "website" / "src"

FONT_BOLD = Path("/Library/Fonts/SF-Pro-Display-Bold.otf")
FONT_REGULAR = Path("/Library/Fonts/SF-Pro-Display-Regular.otf")
# The share card's one paint of its own: the blue air at its foot, like the App Store screenshots.
OG_WASH = (232, 240, 252)


def read_source(path: str, pattern: str) -> re.Match[str]:
    """Each value keeps one home in the site's source; the script reads it from there."""
    match = re.search(pattern, (SRC / path).read_text(), re.S)
    if not match:
        sys.exit(f"compose-assets: {pattern!r} not found in src/{path}")
    return match


def oklch_to_rgb(lightness: float, chroma: float, hue: float) -> tuple[int, int, int]:
    a, b = chroma * math.cos(math.radians(hue)), chroma * math.sin(math.radians(hue))
    l_, m_, s_ = (
        (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3,
        (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3,
        (lightness - 0.0894841775 * a - 1.2914855480 * b) ** 3,
    )
    linear = (
        4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_,
        -1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_,
        -0.0041960863 * l_ - 0.7034186147 * m_ + 1.7076147010 * s_,
    )
    encode = lambda x: 12.92 * x if x <= 0.0031308 else 1.055 * x ** (1 / 2.4) - 0.055
    return tuple(round(255 * min(max(encode(x), 0), 1)) for x in linear)


def light_token(name: str) -> tuple[int, int, int]:
    value = read_source("app/globals.css", r":root,[^{]*\{(.*?)\}").group(1)
    raw = re.search(rf"--{name}:\s*([^;]+);", value).group(1).strip()
    if raw.startswith("#"):
        return tuple(int(raw[i : i + 2], 16) for i in (1, 3, 5))
    return oklch_to_rgb(*map(float, re.findall(r"[\d.]+", raw)))


SHOT_WIDTH = int(read_source("modules/home/screens.ts", r"SHOT_WIDTH = (\d+)").group(1))
SHOT_HEIGHT = int(read_source("modules/home/screens.ts", r"SHOT_HEIGHT = (\d+)").group(1))
# The frame's transparent screen cut-out starts here and matches the 1320x2868 captures.
FRAME_WIDTH, *SCREEN_ORIGIN = map(
    int, read_source("modules/home/screens.ts", r"FRAME = \{ width: (\d+), screenX: (\d+), screenY: (\d+) \}").groups()
)
SHARE = read_source("lib/metadata.ts", r"SHARE_IMAGE = \{(.*?)\} as const").group(1)
OG_PATH = re.search(r'url: "/([^"]+)"', SHARE).group(1)
OG_SIZE = (int(re.search(r"width: (\d+)", SHARE).group(1)), int(re.search(r"height: (\d+)", SHARE).group(1)))
OG_LINES = re.search(r'lines: \["([^"]+)", "([^"]+)"\]', SHARE).groups()
OG_SCREENS = re.search(r'screens: \["(\w+)", "(\w+)"\]', SHARE).groups()
SCREEN_DIR, SCREEN_EXT = read_source("modules/home/screens.ts", r"`/(\w+)/\$\{screen\}-\$\{SHOT_WIDTH\}\.(\w+)`").groups()
APP_ICON = read_source("components/global/logo.tsx", r'APP_ICON = \{ src: "/([^"]+)", size: (\d+) \}')
APP_ICON_PATH, APP_ICON_SIZE = APP_ICON.group(1), 2 * int(APP_ICON.group(2))
BRAND = read_source("lib/site.ts", r'name: "([^"]+)"').group(1)
ICON_SIZE = int(read_source("app/manifest.ts", r"ICON_SIZE = (\d+)").group(1))
ICON_RADIUS = float(read_source("app/globals.css", r"--radius-icon:\s*([\d.]+)%").group(1)) / 100
MAC_WINDOW_PATH, *MAC_WINDOW_SIZE = read_source(
    "modules/home/screens.ts", r'MAC_WINDOW = \{\s*src: "/([^"]+)",\s*width: (\d+),\s*height: (\d+)'
).groups()
MAC_WINDOW_SIZE = tuple(map(int, MAC_WINDOW_SIZE))
SCREEN_NAMES = re.findall(r'"(\w+)"', read_source("modules/home/screens.ts", r"type ScreenName =\s([^;]+);").group(1))
HEADLINE = read_source("modules/home/content.tsx", r'headline: \["([^"]+)", "([^"]+)"\]').groups()
INK, MUTED, MARKER, PAGE = (light_token(name) for name in ("foreground", "muted-foreground", "marker", "background"))
SHADE = tuple(map(int, read_source("app/globals.css", r"--shade:\s*(\d+) (\d+) (\d+);").groups()))
# --border is ink at 9%; on the card's page tint that is this solid hairline.
HAIRLINE = tuple(round(0.09 * i + 0.91 * p) for i, p in zip(INK, PAGE))


def screen_mask(frame: Image.Image) -> Image.Image:
    # The capture is a rectangle but the display has rounded corners that reach past the
    # bezel's outer curve, so clip to the hole: flood the transparent region from its centre.
    hole = frame.split()[3].point(lambda a: 255 if a < 10 else 0)
    ImageDraw.floodfill(hole, (frame.width // 2, frame.height // 2), 128)
    mask = hole.point(lambda v: 255 if v == 128 else 0)
    # Grow a few pixels so the capture tucks under the bezel instead of leaving a seam.
    return mask.filter(ImageFilter.MaxFilter(7))


def framed(name: str, frame: Image.Image, mask: Image.Image) -> Image.Image:
    shot = Image.open(SHOTS / f"{name}.png").convert("RGB")
    canvas = Image.new("RGBA", frame.size, (0, 0, 0, 0))
    placed = Image.new("RGB", frame.size, (0, 0, 0))
    placed.paste(shot, tuple(SCREEN_ORIGIN))
    canvas.paste(placed, (0, 0), mask)
    canvas.alpha_composite(frame)
    return canvas


def compose_screens(frame: Image.Image) -> dict[str, Image.Image]:
    out_dir = PUBLIC / SCREEN_DIR
    out_dir.mkdir(parents=True, exist_ok=True)
    devices = {}
    mask = screen_mask(frame)
    for name in SCREEN_NAMES:
        device = framed(name, frame, mask)
        devices[name] = device
        height = round(device.height * SHOT_WIDTH / device.width)
        if height != SHOT_HEIGHT:
            sys.exit(f"compose-assets: shots are now {SHOT_WIDTH}x{height}; set SHOT_HEIGHT in screens.ts to {height}")
        device.resize((SHOT_WIDTH, height), Image.LANCZOS).save(
            out_dir / f"{name}-{SHOT_WIDTH}.{SCREEN_EXT}", "WEBP", quality=84, method=6
        )
    return devices


def compose_mac_window() -> None:
    (left, top), (width, height) = MAC_WINDOW_ORIGIN, MAC_WINDOW_SIZE
    window = Image.open(MAC_SLIDE).convert("RGB").crop((left, top, left + width, top + height))
    # Drawn four times larger and scaled down, so the cut corners stay smooth.
    mask = Image.new("L", (4 * width, 4 * height), 0)
    for box in MAC_WINDOWS:
        x0, y0, x1, y1 = (4 * edge for edge in box)
        ImageDraw.Draw(mask).rounded_rectangle((x0, y0, x1 - 1, y1 - 1), radius=4 * MAC_WINDOW_RADIUS, fill=255)
    window.putalpha(mask.resize(window.size, Image.LANCZOS))
    window.save(PUBLIC / MAC_WINDOW_PATH, "WEBP", quality=84, method=6)


def compose_icons() -> None:
    icon = Image.open(ICON).convert("RGB")
    icon.resize((ICON_SIZE, ICON_SIZE), Image.LANCZOS).save(APP / "icon.png", optimize=True)
    icon.resize((180, 180), Image.LANCZOS).save(APP / "apple-icon.png", optimize=True)
    # The header shows the real app icon, so the site and the Home Screen match.
    icon.resize((APP_ICON_SIZE, APP_ICON_SIZE), Image.LANCZOS).save(PUBLIC / APP_ICON_PATH, optimize=True)
    icon.convert("RGBA").save(APP / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)])


def compose_og(devices: dict[str, Image.Image]) -> None:
    w, h = OG_SIZE
    card = Image.new("RGB", OG_SIZE, PAGE)
    # Soft top-to-bottom wash, the same white-to-blue air as the App Store screenshots.
    wash = Image.linear_gradient("L").resize(OG_SIZE)
    card = Image.composite(Image.new("RGB", OG_SIZE, OG_WASH), card, wash)
    draw = ImageDraw.Draw(card)

    bold = ImageFont.truetype(str(FONT_BOLD), 92)
    small = ImageFont.truetype(str(FONT_REGULAR), 30)
    brand = ImageFont.truetype(str(FONT_BOLD), 34)

    icon = Image.open(ICON).convert("RGB").resize((64, 64), Image.LANCZOS)
    icon_mask = Image.new("L", (64, 64), 0)
    ImageDraw.Draw(icon_mask).rounded_rectangle((0, 0, 63, 63), radius=round(64 * ICON_RADIUS), fill=255)
    card.paste(icon, (72, 64), icon_mask)
    draw.rounded_rectangle((72, 64, 135, 127), radius=round(64 * ICON_RADIUS), outline=HAIRLINE, width=1)
    draw.text((152, 96), BRAND, font=brand, fill=INK, anchor="lm")

    draw.text((68, 250), HEADLINE[0], font=bold, fill=INK, anchor="ls")
    # Same highlighter stroke as the site's headline: the lower half of the line, behind the words.
    left, top, right, bottom = draw.textbbox((68, 350), HEADLINE[1], font=bold, anchor="ls")
    draw.rectangle((left - 4, top + (bottom - top) * 0.52, right + 4, bottom + 6), fill=MARKER)
    draw.text((68, 350), HEADLINE[1], font=bold, fill=INK, anchor="ls")
    draw.text((74, 440), OG_LINES[0], font=small, fill=MUTED, anchor="ls")
    draw.text((74, 480), OG_LINES[1], font=small, fill=MUTED, anchor="ls")

    # Blur clamps at the image edge, so the shadow gets a margin or it renders as a hard box.
    pad = 96
    for name, x, y in zip(OG_SCREENS, (640, 890), (70, 120)):
        device = devices[name]
        height = 650
        phone = device.resize((round(device.width * height / device.height), height), Image.LANCZOS)
        shadow = Image.new("L", (phone.width + 2 * pad, phone.height + 2 * pad), 0)
        shadow.paste(phone.split()[3].point(lambda a: 60 if a > 128 else 0), (pad, pad))
        shadow = shadow.filter(ImageFilter.GaussianBlur(36))
        card.paste(SHADE, (x - pad, y + 28 - pad), shadow)
        card.paste(phone, (x, y), phone)

    card.save(PUBLIC / OG_PATH, optimize=True)


def main() -> int:
    if not FRAME.exists():
        sys.exit(f"compose-assets: {FRAME.relative_to(ROOT)} is missing; see Bezels in design/README.md")
    if not MAC_SLIDE.exists():
        sys.exit(f"compose-assets: {MAC_SLIDE.relative_to(ROOT)} is missing")
    frame = Image.open(FRAME).convert("RGBA")
    if frame.width != FRAME_WIDTH:
        sys.exit(f"compose-assets: the bezel is {frame.width}px wide; measure FRAME in screens.ts again")
    devices = compose_screens(frame)
    compose_mac_window()
    compose_icons()
    compose_og(devices)
    print("assets written to website/public and website/src/app")
    return 0


if __name__ == "__main__":
    sys.exit(main())
