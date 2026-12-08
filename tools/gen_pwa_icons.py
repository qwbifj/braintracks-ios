"""生成 iOS 主屏图标（apple-touch-icon）与 PWA 大图标。"""
import os

from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WEB = os.path.join(ROOT, "web")
S = 512


def make_master():
    img = Image.new("RGBA", (S, S), (11, 18, 32, 255))
    d = ImageDraw.Draw(img)
    # 双轨
    bar_w, bar_h = int(S * 0.20), int(S * 0.52)
    gap = int(S * 0.10)
    total = bar_w * 2 + gap
    x0 = (S - total) // 2
    y0 = int(S * 0.24)
    d.rounded_rectangle((x0, y0, x0 + bar_w, y0 + bar_h), radius=int(bar_w * 0.32), fill=(34, 211, 238, 255))
    x1 = x0 + bar_w + gap
    d.rounded_rectangle((x1, y0, x1 + bar_w, y0 + bar_h), radius=int(bar_w * 0.32), fill=(168, 85, 247, 255))
    cy = y0 + int(bar_h * 0.5)
    d.rounded_rectangle((x0 + bar_w - 6, cy - 7, x1 + 6, cy + 7), radius=7, fill=(234, 240, 255, 235))
    dot = int(S * 0.045)
    dy = int(S * 0.82)
    for i, color in enumerate([(34, 211, 238, 255), (120, 190, 245, 255), (168, 85, 247, 255)]):
        cx = int(S * 0.5 + (i - 1) * S * 0.11)
        d.ellipse((cx - dot, dy - dot, cx + dot, dy + dot), fill=color)
    return img


def main():
    master = make_master()
    targets = {
        os.path.join(WEB, "apple-touch-icon.png"): 180,
        os.path.join(WEB, "icon-512.png"): 512,
        os.path.join(WEB, "icon-192.png"): 192,
    }
    for path, size in targets.items():
        master.resize((size, size), Image.LANCZOS).convert("RGB").save(path, "PNG")
        print("wrote", path, size)


if __name__ == "__main__":
    main()
