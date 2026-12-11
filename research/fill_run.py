"""One run of concept timestamp filling. Max 40 videos, order: prob, la, ds, algo, db, ga, then rest."""
import glob
import json
import os
import sys
import time

sys.path.insert(0, '.')
import concepts_fill as cf
from process_timestamps import find_atom_start_time

INPUTS_DIR = 'inputs'
MAX_VIDEOS = 40


def load_subs(vid):
    p = os.path.join(cf.SUBS_DIR, f'{vid}.json')
    if os.path.exists(p):
        try:
            d = json.load(open(p))
            if isinstance(d, list) and d and all(
                isinstance(x, (list, tuple)) and len(x) >= 2 for x in d
            ):
                return d
        except Exception:
            pass
    return None


def save_entry(v):
    data = v['parent'] if v['parent'] is not None else v['entry']
    with open(v['path'], 'w') as f:
        json.dump(data, f, indent=2)


def process_entry(v):
    entry = v['entry']
    print(f'\n== {v["topic_id"]} (id: {v["video_id"]})', flush=True)
    transcript = load_subs(v['video_id'])
    if transcript is not None:
        print(f'   reused subs/{v["video_id"]}.json ({len(transcript)} segments)', flush=True)
    else:
        if state['prev_fetch']:
            print('   sleep 30s between fetches...', flush=True)
            time.sleep(30)
        st, data = cf.fetch_transcript(v['video_id'])
        state['prev_fetch'] = True
        if st == 'ok':
            transcript = data
            print(f'   fetched transcript ({len(transcript)} segments)', flush=True)
        elif st in ('disabled', 'unavailable'):
            cs = entry.get('concepts') or []
            for c in cs:
                c['note'] = 'no transcript'
            entry['concepts'] = cs
            entry['note'] = 'no transcript'
            save_entry(v)
            print(f'   marked note="no transcript" (fetch {st})', flush=True)
            return 'done'
        else:
            print(f'   FETCH {st}: {data}', flush=True)
            return 'stop'

    input_path = os.path.join(INPUTS_DIR, f'{v["topic_id"]}.json')
    if not os.path.exists(input_path):
        print(f'   WARNING: {input_path} not found, skipping', flush=True)
        return 'done'
    atoms = json.load(open(input_path)).get('atoms', [])
    new_concepts = []
    n_found = n_missing = 0
    for atom in atoms:
        aid = atom.get('id')
        start = find_atom_start_time(transcript, aid, atom.get('name', ''), atom.get('one_line', ''))
        if start is not None:
            new_concepts.append({'atom_id': aid, 'start_s': start, 'note': ''})
            n_found += 1
        else:
            new_concepts.append({'atom_id': aid, 'start_s': 0, 'note': 'timestamp_unavailable'})
            n_missing += 1
    entry['concepts'] = new_concepts
    if entry.get('note') == 'timestamps pending':
        entry['note'] = ''
    save_entry(v)
    print(f'   wrote {len(new_concepts)} concepts (found={n_found}, unavailable={n_missing})', flush=True)
    return 'done'


state = {'prev_fetch': False}


def scan_user_spec():
    todo = []
    for path in sorted(glob.glob(os.path.join(cf.VIDEOS_DIR, '*.json'))):
        tid = os.path.basename(path)[:-5]
        data = json.load(open(path))
        if isinstance(data.get('videos'), list):
            entries = [(path, data, v) for v in data['videos']]
        else:
            entries = [(path, None, data)]
        for i, (p, parent, entry) in enumerate(entries):
            cs = entry.get('concepts') or []
            if not cs:
                needs = True
            elif entry.get('note', '') in ('timestamps pending', 'no transcript'):
                needs = True
            else:
                needs = any(
                    ((c.get('note') or '') in ('timestamps pending', 'no transcript'))
                    or ('timestamp' in (c.get('note') or ''))
                    for c in cs
                )
            if not needs:
                continue
            todo.append({
                'order': cf.order_of(tid),
                'path': p,
                'index': i,
                'video_id': entry.get('id') or os.path.basename(p)[:-5],
                'topic_id': tid,
                'parent': parent,
                'entry': entry,
            })
    todo.sort(key=lambda v: (v['order'], v['path'], v['index']))
    return todo


def main():
    todo = scan_user_spec()
    print(f'Total needing (entries): {len(todo)}', flush=True)
    run = todo[:MAX_VIDEOS]
    print(f'This run: {len(run)} entries (order: prob, la, ds, algo, db, ga, then rest)', flush=True)
    stopped = False
    done = 0
    for i, v in enumerate(run, 1):
        res = process_entry(v)
        if res == 'stop':
            print(f'\nSTOPPING at entry {i}/{len(run)}: {v["topic_id"]}', flush=True)
            stopped = True
            break
        done += 1
        print(f'   [{i}/{len(run)}] {v["topic_id"]} done', flush=True)
    print(f'\nRun complete: processed {done}, stopped={stopped}, remaining_next_run={max(0, len(todo) - done)}', flush=True)


if __name__ == '__main__':
    main()
