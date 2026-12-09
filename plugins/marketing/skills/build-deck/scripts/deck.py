#!/usr/bin/env python3
"""Build a Bluefyn deck (16:9) from a content JSON file, in the brand book's colors, Geist and graphics.

    python3 deck.py build <deck.json> [--out DIR] [--mode light|dark|both] [--name NAME]
    python3 deck.py layouts

`build` writes <name>-<mode>.html (present it in a browser: arrow keys, space, Home and End; #3 opens slide
3), <name>-<mode>.pdf (one 16:9 page per slide, to send) and <name>-<mode>-sheet.png (every slide on one
image, to review), then prints a report. A line starting "problem:" means the deck isn't ready: text that
overflows its slide, or copy the brand leaves out. Fix the content and build again.

The brand comes from the design skill (brand.py: tokens, Geist, the logo, the drawings) and the browser and
PDF code from the build-one-pager skill, both next to this one. Python standard library only.
"""

import argparse
import base64
import json
import math
import mimetypes
import os
import re
import sys
from html import escape as _escape

HERE = os.path.dirname(os.path.abspath(__file__))
SKILLS = os.path.dirname(os.path.dirname(HERE))


def _sibling(name, module, env):
    folder = os.environ.get(env) or os.path.join(SKILLS, name, "scripts")
    if not os.path.isfile(os.path.join(folder, f"{module}.py")):
        raise SystemExit(f"Cannot find the {name} skill next to build-deck. Install blue-skills' marketing plugin, "
                         f"which has all its skills together, or set {env} to its scripts folder.")
    sys.path.insert(0, folder)


_sibling("build-one-pager", "one_pager", "BLUEFYN_ONE_PAGER_DIR")
import one_pager as op  # noqa: E402  (this also loads brand.py from the design skill)

b = op.b
W, H = 1920, 1080

LAYOUTS = {
    "title": "Opens the deck on navy: the claim as the headline. Fields: headline*, lede, meta, graphic (tower | none).",
    "section": "A navy divider between parts. Fields: title*, lede.",
    "statement": "One sentence the slide is about. Fields: label, text*, support.",
    "numbers": "Two to four proof figures. Fields: title*, items* [{figure, text}], source.",
    "points": "Two to four peers side by side. Fields: title*, items* [{title, text}].",
    "steps": "A real sequence, numbered. Fields: title*, items* [{title, text}] (three to five).",
    "compare": "Before and after. Fields: title*, left* {label, items}, right* {label, items}.",
    "graphic": "Text beside a brand drawing. Fields: title*, text, items [strings], graphic (tower | plates | scan), plates [labels].",
    "image": "A product shot or screenshot. Fields: title*, image* (path), caption.",
    "quote": "A customer's words. Fields: quote*, name*, role.",
    "close": "The ask, on navy. Fields: headline*, next [strings: who to call, how], meta.",
}
REQUIRED = {"title": ["headline"], "section": ["title"], "statement": ["text"], "numbers": ["title", "items"],
            "points": ["title", "items"], "steps": ["title", "items"], "compare": ["title", "left", "right"],
            "graphic": ["title"], "image": ["title", "image"], "quote": ["quote", "name"], "close": ["headline"]}
POSTERS = {"title", "section", "close"}


def esc(text):
    return op.esc(text)


# ------------------------------------------------------------------- styles
def palette(mode):
    dark = mode == "dark"
    return {
        "ground": b.INK if dark else b.PAPER,
        "grain": b.grain("dark" if dark else "light"),
        "ink": "#EBEBEB" if dark else b.INK,
        "head": b.WHITE if dark else b.INK,
        "soft": "#BDBDBD" if dark else b.INK_SOFT,
        "rule": "#3A3A3A" if dark else b.RULE,
        "line": "#696969" if dark else b.INK_FAINT,
        "accent": b.LIGHT_BLUE if dark else b.BLUE,
        "card": "#262323" if dark else b.WHITE,
        "logo": b.WHITE if dark else b.INK,
    }


