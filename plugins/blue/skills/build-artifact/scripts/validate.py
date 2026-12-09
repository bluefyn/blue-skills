#!/usr/bin/env python3
"""Pre-publish checks for a build-artifact page.

Usage:
    python3 ${CLAUDE_PLUGIN_ROOT}/skills/build-artifact/scripts/validate.py <page.html> [--repo <repo root>]

Evidence links are checked against what readers open on GitHub: `origin/<BRANCH>` (the page's own
`var BRANCH`, main in the template), or `origin/<data-ref>` for branch-only evidence. Run
`git fetch origin` first.

Errors (exit 1) block publishing; warnings are worth a look but may be intentional.
"""
import argparse
import os
import re
import shutil
import subprocess
import sys
import tempfile
from collections import Counter

MAX_BYTES = 16 * 1024 * 1024
# The brand marks' source of truth. The page's bf-mark and bf-logo symbols must carry these paths,
# so a page built from an outdated template (any older mark) fails instead of drifting.
BRAND_GEOMETRY = 'libs/ui/src/components/atoms/logo-mark/brand-geometry.ts'
# Each page symbol and the brand-geometry.ts array it must match, path for path.
BRAND_SYMBOLS = (('bf-mark', 'SYMBOL_BLADES'), ('bf-logo', 'LOGO_PATHS'))

_PATH = r'(?:apps|libs|docs|packages|scripts|terraform|\.claude|\.github|\.agents)/[^\'"\s]+|CLAUDE\.md|AGENTS\.md|eslint\.config\.mjs'
# A repo path in JS data, in either quote style.
REPO_PATH = re.compile(r'([\'"])(' + _PATH + r')\1')
# A gap evidence triple naming the branch the path lives on: ['path', 'lines', 'branch'].
EVIDENCE_WITH_REF = re.compile(r'\[\s*([\'"])(' + _PATH + r')\1\s*,\s*([\'"])([^\'"]*)\3\s*,\s*([\'"])([^\'"\s]+)\5\s*\]')
# The template's config line; ghUrl() builds every plain evidence link on this branch.
PAGE_BRANCH = re.compile(r'\bvar\s+BRANCH\s*=\s*([\'"])([^\'"\s]+)\1')


def remote_ref_exists(repo, ref):
    """Whether `origin/<ref>` is known locally (fetched), i.e. links to it can be checked."""
    res = subprocess.run(['git', '-C', repo, 'rev-parse', '--verify', '--quiet', f'origin/{ref}'], capture_output=True)
    return res.returncode == 0


def exists_on_remote(repo, ref, path):
    """Whether `path` exists on the pushed branch `origin/<ref>` — the version a reader's link opens.

    Only the remote-tracking ref counts: a working-tree file or a local-only branch would pass here
    and still 404 for readers.
    """
    res = subprocess.run(['git', '-C', repo, 'cat-file', '-e', f'origin/{ref}:{path}'], capture_output=True)
    return res.returncode == 0


def split_page(html):
    """The page's CSS and inline scripts, and its markup with neither and no HTML comments.

    Every check reads the part it is about, so a CSS comment or a commented-out element can't trip a
    markup check, and markup can't trip a CSS one.
    """
    # One left-to-right pass, as a browser parses: a <script> inside an HTML comment or a <textarea> is
    # text, and a "<!--" inside a script is script. Tag names and attributes in any case or quoting.
    parts = re.compile(r'<!--[\s\S]*?-->|<textarea\b[^>]*>[\s\S]*?</textarea\s*>'
                       r'|<style\b[^>]*>([\s\S]*?)</style\s*>'
                       r'|<script\b([^>]*)>([\s\S]*?)</script\s*>', re.I)
    styles, scripts = [], []

    def take(match):
        if match.group(1) is not None:
            styles.append(match.group(1))
        elif match.group(2) is not None:
            if not is_classic_script(match.group(2)):
                return match.group(0)  # a data block, such as a Mermaid source, stays in the markup
            scripts.append(match.group(3))
        return ''

    markup = parts.sub(take, html)
    style = re.sub(r'/\*[\s\S]*?\*/', '', '\n'.join(styles))  # CSS comments may mention colours
    return style, scripts, markup


