import json
import glob
import os
import sys

sys.path.insert(0, '.')
from process_timestamps import find_atom_start_time  # the repo's matcher

VIDEOS_DIR = 'videos'
INPUTS_DIR = 'inputs'
SUBS_DIR = 'subs'
ORDER_PREFIXES = ['prob', 'la', 'ds', 'algo', 'db', 'ga']


def order_of(topic_id):
    p = topic_id.split('.')[0] if '.' in topic_id else topic_id
    if p in ORDER_PREFIXES:
        return ORDER_PREFIXES.index(p)
    return len(ORDER_PREFIXES)


def entries_of(path):
    """Yield (path, parent, entry) — parent is the file data for multi files, else None."""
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
            todo.append({
                'order': order_of(tid),
                'path': p,
                'index': i,
                'video_id': vid,
                'topic_id': tid,
                'subs_exists': os.path.exists(f'{SUBS_DIR}/{vid}.json'),
                'n_concepts': len(entry.get('concepts') or []),
                'title': (entry.get('title') or '')[:60],
            })
    todo.sort(key=lambda v: (v['order'], v['path'], v['index']))
    return todo


if __name__ == '__main__':
    todo = scan()
    print('needs:', len(todo))
    for v in todo[:60]:
        print(f"order={v['order']} {v['topic_id']} id={v['video_id']!r} subs={v['subs_exists']} concepts={v['n_concepts']} {v['title']}")
