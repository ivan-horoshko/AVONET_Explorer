#!/usr/bin/env python3
"""
Builds public/data/sounds.json: one xeno-canto recording per AVONET species (links only, the
mp3 files are not downloaded), plus a short report.

    XENO_CANTO_API_KEY=... python3 scripts/fetch-sounds.py            # all species (hours)
    XENO_CANTO_API_KEY=... python3 scripts/fetch-sounds.py --limit 20 # first 20 species
    XENO_CANTO_API_KEY=... python3 scripts/fetch-sounds.py --test "Passer domesticus"
    python3 scripts/fetch-sounds.py --offline                         # rebuild from the cache

The API key is only read from the environment variable XENO_CANTO_API_KEY. It is put in the
request URL and nowhere else: it is never printed, logged or written to a file.

Input
  data/AVONET1_BirdLife.csv       species names (Species1), Latin-1
  data/raw/AVONET_Raw_Data.csv    other names of each species: eBird (Species2) and BirdTree
                                  (Species3); optional, from ELEData/TraitData
Output
  public/data/sounds.json         { Species1: chosen recording } (compact)
  data/sounds-report.txt          how many species have a song, only a call, or nothing
  data/sounds-unmatched.csv       species without a usable recording, and the names tried
Cache (resume)
  data/raw/xeno-canto/<Species1>.json   the recordings found for each name tried (only the
                                        fields used below). A species in the cache is not
                                        requested again, so the script can be stopped and rerun.

API v3 (https://xeno-canto.org/explore/api): GET https://xeno-canto.org/api/3/recordings
with query (search tags, here gen:<genus> sp:<epithet>), key, per_page (50-500) and page.
"""

import argparse
import csv
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
AVONET = ROOT / 'data' / 'AVONET1_BirdLife.csv'
RAW_NAMES = ROOT / 'data' / 'raw' / 'AVONET_Raw_Data.csv'
CACHE = ROOT / 'data' / 'raw' / 'xeno-canto'
OUT = ROOT / 'public' / 'data' / 'sounds.json'
REPORT = ROOT / 'data' / 'sounds-report.txt'
UNMATCHED = ROOT / 'data' / 'sounds-unmatched.csv'

API = 'https://xeno-canto.org/api/3/recordings'
USER_AGENT = 'AVONET-Explorer (university InfoVis project; one-off species sound lookup)'
DELAY = 1.0  # seconds between requests: be polite, one request at a time
PER_PAGE = 500  # the maximum allowed
MAX_PAGES = 10  # more than this (5000+ recordings): ask only for quality A instead
RETRIES = 5  # on network errors, HTTP 429 and 5xx; waits 2, 4, 8, 16, 32 s

# Fields of a recording kept in the cache (the full objects, with annotations, are large).
KEEP = ['id', 'gen', 'sp', 'status', 'type', 'q', 'length', 'file', 'sono', 'lic', 'rec',
        'cnt', 'url', 'date', 'uploaded']

QUALITY_RANK = {'A': 0, 'B': 1, 'C': 2}  # D, E and unrated recordings are not used


class FatalApiError(Exception):
    """An error that retrying will not fix (e.g. invalid key): stop the whole run."""


# Names

def read_species():
    """Species1 of every AVONET species, in file order."""
    with open(AVONET, encoding='latin-1', newline='') as f:
        return [row['Species1'].strip() for row in csv.DictReader(f)]


def read_alternative_names():
    """{Species1: [eBird name, BirdTree name, ...]}, without repeats or Species1 itself."""
    if not RAW_NAMES.exists():
        print(f'Note: {RAW_NAMES.relative_to(ROOT)} not found, only Species1 is used.')
        return {}
    names = {}
    with open(RAW_NAMES, encoding='latin-1', newline='') as f:
        for row in csv.DictReader(f):
            s1 = row['Species1_BirdLife'].strip()
            for other in (row['Species2_eBird'], row['Species3_BirdTree']):
                other = other.strip()
                if other and other != 'NA' and other != s1:
                    names.setdefault(s1, [])
                    if other not in names[s1]:
                        names[s1].append(other)
    return names


# API

