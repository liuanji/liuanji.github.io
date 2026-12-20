#!/usr/bin/env python3
"""Compare the Google Scholar profile with public/publications.bib and print
what could be added or updated.

    python3 tools/scholar/check.py

It only ever reads: nothing here writes to the publication list or the site.
Every addition, edit or removal is made by hand, after Anji approves it.

Full authors, current titles and acceptances come from arXiv, OpenReview and
Crossref, as Scholar shortens author lists and is slow to notice acceptances.
Each new paper comes with a .bib entry written as the site's others are. Who
shares first authorship is only in the PDF: when its title page says the first N
do, add equal={N} after the authors. decisions.json
holds what has been settled: papers Scholar lists under another title ("same",
title -> key in the .bib), and ones not wanted on the site ("skip", title ->
why). Both are matched on the title, ignoring case and punctuation.
"""
import argparse
import difflib
import html
import html.parser
import json
import pathlib
import re
import sys
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET

HERE = pathlib.Path(__file__).resolve().parent
BIB = HERE.parent.parent / 'public' / 'publications.bib'
DECISIONS = HERE / 'decisions.json'
PROFILE = 'k_4zYecAAAAJ'
ME = 'Anji Liu'
PAGE = 100
# Seconds between calls: arXiv asks for three, and OpenReview refuses quick ones.
PAUSE = {'export.arxiv.org': 3, 'api2.openreview.net': 1.5}
# Titles at least this alike are worth a look as the same paper renamed.
ALIKE = 0.72
AGENT = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'
ATOM = {'a': 'http://www.w3.org/2005/Atom', 'x': 'http://arxiv.org/schemas/atom'}
ARXIV_ID = re.compile(r'(?:arxiv[:\s./a-z]*)(\d{4}\.\d{4,5})', re.I)


# How the site words each conference, and the year before its first, for its number.
CONFERENCES = {
    'NeurIPS': (1986, 'Proceedings of the {} Annual Conference on Neural Information Processing Systems (NeurIPS)'),
    'ICML': (1983, 'The {} International Conference on Machine Learning (ICML)'),
    'ICLR': (2012, 'The {} International Conference on Learning Representations (ICLR)'),
    'AISTATS': (1997, 'The {} Annual Conference on Artificial Intelligence and Statistics (AISTATS)'),
    'AAAI': (1986, 'the {} AAAI Conference on Artificial Intelligence'),
    'CVPR': (0, 'Proceedings of the IEEE/CVF Conference on Computer Vision and Pattern Recognition (CVPR)'),
    'ICCV': (0, 'Proceedings of the IEEE/CVF International Conference on Computer Vision (ICCV)'),
}
ORDINALS = (
    'First Second Third Fourth Fifth Sixth Seventh Eighth Ninth Tenth Eleventh Twelfth Thirteenth Fourteenth '
    'Fifteenth Sixteenth Seventeenth Eighteenth Nineteenth'
).split()
TENS = {2: 'Twent', 3: 'Thirt', 4: 'Fort', 5: 'Fift', 6: 'Sixt'}
last_call = {}


def fetch(url, tries=3):
    host = urllib.parse.urlsplit(url).netloc
    for attempt in range(tries):
        time.sleep(max(0, last_call.get(host, 0) + PAUSE.get(host, 0) - time.monotonic()))
        try:
            request = urllib.request.Request(url, headers={'User-Agent': AGENT})
            with urllib.request.urlopen(request, timeout=60) as response:
                return response.read().decode('utf-8', 'replace')
        except urllib.error.HTTPError as error:
            if error.code != 429 or attempt == tries - 1:
                raise
            wait = error.headers.get('Retry-After') or ''
            time.sleep(min(60, int(wait)) if wait.isdigit() else 20)
        finally:
            last_call[host] = time.monotonic()


def ordinal(number):
    if number < 20:
        return ORDINALS[number - 1]
    tens, ones = divmod(number, 10)
    return f'{TENS[tens]}y-{ORDINALS[ones - 1]}' if ones else f'{TENS[tens]}ieth'


def worded(venue):
    """A venue as the site words it, or None for one it has no wording for (a workshop, say)."""
    found = re.match(r'(\w+) (\d{4})( .*? Track)?(?: (?:poster|oral|spotlight))?$', venue, re.I)
    if not found or found[1] not in CONFERENCES:
        return None
    before, wording = CONFERENCES[found[1]]
    return wording.format(ordinal(int(found[2]) - before) if before else '') + (found[3] or '')