def css(p):
    return f"""
@page{{size:{W}px {H}px;margin:0}}
*{{box-sizing:border-box;margin:0;padding:0}}
html,body{{background:#0F0F0F}}
body{{font-family:"Geist",sans-serif;font-weight:400;-webkit-font-smoothing:antialiased;font-synthesis:none;
  -webkit-print-color-adjust:exact;print-color-adjust:exact;text-rendering:geometricPrecision}}
.s{{position:relative;width:{W}px;height:{H}px;overflow:hidden;color:{p['ink']};
  background:{p['ground']} url("{p['grain']}") 0 0 / 144px 144px}}
.s.poster{{background:{b.NAVY} url("{b.grain('dark')}") 0 0 / 144px 144px;color:#EBEBEB}}
.s .texture{{position:absolute;inset:0;width:{W}px;height:{H}px}}
.c{{position:absolute;left:128px;right:128px;top:112px;bottom:150px;overflow:hidden}}
.poster .c{{bottom:112px}}
.foot{{position:absolute;left:128px;right:128px;bottom:56px;height:30px;display:flex;align-items:center;
  justify-content:space-between;font-size:20px;color:{p['soft']}}}
.foot .logo{{height:24px;width:auto}}
.foot span{{display:flex;gap:28px;align-items:center}}
h1{{font-weight:400;font-size:104px;line-height:1.02;letter-spacing:-0.04em;color:#FFFFFF;max-width:1280px}}
h2{{font-weight:400;font-size:64px;line-height:1.06;letter-spacing:-0.035em;color:{p['head']};max-width:1500px}}
h3{{font-weight:400;font-size:34px;line-height:1.15;letter-spacing:-0.02em;color:{p['head']}}}
.lede{{font-size:36px;line-height:1.3;letter-spacing:-0.01em;max-width:1180px}}
.poster .lede{{color:{b.LIGHT_BLUE}}}
.label{{font-size:28px;line-height:1.2;color:{p['accent']}}}
.poster .label{{color:{b.LIGHT_BLUE}}}
.body{{font-size:30px;line-height:1.4}}
.small{{font-size:22px;line-height:1.35;color:{p['soft']}}}
.meta{{position:absolute;left:0;bottom:0;font-size:26px;line-height:1.4;color:#BDBDBD}}
.poster .logo-top{{position:absolute;left:128px;top:104px;height:44px;width:auto}}
.title .c{{top:300px}}
.title .graphic{{position:absolute;right:64px;top:150px;width:620px;height:726px}}
.title .graphic svg{{width:620px;height:726px}}
.title .graphic .tower>g text{{opacity:.6}}
.title h1{{max-width:960px}}
.title .lede{{margin-top:40px;max-width:900px}}
.section .c{{display:flex;flex-direction:column;justify-content:center}}
.section h1{{font-size:120px}}
.section .lede{{margin-top:36px}}
.statement .c{{display:flex;flex-direction:column;justify-content:center}}
.statement .big{{font-size:84px;line-height:1.08;letter-spacing:-0.035em;color:{p['head']};max-width:1560px;margin-top:28px}}
.statement .support{{margin-top:44px;font-size:34px;line-height:1.35;max-width:1200px}}
.cols{{display:grid;gap:56px;margin-top:84px}}
.cols>div{{border-top:1px solid {p['line']};padding-top:30px}}
.cols .body{{margin-top:18px}}
.fig{{font-size:150px;line-height:1;letter-spacing:-0.045em;color:{p['head']};font-variant-numeric:tabular-nums;white-space:nowrap}}
.fig.accent{{color:{p['accent']}}}
.numbers .body{{margin-top:22px;max-width:460px}}
.source{{position:absolute;left:0;bottom:0}}
.steps .n{{font-family:Arial,Helvetica,sans-serif;font-size:26px;color:{p['accent']};margin-bottom:22px}}
.compare .cols{{grid-template-columns:1fr 1fr;gap:96px}}
.compare ul{{list-style:none;margin-top:12px}}
.compare li{{font-size:32px;line-height:1.35;padding:20px 0;border-bottom:1px solid {p['rule']}}}
.compare .right .label{{color:{p['accent']}}}
.compare .left .label{{color:{p['soft']}}}
.split{{display:grid;grid-template-columns:1fr 760px;gap:96px;height:100%}}
.split .text h2{{margin-bottom:40px}}
.split ul{{list-style:none;margin-top:36px}}
.split li{{font-size:30px;line-height:1.35;padding:18px 0;border-top:1px solid {p['rule']}}}
.split .art{{display:flex;align-items:center;justify-content:center}}
.split .art svg{{width:760px;height:auto;max-height:780px}}
.image .shot{{margin-top:56px;height:640px;display:flex;align-items:flex-start;justify-content:flex-start}}
.image .shot img{{max-width:100%;max-height:640px;border:1px solid {p['rule']};display:block}}
.image .small{{margin-top:22px}}
.quote .c{{display:flex;flex-direction:column;justify-content:center}}
.quote blockquote{{font-size:72px;line-height:1.12;letter-spacing:-0.03em;color:{p['head']};max-width:1500px}}
.quote .who{{margin-top:48px;font-size:30px}}
.quote .who span{{color:{p['soft']}}}
.close .c{{display:flex;flex-direction:column;justify-content:center}}
.close h1{{max-width:1400px}}
.close .next{{margin-top:56px;font-size:36px;line-height:1.45;color:#EBEBEB}}
.close .meta{{position:static;margin-top:72px}}
.nb{{white-space:nowrap}}
@media screen{{
  body{{height:100vh;overflow:hidden}}
  .s{{position:absolute;left:50%;top:50%;transform-origin:center;display:none}}
  .s.on{{display:block}}
  html.all body,html.sheet body{{height:auto;overflow:visible}}
  html.all .s{{position:relative;left:0;top:0;transform:none!important;display:block;margin:0 0 24px}}
  html.sheet body{{display:grid;grid-template-columns:repeat(3,576px);gap:24px;padding:24px;width:max-content}}
  html.sheet .s{{position:relative;left:0;top:0;display:block;transform:scale(.3)!important;transform-origin:0 0;margin:0 -1344px -756px 0}}
}}
@media print{{.s{{display:block;break-after:page}}}}
"""


