from pathlib import Path
from PIL import Image

SRC = next(
    (p for p in (Path("icon-source.png"), Path("icon-source.jpg"), Path("icon-source.jpeg")) if p.exists()),
    None,
)
if not SRC:
    raise FileNotFoundError("Save your icon as icon-source.jpg or icon-source.png in the inner project folder first.")

img = Image.open(SRC).convert("RGBA")
side = min(img.size)
left = (img.width - side) // 2
top = (img.height - side) // 2
square = img.crop((left, top, left + side, top + side))

EMERALD = (10, 56, 38, 255)  # #0A3826 matching your border

# 1. Windows Electron .ico and web favicon
Path("build").mkdir(exist_ok=True)
square.resize((256, 256), Image.LANCZOS).save(
    "build/icon.ico",
    format="ICO",
    sizes=[(16, 16), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)],
)
Path("public").mkdir(exist_ok=True)
square.resize((512, 512), Image.LANCZOS).save("public/favicon.png", format="PNG")

# 2. Android legacy icon + Adaptive foreground/background + Splash screen
Path("assets").mkdir(exist_ok=True)
square.resize((1024, 1024), Image.LANCZOS).save("assets/icon-only.png", format="PNG")

# Adaptive foreground: scaled to 680x680 inside 1024x1024 so round/squircle masks never clip the gold ribbon
fg = Image.new("RGBA", (1024, 1024), (0, 0, 0, 0))
fg_inner = square.resize((680, 680), Image.LANCZOS)
fg.paste(fg_inner, ((1024 - 680) // 2, (1024 - 680) // 2), fg_inner)
fg.save("assets/icon-foreground.png", format="PNG")

# Adaptive background: solid matching emerald
bg = Image.new("RGBA", (1024, 1024), EMERALD)
bg.save("assets/icon-background.png", format="PNG")

# Splash screen (2732x2732)
splash = Image.new("RGBA", (2732, 2732), EMERALD)
logo_splash = square.resize((880, 880), Image.LANCZOS)
splash.paste(logo_splash, ((2732 - 880) // 2, (2732 - 880) // 2), logo_splash)
splash.save("assets/splash.png", format="PNG")

print("Generated all icons & Android Adaptive layers inside assets/!")