def plain(title):
    title = unicodedata.normalize('NFKD', title).lower().replace('&', ' and ')
    return re.sub(r'[^a-z0-9]+', ' ', title).strip()


def alike(one, other):
    return difflib.SequenceMatcher(None, plain(one), plain(other)).ratio()


class ProfilePage(html.parser.HTMLParser):
    """The rows of a Scholar profile, and whether it has more to show."""

    def __init__(self):
        super().__init__()
        self.rows, self.more, self.into = [], None, None

    def handle_starttag(self, tag, attributes):
        attributes = dict(attributes)
        names = (attributes.get('class') or '').split()
        if tag == 'tr' and 'gsc_a_tr' in names:
            self.rows.append({'title': '', 'authors': '', 'venue': '', 'year': ''})
        elif 'gsc_a_at' in names:
            self.into = 'title'
        elif 'gs_gray' in names and self.rows:
            self.into = 'venue' if self.rows[-1]['authors'] else 'authors'
        elif 'gsc_a_h' in names and tag == 'span' and self.rows:
            self.into = 'year'
        if attributes.get('id') == 'gsc_bpf_more':
            self.more = 'disabled' not in attributes

    def handle_endtag(self, tag):
        if tag in ('a', 'div', 'td') or (tag == 'span' and self.into == 'year'):
            self.into = None

    def handle_data(self, data):
        if self.into and self.rows:
            self.rows[-1][self.into] += data


def scholar():
    rows = []
    while True:
        page = ProfilePage()
        page.feed(fetch(
            f'https://scholar.google.com/citations?hl=en&user={PROFILE}&cstart={len(rows)}&pagesize={PAGE}&sortby=pubdate'
        ))
        # A captcha or a changed page must never read as "nothing new".
        if page.more is None or not (page.rows or rows):
            sys.exit('Scholar did not return the profile (a captcha, or its page has changed). Nothing was compared.')
        rows += page.rows
        if not page.more or not page.rows:
            return rows


def site():
    papers = []
    for match in re.finditer(r'@(\w+)\s*\{([^,]+),([^@]*)', BIB.read_text(encoding='utf-8')):
        field = lambda name: next(iter(re.findall(rf'\b{name}\s*=\s*\{{(.*?)\}}', match[3], re.S)), '')
        ids = re.findall(r'arxiv\.org/\w+/(\d{4}\.\d{4,5})', field('url')) or ARXIV_ID.findall(field('journal'))
        papers.append({
            'key': match[2].strip(),
            'title': field('title'),
            'venue': field('booktitle') or field('journal') or field('publisher'),
            'arxiv': ids[0] if ids else None,
        })
    return papers


def arxiv(query):
    feed = ET.fromstring(fetch(f'https://export.arxiv.org/api/query?max_results=100&{query}'))
    found = {}
    for entry in feed.findall('a:entry', ATOM):
        text = lambda path: ' '.join((entry.findtext(path, '', ATOM) or '').split())
        number = re.search(r'(\d{4}\.\d{4,5})', text('a:id'))
        if number:
            found[number[1]] = {
                'title': text('a:title'),
                'authors': [author.findtext('a:name', '', ATOM) for author in entry.findall('a:author', ATOM)],
                'comment': text('x:comment'),
                'journal': text('x:journal_ref'),
                'year': text('a:published')[:4],
            }
    return found


def arxiv_numbers(rows):
    """Look for papers Scholar gives no arXiv number, by title."""
    missing = [row for row in rows if not row['arxiv']]
    if not missing:
        return {}
    titles = ' OR '.join(f'ti:"{plain(row["title"])}"' for row in missing)
    found = arxiv('search_query=' + urllib.parse.quote(titles))
    for row in missing:
        row['arxiv'] = next((n for n, known in found.items() if plain(known['title']) == plain(row['title'])), None)
    return found


def crossref(title):
    """The published record of exactly this title: its authors, where, when and DOI."""
    found = json.loads(fetch(
        'https://api.crossref.org/works?rows=3&query.bibliographic=' + urllib.parse.quote(title)
    ))
    for item in found['message']['items']:
        if plain(html.unescape((item.get('title') or [''])[0])) == plain(title):
            return {
                'title': html.unescape(item['title'][0]),
                'authors': [f'{a.get("given", "")} {a.get("family", "")}'.strip() for a in item.get('author', [])],
                'venue': html.unescape((item.get('container-title') or [''])[0]),
                'journal': item.get('type') == 'journal-article',
                'year': str(item['published']['date-parts'][0][0]) if item.get('published') else '',
                'doi': item['DOI'],
            }
    return None