SCRIPT = """<script>
(()=>{const d=document.documentElement,S=[...document.querySelectorAll('.s')],h=location.hash.slice(1);
if(h==='all'||h==='sheet'){d.classList.add(h);return}
let i=Math.max(0,Math.min(S.length-1,(parseInt(h,10)||1)-1));
const fit=()=>{const k=Math.min(innerWidth/1920,innerHeight/1080);S.forEach(s=>s.style.transform=`translate(-50%,-50%) scale(${k})`)};
const go=n=>{i=Math.max(0,Math.min(S.length-1,n));S.forEach((s,j)=>s.classList.toggle('on',j===i));try{history.replaceState(null,'','#'+(i+1))}catch(e){}};
addEventListener('resize',fit);addEventListener('keydown',e=>{
 if(['ArrowRight','ArrowDown','PageDown',' '].includes(e.key)){e.preventDefault();go(i+1)}
 else if(['ArrowLeft','ArrowUp','PageUp'].includes(e.key)){e.preventDefault();go(i-1)}
 else if(e.key==='Home')go(0);else if(e.key==='End')go(S.length-1)});
addEventListener('click',e=>go(i+(e.clientX<innerWidth/3?-1:1)));fit();go(i)})();
</script>"""

# Runs only in the #all view the builder loads to measure: which slides overflow, and which lines run too long.
MEASURE = """<script>
addEventListener('load',()=>{document.fonts.ready.then(()=>{
 if(!document.documentElement.classList.contains('all'))return;
 const r=document.documentElement,q=s=>[...document.querySelectorAll(s)];
 const lines=e=>Math.round(e.getBoundingClientRect().height/parseFloat(getComputedStyle(e).lineHeight));
 r.dataset.over=q('.s').map((s,i)=>{const c=s.querySelector('.c');return c&&(c.scrollHeight>c.clientHeight+1||c.scrollWidth>c.clientWidth+1)?i+1:0}).filter(Boolean).join(',');
 r.dataset.wide=q('[data-fit]').filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.dataset.fit).join('|');
 r.dataset.long=q('.s').map((s,i)=>{const h=s.querySelector('h1,h2');return h&&lines(h)>3?i+1:0}).filter(Boolean).join(',');
 r.dataset.fonts=document.fonts.check('40px Geist')?'ok':'missing';
})});
</script>"""


