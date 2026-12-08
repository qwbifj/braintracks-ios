"""Pack final APK: resources/manifest from aapt2 + assets + classes.dex.

Usage: python pack_apk.py <base.apk> <assets_root> <classes.dex> <out.apk>
Writes a clean zip with forward-slash entry names (Android requires that).
"""
import os
import sys
import zipfile


def main():
    base, assets_root, dex, out = sys.argv[1:5]
    with zipfile.ZipFile(base) as zin:
        base_entries = [(i.filename.replace("\\", "/"), zin.read(i)) for i in zin.infolist()]

    with zipfile.ZipFile(out, "w") as zout:
        for name, data in base_entries:
            comp = zipfile.ZIP_STORED if name == "resources.arsc" else zipfile.ZIP_DEFLATED
            zout.writestr(name, data, compress_type=comp)

        parent = os.path.dirname(os.path.abspath(assets_root))
        count = 0
        for dirpath, _dirnames, filenames in os.walk(assets_root):
            for fn in filenames:
                full = os.path.join(dirpath, fn)
                rel = os.path.relpath(full, parent).replace(os.sep, "/")
                zout.write(full, rel, compress_type=zipfile.ZIP_DEFLATED)
                count += 1

        zout.write(dex, "classes.dex", compress_type=zipfile.ZIP_STORED)

    size = os.path.getsize(out)
    print("packed %s assets=%d size=%.1f KB" % (out, count, size / 1024))


if __name__ == "__main__":
    main()