def openreview(title, limit=5):
    """Where OpenReview says a paper of this title appeared: [(venue, authors, link, title)]."""
    found = json.loads(fetch(
        f'https://api2.openreview.net/notes/search?limit={limit}&type=terms&content=all&source=forum&term='
        + urllib.parse.quote(title)
    ))
    value = lambda content, name: (
        content[name].get('value') if isinstance(content.get(name), dict) else content.get(name)
    )
    places = []
    for note in found.get('notes', []):
        content = note['content']
        venue = value(content, 'venue') or ''
        if plain(value(content, 'title') or '') != plain(title) or venue.startswith('CoRR') or not venue:
            continue
        authors = [a if isinstance(a, str) else a.get('fullname', '') for a in value(content, 'authors') or []]
        link = f'https://openreview.net/forum?id={note["forum"]}'
        places.append((venue, authors, link, value(content, 'title')))
    # Its search now and then leaves a paper out, so a miss is asked again, for more.
    return places or (openreview(title, 25) if limit < 25 else [])


def accepted(venue):
    return not re.search(r'submi|withdrawn|reject', venue, re.I)


def draft(paper, keys):
    """The paper as an entry of the site's list: the same fields, order, names and venue wording."""
    record = paper['record']
    # Names as "First Last", with no surname shouted.
    authors = [re.sub(r'\b[A-Z]{2,}$', lambda name: name[0].capitalize(), author) for author in paper['full_authors']]
    places = [venue for venue, *_ in paper['places'] if accepted(venue)]
    conference = next((venue for venue in places if worded(venue)), None)
    year, where = paper['year'], None
    if conference:
        kind, where = 'inproceedings', f'booktitle={{{worded(conference)}}}'
        year = re.search(r'\d{4}', conference)[0]
    elif record:
        kind = 'article' if record['journal'] else 'inproceedings'
        venue = re.sub(r'^(?:\d{4} )?', '', record['venue'])
        where = f'{"journal" if record["journal"] else "booktitle"}={{{venue}}}'
        year = record['year'] or year
    elif paper['arxiv']:
        kind, where = 'article', f'journal={{arXiv preprint arXiv:{paper["arxiv"]}}}'
    else:
        kind, where = 'inproceedings', f'booktitle={{{(places or [paper["venue"]])[0]}}}'
    link = (
        f'https://arxiv.org/pdf/{paper["arxiv"]}' if paper['arxiv']
        else f'https://doi.org/{record["doi"]}' if record
        else paper['places'][0][2] if paper['places'] else None
    )
    words = [w for w in plain(paper['title']).split() if w not in ('a', 'an', 'the', 'on', 'of', 'to', 'for')]
    key = (plain(authors[0].split()[-1]).replace(' ', '') if authors else 'unknown') + year + words[0]
    if key in keys:
        key += words[1]
    # (A bare & would stop anyone's LaTeX who copies the entry from the page.)
    title = paper['title'].replace('&', 'and')
    fields = [f'title={{{title}}}', f'author={{{" and ".join(authors) or paper["authors"]}}}', where, f'year={{{year}}}']
    return f'@{kind}{{{key},\n  ' + ',\n  '.join(fields + ([f'url={{{link}}}'] if link else [])) + '\n}'


