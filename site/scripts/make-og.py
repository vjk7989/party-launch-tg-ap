"""Generate public/og.png (1200x630). Run: python scripts/make-og.py  (needs Pillow)."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
W, H = 1200, 630
img = Image.new("RGB", (W, H), "#0d0a14")
d = ImageDraw.Draw(img)
def font(names, size):
    for n in names:
        try: return ImageFont.truetype(n, size)
        except OSError: pass
    return ImageFont.load_default()
B = ["C:/Windows/Fonts/arialbd.ttf", "DejaVuSans-Bold.ttf"]
R = ["C:/Windows/Fonts/arial.ttf", "DejaVuSans.ttf"]
d.rounded_rectangle((40, 40, W - 40, H - 40), 36, fill="#17121f", outline="#2a2338", width=2)
d.rounded_rectangle((80, 80, 168, 168), 22, fill="#a78bfa")
d.line((124, 110, 124, 150), fill="#0d0a14", width=8)
d.ellipse((116, 100, 132, 116), fill="#0d0a14")
d.text((190, 100), "Party launch · TG + AP", font=font(R, 30), fill="#b8b0c8")
y = 210
for line in ["Starting a political party in", "Telangana and Andhra Pradesh:", "what it takes"]:
    d.text((80, y), line, font=font(B, 62), fill="#f5f5f5"); y += 78
d.text((80, 470), "Costs · registration · compliance · teams · sources", font=font(R, 32), fill="#a78bfa")
x = 80
for label, col in (("Telangana", "#a78bfa"), ("Andhra Pradesh", "#5fd3e6")):
    f = font(B, 26); w = d.textlength(label, font=f) + 48
    d.rounded_rectangle((x, 530, x + w, 580), 25, outline=col, width=2)
    d.text((x + 24, 541), label, font=f, fill=col); x += w + 16
img.save(Path(__file__).resolve().parent.parent / "public" / "og.png")
