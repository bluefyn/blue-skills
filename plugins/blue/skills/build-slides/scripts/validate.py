#!/usr/bin/env python3
"""Pre-publish checks for a build-slides deck.

Usage:
    python3 ${CLAUDE_PLUGIN_ROOT}/skills/build-slides/scripts/validate.py <deck.html> [--repo <repo root>]

The page checks come from build-artifact's validator, so a deck and a reference page are held to the
same rules. This file adds the deck's own; SKILL.md step 5 lists both. Run `git fetch origin` first.

Errors (exit 1) block publishing; warnings are worth a look but may be intentional.
"""
import argparse
import html as html_lib
import importlib.util
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))
_spec = importlib.util.spec_from_file_location(
    'artifact_checks', os.path.join(HERE, '..', '..', 'build-artifact', 'scripts', 'validate.py'))
checks = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(checks)

# Words on a slide (speaker notes, code and tables excluded) above which it is two slides or a document.
MAX_WORDS = 60
# List items on one slide above which it wants a table or a second slide.
MAX_ITEMS = 6
# Rows in one table above which it wants a second slide or an appendix.
MAX_ROWS = 8
# Code on the fixed canvas is cut off, not wrapped: lines per block, and characters per line in a
# split (.cols) and at full width.
MAX_CODE_LINES = 12
MAX_CODE_CHARS = {'split': 56, 'full': 100}
# A talk longer than this is a reference page: /build-artifact.
MAX_SLIDES = 30

SLIDE = re.compile(r'<section class="slide\b([^"]*)"([^>]*)>([\s\S]*?)</section>')
NOTES = re.compile(r'<aside class="notes">[\s\S]*?</aside>')
# The theme the deck opens in, set in the template's config.
START_THEME = re.compile(r'\bvar\s+THEME\s*=\s*([\'"])([^\'"]*)\1')
START_THEMES = ('light', 'dark', 'system')

# Diagrams: Mermaid source in <figure class="mmd">, rendered by the deck's script from a pinned CDN build.
FIGURE = re.compile(r'<figure class="(?:[^"]*\s)?mmd(?:\s[^"]*)?"([^>]*)>([\s\S]*?)</figure>')
MERMAID_SRC = re.compile(r'<script type="text/x-mermaid">([\s\S]*?)</script>')
MERMAID_URL = re.compile(r'\bvar\s+MERMAID_URL\s*=\s*([\'"])([^\'"]*)\1')
PINNED_MERMAID = re.compile(r'^https://cdn\.jsdelivr\.net/npm/mermaid@\d+\.\d+\.\d+/dist/mermaid\.min\.js$')
DIAGRAM_TYPES = ('flowchart', 'graph', 'sequenceDiagram', 'erDiagram', 'stateDiagram-v2', 'stateDiagram',
                 'classDiagram', 'block-beta', 'timeline', 'gantt', 'mindmap', 'architecture-beta')


def visible_words(slide):
    """Words a viewer reads as prose on a slide (notes already removed): code, tables and diagram
    sources are read as blocks and have their own limits."""
    text = re.sub(r'<pre[\s\S]*?</pre>|<table[\s\S]*?</table>|<script[\s\S]*?</script>', ' ', slide)
    text = re.sub(r'<[^>]+>', ' ', text)
    return [w for w in text.split() if re.search(r'\w', w)]


def list_sizes(fragment):
    """Item counts of each list, innermost first, so a phase's own bullets don't count against the phases."""
    innermost = re.compile(r'<(ul|ol)\b[^>]*>((?:(?!<(?:ul|ol)\b)[\s\S])*?)</\1>')
    sizes = []
    match = innermost.search(fragment)
    while match:
        sizes.append(len(re.findall(r'<li[\s>]', match.group(2))))
        fragment = fragment[:match.start()] + fragment[match.end():]
        match = innermost.search(fragment)
    return sizes


def check_diagrams(markup, scripts, errors, warnings):
    """Each diagram has one Mermaid source and a label, uses the deck's theme, and loads a pinned build."""
    figures = FIGURE.findall(markup)
    if not figures:
        return 0
    urls = [m.group(2) for js in scripts for m in MERMAID_URL.finditer(js)]
    if len(urls) != 1 or not PINNED_MERMAID.match(urls[0]):
        errors.append('Diagrams need exactly one `var MERMAID_URL` pinned to an exact version on cdn.jsdelivr.net, '
                      'as in the template (found ' + (', '.join(urls) or 'none') + ').')
    for number, (attrs, inner) in enumerate(figures, start=1):
        sources = MERMAID_SRC.findall(inner)
        if len(sources) != 1:
            errors.append(f'Diagram {number} needs exactly one <script type="text/x-mermaid"> source.')
            continue
        if not re.search(r'\bdata-label="[^"]+"', attrs):
            errors.append(f'Diagram {number} has no data-label: screen readers read it in place of the drawing.')
        source = sources[0].strip()
        lines = [line for line in source.splitlines() if line.strip() and not line.strip().startswith('%%')]
        kind = lines[0].split(None, 1)[0] if lines else ''
        if kind not in DIAGRAM_TYPES:
            warnings.append(f'Diagram {number} starts with "{kind}", not a type this deck is styled for: '
                            + ', '.join(DIAGRAM_TYPES) + '.')
        if re.search(r'%%\s*\{\s*init', source):
            warnings.append(f'Diagram {number} has an init directive, which overrides the deck theme. Remove it.')
        if re.search(r'#[0-9a-fA-F]{3,8}\b|\b(?:fill|stroke|color)\s*:', source):
            warnings.append(f'Diagram {number} sets its own colours, which break a theme. '
                            'Mark the point with :::hl on a node and ==> on an edge instead.')
    return len(figures)