# The script types a browser runs as a classic script. Any other type, such as text/x-mermaid, is data.
CLASSIC_SCRIPT_TYPES = ('', 'text/javascript', 'application/javascript', 'text/ecmascript', 'application/ecmascript')


def is_classic_script(attrs):
    """Whether a <script> with these attributes runs as classic JavaScript (no type, or a JavaScript one)."""
    kind = re.search(r'\btype\s*=\s*(?:"([^"]*)"|\'([^\']*)\'|([^\s>]+))', attrs, re.I)
    if not kind:
        return True
    value = next(v for v in kind.groups() if v is not None)
    return value.strip().lower() in CLASSIC_SCRIPT_TYPES


def check_contract(html, errors, placeholder='Page Title'):
    """The artifact page contract: size, a real <title> early on, no document skeleton."""
    if len(html.encode('utf-8')) > MAX_BYTES:
        errors.append('Page is larger than 16 MB.')
    title = re.search(r'<title>([^<]+)</title>', html[:8192])
    if not title:
        errors.append('No <title> in the first 8 KB.')
    elif title.group(1).strip() == placeholder:
        errors.append('The <title> is still the template placeholder.')
    if re.search(r'<!doctype|<html[\s>]|<head[\s>]|<body[\s>]', html, re.I):
        errors.append('Remove <!doctype>, <html>, <head> and <body>; the artifact publisher adds them.')


def check_themes(style, errors, warnings):
    """Both theme toggle blocks, a system-theme block, and no colour literal outside the token blocks."""
    # Light-first (the template since the 2026 brand guide) or dark-first: both toggle selectors and
    # a prefers-color-scheme block must be there, so all three theme states render.
    for sel in (':root[data-theme="light"]', ':root[data-theme="dark"]'):
        if sel not in style:
            errors.append(f'Missing the {sel} block.')
    if not re.search(r'prefers-color-scheme:\s*(dark|light)', style):
        errors.append('Missing the prefers-color-scheme media block.')
    # A one-line rule (`:root[data-theme="light"] { color-scheme: light; }`) is matched first, so the
    # multi-line pattern can't run on from it to the next `}` at the start of a line and swallow
    # component CSS.
    token_blocks = re.findall(
        r'(?:^|\n)(?::root[^{\n]*\{[^}\n]*\}|:root[^{]*\{[\s\S]*?\n\}|@media \(prefers-color-scheme[\s\S]*?\n\})', style)
    component_css = style
    for block in token_blocks:
        component_css = component_css.replace(block, '')
    literals = set(m.lower() for m in re.findall(r'#[0-9a-fA-F]{3,8}\b', component_css))
    literals |= set(re.findall(r'rgba?\([^)]*\)', component_css))
    # No literal colour outside the token blocks: the logo is one colour (currentColor) and every
    # component reads the tokens.
    if literals:
        warnings.append('Color literals outside the token blocks (break one theme): ' + ', '.join(sorted(literals)[:12]))


def page_branch(scripts):
    """The branch the page links to: its `var BRANCH`, main when there is none."""
    return next((m.group(2) for js in scripts for m in PAGE_BRANCH.finditer(js)), 'main')


