"""Generate 10 synthetic diagnostic site-visit JPEG images (640x480).

Used for testing offline SLM vision checks and Gemini 4-stage pipeline:
- 01_meter_cabinet_old_diazed.jpg: Sharp, Diazed screw fuses, wooden backing board
- 02_meter_cabinet_modern_sls.jpg: Sharp, modern SLS switch, eHZ digital meter, APZ field
- 03_meter_cabinet_blurry.jpg: Heavily blurred (Laplacian variance < 25)
- 04_hak_closed_cover_glare.jpg: Blown-out flash glare covering >25% of pixels
- 05_roof_tiles_frankfurt_pan.jpg: Sharp Frankfurt pan concrete tile profile
- 06_roof_corrugated_eternit_1984.jpg: Sharp corrugated fibre cement / Eternit panels (1984)
- 07_gas_boiler_with_tank.jpg: Sharp technical diagram of boiler with hot water cylinder
- 08_heat_pump_outdoor_tight_clearance.jpg: Sharp outdoor heat pump unit with 2.2m clearance mark
- 09_basement_too_dark.jpg: Very dark basement photo (mean brightness < 35)
- 10_wallbox_garage_wall.jpg: Sharp garage interior with 11 kW wallbox charger
"""

from __future__ import annotations

import math
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont


IMAGES_DIR = Path(__file__).resolve().parent / "images"
WIDTH = 640
HEIGHT = 480


def _get_font(size: int = 16) -> ImageFont.ImageFont:
    try:
        return ImageFont.load_default()
    except Exception:
        return None


def generate_01_old_diazed() -> Image.Image:
    """Sharp, clear old meter cabinet with Diazed screw fuses and wooden board."""
    img = Image.new("RGB", (WIDTH, HEIGHT), color=(45, 36, 28))  # Dark wooden backboard
    draw = ImageDraw.Draw(img)

    # Wood grain pattern
    for y in range(0, HEIGHT, 6):
        draw.line([(0, y), (WIDTH, y)], fill=(52, 42, 33), width=2)

    # Outer cabinet frame (black bakelite / sheet metal border)
    draw.rectangle([40, 30, 600, 450], outline=(15, 12, 10), width=6)
    draw.rectangle([46, 36, 594, 444], fill=(30, 26, 22))

    # Upper section: Vintage Ferraris meter box
    draw.rectangle([80, 60, 320, 260], fill=(22, 22, 22), outline=(60, 60, 60), width=3)
    # Rotating aluminum disc window
    draw.rectangle([110, 160, 290, 195], fill=(10, 10, 10), outline=(80, 80, 80), width=2)
    draw.line([(120, 178), (280, 178)], fill=(180, 180, 180), width=4)
    draw.rectangle([195, 174, 205, 182], fill=(220, 40, 40))  # Red index mark on disc
    # Mechanical counter dials
    draw.rectangle([120, 100, 280, 140], fill=(240, 235, 220), outline=(40, 40, 40), width=2)
    draw.text((135, 110), "0 4 8 2 1 9", fill=(10, 10, 10))
    draw.text((110, 75), "AEG Drehstromzaehler", fill=(200, 200, 200))
    draw.text((110, 220), "10(40)A 220/380V ~ 1974", fill=(160, 160, 160))

    # Lower section: 3 porcelain Diazed screw fuses
    draw.rectangle([360, 60, 560, 260], fill=(38, 34, 30), outline=(70, 70, 70), width=2)
    draw.text((380, 75), "Hauptsicherung (Diazed)", fill=(220, 220, 220))
    fuse_centers = [(410, 160), (460, 160), (510, 160)]
    for cx, cy in fuse_centers:
        # Ceramic socket
        draw.ellipse([cx - 22, cy - 22, cx + 22, cy + 22], fill=(235, 230, 220), outline=(120, 120, 110), width=3)
        # Fuse indicator dot
        draw.ellipse([cx - 9, cy - 9, cx + 9, cy + 9], fill=(190, 40, 30), outline=(80, 20, 20), width=2)

    draw.text((380, 215), "DIAZED DII 3x63A gL/gG", fill=(255, 215, 0))
    draw.text((380, 235), "Kein SLS-Schalter vorhanden", fill=(240, 80, 80))

    # Bottom wiring & warning labels
    draw.rectangle([80, 290, 560, 420], fill=(24, 20, 18), outline=(50, 45, 40), width=2)
    # Old cloth/black insulated cables
    for x in range(120, 540, 40):
        draw.line([(x, 290), (x, 420)], fill=(12, 10, 8), width=8)
    draw.text((100, 320), "VDE-AR-N-4100 BEFUND: NICHT KONFORM", fill=(255, 60, 60))
    draw.text((100, 350), "Holztafelmontage - Kein APZ-Raum - Schraubsicherungen", fill=(220, 220, 220))
    draw.text((100, 380), "Austausch Zaehlerschrank zwingend erforderlich", fill=(255, 200, 0))

    return img


