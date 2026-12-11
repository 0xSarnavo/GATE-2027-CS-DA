import json
import os
import glob
import time
import subprocess
import sys
import re


def get_video_id(video_path, video_data):
    """Extract video ID from data or filename."""
    vid_id = video_data.get('id', '')
    if vid_id:
        return vid_id
    # Use filename without extension as fallback
    basename = os.path.basename(video_path)
    return basename.replace('.json', '')


VIDEOS_DIR = 'videos'
INPUTS_DIR = 'inputs'
SUBS_DIR = 'subs'

ORDER_PREFIXES = ['prob', 'la', 'ds', 'algo', 'db', 'ga']


def get_topic_id(filename):
    basename = os.path.basename(filename)
    if basename.endswith('.json'):
        return basename[:-5]
    return basename


def get_video_order(topic_id):
    prefix = topic_id.split('.')[0] if '.' in topic_id else ''
    for p in ORDER_PREFIXES:
        if prefix == p:
            return ORDER_PREFIXES.index(p)
    return 100


def needs_processing(video_data):
    concepts = video_data.get('concepts', [])
    empty = len(concepts) == 0

    has_unavailable = False
    if concepts:
        for c in concepts:
            n = c.get('note', '')
            if 'timestamp_unavailable' in n:
                has_unavailable = True
                break

    return empty or has_unavailable


def fetch_transcript(video_id):
    """Fetch transcript and save to subs/<ID>.json. Returns True on success, False on failure, or 'transcripts_disabled'/'video_unavailable'."""
    subs_path = os.path.join(SUBS_DIR, f'{video_id}.json')

    if os.path.exists(subs_path):
        return True

    # Use a temp Python script approach to avoid shell quoting issues
    script_content = (
        f'from youtube_transcript_api import YouTubeTranscriptApi as Y\n'
        f'import json, sys\n'
        f't = Y().fetch(sys.argv[1], languages=["en","hi","en-IN"])\n'
        f'data = [[round(s.start),s.text] for s in t.snippets]\n'
        f'print(json.dumps(data))\n'
    )
    script_path = os.path.join('/var/folders/94/scfj5s513d31vm_sf52jn7tm0000gn/T', f'fetch_{video_id}.py')
    with open(script_path, 'w') as f:
        f.write(script_content)

    try:
        result = subprocess.run(
            ['.venv/bin/python', script_path, video_id],
            capture_output=True, text=True, timeout=30
        )
        if result.returncode != 0:
            error_msg = result.stderr.strip() or result.stdout.strip()
            # Check for transcript-specific errors
            is_transcripts_disabled = 'No transcript available' in error_msg or 'TranscriptsDisabled' in error_msg
            is_video_unavailable = 'Video unavailable' in error_msg or 'no longer available' in error_msg

            if is_transcripts_disabled:
                print(f'  TRANSCRIPTS DISABLED for {video_id}')
                return 'transcripts_disabled'
            elif is_video_unavailable:
                print(f'  VIDEO UNAVAILABLE for {video_id}')
                return 'video_unavailable'
            else:
                print(f'  FETCH FAILED for {video_id}: {error_msg}')
                return False

        transcript_data = result.stdout.strip()
        if not transcript_data:
            print(f'  EMPTY OUTPUT for {video_id}')
            return False

        data = json.loads(transcript_data)
        with open(subs_path, 'w') as f:
            json.dump(data, f)
        print(f'  Fetched transcript for {video_id} ({len(data)} segments)')
        return True
    except subprocess.TimeoutExpired:
        print(f'  FETCH TIMEOUT for {video_id}')
        return False
    except json.JSONDecodeError as e:
        print(f'  JSON PARSE ERROR for {video_id}: {e}')
        return False
    except Exception as e:
        print(f'  FETCH ERROR for {video_id}: {e}')
        return False
    finally:
        if os.path.exists(script_path):
            os.remove(script_path)


ATOM_KEYPHRASES = {
    'x1': ['sample space', 'events as sets', 'outcomes events'],
    'x2': ['axiom', 'non-negative', 'total 1', 'additive for disjoint'],
    'x3': ['complement', '1-p', 'p of a'],
    'x4': ['union', 'inclusion-exclusion', 'p(a or b)', 'addition rule'],
    'x5': ['mutually exclusive', 'empty intersection', 'probabilities add'],
    'x6': ['independent', 'p(a and b)=p(a)p(b)'],
    'x7': ['exclusive vs independent', 'dependent'],
    'x8': ['pairwise', 'mutual independence', 'triple must factor'],
    'x9': ['geometric', 'first success', '(1-p)^(k-1)p'],
    'x10': ['monotonicity', 'bounds', 'fréchet', 'union bound'],
    'x11': ['independent complements', 'complement either'],
}


def find_atom_start_time(transcript_atoms, atom_id, atom_name, atom_one_line):
    """Find the start time in transcript where the atom is explained."""
    key_phrases = ATOM_KEYPHRASES.get(atom_id, [])
    if not key_phrases:
        key_phrases = (
            re.findall(r'[a-z]+', atom_name.lower())
            + re.findall(r'[a-z]+', atom_one_line.lower())
        )

    for segment in transcript_atoms:
        segment_text = segment[1].lower()
        for phrase in key_phrases:
            if phrase in segment_text:
                return segment[0]

    # Fallback: any word overlap
    for segment in transcript_atoms:
        seg_words = set(segment[1].lower().split())
        atom_words = (
            set(re.findall(r'[a-z]+', atom_name.lower()))
            | set(re.findall(r'[a-z]+', atom_one_line.lower()))
        )
        if seg_words & atom_words:
            return segment[0]

    return None


