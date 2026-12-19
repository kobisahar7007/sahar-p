"""Create a magazine article page from content/articles/<slug>.html.

The source file starts with a small header block:
<!--
title: ...            (SEO title, without the site name)
h1: ...
description: ...
date: 2026-12-19
excerpt: ...
cover: ...            (text for the 1200x675 cover image)
-->
followed by the article body HTML (h2, p, ul, details.sahar-faq__item ...).
Run: python3 tools/new_article.py <slug> [<slug> ...]
Builds content/pages/<slug>.html from the legal page shell, adds the meta.json entry
(BlogPosting) and puts a card at the top of the blog listing. Cover images are made by
tools/covers.js (node, playwright).
"""
import json, re, sys, hashlib, subprocess, os
from urllib.parse import quote

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASE = 'https://www.sahar-p.co.il'
P = lambda *a: os.path.join(ROOT, *a)


def parse(slug):
    s = open(P('content', 'articles', slug + '.html'), encoding='utf-8').read()
    head = re.match(r'\s*<!--(.*?)-->', s, re.S)
    meta = dict(re.findall(r'^\s*(\w+):\s*(.+?)\s*$', head.group(1), re.M))
    return meta, s[head.end():].strip()


def build(slug):
    meta, body = parse(slug)
    shell = open(P('content', 'pages', 'מדיניות-פרטיות.html'), encoding='utf-8').read()
    i = shell.index('<div class="sahar-doc-wrap">')
    j = shell.index('</article></div>', i) + len('</article></div>')
    cover = '/covers/' + hashlib.md5(('/' + slug).encode()).hexdigest()[:10] + '.jpg'
    art = (f'<div class="sahar-doc-wrap"><article class="sahar-doc sahar-article">\n'
           f'<h1>{meta["h1"]}</h1>\n'
           f'<img class="sahar-article__cover" src="{cover}" width="1200" height="675" alt="{meta["cover"]}" fetchpriority="high">\n'
           f'{body}\n</article></div>')
    page = shell[:i] + art + shell[j:]
    page = re.sub(r'<title>.*?</title>', f'<title>{meta["title"]} - סהר פרסום ותקשורת</title>', page, count=1)
    open(P('content', 'pages', slug + '.html'), 'w', encoding='utf-8').write(page)

    url = f'{BASE}/{quote(slug)}/'
    title = f'{meta["title"]} | סהר פרסום ותקשורת'
    img = BASE + cover
    mp = P('content', 'meta.json')
    m = json.load(open(mp, encoding='utf-8'))
    m['pages']['/' + slug] = {'file': slug + '.html', 'seo': {
        'title': title, 'canonical': url, 'description': meta['description'],
        'og': {'type': 'article', 'site_name': 'סהר פרסום ותקשורת', 'title': title,
               'description': meta['description'], 'url': url, 'image': img},
        'twitter': {'title': title, 'description': meta['description'], 'image': img},
        'schema': {'@context': 'https://schema.org', '@type': 'BlogPosting', 'headline': meta['h1'],
                   'description': meta['description'], 'url': url,
                   'datePublished': meta['date'] + 'T08:00:00+02:00', 'dateModified': meta['date'] + 'T08:00:00+02:00',
                   'inLanguage': 'he-IL'}}}
    open(mp, 'w', encoding='utf-8').write(json.dumps(m, ensure_ascii=False, indent=2) + '\n')

    for listing in ('בלוג.html', 'category__בלוג.html'):
        lp = P('content', 'pages', listing)
        s = open(lp, encoding='utf-8').read()
        href = '/' + quote(slug) + '/'
        if href in s:
            continue
        card = (f'<article class="elementor-post elementor-grid-item post type-post has-post-thumbnail" role="listitem">\n'
                f'<a class="elementor-post__thumbnail__link" href="{href}" tabindex="-1"><div class="elementor-post__thumbnail">'
                f'<img decoding="async" width="300" height="169" src="{cover}" alt="" loading="lazy"></div></a>\n'
                f'<div class="elementor-post__text"><h3 class="elementor-post__title"><a href="{href}">{meta["h1"]}</a></h3>\n'
                f'<div class="elementor-post__excerpt"><p>{meta["excerpt"]}</p></div>\n'
                f'<a class="elementor-post__read-more" href="{href}" aria-label="קראו עוד על {meta["h1"]}" tabindex="-1">קראו עוד »</a></div>\n'
                f'</article>\n')
        k = s.find('<article')
        if k != -1:
            s = s[:k] + card + s[k:]
            open(lp, 'w', encoding='utf-8').write(s)
    return ('/' + slug, meta['cover'])


if __name__ == '__main__':
    covers = [build(s) for s in sys.argv[1:]]
    subprocess.run(['node', P('tools', 'covers.js'), json.dumps(covers, ensure_ascii=False)], check=True)
