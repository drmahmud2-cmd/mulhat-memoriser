from pathlib import Path
from PIL import Image

SRC = next((p for p in (Path("icon-source.png"), Path("icon-source.jpg"), Path("icon-source.jpeg")) if p.exists()), None)
if not SRC:
    raise FileNotFoundError("Save the app icon as icon-source.jpg or icon-source.png in your project root first.")

img = Image.open(SRC).convert("RGBA")
# Center-crop to a clean square
side = min(img.size)
left = (img.width - side) // 2
top = (img.height - side) // 2
square = img.crop((left, top, left + side, top + side))

# 1. Windows Electron multi-resolution .ico
Path("build").mkdir(exist_ok=True)
square.resize((256, 256), Image.LANCZOS).save(
    "build/icon.ico",
    format="ICO",
    sizes=[(16, 16), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)],
)

# 2. Web / Vite / Certificate favicon
Path("public").mkdir(exist_ok=True)
square.resize((512, 512), Image.LANCZOS).save("public/favicon.png", format="PNG")

# 3. Android Capacitor icon (1024x1024) + emerald splash screen (2732x2732)
Path("assets").mkdir(exist_ok=True)
square.resize((1024, 1024), Image.LANCZOS).save("assets/icon-only.png", format="PNG")

splash = Image.new("RGBA", (2732, 2732), (10, 56, 38, 255))  # Deep emerald matching the icon border
logo_for_splash = square.resize((880, 880), Image.LANCZOS)
offset = (2732 - 880) // 2
splash.paste(logo_for_splash, (offset, offset), logo_for_splash)
splash.save("assets/splash.png", format="PNG")

print("Generated: build/icon.ico | public/favicon.png | assets/icon-only.png | assets/splash.png")