def main():
    argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter).parse_args()
    decisions = json.loads(DECISIONS.read_text(encoding='utf-8')) if DECISIONS.exists() else {}
    same = {plain(title): key for title, key in decisions.get('same', {}).items()}
    skip = {plain(title): why for title, why in decisions.get('skip', {}).items()}
    papers = site()
    keys = [paper['key'] for paper in papers]
    rows = scholar()
    for row in rows:
        number = ARXIV_ID.search(row['venue'])
        row['arxiv'] = number[1] if number else None

    ours = {paper['arxiv'] for paper in papers if paper['arxiv']}
    on_arxiv = arxiv('id_list=' + ','.join(sorted(ours | {row['arxiv'] for row in rows if row['arxiv']})))
    # A site paper goes by its title here and by its current one on arXiv.
    titles = {}
    for paper in papers:
        for title in (paper['title'], on_arxiv.get(paper['arxiv'], {}).get('title')):
            if title:
                titles[plain(title)] = paper['key']

    new, settled, renamed, skipped = [], set(), [], 0
    for row in rows:
        name = plain(row['title'])
        key = same.get(name) or titles.get(name)
        if not key and row['arxiv'] in ours:
            key = next(paper['key'] for paper in papers if paper['arxiv'] == row['arxiv'])
        if key:
            settled.add(key)
        elif name in skip:
            skipped += 1
        else:
            new.append(row)

    preprints = [paper for paper in papers if re.search(r'arxiv preprint', paper['venue'], re.I)]
    problems = []

    def ask(source, *question):
        # One source missing must show, not pass for "nothing there".
        try:
            return source(*question)
        except Exception as error:
            about = f' about "{question[0]}"' if isinstance(question[0], str) else ''
            problems.append(f'{source.__name__} could not be asked{about}: {error}')

    on_arxiv.update(ask(arxiv_numbers, new) or {})
    for paper in new + preprints:
        known = on_arxiv.get(paper['arxiv'], {})
        paper['places'] = []
        for title in {plain(t): t for t in (paper['title'], known.get('title')) if t}.values():
            paper['places'] += [place for place in ask(openreview, title) or [] if place not in paper['places']]
        paper['record'] = None if known or paper in preprints else ask(crossref, paper['title'])

    print(f'{len(rows)} entries on Scholar, {len(papers)} papers on the site, {skipped} already declined.\n')
    print(f'== NOT ON THE SITE ({len(new)})\n')
    if new:
        print('Before adding one, look for co-first authors on its PDF (equal={N}).\n')
    for row in new:
        known = on_arxiv.get(row['arxiv'], {})
        shown = row['title']
        record = row['record'] or {}
        row['title'] = known.get('title') or record.get('title') or next((t for *_, t in row['places']), shown)
        row['full_authors'] = (
            known.get('authors') or record.get('authors') or next((place[1] for place in row['places'] if place[1]), [])
        )
        row['year'] = row['year'].strip() or known.get('year') or next(
            iter(re.findall(r'20\d\d', row['venue'] + ' '.join(place[0] for place in row['places']))), '????')
        print(f'* {row["title"]}')
        if plain(shown) != plain(row['title']):
            print(f'    Scholar calls it: {shown}')
        print(f'    Scholar: {row["authors"]} | {row["venue"] or "no venue"} | {row["year"]}')
        if known.get('comment') or known.get('journal'):
            print(f'    arXiv says: {known["comment"]} {known["journal"]}'.rstrip())
        for venue, _, link, _ in row['places']:
            print(f'    OpenReview: {venue} | {link}')
        if record:
            print(f'    Crossref: {record["venue"]}, {record["year"]} | https://doi.org/{record["doi"]}')
        if not any(worded(venue) for venue, *_ in row['places']) and not row['arxiv'] and not record:
            print('    !! The site has no wording for this venue yet')
        if row['full_authors'] and ME not in row['full_authors']:
            print(f'    !! {ME} is not among its authors')
        elif not row['full_authors']:
            print('    !! Full author list not found')
        near = max(papers, key=lambda paper: alike(paper['title'], shown))
        if alike(near['title'], shown) >= ALIKE:
            print(f'    ?? Perhaps already on the site as {near["key"]}: {near["title"]}')
        print('\n' + re.sub(r'(?m)^', '    ', draft(row, keys)) + '\n')

    print('== PREPRINTS ON THE SITE THAT MAY HAVE BEEN ACCEPTED\n')
    for paper in preprints:
        known = on_arxiv.get(paper['arxiv'], {})
        places = [f'{venue} ({link})' for venue, _, link, _ in paper['places'] if accepted(venue)]
        told = [text for text in (known.get('comment'), known.get('journal')) if text]
        if places or told:
            print(f'* {paper["key"]}: {paper["title"]}\n    ' + '\n    '.join(places + told))

    print('\n== TITLES THAT DIFFER FROM ARXIV\n')
    for paper in papers:
        current = on_arxiv.get(paper['arxiv'], {}).get('title')
        if current and plain(current) != plain(paper['title']):
            print(f'* {paper["key"]}\n    site:  {paper["title"]}\n    arXiv: {current}')

    print('\n== IN THE LIST ITSELF\n')
    for key in sorted({key for key in keys if keys.count(key) > 1}):
        print(f'* The key {key} is used {keys.count(key)} times')
    for paper in papers:
        if paper['key'] not in settled:
            print(f'* Not found on Scholar: {paper["key"]}: {paper["title"]}')
    for key in sorted(set(same.values()) - set(keys)):
        print(f'* decisions.json points at {key}, which is not in the list')
    for problem in problems:
        print(f'* INCOMPLETE: {problem}')


if __name__ == '__main__':
    main()
