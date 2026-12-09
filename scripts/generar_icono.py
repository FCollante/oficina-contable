"""Genera el ícono del programa (build/icon.ico, build/icon.png y resources/icon.png).

Uso: python scripts/generar_icono.py
"""

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

RAIZ = Path(__file__).resolve().parent.parent
TAM = 1024
AZUL = (31, 78, 121, 255)
VERDE = (46, 160, 90, 255)
BLANCO = (255, 255, 255, 255)

img = Image.new("RGBA", (TAM, TAM), (0, 0, 0, 0))
d = ImageDraw.Draw(img)
d.rounded_rectangle([40, 40, TAM - 40, TAM - 40], radius=200, fill=AZUL)

# Hoja de calendario
x0, y0, x1, y1 = 230, 250, 794, 800
d.rounded_rectangle([x0, y0, x1, y1], radius=60, fill=BLANCO)
d.rounded_rectangle([x0, y0, x1, y0 + 150], radius=60, fill=(222, 234, 246, 255))
d.rectangle([x0, y0 + 90, x1, y0 + 150], fill=(222, 234, 246, 255))
for cx in (360, 664):
    d.rounded_rectangle([cx - 28, y0 - 60, cx + 28, y0 + 60], radius=28, fill=BLANCO, outline=AZUL, width=14)

# Ticket verde
d.line([(370, 560), (480, 670), (680, 430)], fill=VERDE, width=80, joint="curve")
for (px, py) in [(370, 560), (480, 670), (680, 430)]:
    d.ellipse([px - 40, py - 40, px + 40, py + 40], fill=VERDE)

(RAIZ / "build").mkdir(exist_ok=True)
(RAIZ / "resources").mkdir(exist_ok=True)
img.save(RAIZ / "build" / "icon.png")
img.resize((512, 512), Image.LANCZOS).save(RAIZ / "resources" / "icon.png")
img.save(RAIZ / "build" / "icon.ico", sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
print("ícono generado")