def api_get(params, key):
    """One request, with retries. Errors mention the query, never the URL (it holds the key)."""
    url = f'{API}?{urllib.parse.urlencode({**params, "key": key})}'
    request = urllib.request.Request(url, headers={'User-Agent': USER_AGENT})
    for attempt in range(RETRIES + 1):
        try:
            with urllib.request.urlopen(request, timeout=60) as response:
                return json.load(response)
        except urllib.error.HTTPError as e:
            if e.code in (401, 403):
                raise FatalApiError(f'HTTP {e.code}: check XENO_CANTO_API_KEY') from None
            if e.code != 429 and e.code < 500:
                raise FatalApiError(f'HTTP {e.code} for query {params["query"]!r}') from None
            problem = f'HTTP {e.code}'
        except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as e:
            problem = type(e).__name__
        if attempt == RETRIES:
            raise FatalApiError(f'{problem} for query {params["query"]!r}, giving up')
        wait = 2 ** (attempt + 1)
        print(f'  {problem}, retrying in {wait} s')
        time.sleep(wait)


def fetch_name(name, key):
    """All recordings of one scientific name (only the KEEP fields)."""
    parts = name.split()
    if len(parts) < 2:
        return {'query': None, 'total': 0, 'recordings': []}
    query = f'gen:{parts[0]} sp:{parts[1]}'
    first = api_get({'query': query, 'per_page': PER_PAGE}, key)
    time.sleep(DELAY)
    if int(first.get('numPages', 1)) > MAX_PAGES:
        # A very common species: the best recordings are among the quality A ones anyway.
        query += ' q:A'
        first = api_get({'query': query, 'per_page': PER_PAGE}, key)
        time.sleep(DELAY)
    recordings = list(first.get('recordings', []))
    for page in range(2, min(int(first.get('numPages', 1)), MAX_PAGES) + 1):
        data = api_get({'query': query, 'per_page': PER_PAGE, 'page': page}, key)
        recordings += data.get('recordings', [])
        time.sleep(DELAY)
    return {
        'query': query,
        'total': int(first.get('numRecordings', 0)),
        'recordings': [{k: r.get(k) for k in KEEP} for r in recordings],
    }


def cache_path(species1):
    return CACHE / (re.sub(r'[^A-Za-z0-9-]+', '_', species1) + '.json')


def load_cache(species1):
    path = cache_path(species1)
    return json.loads(path.read_text(encoding='utf-8')) if path.exists() else {}


def save_cache(species1, cached):
    # Write to a temporary file first, so an interrupted run never leaves a broken file.
    path = cache_path(species1)
    tmp = path.with_suffix('.tmp')
    tmp.write_text(json.dumps(cached, ensure_ascii=False), encoding='utf-8')
    tmp.replace(path)


# Choosing a recording

def seconds(length):
    """'4:08' -> 248, '1:02:03' -> 3723; None if it cannot be read."""
    try:
        total = 0
        for part in str(length).split(':'):
            total = total * 60 + int(part)
        return total
    except ValueError:
        return None


def kind(recording):
    """'song', 'call' or None, from the free-text type (e.g. 'call, song' counts as song)."""
    t = (recording.get('type') or '').lower()
    return 'song' if 'song' in t else 'call' if 'call' in t else None


def usable(recording):
    """Identified, downloadable, rated A-C, and a song or a call."""
    return (
        (recording.get('status') or 'identified') == 'identified'
        and bool(recording.get('file'))  # restricted recordings have no file
        and recording.get('q') in QUALITY_RANK
        and kind(recording) is not None
    )


def choose(recordings):
    """The best recording: the best quality available (A > B > C) first; among those, a song
    before a call, then a length of 5-30 s, then the most recently uploaded.
    (Quality comes before the type so that one poor song never beats many good calls, which
    happens often for birds that rarely sing, like raptors.)"""
    candidates = [r for r in recordings if usable(r)]
    if not candidates:
        return None

    def rank(r):
        s = seconds(r.get('length'))
        good_length = s is not None and 5 <= s <= 30
        return (QUALITY_RANK[r['q']], 0 if kind(r) == 'song' else 1, 0 if good_length else 1)

    # Sort by date first (newest first), then by the rank: the sort is stable, so among equal
    # ranks the newest stays first.
    candidates.sort(key=lambda r: (r.get('uploaded') or '', r.get('date') or ''), reverse=True)
    candidates.sort(key=rank)
    return candidates[0]


def license_name(url):
    """'https://creativecommons.org/licenses/by-nc-sa/4.0/' -> 'CC BY-NC-SA 4.0'."""
    m = re.search(r'/licenses/([a-z-]+)/([\d.]+)', url or '')
    if m:
        return f'CC {m.group(1).upper()} {m.group(2)}'
    m = re.search(r'/publicdomain/zero/([\d.]+)', url or '')
    return f'CC0 {m.group(1)}' if m else url or ''


