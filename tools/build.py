"""Build the per-page CSS bundles.

The individual .css files stay the source of truth; the pages load the
generated bundles instead.

CSS: each page links ONE stylesheet instead of 7-13 render-blocking files.
A bundle is the page's former <link> list concatenated in the exact same
order (so the cascade is unchanged), with url()s rebased to the repo root,
then minified by esbuild (no syntax lowering).

Re-run after editing any source stylesheet:

    python tools/build.py

then bump the ?v= tag on the bundle links in the HTML.

(JS is deliberately NOT bundled: one 140 KB script evaluates as a single
~400 ms long task on a throttled phone, while the separate files run as
short tasks. Measured with Lighthouse 12, 2026-12-17.)
"""
import os, re, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

BUNDLES = {
    'index.bundle.css': [
        'assets/fonts.css', 'styles.css', 'hero-seq.css', 'booking.css', 'team.css',
        'bg-texture.css', 'layout-tighten.css', 'hero-mob.css', 'type-scale.css',
        'mobile-fixes.css', 'peek-nav.css', 'clipper-progress.css', 'big-snip.css',
        'phone-fixes.css',
    ],
    'portfolio.bundle.css': [
        'assets/fonts.css', 'styles.css', 'interior.css', 'portfolio-v2.css',
        'type-scale.css', 'layout-tighten.css', 'mobile-fixes.css',
        'phone-fixes.css', 'portfolio-collage.css',
    ],
    'privacy.bundle.css': [
        'assets/fonts.css', 'styles.css', 'interior.css', 'prose.css',
        'type-scale.css', 'layout-tighten.css', 'mobile-fixes.css',
        'phone-fixes.css',
    ],
}

URL = re.compile(r'url\(\s*([\'"]?)([^)\'"]+)\1\s*\)')


def rebase(css, src_rel):
    base = os.path.dirname(src_rel)
    if not base:
        return css

    def fix(m):
        q, u = m.group(1), m.group(2)
        if re.match(r'^(https?:|data:|/|#)', u):
            return m.group(0)
        return 'url(%s%s%s)' % (q, base + '/' + u, q)
    return URL.sub(fix, css)


NPX = 'npx.cmd' if os.name == 'nt' else 'npx'


def esbuild(src, loader):
    res = subprocess.run([NPX, '-y', 'esbuild@0.24.0', '--loader=' + loader, '--minify', '--target=esnext'],
                         input=src.encode('utf-8'), capture_output=True, cwd=ROOT)
    if res.returncode:
        sys.exit(res.stderr.decode('utf-8', 'replace'))
    return res.stdout


def main():
    for out, parts in BUNDLES.items():
        chunks = []
        for rel in parts:
            css = open(os.path.join(ROOT, rel), encoding='utf-8').read()
            if re.search(r'@import|@charset', css):
                sys.exit('%s uses @import/@charset; bundle by hand' % rel)
            chunks.append('/* ---- %s ---- */\n%s\n' % (rel, rebase(css, rel)))
        src = ''.join(chunks)
        out_b = esbuild(src, 'css')
        open(os.path.join(ROOT, out), 'wb').write(out_b)
        print('%-22s %2d files  %6d -> %6d bytes' % (out, len(parts), len(src.encode('utf-8')), len(out_b)))



if __name__ == '__main__':
    main()