# ------------------------------------------------------------------- slides
def image_uri(path, base):
    full = path if os.path.isabs(path) else os.path.join(base, path)
    if not os.path.isfile(full):
        raise SystemExit(f"content error: image {path} not found (looked in {full})")
    mime = mimetypes.guess_type(full)[0] or "image/png"
    with open(full, "rb") as fh:
        return f"data:{mime};base64," + base64.b64encode(fh.read()).decode("ascii")


def texture(n):
    return b.record_texture(W, H, fs=13, seed=11 + n, fill=b.WHITE, opacity=0.07)


def tower(seed=7):
    return b.tower(700, 820, 350, 380, 360, 360, 360, fs=14, seed=seed, uid=f"tw{seed}",
                   shades=(b.NAVY, b.NAVY, b.NAVY), ink=b.LIGHT_BLUE, rec_ink=b.WHITE,
                   records={"top": [(5, 4, b.REC_CLAUSE)],
                            "left": [(2, 1, b.REC_TX_CHECKING), (11, 4, b.REC_OFF)],
                            "right": [(3, 4, b.REC_FX), (13, 2, b.REC_MATCH)]})


def drawing(kind, s, p, dark, n):
    if kind == "plates":
        labels = s.get("plates") or ["Bluefyn", "Contracts", "Invoices", "Payments"]
        if dark:
            svg = b.plates(labels, w=150, h=92, side=60, font="Geist", label_size=7, uid=f"pl{n}", ink=b.INK,
                           label_ink="#FFFFFF", soft="#DCDCDC", line="#999999", paper="#1A1A1A", top_fill="#FFFFFF")
            return svg.replace(f'fill="{b.RULE}"/>', 'fill="#3A3A3A"/>')
        return b.plates(labels, w=150, h=92, side=60, font="Geist", label_size=7, uid=f"pl{n}")
    if kind == "scan":
        return b.scan_band(380, 380, 230, fs=8, seed=61 + n, uid=f"sc{n}")
    shades = ("#262323", "#1F1C1C", "#2C2929") if dark else (b.WHITE, "#DFDFDF", "#EFEFEF")
    return b.tower(380, 420, 190, 190, 180, 180, 180, fs=7, seed=7 + n, uid=f"t{n}", shades=shades,
                   ink="#8C8C8C" if dark else b.INK,
                   records={"left": [(3, 1, b.REC_TX_CHECKING)], "right": [(8, 2, b.REC_MATCH)]})


def items_of(s, key="items", lo=2, hi=4, where=""):
    items = op.need(s, key, where)
    if not isinstance(items, list) or not lo <= len(items) <= hi:
        raise SystemExit(f"content error: {where}.{key} takes {lo} to {hi} items")
    return items