def https(url):
    """The API v3 gives full URLs; older data could be protocol-relative ('//...')."""
    return f'https:{url}' if url and url.startswith('//') else url


def entry(recording, matched_name):
    """The fields kept in sounds.json for one species."""
    sono = recording.get('sono') or {}
    return {
        'xc_id': recording['id'],
        'file': https(recording['file']),
        'sono': {k: https(sono[k]) for k in ('small', 'med', 'large') if sono.get(k)},
        'type': kind(recording),
        'quality': recording['q'],
        'length': seconds(recording.get('length')),
        'recordist': recording.get('rec'),
        'license': {'url': https(recording.get('lic')), 'name': license_name(recording.get('lic'))},
        'country': recording.get('cnt'),
        'matched_name': matched_name,
        'page': https(recording.get('url')),
    }


# Main

def test(name, key):
    """Prints the structure of the answer for one name (to check the API), caches nothing."""
    parts = name.split()
    data = api_get({'query': f'gen:{parts[0]} sp:{parts[1]}', 'per_page': 50}, key)
    print('Top-level fields:', sorted(data))
    print('numRecordings:', data.get('numRecordings'), '| numPages:', data.get('numPages'))
    if data.get('recordings'):
        r = data['recordings'][0]
        print('Recording fields:', sorted(r))
        print({k: r.get(k) for k in KEEP})
    best = choose([{k: r.get(k) for k in KEEP} for r in data.get('recordings', [])])
    print('Would choose:', json.dumps(entry(best, name) if best else None, ensure_ascii=False))


def main():
    parser = argparse.ArgumentParser(description=__doc__.split('\n\n')[0])
    parser.add_argument('--limit', type=int, help='only the first N species (for testing)')
    parser.add_argument('--offline', action='store_true',
                        help='no requests: build the output from the cache only')
    parser.add_argument('--test', metavar='NAME', help='show the API answer for one name')
    args = parser.parse_args()

    key = os.environ.get('XENO_CANTO_API_KEY', '').strip()
    if not key and not args.offline:
        sys.exit('Set the environment variable XENO_CANTO_API_KEY (or use --offline).')
    if args.test:
        return test(args.test, key)

    CACHE.mkdir(parents=True, exist_ok=True)
    species = read_species()[: args.limit]
    alternatives = read_alternative_names()

    sounds, unmatched = {}, []
    counts = {'song': 0, 'call': 0, 'none': 0, 'not fetched': 0}
    try:
        for i, s1 in enumerate(species, 1):
            cached = load_cache(s1)
            names = [s1] + alternatives.get(s1, [])
            chosen, tried = None, []
            for name in names:
                if name not in cached:
                    if args.offline:
                        continue
                    print(f'[{i}/{len(species)}] {name}')
                    cached[name] = fetch_name(name, key)
                    save_cache(s1, cached)
                tried.append(name)
                best = choose(cached[name]['recordings'])
                if best:
                    chosen = entry(best, name)
                    break
            if chosen:
                sounds[s1] = chosen
                counts[chosen['type']] += 1
            elif tried:
                counts['none'] += 1
                unmatched.append((s1, '; '.join(tried)))
            else:
                counts['not fetched'] += 1
    except KeyboardInterrupt:
        print('\nStopped. Run again to continue: the species fetched so far are cached.')
    except FatalApiError as e:
        print(f'\nStopped: {e}')

    # Outputs, from whatever is done so far.
    OUT.write_text(json.dumps(sounds, ensure_ascii=False, separators=(',', ':'), sort_keys=True),
                   encoding='utf-8')
    with open(UNMATCHED, 'w', encoding='utf-8', newline='') as f:
        writer = csv.writer(f)
        writer.writerow(['Species1', 'names_tried'])
        writer.writerows(unmatched)
    report = (
        f'xeno-canto sounds for {len(species)} AVONET species\n'
        f'  chosen recording is a song: {counts["song"]}\n'
        f'  chosen recording is a call: {counts["call"]}  (no song, or no song as good)\n'
        f'  no usable recording:        {counts["none"]}  (see {UNMATCHED.relative_to(ROOT)})\n'
        + (f'  not fetched yet:            {counts["not fetched"]}\n' if counts['not fetched'] else '')
    )
    REPORT.write_text(report, encoding='utf-8')
    print(report, end='')
    print(f'Wrote {OUT.relative_to(ROOT)} ({OUT.stat().st_size / 1e6:.2f} MB)')


if __name__ == '__main__':
    main()
