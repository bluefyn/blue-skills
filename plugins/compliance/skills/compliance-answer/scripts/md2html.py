import html, os, pathlib, re, sys

src, dst = sys.argv[1], sys.argv[2]
lines = open(src, encoding='utf-8').read().split('\n')


def inline(t):
    t = html.escape(t, quote=False)
    t = re.sub(r'`([^`]+)`', r'<code>\1</code>', t)
    t = re.sub(r'\*\*(.+?)\*\*', r'<strong>\1</strong>', t)
    return t


out, i = [], 0
while i < len(lines):
    l = lines[i]
    if not l.strip():
        i += 1
        continue
    m = re.match(r'(#{1,6}) (.*)', l)
    if m:
        n = len(m.group(1))
        out.append(f'<h{n}>{inline(m.group(2))}</h{n}>')
        i += 1
        continue
    m = re.fullmatch(r'!\[(.*)\]\((.+)\)', l.strip())
    if m:
        path = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(src)), m.group(2)))
        cap = f'<figcaption>{inline(m.group(1))}</figcaption>' if m.group(1) else ''
        out.append(f'<figure><img src="{pathlib.Path(path).as_uri()}">{cap}</figure>')
        i += 1
        continue
    if l.startswith('|'):
        rows = []
        while i < len(lines) and lines[i].startswith('|'):
            rows.append([c.strip() for c in lines[i].strip().strip('|').split('|')])
            i += 1
        head, body = rows[0], [r for r in rows[1:] if not all(re.fullmatch(r':?-+:?', c) for c in r)]
        t = '<table><thead><tr>' + ''.join(f'<th>{inline(c)}</th>' for c in head) + '</tr></thead><tbody>'
        t += ''.join('<tr>' + ''.join(f'<td>{inline(c)}</td>' for c in r) + '</tr>' for r in body)
        out.append(t + '</tbody></table>')
        continue
    if re.match(r'- ', l):
        items = []
        while i < len(lines) and (lines[i].startswith('- ') or (lines[i].strip() == '' and i + 1 < len(lines) and lines[i + 1].startswith('- '))):
            if lines[i].startswith('- '):
                items.append(lines[i][2:])
            i += 1
        out.append('<ul>' + ''.join(f'<li>{inline(x)}</li>' for x in items) + '</ul>')
        continue
    if re.match(r'\d+\. ', l):
        items = []
        while i < len(lines) and re.match(r'\d+\. ', lines[i]):
            items.append(re.sub(r'^\d+\. ', '', lines[i]))
            i += 1
        out.append('<ol>' + ''.join(f'<li>{inline(x)}</li>' for x in items) + '</ol>')
        continue
    para = []
    while i < len(lines) and lines[i].strip() and not re.match(r'(#|\||- |\d+\. |!\[)', lines[i]):
        para.append(lines[i])
        i += 1
    out.append(f'<p>{inline(" ".join(para))}</p>')

css = """
@page { size: A4; margin: 18mm 16mm; }
body { font-family: -apple-system, 'Helvetica Neue', Arial, sans-serif; font-size: 10pt; line-height: 1.45; color: #111; }
h1 { font-size: 17pt; margin: 0 0 10pt; }
h2 { font-size: 13pt; margin: 18pt 0 6pt; border-bottom: 1px solid #ccc; padding-bottom: 3pt; }
h3 { font-size: 11pt; margin: 12pt 0 4pt; }
table { border-collapse: collapse; width: 100%; margin: 6pt 0 10pt; font-size: 8.5pt; }
th, td { border: 1px solid #bbb; padding: 4pt 5pt; vertical-align: top; text-align: left; }
th { background: #f0f0f0; }
tr { page-break-inside: avoid; }
code { font-family: Menlo, monospace; font-size: 8.5pt; }
li { margin-bottom: 3pt; }
figure { margin: 8pt 0 12pt; page-break-inside: avoid; text-align: center; }
img { max-width: 100%; max-height: 225mm; border: 1px solid #ccc; }
figcaption { font-size: 8.5pt; color: #555; margin-top: 3pt; }
"""
open(dst, 'w', encoding='utf-8').write(f'<!DOCTYPE html><html><head><meta charset="utf-8"><title>Bluefyn</title><style>{css}</style></head><body>{"".join(out)}</body></html>')
