"""
compile_studio_photoreal_assets.py — AVA Photorealism Asset Pipeline
1. Downloads real photographed CC0 Poly Haven 1K Sky HDRIs & 1K PBR Texture Sets
   (mowed turf, architectural concrete paving, cast-in-place seat-wall concrete, furrowed & exfoliating tree bark).
2. Generates studio-photographed botanical branch sprigs (all 8 NC Piedmont tree species + blooms),
   4 foundation/rain-garden understory plant clumps, and 8 diverse NC A&T campus entourage people
   (4 walking + 4 seated) via Gemini Image with exact chroma-key alpha matting & spill decontamination.
3. Saves a visual QA contact sheet for immediate verification.

Think! Design and Planning, LLC — AVA V.4 Architectural 3D Studio
"""

import os
import io
import json
import base64
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import binary_erosion, binary_dilation, gaussian_filter, label

AVA_ROOT = r"C:\Users\Chris\Desktop\WEBSITES\AVA V.4"
STUDIO_DIR = os.path.join(AVA_ROOT, "data", "models", "studio")
ENV_DIR = os.path.join(STUDIO_DIR, "env")
TEX_DIR = os.path.join(STUDIO_DIR, "tex")
PEOPLE_DIR = os.path.join(STUDIO_DIR, "people")
QA_SHEET_PATH = r"C:\Users\Chris\.gemini\antigravity\brain\480905f8-d8d9-4bb1-98c6-115e84474478\scratch\photoreal_sprites_qa.png"

os.makedirs(ENV_DIR, exist_ok=True)
os.makedirs(TEX_DIR, exist_ok=True)
os.makedirs(PEOPLE_DIR, exist_ok=True)

GEMINI_KEY = os.environ.get("GEMINI_API_KEY", "").strip()
GEMINI_MODEL = "gemini-2.5-flash-image"


def fetch_json(url):
    req = urllib.request.Request(url, headers={"User-Agent": "AVA-Studio-AssetCompiler/1.0"})
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.loads(resp.read().decode("utf-8"))


def download_file(url, dst, force=False):
    if os.path.exists(dst) and os.path.getsize(dst) > 10000 and not force:
        return dst
    req = urllib.request.Request(url, headers={"User-Agent": "AVA-Studio-AssetCompiler/1.0"})
    with urllib.request.urlopen(req, timeout=60) as resp:
        data = resp.read()
    with open(dst, "wb") as f:
        f.write(data)
    return dst


def download_polyhaven_assets():
    print("\n[1/3] Downloading CC0 Poly Haven Sky HDRIs & real 1K PBR textures...")
    hdris = [
        ("kloofendal_48d_partly_cloudy_puresky", os.path.join(ENV_DIR, "sky_clear.hdr")),
        ("belfast_sunset_puresky", os.path.join(ENV_DIR, "sky_golden.hdr")),
    ]
    for hid, dst in hdris:
        info = fetch_json(f"https://api.polyhaven.com/files/{hid}")
        url = info["hdri"]["1k"]["hdr"]["url"]
        download_file(url, dst)
        print(f"    HDRI: {os.path.basename(dst)} ({os.path.getsize(dst)/1e6:.2f} MB)")

    tex_sets = [
        ("grass_ground",         "turf",      True),
        ("concrete_pavement_02", "concrete",  False),
        ("concrete_floor_02",    "limestone", False),
        ("bark_brown_02",        "bark_dark", False),
        ("bark_platanus",        "bark_birch", False),
    ]
    for tid, prefix, tune_turf in tex_sets:
        info = fetch_json(f"https://api.polyhaven.com/files/{tid}")
        for key, suf in [("Diffuse", "albedo"), ("nor_gl", "normal"), ("Rough", "rough")]:
            if key not in info or "1k" not in info[key]:
                continue
            url = info[key]["1k"]["jpg"]["url"]
            dst = os.path.join(TEX_DIR, f"{prefix}_{suf}.jpg")
            download_file(url, dst, force=True)
            # Subtle healthy Piedmont fescue lawn calibration on photographed grass diffuse
            if tune_turf and suf == "albedo":
                im = Image.open(dst).convert("RGB")
                arr = np.asarray(im, dtype=np.float32)
                arr[:, :, 0] *= 0.90
                arr[:, :, 1] *= 1.06
                arr[:, :, 2] *= 0.86
                Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8)).save(dst, "JPEG", quality=90)
        print(f"    PBR set: {prefix}_* (from Poly Haven CC0 '{tid}')")


