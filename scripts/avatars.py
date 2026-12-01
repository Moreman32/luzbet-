#!/usr/bin/env python3
"""Аватарки LuzBet: фото → квадрат 384×384 WebP с лицом по центру + запись в assets/avatars/index.json.

Использование:
  python3 scripts/avatars.py <логин> "<Имя как в профиле>" <путь к фото> [<логин> "<Имя>" <фото> ...]

Лицо ищется автоматически (OpenCV); если не найдено — берётся квадрат по центру, чуть выше середины.
После запуска печатает SQL для profiles.avatar (дашборд ТВ берёт фото оттуда).
"""
import json
import sys
from pathlib import Path

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "assets" / "avatars"
SIZE = 384


def face_box(img):
    try:
        import cv2
        import numpy as np
    except ImportError:
        return None
    gray = cv2.cvtColor(np.array(img.convert("RGB")), cv2.COLOR_RGB2GRAY)
    name = "haarcascade_frontalface_default.xml"
    cands = [Path(__file__).parent / "data" / name, Path(getattr(getattr(cv2, "data", None), "haarcascades", "")) / name]
    path = next((c for c in cands if c.is_file()), None)
    if not path:
        return None
    det = cv2.CascadeClassifier(str(path))
    if det.empty():
        return None
    faces = det.detectMultiScale(gray, scaleFactor=1.1, minNeighbors=6, minSize=(max(40, gray.shape[1] // 12),) * 2)
    if len(faces) == 0:
        return None
    return max(faces, key=lambda f: f[2] * f[3])  # самое крупное лицо


def crop_square(img):
    w, h = img.size
    f = face_box(img)
    if f is not None:
        x, y, fw, fh = map(int, f)
        side = int(max(fw, fh) * 2.2)          # лицо + волосы + плечи
        cx, cy = x + fw / 2, y + fh / 2 + fh * 0.15
    else:
        side = min(w, h)
        cx, cy = w / 2, min(h / 2, side / 2 + h * 0.08)
    side = min(side, w, h)
    left = int(min(max(cx - side / 2, 0), w - side))
    top = int(min(max(cy - side / 2, 0), h - side))
    return img.crop((left, top, left + side, top + side)), f is not None


def main(args):
    if len(args) < 3 or len(args) % 3:
        print(__doc__)
        return 1
    OUT.mkdir(parents=True, exist_ok=True)
    index_path = OUT / "index.json"
    index = json.loads(index_path.read_text("utf-8")) if index_path.exists() else {}
    sql = []
    for i in range(0, len(args), 3):
        username, name, src = args[i], args[i + 1], Path(args[i + 2])
        img = ImageOps.exif_transpose(Image.open(src)).convert("RGB")
        sq, found = crop_square(img)
        sq = sq.resize((SIZE, SIZE), Image.LANCZOS)
        file = f"{username}.webp"
        sq.save(OUT / file, "WEBP", quality=82, method=6)
        v = int(index.get(username, {}).get("v", 0)) + 1
        index[username] = {"name": name, "file": file, "v": v}
        sql.append(f"update public.profiles set avatar = '/assets/avatars/{file}?v={v}' where username = '{username}';")
        print(f"{username}: {'лицо найдено' if found else 'лицо не найдено, центр'} → {file} (v{v}, {(OUT / file).stat().st_size // 1024} КБ)")
    index_path.write_text(json.dumps(dict(sorted(index.items())), ensure_ascii=False, indent=1) + "\n", "utf-8")
    print("\n".join(sql))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