def slide_html(s, n, total, deck, p, dark, base):
    kind = s.get("layout")
    if kind not in LAYOUTS:
        raise SystemExit(f"content error: slides[{n - 1}].layout is {kind!r}; layouts: {', '.join(LAYOUTS)}")
    where = f"slides[{n - 1}]"
    for key in REQUIRED[kind]:
        op.need(s, key, where)
    footer = ""
    if kind not in POSTERS:
        left = esc(deck.get("footer") or deck.get("title") or "")
        footer = (f'<div class="foot">{b.logo(p["logo"], 24, unit="px")}<span>{left and f"<span>{left}</span>"}'
                  f'<span>{n} / {total}</span></span></div>')
    inner = ""
    if kind == "title":
        art = "" if s.get("graphic") == "none" else f'<div class="graphic">{tower()}</div>'
        meta = esc(s.get("meta") or deck.get("meta") or "")
        inner = (f'{texture(n)}{b.logo(b.WHITE, 44, unit="px", cls="logo-top")}{art}<div class="c">'
                 f'<h1 data-fit="{where} headline">{esc(s["headline"])}</h1>'
                 + (f'<p class="lede">{esc(s["lede"])}</p>' if s.get("lede") else "")
                 + (f'<p class="meta">{meta}</p>' if meta else "") + "</div>")
    elif kind == "section":
        inner = (f'{texture(n)}{b.logo(b.WHITE, 44, unit="px", cls="logo-top")}<div class="c">'
                 f'<h1>{esc(s["title"])}</h1>' + (f'<p class="lede">{esc(s["lede"])}</p>' if s.get("lede") else "") + "</div>")
    elif kind == "statement":
        inner = ('<div class="c">' + (f'<p class="label">{esc(s["label"])}</p>' if s.get("label") else "")
                 + f'<p class="big">{esc(s["text"])}</p>'
                 + (f'<p class="support">{esc(s["support"])}</p>' if s.get("support") else "") + "</div>")
    elif kind == "numbers":
        items = items_of(s, where=where)
        cols = "".join(f'<div><p class="fig{" accent" if i == s.get("accent", 0) else ""}" data-fit="{where}.items[{i}].figure">'
                       f'{esc(op.need(it, "figure", f"{where}.items[{i}]"))}</p>'
                       f'<p class="body">{esc(it.get("text", ""))}</p></div>' for i, it in enumerate(items))
        inner = (f'<div class="c"><h2>{esc(s["title"])}</h2>'
                 f'<div class="cols" style="grid-template-columns:repeat({len(items)},1fr)">{cols}</div>'
                 + (f'<p class="small source">{esc(s["source"])}</p>' if s.get("source") else "") + "</div>")
    elif kind in ("points", "steps"):
        items = items_of(s, where=where, lo=2 if kind == "points" else 3, hi=4 if kind == "points" else 5)
        cols = "".join(f'<div>{f"<p class=n>{i + 1:02d}</p>" if kind == "steps" else ""}'
                       f'<h3>{esc(op.need(it, "title", f"{where}.items[{i}]"))}</h3>'
                       f'<p class="body">{esc(it.get("text", ""))}</p></div>' for i, it in enumerate(items))
        inner = (f'<div class="c"><h2>{esc(s["title"])}</h2>'
                 f'<div class="cols" style="grid-template-columns:repeat({len(items)},1fr)">{cols}</div></div>')
    elif kind == "compare":
        def side(key, cls):
            part = op.need(s, key, where)
            rows = "".join(f"<li>{esc(t)}</li>" for t in op.need(part, "items", f"{where}.{key}"))
            return f'<div class="{cls}"><p class="label">{esc(part.get("label", ""))}</p><ul>{rows}</ul></div>'
        inner = f'<div class="c"><h2>{esc(s["title"])}</h2><div class="cols">{side("left", "left")}{side("right", "right")}</div></div>'
    elif kind == "graphic":
        rows = "".join(f"<li>{esc(t)}</li>" for t in s.get("items", []))
        inner = (f'<div class="c"><div class="split"><div class="text"><h2>{esc(s["title"])}</h2>'
                 + (f'<p class="lede">{esc(s["text"])}</p>' if s.get("text") else "")
                 + (f"<ul>{rows}</ul>" if rows else "")
                 + f'</div><div class="art">{drawing(s.get("graphic", "tower"), s, p, dark, n)}</div></div></div>')
    elif kind == "image":
        inner = (f'<div class="c"><h2>{esc(s["title"])}</h2><div class="shot"><img src="{image_uri(s["image"], base)}" alt=""></div>'
                 + (f'<p class="small">{esc(s["caption"])}</p>' if s.get("caption") else "") + "</div>")
    elif kind == "quote":
        role = f', <span>{esc(s["role"])}</span>' if s.get("role") else ""
        inner = (f'<div class="c"><blockquote>{esc(s["quote"])}</blockquote>'
                 f'<p class="who">{esc(s["name"])}{role}</p></div>')
    elif kind == "close":
        nxt = "".join(f"<p>{esc(t)}</p>" for t in s.get("next", []))
        meta = esc(s.get("meta") or "")
        inner = (f'{texture(n)}{b.logo(b.WHITE, 44, unit="px", cls="logo-top")}<div class="c">'
                 f'<h1 data-fit="{where} headline">{esc(s["headline"])}</h1>'
                 + (f'<div class="next">{nxt}</div>' if nxt else "")
                 + (f'<p class="meta">{meta}</p>' if meta else "") + "</div>")
    poster = " poster" if kind in POSTERS else ""
    return f'<section class="s {kind}{poster}" aria-label="Slide {n}">{inner}{footer}</section>'


