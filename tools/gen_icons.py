#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""生成安卓启动图标（多密度）。"""
import os

from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RES = os.path.join(ROOT, "android", "res")
S = 512


def rounded(draw, box, r, fill):
    draw.rounded_rectangle(box, radius=r, fill=fill)


def make_master():
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    # 背景
    rounded(d, (0, 0, S, S), int(S * 0.22), (11, 18, 32, 255))
    # 内层细边
    rounded(d, (10, 10, S - 10, S - 10), int(S * 0.20), (13, 22, 38, 255))

    # 双轨：两根竖条
    bar_w, bar_h = int(S * 0.20), int(S * 0.52)
    gap = int(S * 0.10)
    total = bar_w * 2 + gap
    x0 = (S - total) // 2
    y0 = int(S * 0.24)
    rounded(d, (x0, y0, x0 + bar_w, y0 + bar_h), int(bar_w * 0.32), (34, 211, 238, 255))
    x1 = x0 + bar_w + gap
    rounded(d, (x1, y0, x1 + bar_w, y0 + bar_h), int(bar_w * 0.32), (168, 85, 247, 255))

    # 横向连接（神经元突触的感觉）
    cy = y0 + int(bar_h * 0.5)
    rounded(d, (x0 + bar_w - 6, cy - 7, x1 + 6, cy + 7), 7, (234, 240, 255, 235))

    # 底部三个进度点
    dot = int(S * 0.045)
    dy = int(S * 0.82)
    for i, color in enumerate([(34, 211, 238, 255), (120, 190, 245, 255), (168, 85, 247, 255)]):
        cx = int(S * 0.5 + (i - 1) * S * 0.11)
        d.ellipse((cx - dot, dy - dot, cx + dot, dy + dot), fill=color)
    return img


DENSITIES = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}


def main():
    master = make_master()
    for name, size in DENSITIES.items():
        folder = os.path.join(RES, "mipmap-" + name)
        os.makedirs(folder, exist_ok=True)
        img = master.resize((size, size), Image.LANCZOS)
        img.save(os.path.join(folder, "ic_launcher.png"))
        # 圆形图标（部分启动器使用）
        print("wrote", os.path.join(folder, "ic_launcher.png"), size)


if __name__ == "__main__":
    main()