def generate_gemini_image(prompt, aspect="1:1"):
    if not GEMINI_KEY:
        raise RuntimeError("GEMINI_API_KEY not found in environment")
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{GEMINI_MODEL}:generateContent?key={GEMINI_KEY}"
    payload = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {
            "responseModalities": ["IMAGE"],
            "imageConfig": {"aspectRatio": aspect}
        }
    }
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST"
    )
    with urllib.request.urlopen(req, timeout=90) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    for cand in data.get("candidates", []):
        for part in cand.get("content", {}).get("parts", []):
            inline = part.get("inlineData") or part.get("inline_data")
            if inline and inline.get("data"):
                raw = base64.b64decode(inline["data"])
                return Image.open(io.BytesIO(raw)).convert("RGB")
    raise RuntimeError(f"No image returned from {GEMINI_MODEL}")


def chroma_matte_and_defringe(im_rgb, key_mode="magenta", out_size=(512, 512), anchor_bottom=False):
    """Studio-grade chroma-key alpha matte + color-spill decontamination + clean framing."""
    arr = np.asarray(im_rgb, dtype=np.float32) / 255.0
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]

    # Sample actual corner background color to adapt automatically to slight Gemini shade shifts
    h, w = r.shape
    corners = np.concatenate([
        arr[:16, :16].reshape(-1, 3),
        arr[:16, -16:].reshape(-1, 3),
        arr[-16:, :16].reshape(-1, 3),
        arr[-16:, -16:].reshape(-1, 3),
    ], axis=0)
    bg_col = np.median(corners, axis=0)
    dist_bg = np.linalg.norm(arr - bg_col[None, None, :], axis=2)

    if key_mode == "magenta":
        # Magenta screen: high R & B, low G
        key_excess = np.minimum(r, b) - g
        is_bg = (dist_bg < 0.28) | ((key_excess > 0.16) & (g < 0.55))
        # Soft alpha ramp near edges
        alpha = np.clip((dist_bg - 0.18) / 0.20, 0.0, 1.0)
        alpha = np.where(key_excess > 0.22, 0.0, alpha)
        # Spill suppression: clamp magenta cast on edge pixels
        spill = np.maximum(0.0, np.minimum(r, b) - g * 1.08)
        r = np.clip(r - spill * 0.85, 0.0, 1.0)
        b = np.clip(b - spill * 0.85, 0.0, 1.0)
    elif key_mode == "cyan":
        # Cyan screen: high G & B, low R
        key_excess = np.minimum(g, b) - r
        is_bg = (dist_bg < 0.28) | ((key_excess > 0.16) & (r < 0.55))
        alpha = np.clip((dist_bg - 0.18) / 0.20, 0.0, 1.0)
        alpha = np.where(key_excess > 0.22, 0.0, alpha)
        spill = np.maximum(0.0, np.minimum(g, b) - r * 1.08)
        g = np.clip(g - spill * 0.85, 0.0, 1.0)
        b = np.clip(b - spill * 0.85, 0.0, 1.0)
    else:  # "green" studio screen for people
        key_excess = g - np.maximum(r, b)
        is_bg = (dist_bg < 0.26) | ((key_excess > 0.14) & (g > 0.42))
        alpha = np.clip((dist_bg - 0.16) / 0.19, 0.0, 1.0)
        alpha = np.where(key_excess > 0.18, 0.0, alpha)
        # Hollywood green-spill decontamination on hair/clothing edges!
        max_rb = np.maximum(r, b)
        spill = np.maximum(0.0, g - (0.5 * (r + b) + 0.06))
        g = np.clip(g - spill * 0.90, 0.0, 1.0)

    # Keep only foreground connected to substantial components (removes tiny isolated speckle noise)
    fg_bin = alpha > 0.45
    labeled, n_comp = label(fg_bin)
    if n_comp > 1:
        counts = np.bincount(labeled.ravel())
        counts[0] = 0
        min_keep = max(80, int(counts.max() * 0.015))
        keep_mask = np.isin(labeled, np.where(counts >= min_keep)[0])
        # Dilate keep_mask by 3px to preserve smooth antialiased edge ramp
        keep_mask = binary_dilation(keep_mask, iterations=3)
        alpha = np.where(keep_mask, alpha, 0.0)

    # Gently soften 1px alpha edge & eliminate any background residual
    alpha = gaussian_filter(alpha, sigma=0.6)
    alpha = np.where(alpha < 0.08, 0.0, np.clip((alpha - 0.08) / 0.88, 0.0, 1.0))

    rgba = np.stack([
        np.clip(r * 255.0, 0, 255),
        np.clip(g * 255.0, 0, 255),
        np.clip(b * 255.0, 0, 255),
        np.clip(alpha * 255.0, 0, 255)
    ], axis=-1).astype(np.uint8)

    pil_rgba = Image.fromarray(rgba, "RGBA")
    bbox = pil_rgba.getbbox()
    if bbox:
        pad = 6
        x0 = max(0, bbox[0] - pad)
        y0 = max(0, bbox[1] - pad)
        x1 = min(pil_rgba.width, bbox[2] + pad)
        y1 = min(pil_rgba.height, bbox[3] + pad)
        cropped = pil_rgba.crop((x0, y0, x1, y1))
    else:
        cropped = pil_rgba

    tw, th = out_size
    cw, ch = cropped.size
    if anchor_bottom:
        # Fit full figure cleanly with feet resting right at bottom edge (margin 4px top, 0px bottom!)
        scale = min((tw - 16) / max(1, cw), (th - 12) / max(1, ch))
        nw, nh = max(1, int(round(cw * scale))), max(1, int(round(ch * scale)))
        res = cropped.resize((nw, nh), Image.Resampling.LANCZOS)
        canvas = Image.new("RGBA", (tw, th), (0, 0, 0, 0))
        canvas.paste(res, ((tw - nw) // 2, th - nh))
        return canvas
    else:
        scale = min((tw - 16) / max(1, cw), (th - 16) / max(1, ch))
        nw, nh = max(1, int(round(cw * scale))), max(1, int(round(ch * scale)))
        res = cropped.resize((nw, nh), Image.Resampling.LANCZOS)
        canvas = Image.new("RGBA", (tw, th), (0, 0, 0, 0))
        canvas.paste(res, ((tw - nw) // 2, (th - nh) // 2))
        return canvas


def build_sprite_specs():
    leaf_base = (
        "Isolated botanical macro studio photograph of a lush natural tree branch sprig, "
        "centered cleanly with margin on all 4 sides, flat bright solid pure magenta #FF00FF chroma key background, "
        "soft even overcast daylight with rich leaf veins and natural green color variation, "
        "zero cast shadows on background, zero text, photorealistic real botanical foliage."
    )
    bloom_base = (
        "Isolated botanical macro studio photograph of a natural flowering branch sprig, "
        "centered cleanly with margin on all 4 sides, flat bright solid pure cyan #00FFFF chroma key background, "
        "soft even overcast daylight, razor sharp petals, zero shadows on background, zero text, photorealistic."
    )
    plant_base = (
        "Isolated side-elevation landscape architecture cutout photograph of a single complete ornamental garden plant clump "
        "from ground base to tip, flat bright solid pure magenta #FF00FF chroma key background, "
        "even natural overcast daylight, crisp individual blades and leaves, zero soil box, zero pot, zero shadow on background."
    )
    person_base = (
        "Full-body studio architectural entourage photograph of one real university person, completely visible from head to shoes with small margin, "
        "standing/posed on a completely uniform flat pure bright chroma-key green screen #00FF00 background (both wall and floor pure #00FF00 with NO shadows, NO props on floor, NO green clothing), "
        "natural soft overcast outdoor lighting, sharp DSLR photography, realistic everyday college campus attire."
    )

    return [
        # 6 Botanical Tree Leaf Sprigs
        ("leaf_trident_maple", os.path.join(TEX_DIR, "leaf_trident_maple.png"), "magenta", (512, 512), "1:1", False,
         f"{leaf_base} Species: Trident Maple (Acer buergerianum) woody twig with 25-35 glossy three-lobed green maple leaves clustered naturally."),
        ("leaf_linden", os.path.join(TEX_DIR, "leaf_linden.png"), "magenta", (512, 512), "1:1", False,
         f"{leaf_base} Species: American Linden (Tilia americana) branching twig with 20-30 lush heart-shaped serrated medium-green leaves."),
        ("leaf_willow_oak", os.path.join(TEX_DIR, "leaf_willow_oak.png"), "magenta", (512, 512), "1:1", False,
         f"{leaf_base} Species: Willow Oak (Quercus phellos) fine spreading woody branch with 50+ narrow slender willow-like lance-shaped green oak leaves."),
        ("leaf_river_birch", os.path.join(TEX_DIR, "leaf_river_birch.png"), "magenta", (512, 512), "1:1", False,
         f"{leaf_base} Species: River Birch (Betula nigra) graceful airy drooping branch with 35+ small diamond-shaped double-serrated bright green birch leaves."),
        ("leaf_magnolia", os.path.join(TEX_DIR, "leaf_magnolia.png"), "magenta", (512, 512), "1:1", False,
         f"{leaf_base} Species: Southern Magnolia (Magnolia grandiflora) stout branch with 12-16 large thick leathery glossy dark-emerald evergreen leaves and one creamy white magnolia blossom."),
        ("leaf_holly", os.path.join(TEX_DIR, "leaf_holly.png"), "magenta", (512, 512), "1:1", False,
         f"{leaf_base} Species: Foster Holly (Ilex x attenuata) dense evergreen branch cluster with 35+ spiny dark-green glossy holly leaves."),

        # 3 Seasonal Bloom / Berry Sprigs
        ("bloom_redbud", os.path.join(TEX_DIR, "bloom_redbud.png"), "cyan", (512, 512), "1:1", False,
         f"{bloom_base} Species: Eastern Redbud (Cercis canadensis) dark bare spring twig densely covered in vibrant magenta-rose pink pea-shaped spring blossoms."),
        ("bloom_crape", os.path.join(TEX_DIR, "bloom_crape.png"), "cyan", (512, 512), "1:1", False,
         f"{bloom_base} Species: Crape Myrtle (Lagerstroemia indica) lush vibrant fuchsia-pink ruffled crepe-paper summer flower panicle clusters."),
        ("bloom_holly_berry", os.path.join(TEX_DIR, "bloom_holly_berry.png"), "cyan", (512, 512), "1:1", False,
         f"{bloom_base} Species: Foster Holly woody twig loaded with dense clusters of glossy bright crimson red winter holly berries."),

        # 4 Courtyard Foundation & Rain-Garden Understory Clumps
        ("plant_shrub", os.path.join(TEX_DIR, "plant_shrub.png"), "magenta", (512, 512), "1:1", True,
         f"{plant_base} Species: Inkberry Holly (Ilex glabra 'Shamrock') compact rounded lush evergreen broadleaf foundation shrub."),
        ("plant_sedge", os.path.join(TEX_DIR, "plant_sedge.png"), "magenta", (512, 512), "1:1", True,
         f"{plant_base} Species: Tussock Sedge (Carex stricta) dense fountain-shaped arching fine-textured bright green wetland grass clump."),
        ("plant_muhly", os.path.join(TEX_DIR, "plant_muhly.png"), "magenta", (512, 512), "1:1", True,
         f"{plant_base} Species: North Carolina Pink Muhly Grass (Muhlenbergia capillaris) ornamental bunchgrass with airy cloud-like soft dusty-rose plumes above thin dark green blades."),
        ("plant_perennial", os.path.join(TEX_DIR, "plant_perennial.png"), "magenta", (512, 512), "1:1", True,
         f"{plant_base} Species: Native Black-Eyed Susan (Rudbeckia fulgida) blooming perennial clump with bright golden-yellow daisy flowers, dark brown centers, and lush green foliage."),

        # 4 Diverse Photorealistic Walking Campus People
        ("walk_01", os.path.join(PEOPLE_DIR, "walk_01.png"), "green", (384, 768), "3:4", True,
         f"{person_base} Subject: Black female college student in her early 20s walking casually forward at a slight three-quarter angle, wearing a classic blue denim jacket over a white t-shirt, dark jeans, white sneakers, and a tan backpack, warm natural expression."),
        ("walk_02", os.path.join(PEOPLE_DIR, "walk_02.png"), "green", (384, 768), "3:4", True,
         f"{person_base} Subject: Black male engineering student in his early 20s walking naturally mid-stride at a three-quarter front view, wearing a navy blue hoodie, khaki chinos, athletic sneakers, carrying a laptop sleeve and backpack."),
        ("walk_03", os.path.join(PEOPLE_DIR, "walk_03.png"), "green", (384, 768), "3:4", True,
         f"{person_base} Subject: South Asian female graduate student walking casually at a three-quarter angle, wearing a warm camel cardigan, charcoal pants, brown boots, holding a paper coffee cup and canvas tote bag."),
        ("walk_04", os.path.join(PEOPLE_DIR, "walk_04.png"), "green", (384, 768), "3:4", True,
         f"{person_base} Subject: Black male architecture professor in his 40s walking naturally at a three-quarter angle, wearing a charcoal blazer over a light blue collared shirt, dark trousers, leather shoes, carrying a rolled white architectural plan tube."),

        # 4 Diverse Photorealistic Seated Campus People (legs bent naturally to perch on concrete seat wall!)
        ("sit_01", os.path.join(PEOPLE_DIR, "sit_01.png"), "green", (384, 576), "3:4", True,
         f"{person_base} Subject: Black female college student sitting relaxed in a three-quarter view as if perched on a low stone bench (invisible bench, pure #00FF00 background behind and underneath her), wearing a mustard-gold knit sweater, blue jeans, white sneakers, typing on a silver laptop resting on her lap."),
        ("sit_02", os.path.join(PEOPLE_DIR, "sit_02.png"), "green", (384, 576), "3:4", True,
         f"{person_base} Subject: Black male college student sitting comfortably in a three-quarter view as if perched on an invisible low concrete ledge (no visible bench, pure #00FF00 background), wearing a navy polo shirt, grey shorts, sneakers, reading an open textbook in his hands."),
        ("sit_03", os.path.join(PEOPLE_DIR, "sit_03.png"), "green", (384, 576), "3:4", True,
         f"{person_base} Subject: Hispanic female student sitting casually in a three-quarter view as if perched on an invisible low wall (no visible bench, pure #00FF00 background), wearing a burgundy sweatshirt, jeans, sneakers, holding a coffee cup and smiling naturally."),
        ("sit_04", os.path.join(PEOPLE_DIR, "sit_04.png"), "green", (384, 576), "3:4", True,
         f"{person_base} Subject: Black male graduate student sitting relaxed in a three-quarter view as if perched on an invisible low bench (no visible bench, pure #00FF00 background), wearing a cream zip pullover, dark jeans, sneakers, checking a tablet in his lap."),
    ]


def generate_all_sprites():
    specs = build_sprite_specs()
    print(f"\n[2/3] Generating & chroma-matting {len(specs)} studio-photographed sprites via {GEMINI_MODEL}...")

    def worker(spec):
        name, dst, key_mode, out_sz, aspect, anchor_b, prompt = spec
        if os.path.exists(dst) and os.path.getsize(dst) > 12000:
            return (name, dst, "cached")
        for attempt in range(3):
            try:
                raw = generate_gemini_image(prompt, aspect=aspect)
                matted = chroma_matte_and_defringe(raw, key_mode=key_mode, out_size=out_sz, anchor_bottom=anchor_b)
                matted.save(dst, "PNG", optimize=True)
                return (name, dst, f"ok ({os.path.getsize(dst)/1024:.0f} KB)")
            except Exception as exc:
                if attempt == 2:
                    return (name, dst, f"FAIL: {exc}")
        return (name, dst, "FAIL")

    results = []
    with ThreadPoolExecutor(max_workers=5) as ex:
        futs = [ex.submit(worker, sp) for sp in specs]
        for f in as_completed(futs):
            res = f.result()
            results.append(res)
            print(f"    [{res[0]:18s}] -> {res[2]}")
    return specs


def build_qa_contact_sheet(specs):
    print("\n[3/3] Rendering visual QA contact sheet of all 21 photorealistic cutouts...")
    cols = 7
    rows = 3
    cw, ch = 220, 260
    sheet = Image.new("RGB", (cols * cw, rows * ch), (28, 36, 52))
    draw = ImageDraw.Draw(sheet)

    for idx, (name, dst, _, _, _, _, _) in enumerate(specs):
        r, c = divmod(idx, cols)
        x0, y0 = c * cw, r * ch
        # Draw subtle blue sky / slate checkerboard behind cutout to catch any alpha fringe!
        bg = (115, 162, 206) if idx < 13 else (75, 92, 114)
        draw.rectangle([x0 + 4, y0 + 4, x0 + cw - 4, y0 + ch - 28], fill=bg)
        if os.path.exists(dst):
            im = Image.open(dst).convert("RGBA")
            im.thumbnail((cw - 16, ch - 40), Image.Resampling.LANCZOS)
            px = x0 + (cw - im.width) // 2
            py = y0 + 8 + (ch - 40 - im.height) // 2
            sheet.paste(im, (px, py), im)
        draw.text((x0 + 10, y0 + ch - 22), name, fill=(253, 230, 138))

    os.makedirs(os.path.dirname(QA_SHEET_PATH), exist_ok=True)
    sheet.save(QA_SHEET_PATH)
    print(f"    Saved QA Contact Sheet: {QA_SHEET_PATH}")


if __name__ == "__main__":
    download_polyhaven_assets()
    specs = generate_all_sprites()
    build_qa_contact_sheet(specs)
    print("PHOTOREAL ASSET COMPILATION COMPLETE!")
