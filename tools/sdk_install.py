"""Download and install Android SDK packages without sdkmanager (Java TLS is blocked here).

Usage: python tools/sdk_install.py <sdk_root> <package>[ <package>...]
Packages use sdkmanager paths, e.g. emulator, platform-tools,
system-images;android-30;default;x86_64
"""
import os
import shutil
import sys
import tempfile
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
import zipfile

REPOS = [
    "https://dl.google.com/android/repository/repository2-3.xml",
    "https://dl.google.com/android/repository/sys-img/android/sys-img2-3.xml",
    "https://dl.google.com/android/repository/sys-img/google_apis/sys-img2-3.xml",
    "https://dl.google.com/android/repository/addon2-3.xml",
]
BASE = "https://dl.google.com/android/repository/"


def fetch(url, dst=None):
    req = urllib.request.Request(url, headers={"User-Agent": "sdk-installer"})
    if dst is None:
        with urllib.request.urlopen(req, timeout=120) as r:
            return r.read()
    with urllib.request.urlopen(req, timeout=120) as r, open(dst, "wb") as f:
        total = int(r.headers.get("Content-Length") or 0)
        done = 0
        while True:
            chunk = r.read(1024 * 512)
            if not chunk:
                break
            f.write(chunk)
            done += len(chunk)
            if total and done % (20 * 1024 * 1024) < 512 * 1024:
                print("  %d%%" % (done * 100 // total), flush=True)
    return None


def local(tag):
    return tag.split("}")[-1]


def text(node, name):
    for c in node:
        if local(c.tag) == name:
            return (c.text or "").strip()
    return ""


def revision_key(pkg):
    rev = None
    for c in pkg:
        if local(c.tag) == "revision":
            rev = c
    if rev is None:
        return (0, 0, 0)
    vals = []
    for name in ("major", "minor", "micro"):
        v = 0
        for c in rev:
            if local(c.tag) == name:
                try:
                    v = int((c.text or "0").strip())
                except ValueError:
                    v = 0
        vals.append(v)
    return tuple(vals)


def choose_archive(pkg):
    for c in pkg:
        if local(c.tag) != "archives":
            continue
        best = None
        for arch in c:
            if local(arch.tag) != "archive":
                continue
            host = text(arch, "host-os")
            if host and host != "windows":
                continue
            complete = None
            for e in arch:
                if local(e.tag) == "complete":
                    complete = e
            if complete is None:
                continue
            url = text(complete, "url")
            size = text(complete, "size")
            cand = (url, int(size) if size else 0)
            if best is None or cand[1] > best[1]:
                best = cand
        if best:
            return best
    return None


def main():
    sdk_root = sys.argv[1]
    wanted = sys.argv[2:]
    os.makedirs(sdk_root, exist_ok=True)

    by_path = {}
    for repo_url in REPOS:
        try:
            xml_data = fetch(repo_url)
            root = ET.fromstring(xml_data)
        except Exception as exc:
            print("  skip repo", repo_url, exc)
            continue
        for p in root.iter():
            if local(p.tag) != "remotePackage":
                continue
            path = p.get("path")
            if not path:
                continue
            prev = by_path.get(path)
            if prev is None or revision_key(p) > revision_key(prev[0]):
                by_path[path] = (p, repo_url)
    print("packages indexed:", len(by_path), flush=True)

    for want in wanted:
        entry = by_path.get(want)
        if entry is None:
            print("NOT FOUND:", want)
            continue
        pkg, repo_url = entry
        arch = choose_archive(pkg)
        if arch is None:
            print("NO ARCHIVE:", want)
            continue
        url, size = arch
        full = url if url.startswith("http") else urllib.parse.urljoin(repo_url, url)
        print("package %s rev %s  %s (%.1f MB)" % (want, revision_key(pkg), url, size / 1e6), flush=True)
        tmpdir = tempfile.mkdtemp(dir=sdk_root, prefix="_dl_")
        zpath = os.path.join(tmpdir, "pkg.zip")
        fetch(full, zpath)
        print("  downloaded %.1f MB" % (os.path.getsize(zpath) / 1e6), flush=True)
        exdir = os.path.join(tmpdir, "x")
        with zipfile.ZipFile(zpath) as z:
            z.extractall(exdir)
        entries = os.listdir(exdir)
        src = os.path.join(exdir, entries[0]) if len(entries) == 1 else exdir
        # target layout
        if want == "emulator":
            target = os.path.join(sdk_root, "emulator")
            if os.path.exists(target):
                shutil.rmtree(target)
            shutil.move(src, target)
        elif want == "platform-tools":
            target = os.path.join(sdk_root, "platform-tools")
            if os.path.exists(target):
                shutil.rmtree(target)
            shutil.move(src, target)
        elif want.startswith("system-images;"):
            parts = want.split(";")
            target = os.path.join(sdk_root, "system-images", parts[1], parts[2], parts[3])
            if os.path.exists(target):
                shutil.rmtree(target)
            os.makedirs(os.path.dirname(target), exist_ok=True)
            moved = False
            for e in os.listdir(src):
                full_e = os.path.join(src, e)
                if os.path.isdir(full_e) and e == parts[3]:
                    shutil.move(full_e, target)
                    moved = True
            if not moved:
                shutil.move(src, target)
        else:
            target = os.path.join(sdk_root, want.replace(";", os.sep))
            if os.path.exists(target):
                shutil.rmtree(target)
            os.makedirs(os.path.dirname(target), exist_ok=True)
            shutil.move(src, target)
        shutil.rmtree(tmpdir, ignore_errors=True)
        print("  installed ->", target, flush=True)

    print("ALL DONE")


if __name__ == "__main__":
    main()