def in_split(before):
    """Whether a block starting right after `before` sits inside a .cols split: a .cols div opened
    before it and not closed since."""
    opened = [m.end() for m in re.finditer(r'<div class="cols\b', before)]
    if not opened:
        return False
    since = before[opened[-1]:]
    return since.count('</div>') < since.count('<div') + 1


def check_slide(name, classes, slide, warnings):
    """One slide (notes removed): a heading, few words, short lists, tables and code blocks that fit."""
    layout = set(classes.split())
    if not layout & {'statement', 'quote'} and not re.search(r'<h[12][\s>]', slide):
        warnings.append(f'{name} has no h1 or h2: every slide but a statement or a quote states its point in a heading.')
    words = len(visible_words(slide))
    if words > MAX_WORDS:
        warnings.append(f'{name} has {words} words on the slide: split it, or move the detail to its notes.')
    items = max(list_sizes(slide) or [0])
    if items > MAX_ITEMS:
        warnings.append(f'{name} has a list of {items} items: keep it to {MAX_ITEMS}, or use a table.')
    for table in re.findall(r'<table[\s\S]*?</table>', slide):
        rows = len(re.findall(r'<tr[\s>]', re.sub(r'<thead[\s\S]*?</thead>', '', table)))
        if rows > MAX_ROWS:
            warnings.append(f'{name} has a table of {rows} rows: keep it to {MAX_ROWS}, or split it.')
    for match in re.finditer(r'<pre[^>]*>([\s\S]*?)</pre>', slide):
        block = match.group(1)
        width = MAX_CODE_CHARS['split' if in_split(slide[:match.start()]) else 'full']
        lines = html_lib.unescape(re.sub(r'<[^>]+>', '', block)).strip('\n').splitlines()
        longest = max((len(line.rstrip()) for line in lines), default=0)
        if len(lines) > MAX_CODE_LINES or longest > width:
            warnings.append(f'{name} has a code block of {len(lines)} lines, the longest {longest} characters: '
                            f'keep it to {MAX_CODE_LINES} lines of {width}, or it is cut off.')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('deck')
    ap.add_argument('--repo', default='.')
    args = ap.parse_args()

    html = open(args.deck, encoding='utf-8').read()
    repo = os.path.abspath(args.repo)
    errors, warnings = [], []
    style, scripts, markup = checks.split_page(html)

    checks.check_contract(html, errors, placeholder='Deck Title')
    checks.check_themes(style, errors, warnings)
    checks.check_brand(markup, scripts, repo, errors, warnings)
    checks.check_house_style(markup, style, scripts, errors, warnings)
    checks.check_ids(markup, errors)
    start = [m.group(2) for js in scripts for m in START_THEME.finditer(js)]
    if len(start) != 1 or start[0] not in START_THEMES:
        errors.append("The deck needs exactly one `var THEME = 'light' | 'dark' | 'system';` (found "
                      + (', '.join(repr(t) for t in start) or 'none') + ').')
    diagrams = check_diagrams(markup, scripts, errors, warnings)

    # --- slides ------------------------------------------------------------------------
    slides = SLIDE.findall(markup)
    if not slides:
        errors.append('No <section class="slide …"> found.')
    elif 'title' not in slides[0][0].split():
        warnings.append('The first slide is not a title slide (class "slide title").')
    if len(slides) > MAX_SLIDES:
        warnings.append(f'{len(slides)} slides: past {MAX_SLIDES} the topic wants a reference page (/build-artifact) or a shorter talk.')
    with_notes = 0
    for number, (classes, attrs, inner) in enumerate(slides, start=1):
        title = re.search(r'\bdata-title="([^"]+)"', attrs)
        name = f'Slide {number}' + (f' ("{title.group(1)}")' if title else '')
        if not title:
            errors.append(f'{name} has no data-title (the overview, the counter and screen readers use it).')
        if NOTES.search(inner):
            with_notes += 1
        check_slide(name, classes, NOTES.sub('', inner), warnings)

    paths = checks.check_evidence(markup, scripts, repo, errors)
    checks.check_scripts(scripts, errors, warnings)
    checks.report(f'Checked {args.deck}: {len(slides)} slides, {with_notes} with speaker notes, {diagrams} diagrams, '
                  f'{len(paths)} repo links.', errors, warnings)


if __name__ == '__main__':
    main()