def check_brand(markup, scripts, repo, errors, warnings):
    """The bf-mark and bf-logo symbols match brand-geometry.ts path for path."""
    # Read the marks from the branch the page links to (as the evidence checks do), else the working tree.
    branch = page_branch(scripts)
    shown = subprocess.run(['git', '-C', repo, 'show', f'origin/{branch}:{BRAND_GEOMETRY}'], capture_output=True, text=True)
    geometry_file = os.path.join(repo, BRAND_GEOMETRY)
    geometry = shown.stdout if shown.returncode == 0 else (
        open(geometry_file, encoding='utf-8').read() if os.path.exists(geometry_file) else None)
    if geometry is None:
        warnings.append(f'{BRAND_GEOMETRY} not found on origin/{branch} or under --repo; the logo was not checked.')
        return
    # Each symbol is compared with its own list, so a path moved from one symbol to the other fails.
    # The markup has no HTML comments: a commented-out blade doesn't render, so it mustn't count.
    for symbol_id, const in BRAND_SYMBOLS:
        listed = re.search(const + r'\s*=\s*\[([\s\S]*?)\]', geometry)
        expected = set(re.findall(r"'(M[^']+)'", listed.group(1))) if listed else set()
        block = re.search(r'<symbol id="%s"[\s\S]*?</symbol>' % symbol_id, markup)
        if not expected:
            warnings.append(f'{const} not found in {BRAND_GEOMETRY}; the {symbol_id} symbol was not checked.')
        elif not block:
            errors.append(f'No {symbol_id} symbol: copy it from the skill\'s template.')
        elif set(re.findall(r'<path\b[^>]*\sd="([^"]+)"', block.group(0))) != expected:
            errors.append(f'The {symbol_id} symbol differs from {const} in {BRAND_GEOMETRY}: '
                          'copy it from the skill\'s template.')


def check_house_style(markup, style, scripts, errors, warnings):
    """Sentence case, no eyebrow labels, no arrows in link text, few decorative dots."""
    # Pages build rows as HTML strings in their scripts, and an element can carry a style attribute,
    # so these look at all three parts (none of them holds comments).
    rendered = '\n'.join([markup, style] + scripts)
    if re.search(r'text-transform:\s*uppercase', rendered):
        errors.append('All-caps styling found (text-transform: uppercase). Use sentence case.')
    if 'class="eyebrow"' in rendered:
        errors.append('Eyebrow labels found above headings. Remove them.')
    if re.search(r'\s→\s*</a>|\s→\s*</button>', rendered):
        errors.append('Arrow appended to link or button text.')
    dots = len(re.findall(r'\S · \S', markup))
    if dots:
        warnings.append(f'{dots} "A · B" separator(s) in markup; prefer commas or plain words.')


def check_ids(markup, errors):
    """No id is used twice."""
    seen = Counter(re.findall(r'\sid="([^"]+)"', markup))
    dupes = sorted(i for i, n in seen.items() if n > 1)
    if dupes:
        errors.append('Duplicate ids: ' + ', '.join(dupes))


def check_evidence(markup, scripts, repo, errors):
    """Every linked repo path exists where readers open it. Returns the set of linked paths."""
    # Plain links are checked on the branch the page itself renders them on, so the check and the
    # published URL can never disagree.
    branches = {m.group(2) for js in scripts for m in PAGE_BRANCH.finditer(js)}
    branch = branches.pop() if len(branches) == 1 else None
    # (path, ref) pairs; ref None = the page's BRANCH, else the branch the evidence lives on
    # (`data-ref="<branch>"`, or a gap evidence triple [path, lines, ref]).
    links = set()
    for tag in re.findall(r'<[^>]*\bdata-p="[^"\'+]+"[^>]*>', markup):
        path = re.search(r'\bdata-p="([^"]+)"', tag).group(1)
        ref = re.search(r'\bdata-ref="([^"\'+]+)"', tag)
        links.add((path, ref.group(1) if ref else None))
    for js in scripts:
        for match in EVIDENCE_WITH_REF.finditer(js):
            links.add((match.group(2), match.group(6)))
        # Paths inside JS data arrays, single- or double-quoted: ['docs/x.md', '12-30'], ["docs/x.md"]
        for _, path in REPO_PATH.findall(EVIDENCE_WITH_REF.sub('', js)):
            links.add((path, None))
    if branch is None and any(ref is None for _, ref in links):
        errors.append('Cannot tell which branch evidence links open on: the page needs exactly one '
                      '`var BRANCH = \'<branch>\';` (found ' + (', '.join(sorted(branches)) or 'none') + ').')
        links = {(path, ref) for path, ref in links if ref is not None}
    unfetched = sorted({ref or branch for _, ref in links if not remote_ref_exists(repo, ref or branch)})
    if unfetched:
        errors.append('Cannot check links on ' + ', '.join(f'origin/{r}' for r in unfetched)
                      + ': not fetched or not pushed. Run `git fetch origin`; if a branch is not on origin, ask the user to push it or drop its links.')
    missing_paths = sorted(
        path if ref is None else f'{path} (on {ref})'
        for path, ref in links
        if (ref or branch) not in unfetched and not exists_on_remote(repo, ref or branch, path.rstrip('/'))
    )
    if missing_paths:
        errors.append(f'Linked paths that readers cannot open (missing on origin/{branch}, or on the named branch): '
                      + ', '.join(missing_paths))
    return {path for path, _ in links}


