# The plugin icon: the ledger symbol (the four blades filled with running mono ledger text), the first blade blue.
#   ~/.cache/onetake/venv/bin/python scripts/icon.py .claude-plugin/icon.png    (needs playwright)
import random, sys, pathlib
from playwright.sync_api import sync_playwright
out = sys.argv[1]
B = ['M0 0L132 0L154.8 152L136.2 152C119.7 152 109.2 152 94.966 141.886C77.823 129.705 66.504 110.84 54.156 90.261Z',
  'M303.8 152L171.8 152L149 0L167.6 0C184.1 0 194.6 0 208.834 10.114C225.977 22.295 237.296 41.16 249.644 61.739Z',
  'M25.2 168L157.2 168L180 320L161.4 320C144.9 320 134.4 320 120.166 309.886C103.023 297.705 91.704 278.84 79.356 258.261Z',
  'M329 320L197 320L174.2 168L192.8 168C209.3 168 219.8 168 234.034 178.114C251.177 190.295 262.496 209.16 274.844 229.739Z']
rng = random.Random(7)
words = ["INV","USD","EUR","GBP","FEE","PAYOUT","ADYEN","MATCH","DEAL","FX","1.084","48,200.00","CLAUSE","4.2","RECON","SEP","03","OK"]
def row(): return " ".join(rng.choice(words) if rng.random()<.5 else str(rng.randint(10,99999)) for _ in range(14))
INK, BLUE, PAPER, SKY = "#1c1919", "#0035a6", "#f5f5f5", "#91cfff"
parts = []
for i, d in enumerate(B):
    fill, txt = (BLUE, SKY) if i == 0 else (INK, "#cfcfcf")
    rows = "".join(f'<text x="-4" y="{y}" fill="{txt}">{row()}</text>' for y in range(9, 330, 11))
    parts.append(f'<clipPath id="c{i}"><path d="{d}"/></clipPath><g clip-path="url(#c{i})"><path d="{d}" fill="{fill}"/><g font-family="Menlo, ui-monospace, monospace" font-size="9.2" font-weight="600" letter-spacing=".2">{rows}</g></g>')
svg = f'<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="-75 -79.5 479 479"><rect x="-75" y="-79.5" width="479" height="479" fill="{PAPER}"/>{"".join(parts)}</svg>'
pathlib.Path(out).with_suffix(".svg").write_text(svg)
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={"width":1024,"height":1024})
    pg.set_content(f'<html><body style="margin:0">{svg}</body></html>'); pg.screenshot(path=out); b.close()