def build_html(deck, mode, base):
    slides = op.need(deck, "slides", "deck")
    if not isinstance(slides, list):
        raise SystemExit("content error: deck.slides is a list of slides")
    p = palette(mode)
    body = "".join(slide_html(s, i + 1, len(slides), deck, p, mode == "dark", base) for i, s in enumerate(slides))
    title = esc(deck.get("title") or "Bluefyn")
    return (f'<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><title>{title}</title>'
            f'<meta name="viewport" content="width=device-width,initial-scale=1">'
            f'<style>{b.geist_face()}{css(p)}</style></head>\n<body>{body}{SCRIPT}{MEASURE}</body></html>\n')


# -------------------------------------------------------------------- build
def measure(html_path):
    dom = op.chrome([f"--window-size={W},{H}", "--dump-dom", f"file://{html_path}#all"], capture=True)
    head = dom[:4000]
    get = lambda key: (re.search(rf'data-{key}="([^"]*)"', head) or [None, None])[1]
    if get("fonts") is None:
        raise SystemExit("Could not measure the deck in the browser. Is the browser able to run headless?")
    split = lambda v, sep: [x for x in (v or "").split(sep) if x]
    return {"over": split(get("over"), ","), "wide": split(get("wide"), "|"), "long": split(get("long"), ","),
            "fonts": get("fonts")}


def build(deck, mode, out_dir, name, base):
    html_path = os.path.abspath(os.path.join(out_dir, f"{name}-{mode}.html"))
    with open(html_path, "w", encoding="utf-8") as fh:
        fh.write(build_html(deck, mode, base))
    m = measure(html_path)
    pdf = html_path[:-5] + ".pdf"
    op.chrome(["--no-pdf-header-footer", f"--print-to-pdf={pdf}", "file://" + html_path])
    n = len(deck["slides"])
    rows = math.ceil(n / 3)
    sheet = html_path[:-5] + "-sheet.png"
    op.chrome(["--hide-scrollbars", f"--window-size={3 * 576 + 4 * 24},{rows * (324 + 24) + 24}",
               f"--screenshot={sheet}", f"file://{html_path}#sheet"])
    problems = [f"slide {i}: its text runs past the slide; cut words or split it" for i in m["over"]]
    problems += [f"{w}: too wide for one line; shorten it" for w in m["wide"]]
    problems += [f"slide {i}: the title runs past three lines; shorten it" for i in m["long"]]
    if m["fonts"] != "ok":
        problems.append("Geist did not load, so the deck is off brand")
    pages = op.page_count(pdf) if os.path.exists(pdf) else 0
    if pages != n:
        problems.append(f"the PDF has {pages} pages for {n} slides")
    return html_path, pdf, sheet, problems


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    sub = ap.add_subparsers(dest="cmd", required=True)
    bp = sub.add_parser("build", help="build the deck: HTML, PDF and a contact sheet")
    bp.add_argument("content")
    bp.add_argument("--out", default="out")
    bp.add_argument("--mode", choices=["light", "dark", "both"])
    bp.add_argument("--name")
    sub.add_parser("layouts", help="list the slide layouts and their fields")
    a = ap.parse_args()
    if a.cmd == "layouts":
        for k, v in LAYOUTS.items():
            print(f"{k:10s} {v}")
        print("\n* required. Every slide takes `layout`; the deck takes `title`, `footer` and `meta` too.")
        return
    with open(a.content, encoding="utf-8") as fh:
        deck = json.load(fh)
    base = os.path.dirname(os.path.abspath(a.content))
    mode = a.mode or deck.get("mode", "light")
    name = a.name or op.slugify(deck.get("title") or os.path.splitext(os.path.basename(a.content))[0])
    os.makedirs(a.out, exist_ok=True)
    warnings = op.copy_warnings(deck)
    count = len(deck.get("slides", []))
    notes = [] if 6 <= count <= 16 else [f"{count} slides: most decks land between 8 and 14"]
    failed = False
    for md in (["light", "dark"] if mode == "both" else [mode]):
        html_path, pdf, sheet, problems = build(deck, md, a.out, name, base)
        for line in problems + warnings:
            print(f"[{md}] problem: {line}")
        for line in notes:
            print(f"[{md}] note: {line}")
        print(f"[{md}] wrote {pdf}, {sheet}, {html_path}")
        failed = failed or bool(problems or warnings)
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