def check_scripts(scripts, errors, warnings):
    """Every inline script parses (node --check)."""
    node = shutil.which('node')
    if scripts and node:
        for number, script in enumerate(scripts, start=1):
            with tempfile.NamedTemporaryFile('w', suffix='.js', delete=False) as fh:
                fh.write(script)
                tmp = fh.name
            # Fixed argument list, no shell: the only variable is our own temp file path.
            res = subprocess.run([node, '--check', tmp], capture_output=True, text=True)
            os.unlink(tmp)
            if res.returncode != 0:
                errors.append(f'Script {number} of {len(scripts)} does not parse:\n' + res.stderr.strip())
    elif scripts:
        warnings.append('node not found; skipped the script syntax check.')


def report(summary, errors, warnings):
    """Print the summary, warnings and errors; exit 1 on any error."""
    print(summary)
    for w in warnings:
        print('warning: ' + w)
    for e in errors:
        print('error: ' + e)
    if errors:
        sys.exit(1)
    print('OK')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('page')
    ap.add_argument('--repo', default='.')
    args = ap.parse_args()

    html = open(args.page, encoding='utf-8').read()
    repo = os.path.abspath(args.repo)
    errors, warnings = [], []
    style, scripts, markup = split_page(html)

    check_contract(html, errors)
    check_themes(style, errors, warnings)
    check_brand(markup, scripts, repo, errors, warnings)
    check_house_style(markup, style, scripts, errors, warnings)
    check_ids(markup, errors)

    # --- structure -------------------------------------------------------------------
    sections = set(re.findall(r'<section id="([^"]+)"', markup))
    for sid in sections:
        if not re.search(r'<section id="%s" data-label="[^"]+"' % re.escape(sid), markup):
            errors.append(f'Section #{sid} has no data-label (search needs it).')
    nav = re.search(r'<nav class="sidebar"[\s\S]*?</nav>', markup)
    if nav:
        for href in re.findall(r'href="#([^"]+)"', nav.group(0)):
            if href not in sections:
                errors.append(f'Sidebar links to #{href}, which is not a section.')
        missing = sorted(sections - set(re.findall(r'href="#([^"]+)"', nav.group(0))))
        if missing:
            warnings.append('Sections not in the sidebar: ' + ', '.join(missing))
    if not re.search(r'data-k="', markup + ''.join(scripts)):
        warnings.append('No data-k attributes: the search palette will only find sections.')

    paths = check_evidence(markup, scripts, repo, errors)
    check_scripts(scripts, errors, warnings)
    report(f'Checked {args.page}: {len(sections)} sections, {len(paths)} repo links, '
           f'{len(re.findall(chr(100) + "ata-k=", markup))} tagged elements in markup.', errors, warnings)


if __name__ == '__main__':
    main()