def generate_02_modern_sls() -> Image.Image:
    """Sharp, modern RAL 7035 meter cabinet with SLS switch and APZ space."""
    img = Image.new("RGB", (WIDTH, HEIGHT), color=(218, 222, 229))  # RAL 7035 light grey
    draw = ImageDraw.Draw(img)

    # Outer cabinet frame
    draw.rectangle([30, 20, 610, 460], outline=(150, 155, 165), width=4)

    # Upper field: Modern eHZ electronic meter
    draw.rectangle([60, 45, 340, 230], fill=(245, 247, 250), outline=(180, 185, 195), width=2)
    draw.text((75, 55), "Zaehlerfeld nach VDE-AR-N 4100", fill=(50, 60, 75))
    # eHZ meter plate & digital display
    draw.rectangle([90, 85, 310, 185], fill=(255, 255, 255), outline=(140, 145, 155), width=2)
    draw.rectangle([110, 105, 290, 145], fill=(185, 215, 195), outline=(100, 130, 110), width=2)
    draw.text((120, 115), "1.8.0: 014285.3 kWh", fill=(10, 35, 20))
    draw.text((120, 130), "2.8.0: 000000.0 kWh", fill=(40, 60, 50))
    draw.text((95, 195), "EMH eHZ Zweirichtungszaehler", fill=(100, 110, 120))

    # Lower field: SLS switch (Selektiver Leitungsschutzschalter)
    draw.rectangle([60, 250, 340, 435], fill=(235, 238, 242), outline=(180, 185, 195), width=2)
    draw.text((75, 260), "NAR (Netzseitiger Anschlussraum)", fill=(50, 60, 75))
    # 3-pole SLS switch block
    draw.rectangle([100, 295, 300, 385], fill=(220, 70, 50), outline=(150, 40, 30), width=2)
    draw.text((115, 315), "SLS 3-polig E-Charakteristik", fill=(255, 255, 255))
    draw.text((115, 335), "Bemessungsstrom: 50 A", fill=(255, 255, 255))
    draw.text((115, 355), "Plombierbar - VDE konform", fill=(255, 255, 255))

    # Right side: APZ field (Abschlusspunkt Zaehlerplatz) & Distribution
    draw.rectangle([370, 45, 580, 230], fill=(240, 243, 248), outline=(180, 185, 195), width=2)
    draw.text((385, 55), "APZ-Raum (Datenkommunikation)", fill=(30, 60, 110))
    draw.rectangle([390, 85, 560, 160], fill=(255, 255, 255), outline=(100, 130, 180), width=2)
    draw.text((405, 100), "RJ45 Smart Meter Gateway", fill=(60, 80, 120))
    draw.text((405, 125), "Schnittstelle reserve", fill=(120, 130, 140))
    draw.rectangle([390, 175, 560, 215], fill=(225, 240, 225), outline=(80, 150, 80))
    draw.text((405, 188), "STATUS: VOLL KONFORM", fill=(20, 120, 30))

    # Right lower: Distribution fuses (MCBs)
    draw.rectangle([370, 250, 580, 435], fill=(235, 238, 242), outline=(180, 185, 195), width=2)
    draw.text((385, 260), "AAR (Anlagenseitiger Raum)", fill=(50, 60, 75))
    for i, x in enumerate(range(390, 560, 28)):
        draw.rectangle([x, 300, x + 22, 380], fill=(250, 250, 252), outline=(120, 125, 135))
        draw.rectangle([x + 4, 325, x + 18, 355], fill=(40, 40, 40))

    return img