def process_video(video_path, input_path, video_id):
    """Process a single video: fetch transcript, fill concepts, write back."""
    print(f'\nProcessing: {os.path.basename(video_path)} (id: {video_id})')

    # Step 1: Fetch transcript if needed
    subs_path = os.path.join(SUBS_DIR, f'{video_id}.json')
    transcript_atoms = None

    if os.path.exists(subs_path):
        with open(subs_path) as f:
            transcript_atoms = json.load(f)
        print(f'  Using existing transcript')
    else:
        print(f'  Fetching transcript...')
        result = fetch_transcript(video_id)
        if result is True:
            if os.path.exists(subs_path):
                with open(subs_path) as f:
                    transcript_atoms = json.load(f)
                print(f'  Loaded {len(transcript_atoms)} transcript segments')
        elif result == 'transcripts_disabled':
            print(f'  TRANSCRIPTS DISABLED for {video_id}')
            # Set concepts with "no transcript" note
            with open(video_path) as f:
                video_data = json.load(f)
            concepts = video_data.get('concepts', [])
            for c in concepts:
                c['note'] = 'no transcript'
            video_data['concepts'] = concepts
            with open(video_path, 'w') as f:
                json.dump(video_data, f, indent=2)
            return True
        elif result == 'video_unavailable':
            print(f'  VIDEO UNAVAILABLE for {video_id}')
            # Move on - treat similarly to transcripts disabled
            with open(video_path) as f:
                video_data = json.load(f)
            concepts = video_data.get('concepts', [])
            for c in concepts:
                c['note'] = 'no transcript'
            video_data['concepts'] = concepts
            with open(video_path, 'w') as f:
                json.dump(video_data, f, indent=2)
            return True
        else:
            print(f'  FETCH FAILED for {video_id}')
            return False

    # Step 2: Read atom definitions from input file
    with open(input_path) as f:
        input_data = json.load(f)

    atoms = input_data.get('atoms', [])
    print(f'  Atoms to process: {len(atoms)}')

    # Step 3: Build concepts entries
    new_concepts = []
    for atom in atoms:
        atom_id = atom['id']
        atom_name = atom['name']
        atom_one_line = atom['one_line']

        start_time = find_atom_start_time(transcript_atoms, atom_id, atom_name, atom_one_line)

        if start_time is not None:
            new_concepts.append({
                'atom_id': atom_id,
                'start_s': start_time,
                'note': ''
            })
            print(f'  {atom_id}: start_s={start_time} (found in transcript)')
        else:
            print(f'  {atom_id}: start_s=NOT_FOUND (atom_name={atom_name})')
            new_concepts.append({
                'atom_id': atom_id,
                'start_s': 0,
                'note': 'timestamp_unavailable'
            })

    # Step 4: Update video concepts
    with open(video_path) as f:
        video_data = json.load(f)

    video_data['concepts'] = new_concepts

    with open(video_path, 'w') as f:
        json.dump(video_data, f, indent=2)

    print(f'  Written {len(new_concepts)} concepts to {os.path.basename(video_path)}')
    return True


def main():
    video_files = glob.glob(os.path.join(VIDEOS_DIR, '*.json'))

    videos_to_process = []
    for vf in video_files:
        with open(vf) as f:
            video_data = json.load(f)

        video_id = get_video_id(vf, video_data)
        topic_id = get_topic_id(os.path.basename(vf))

        if needs_processing(video_data):
            videos_to_process.append({
                'path': vf,
                'video_id': video_id,
                'topic_id': topic_id,
                'order': get_video_order(topic_id),
            })

    videos_to_process.sort(key=lambda v: (v['order'], v['path']))

    print(f'Total videos needing processing: {len(videos_to_process)}')

    max_videos = 40
    videos_to_run = videos_to_process[:max_videos]

    print(f'Processing first {len(videos_to_run)} videos in this run')
    print(f'Order: prob -> la -> ds -> algo -> db -> ga -> rest')

    for i, video_info in enumerate(videos_to_run):
        video_path = video_info['path']
        video_id = video_info['video_id']
        topic_id = video_info['topic_id']

        input_path = os.path.join(INPUTS_DIR, f'{topic_id}.json')

        if not os.path.exists(input_path):
            print(f'  WARNING: Input file {input_path} not found, skipping')
            continue

        print(f'\n{"="*60}')
        print(f'Video {i+1}/{len(videos_to_run)}: {os.path.basename(video_path)}')
        print(f'Topic: {topic_id}')

        success = process_video(video_path, input_path, video_id)

        if not success:
            print(f'  FAILED: {video_id}. Stopping due to fetch error.')
            print('  Stopping entire run due to fetch error.')
            break

        # Sleep 30 between transcript fetches (not after the last one)
        if i < len(videos_to_run) - 1:
            print(f'  sleeping 30s...')
            time.sleep(30)

    print(f'\n{"="*60}')
    print(f'Run complete. Processed {len(videos_to_run)} videos.')


if __name__ == '__main__':
    main()