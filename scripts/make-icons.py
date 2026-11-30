#!/usr/bin/env python3
"""Draw the home-screen icons. No third-party image library."""

import struct
import zlib
from pathlib import Path


def chunk(tag: bytes, data: bytes) -> bytes:
    return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)


def write_png(path: Path, size: int, padding: float) -> None:
    teal = (14, 107, 102, 255)
    ink = (26, 24, 20, 255)
    cream = (243, 239, 230, 255)
    raw = bytearray()
    inset = padding * size
    for y in range(size):
        raw.append(0)
        for x in range(size):
            nx = (x + 0.5) / size
            ny = (y + 0.5) / size
            inside = inset <= nx <= 1 - inset and inset <= ny <= 1 - inset
            # A simple T, centred in the inner square.
            cx = (nx - 0.5) / (1 - 2 * padding)
            cy = (ny - 0.5) / (1 - 2 * padding)
            bar = inside and abs(cy + 0.22) < 0.07 and abs(cx) < 0.28
            stem = inside and abs(cx) < 0.07 and -0.22 <= cy <= 0.30
            if bar or stem:
                raw.extend(cream)
            elif inside:
                raw.extend(teal)
            else:
                raw.extend(ink if padding == 0 else teal)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0))
    png += chunk(b"IDAT", zlib.compress(bytes(raw), 9)) + chunk(b"IEND", b"")
    path.write_bytes(png)


if __name__ == "__main__":
    root = Path(__file__).resolve().parents[1] / "public" / "icons"
    root.mkdir(parents=True, exist_ok=True)
    write_png(root / "icon-192.png", 192, 0)
    write_png(root / "icon-512.png", 512, 0)
    write_png(root / "apple-touch-icon.png", 180, 0)
    write_png(root / "maskable-512.png", 512, 0.16)