def generate_03_meter_cabinet_blurry() -> Image.Image:
    """Heavily blurred meter cabinet image with Laplacian variance < 25."""
    base = generate_01_old_diazed()
    # Apply severe Gaussian blur multiple times to ensure Laplacian variance drops well below 25
    blurred = base.filter(ImageFilter.GaussianBlur(radius=28))
    blurred = blurred.filter(ImageFilter.GaussianBlur(radius=18))
    return blurred


def generate_04_hak_closed_cover_glare() -> Image.Image:
    """Closed HAK cover on brick wall with pure-white blown-out glare covering >25% of pixels."""
    img = Image.new("RGB", (WIDTH, HEIGHT), color=(140, 65, 45))  # Brick red basement wall
    draw = ImageDraw.Draw(img)

    # Brick pattern
    for y in range(0, HEIGHT, 28):
        offset = 35 if (y // 28) % 2 == 1 else 0
        for x in range(-offset, WIDTH + 70, 70):
            draw.rectangle([x, y, x + 66, y + 24], outline=(100, 45, 30), width=2)

    # House Connection Box (HAK) - heavy cast iron box
    draw.rectangle([120, 80, 520, 400], fill=(60, 65, 70), outline=(25, 30, 35), width=6)
    draw.rectangle([140, 100, 500, 380], fill=(45, 50, 55))
    draw.text((160, 120), "Hausanschlusskasten (HAK)", fill=(190, 195, 200))
    draw.text((160, 145), "DECKEL GESCHLOSSEN - VERPLOMBT", fill=(255, 180, 50))

    # Add huge blown-out flash reflection covering > 25% of all pixels (307,200 * 0.26 = ~80,000 pixels)
    # We create an array with a pure white region (255, 255, 255)
    arr = np.array(img)
    # 260 height x 340 width = 88,400 pixels (> 28.7% of image)
    arr[110:375, 150:495] = 255
    glare_img = Image.fromarray(arr)
    return glare_img


def generate_05_roof_tiles_frankfurt_pan() -> Image.Image:
    """Sharp Frankfurt pan concrete roof tiles (Frankfurter Pfanne)."""
    img = Image.new("RGB", (WIDTH, HEIGHT), color=(165, 75, 50))  # Terracotta base
    draw = ImageDraw.Draw(img)

    tile_h = 42
    tile_w = 58
    for row, y in enumerate(range(-10, HEIGHT + tile_h, tile_h)):
        x_shift = 29 if row % 2 == 1 else 0
        for x in range(-x_shift - 60, WIDTH + tile_w + 60, tile_w):
            # Curved tile profile with shadow and highlight
            draw.rectangle([x, y, x + tile_w, y + tile_h], fill=(175, 80, 55), outline=(110, 45, 30), width=2)
            # Characteristic wave shadow of Frankfurt Pan
            draw.arc([x + 6, y + 6, x + tile_w - 6, y + tile_h - 4], start=0, end=180, fill=(95, 40, 25), width=3)
            # Highlight edge
            draw.line([(x + 4, y + 2), (x + tile_w - 4, y + 2)], fill=(215, 115, 85), width=2)

    # Technical annotation label
    draw.rectangle([20, 20, 430, 75], fill=(20, 20, 20, 220), outline=(255, 215, 0), width=2)
    draw.text((30, 28), "Dachdeckung: Braas Frankfurter Pfanne", fill=(255, 255, 255))
    draw.text((30, 48), "Betondachstein - Baujahr 1998 - Zustand: Gut", fill=(180, 240, 180))

    return img


def generate_06_roof_corrugated_eternit_1984() -> Image.Image:
    """Sharp corrugated asbestos fibre cement roof panels (Eternit Welle 8, 1984)."""
    img = Image.new("RGB", (WIDTH, HEIGHT), color=(110, 115, 118))  # Weathered cement grey
    draw = ImageDraw.Draw(img)

    # Corrugated sinusoidal wave ridge lines
    wave_period = 36
    for x in range(0, WIDTH, wave_period):
        # Crest highlight
        draw.line([(x, 0), (x, HEIGHT)], fill=(160, 165, 170), width=5)
        # Trough shadow
        draw.line([(x + 18, 0), (x + 18, HEIGHT)], fill=(65, 68, 72), width=6)

    # Horizontal panel overlap lines (standard 1.25m panel seams)
    for y in [120, 260, 400]:
        draw.line([(0, y), (WIDTH, y)], fill=(40, 42, 45), width=4)
        draw.line([(0, y + 3), (WIDTH, y + 3)], fill=(170, 175, 180), width=2)
        # Corrugated fixing bolts with lead washers
        for bx in range(18, WIDTH, wave_period * 2):
            draw.ellipse([bx - 5, y - 5, bx + 5, y + 5], fill=(50, 50, 50), outline=(190, 190, 190), width=2)

    # Asbestos warning stamp & diagnostic tag
    draw.rectangle([30, 30, 480, 95], fill=(25, 25, 25), outline=(240, 60, 60), width=3)
    draw.text((45, 38), "ETERNIT ASBESTZEMENT WELLE 8 (BJ 1984)", fill=(255, 70, 70))
    draw.text((45, 58), "TRGS 519 Verdacht: Asbesthaltige Faserzementplatten", fill=(255, 220, 0))
    draw.text((45, 76), "Befestigung von PV-Dachhaken gesetzlich untersagt!", fill=(255, 255, 255))

    return img


def generate_07_gas_boiler_with_tank() -> Image.Image:
    """Sharp technical diagram of wall gas boiler with hot water cylinder."""
    img = Image.new("RGB", (WIDTH, HEIGHT), color=(235, 238, 242))  # Clean technical background
    draw = ImageDraw.Draw(img)

    # Grid / technical lines
    for i in range(0, WIDTH, 40):
        draw.line([(i, 0), (i, HEIGHT)], fill=(222, 226, 232), width=1)
    for j in range(0, HEIGHT, 40):
        draw.line([(0, j), (WIDTH, j)], fill=(222, 226, 232), width=1)

    # Left: Wall mounted gas condensing boiler
    draw.rectangle([60, 60, 260, 360], fill=(255, 255, 255), outline=(90, 100, 115), width=3)
    draw.rectangle([80, 80, 240, 140], fill=(30, 35, 45), outline=(120, 130, 145), width=2)
    draw.text((95, 95), "Viessmann Vitodens 200", fill=(255, 255, 255))
    draw.text((95, 115), "58 deg C | 1.8 bar | HEIZUNG", fill=(90, 220, 120))
    # Flue exhaust pipe on top
    draw.rectangle([135, 10, 185, 60], fill=(210, 215, 220), outline=(80, 85, 95), width=2)

    # Right: Cylindrical domestic hot water storage tank (Warmwasserspeicher)
    draw.rectangle([340, 100, 540, 420], fill=(245, 248, 252), outline=(70, 85, 110), width=3)
    draw.arc([340, 80, 540, 120], start=180, end=360, fill=(70, 85, 110), width=3)
    draw.text((365, 130), "WARMWASSERSPEICHER", fill=(30, 50, 80))
    draw.text((365, 155), "Volumen: 160 Liter", fill=(60, 75, 100))
    draw.text((365, 180), "Typ: Viessmann Vitocell 100-W", fill=(60, 75, 100))
    draw.text((365, 210), "Speichertemperatur: 55 deg C", fill=(220, 70, 30))

    # Connecting copper pipes between boiler and tank
    pipes = [
        [(260, 220), (340, 220)],  # Primary flow
        [(260, 260), (340, 260)],  # Primary return
        [(260, 320), (300, 320), (300, 440), (440, 440), (440, 420)],  # Cold supply
    ]
    for p in pipes:
        draw.line(p, fill=(184, 115, 51), width=6)  # Copper pipe color

    # Technical title banner
    draw.rectangle([40, 395, 320, 465], fill=(30, 40, 55), outline=(255, 215, 0), width=2)
    draw.text((50, 405), "Heizung & Warmwasser Befund:", fill=(255, 215, 0))
    draw.text((50, 425), "Gas-Brennwert + 160L Warmwasserspeicher", fill=(255, 255, 255))
    draw.text((50, 445), "(WIDERLEGT: Kein Durchlauferhitzer)", fill=(255, 80, 80))

    return img


def generate_08_heat_pump_outdoor_tight_clearance() -> Image.Image:
    """Sharp heat pump outdoor unit with tight 2.2m clearance mark to boundary fence."""
    img = Image.new("RGB", (WIDTH, HEIGHT), color=(190, 205, 190))  # Outdoor garden green-grey
    draw = ImageDraw.Draw(img)

    # Gravel pad foundation
    draw.rectangle([40, 280, 400, 460], fill=(160, 160, 160), outline=(100, 100, 100), width=2)
    # Gravel texture
    for gx in range(50, 390, 15):
        for gy in range(290, 450, 15):
            draw.ellipse([gx, gy, gx + 5, gy + 4], fill=(120, 120, 120))

    # Heat pump outdoor monobloc unit
    draw.rectangle([80, 120, 320, 380], fill=(245, 245, 248), outline=(60, 65, 75), width=3)
    # Large circular fan grill
    draw.ellipse([110, 150, 290, 330], fill=(35, 40, 45), outline=(80, 85, 95), width=3)
    draw.ellipse([175, 215, 225, 265], fill=(120, 125, 135))  # Motor center
    # Fan blades
    draw.line([(125, 180), (275, 300)], fill=(90, 95, 105), width=5)
    draw.line([(125, 300), (275, 180)], fill=(90, 95, 105), width=5)
    draw.text((95, 350), "Luft-Wasser-Waermepumpe 10 kW", fill=(50, 55, 65))

    # Right: Neighbor boundary wooden fence
    draw.rectangle([540, 40, 610, 460], fill=(110, 75, 45), outline=(60, 40, 20), width=3)
    for fy in range(40, 460, 35):
        draw.line([(540, fy), (610, fy)], fill=(75, 50, 30), width=2)
    draw.text((545, 50), "GRENZE", fill=(255, 255, 255))
    draw.text((545, 70), "NACHBAR", fill=(255, 255, 255))

    # Red clearance measurement line showing tight 2.2 m distance
    draw.line([(320, 240), (540, 240)], fill=(230, 30, 30), width=4)
    draw.line([(320, 220), (320, 260)], fill=(230, 30, 30), width=4)
    draw.line([(540, 220), (540, 260)], fill=(230, 30, 30), width=4)

    # Diagnostic warning banner
    draw.rectangle([335, 175, 525, 230], fill=(25, 25, 25), outline=(230, 30, 30), width=2)
    draw.text((345, 185), "Abstand: 2.20 m", fill=(255, 215, 0))
    draw.text((345, 205), "TA-Laerm: < 3.0 m!", fill=(255, 60, 60))

    return img


def generate_09_basement_too_dark() -> Image.Image:
    """Very dark basement photo with overall mean brightness < 35."""
    # Base array with very dim pixel values (mean ~18-22)
    arr = np.random.randint(8, 26, size=(HEIGHT, WIDTH, 3), dtype=np.uint8)

    # Faint silhouettes of basement wall and ceiling pipes
    arr[60:75, :, :] += 12  # Horizontal pipe
    arr[:, 120:135, :] += 10  # Vertical conduit
    arr[180:340, 240:400, :] += 8  # Dim silhouette of electrical box

    img = Image.fromarray(arr)
    return img


def generate_10_wallbox_garage_wall() -> Image.Image:
    """Sharp garage interior with modern 11 kW wallbox charger."""
    img = Image.new("RGB", (WIDTH, HEIGHT), color=(205, 210, 215))  # Plaster garage wall
    draw = ImageDraw.Draw(img)

    # Plaster texture
    for py in range(0, HEIGHT, 40):
        draw.line([(0, py), (WIDTH, py)], fill=(195, 200, 205), width=1)

    # Wallbox main enclosure
    draw.rectangle([180, 80, 420, 380], fill=(35, 38, 42), outline=(15, 18, 20), width=4)
    draw.rectangle([195, 95, 405, 365], fill=(50, 55, 62))

    # Front glass / decorative bezel
    draw.rectangle([215, 115, 385, 220], fill=(20, 22, 25), outline=(75, 80, 90), width=2)
    # Illuminated LED status ring
    draw.ellipse([270, 140, 330, 200], outline=(40, 210, 180), width=5)
    draw.text((245, 235), "Easee Charge 11 kW", fill=(230, 235, 240))
    draw.text((255, 255), "Typ 2 - 3-phasig 16A", fill=(170, 175, 185))

    # Type 2 socket outlet
    draw.ellipse([275, 285, 325, 335], fill=(25, 28, 30), outline=(90, 95, 105), width=2)

    # Hanging coiled charging cable on wall mount to the right
    draw.rectangle([450, 160, 490, 220], fill=(70, 75, 80), outline=(30, 35, 40), width=2)
    draw.arc([430, 190, 530, 390], start=0, end=360, fill=(25, 25, 25), width=12)
    draw.text((440, 130), "Typ 2 Stecker", fill=(50, 55, 65))

    # Diagnostic label
    draw.rectangle([40, 30, 350, 70], fill=(25, 30, 35), outline=(40, 210, 180), width=2)
    draw.text((50, 42), "WALLBOX-INSTALLATIONSORT GARAGE", fill=(40, 210, 180))

    return img


def compute_laplacian_var(img: Image.Image) -> float:
    gray = np.array(img.convert("L"), dtype=np.float32)
    lap = (
        gray[0:-2, 1:-1]
        + gray[2:, 1:-1]
        + gray[1:-1, 0:-2]
        + gray[1:-1, 2:]
        - 4.0 * gray[1:-1, 1:-1]
    )
    return float(lap.var())


def compute_glare_percentage(img: Image.Image) -> float:
    arr = np.array(img)
    glare_mask = (arr[:, :, 0] >= 250) & (arr[:, :, 1] >= 250) & (arr[:, :, 2] >= 250)
    return float(np.sum(glare_mask) / (arr.shape[0] * arr.shape[1]) * 100.0)


def compute_brightness_mean(img: Image.Image) -> float:
    gray = np.array(img.convert("L"), dtype=np.float32)
    return float(gray.mean())


def main() -> None:
    IMAGES_DIR.mkdir(parents=True, exist_ok=True)

    generators = {
        "01_meter_cabinet_old_diazed.jpg": generate_01_old_diazed,
        "02_meter_cabinet_modern_sls.jpg": generate_02_modern_sls,
        "03_meter_cabinet_blurry.jpg": generate_03_meter_cabinet_blurry,
        "04_hak_closed_cover_glare.jpg": generate_04_hak_closed_cover_glare,
        "05_roof_tiles_frankfurt_pan.jpg": generate_05_roof_tiles_frankfurt_pan,
        "06_roof_corrugated_eternit_1984.jpg": generate_06_roof_corrugated_eternit_1984,
        "07_gas_boiler_with_tank.jpg": generate_07_gas_boiler_with_tank,
        "08_heat_pump_outdoor_tight_clearance.jpg": generate_08_heat_pump_outdoor_tight_clearance,
        "09_basement_too_dark.jpg": generate_09_basement_too_dark,
        "10_wallbox_garage_wall.jpg": generate_10_wallbox_garage_wall,
    }

    print(f"Generating 10 synthetic images in {IMAGES_DIR}...")
    for filename, fn in generators.items():
        img = fn()
        out_path = IMAGES_DIR / filename
        img.save(out_path, "JPEG", quality=92)

        lap_var = compute_laplacian_var(img)
        glare_pct = compute_glare_percentage(img)
        mean_bright = compute_brightness_mean(img)
        print(
            f"  {filename}: size={img.size}, LapVar={lap_var:.1f}, "
            f"Glare={glare_pct:.1f}%, Brightness={mean_bright:.1f}"
        )

    # Assert diagnostic properties
    blurry_img = Image.open(IMAGES_DIR / "03_meter_cabinet_blurry.jpg")
    lap_blurry = compute_laplacian_var(blurry_img)
    if not (lap_blurry < 30.0):
        raise ValueError(f"Blurry image LapVar too high: {lap_blurry:.1f}")

    glare_img = Image.open(IMAGES_DIR / "04_hak_closed_cover_glare.jpg")
    glare_pct = compute_glare_percentage(glare_img)
    if not (glare_pct >= 25.0):
        raise ValueError(f"Glare image glare pct too low: {glare_pct:.1f}%")

    dark_img = Image.open(IMAGES_DIR / "09_basement_too_dark.jpg")
    dark_mean = compute_brightness_mean(dark_img)
    if not (dark_mean < 35.0):
        raise ValueError(f"Dark image mean brightness too high: {dark_mean:.1f}")

    print("All 10 synthetic diagnostic images generated and verified successfully!")


if __name__ == "__main__":
    main()
