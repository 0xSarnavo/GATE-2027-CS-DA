import json
import glob
import os
import subprocess
import sys
import time

sys.path.insert(0, '.')
from process_timestamps import find_atom_start_time

VIDEOS_DIR = 'videos'
INPUTS_DIR = 'inputs'
SUBS_DIR = 'subs'
ORDER_PREFIXES = ['prob', 'la', 'ds', 'algo', 'db', 'ga']
MAX_VIDEOS = 40
SLEEP_BETWEEN_FETCHES = 30
FETCH_TIMEOUT = 90

FETCH_CODE = (
    "from youtube_transcript_api import YouTubeTranscriptApi as Y; "
    "import json,sys; "
    "t=Y().fetch(sys.argv[1], languages=['en','hi','en-IN']); "
    "print(json.dumps([[round(s.start),s.text] for s in t.snippets]))"
)

state = {'prev_fetch': False}


def order_of(topic_id):
    p = topic_id.split('.')[0] if '.' in topic_id else topic_id
    if p in ORDER_PREFIXES:
        return ORDER_PREFIXES.index(p)
    return len(ORDER_PREFIXES)


def entries_of(path):
    data = json.load(open(path))
    if isinstance(data.get('videos'), list):
        return [(path, data, v) for v in data['videos']]
    return [(path, None, data)]


def needs_entry(entry):
    cs = entry.get('concepts') or []
    if not cs:
        return True
    for c in cs:
        n = c.get('note') or ''
        if n == 'no transcript' or n == 'timestamps pending' or 'timestamp' in n:
            return True
    return False


def scan():
    todo = []
    for path in sorted(glob.glob(os.path.join(VIDEOS_DIR, '*.json'))):
        tid = os.path.basename(path)[:-5]
        for i, (p, parent, entry) in enumerate(entries_of(path)):
            if not needs_entry(entry):
                continue
            vid = entry.get('id') or os.path.basename(p)[:-5]
            todo.append({'order': order_of(tid), 'path': p, 'index': i, 'video_id': vid,
                         'topic_id': tid, 'parent': parent, 'entry': entry})
    todo.sort(key=lambda v: (v['order'], v['path'], v['index']))
    return todo


def fetch_transcript(video_id):
    cmd = ['.venv/bin/python', '-c', FETCH_CODE, video_id]
    try:
        r = subprocess.run(cmd, capture_output=True, text=True, timeout=FETCH_TIMEOUT)
    except subprocess.TimeoutExpired:
        return 'error', f'fetch timeout for {video_id}'
    err = (r.stderr or '') + (r.stdout or '')
    if r.returncode != 0:
        e = err.lower()
        if 'transcriptsdisabled' in e or 'no transcript available' in e or 'transcripts disabled' in e:
            return 'disabled', None
        if 'videounavailable' in e or 'video unavailable' in e or 'no longer available' in e:
            return 'unavailable', None
        if 'ipblocked' in e or 'requestblocked' in e or '429' in e or 'too many requests' in e:
            return 'blocked', None
        return 'error', (r.stderr or r.stdout or 'unknown fetch error').strip()[:300]
    try:
        data = json.loads((r.stdout or '').strip())
    except json.JSONDecodeError as ex:
        return 'error', f'bad JSON from fetch: {ex}'
    if not isinstance(data, list) or not data:
        return 'error', f'empty transcript for {video_id}'
    with open(os.path.join(SUBS_DIR, f'{video_id}.json'), 'w') as f:
        json.dump(data, f)
    print(f'   saved subs/{video_id}.json ({len(data)} segments)')
    return 'ok', data


def load_subs(video_id):
    p = os.path.join(SUBS_DIR, f'{video_id}.json')
    if os.path.exists(p):
        try:
            with open(p) as f:
                d = json.load(f)
            if isinstance(d, list) and d:
                return d
        except Exception:
            pass
    return None


def write_json(path, data):
    with open(path, 'w') as f:
        json.dump(data, f, indent=2)


def save_entry(v):
    write_json(v['path'], v['parent'] if v['parent'] is not None else v['entry'])


def mark_no_transcript(v):
    cs = v['entry'].get('concepts') or []
    for c in cs:
        c['note'] = 'no transcript'
    v['entry']['concepts'] = cs
    save_entry(v)
    print(f'   marked {len(cs)} concepts note="no transcript"')


def process_entry(v):
    entry = v['entry']
    print(f'\n== {v["topic_id"]} (id: {v["video_id"]})')
    transcript = load_subs(v['video_id'])
    if transcript is not None:
        print(f'   reused subs/{v["video_id"]}.json ({len(transcript)} segments)')
    else:
        if state['prev_fetch']:
            print(f'   sleep {SLEEP_BETWEEN_FETCHES}s between fetches...')
            time.sleep(SLEEP_BETWEEN_FETCHES)
        st, data = fetch_transcript(v['video_id'])
        state['prev_fetch'] = True
        if st == 'ok':
            transcript = data
            print(f'   fetched transcript ({len(transcript)} segments)')
        elif st in ('disabled', 'unavailable'):
            mark_no_transcript(v)
            return 'done'
        else:
            print(f'   FETCH {st}: {data}')
            return 'stop'

    input_path = os.path.join(INPUTS_DIR, f'{v["topic_id"]}.json')
    if not os.path.exists(input_path):
        print(f'   WARNING: {input_path} not found, skipping')
        return 'done'
    atoms = json.load(open(input_path)).get('atoms', [])
    new_concepts = []
    for atom in atoms:
        aid = atom.get('id')
        start = find_atom_start_time(transcript, aid, atom.get('name', ''), atom.get('one_line', ''))
        if start is None:
            new_concepts.append({'atom_id': aid, 'start_s': 0, 'note': 'timestamp_unavailable'})
            print(f'   {aid}: NOT FOUND -> start_s=0 note=timestamp_unavailable')
        else:
            new_concepts.append({'atom_id': aid, 'start_s': start, 'note': ''})
            print(f'   {aid}: start_s={start}')
    entry['concepts'] = new_concepts
    save_entry(v)
    print(f'   wrote {len(new_concepts)} concepts')
    return 'done'


def main():
    todo = scan()
    print(f'Total needing (entries): {len(todo)}')
    print('Run order:')
    for v in todo[:MAX_VIDEOS]:
        print(f"   order={v['order']} {v['topic_id']} id={v['video_id']}")
    run = todo[:MAX_VIDEOS]
    print(f'This run: {len(run)} entries (order: prob, la, ds, algo, db, ga, then rest)')
    stopped = False
    for i, v in enumerate(run, 1):
        res = process_entry(v)
        if res == 'stop':
            print(f'\nSTOPPING at entry {i}/{len(run)}: {v["topic_id"]}')
            stopped = True
            break
        print(f'   [{i}/{len(run)}] {v["topic_id"]} done')
    print(f'\nRun complete: processed {len(run)}, stopped={stopped}, remaining_next_run={max(0, len(todo) - len(run))}')


if __name__ == '__main__':
    main()
