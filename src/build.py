#!/usr/bin/env python3
"""Baut die eine eigenständige HTML-Datei aus den Quellen in src/."""
import glob
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)


def main():
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, "index.html")
    out = os.path.abspath(out)
    body = open(os.path.join(HERE, "body.html"), encoding="utf-8").read()
    css = open(os.path.join(HERE, "styles.css"), encoding="utf-8").read()
    js_files = sorted(glob.glob(os.path.join(HERE, "js", "*.js")))
    js = "\n".join(open(f, encoding="utf-8").read() for f in js_files)
    data = open(os.path.join(HERE, "catalog_data.json"), encoding="utf-8").read()
    # JSON darf das Script-Element nicht beenden
    data = data.replace("</", "<\\/").replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")
    json.loads(data)
    assert "/*__CSS__*/" in body and "/*__DATA__*/" in body and "/*__JS__*/" in body
    html = body.replace("/*__CSS__*/", css).replace("/*__DATA__*/", data).replace("/*__JS__*/", js)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    open(out, "w", encoding="utf-8").write(html)
    print(f"Geschrieben: {out} ({os.path.getsize(out) / 1024:.0f} KB, {len(js_files)} JS-Module)")


if __name__ == "__main__":
    main()
