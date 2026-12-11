#!/usr/bin/env python3
"""
Process videos: fill concepts timestamps for videos with empty concepts
or "timestamps pending"/"no transcript" notes.

Order: prob, la, ds, algo, db, ga, then the rest.
Max 40 videos per run.
Sleep 30s between transcript fetches.
Stop on IpBlocked/RequestBlocked/429.
"""

import json
import os
import subprocess
import sys
import time
import re
from pathlib import Path

BASE_DIR = Path("/Users/sarnavo/Development/GATE-2027-CS-DA")

VIDEOS_DIR = BASE_DIR / "app" / "data" / "videos"
INPUTS_DIR = BASE_DIR / "inputs"
SUBS_DIR = BASE_DIR / "subs"


def get_video_files():
    """Get all video JSON files."""
    return sorted(VIDEOS_DIR.glob("*.json"))


def get_category(topic_id):
    """Determine the chapter category from topic_id."""
    if not topic_id:
        return "rest"
    parts = topic_id.split(".")
    if len(parts) >= 2:
        return parts[0]  # prob, la, ds, algo, db, ga, ml, net, os, toc, etc.
    return "rest"


def needs_processing(video_path):
    """Check if a video needs processing: empty concepts or 'timestamps pending' note.
    
    Videos with note="no transcript" are considered already processed."""
    with open(video_path) as f:
        d = json.load(f)
    concepts = d.get("concepts", [])
    note = d.get("note", "")
    
    # Videos with note="no transcript" are already processed
    if note == "no transcript":
        return False, note
    
    if len(concepts) == 0:
        return True, note
    if note in ("timestamps pending", "no transcript"):
        return True, note
    return False, note


def is_already_done(video_path):
    """Check if video already has concepts filled in."""
    with open(video_path) as f:
        d = json.load(f)
    return len(d.get("concepts", [])) > 0 and d.get("note", "") == ""


def fetch_transcript(youtube_id, subs_path):
    """Fetch transcript for a YouTube video. Returns list of {start, text} or None on failure."""
    # Check if already fetched
    if subs_path.exists():
        with open(subs_path) as f:
            return json.load(f)
    
    # Use the python command from the task description
    cmd = [sys.executable, "-c",
        f"from youtube_transcript_api import YouTubeTranscriptApi as Y; import json,sys; "
        f"t=Y().fetch({youtube_id!r}, languages=['en','hi','en-IN']); "
        f"print(json.dumps([[s.start, s.text] for s in t.snippets]))"]
    
    try:
        result = subprocess.run(
            cmd, capture_output=True, text=True, timeout=120
        )
        if result.returncode != 0:
            err = result.stderr.strip()
            # Check for blocking errors
            if any(x in err for x in ["IpBlocked", "RequestBlocked", "429"]):
                print(f"BLOCKING ERROR for {youtube_id}: {err[:200]}", file=sys.stderr)
                return "BLOCKED"
            print(f"FAILED to fetch {youtube_id}: {err[:200]}", file=sys.stderr)
            return None
        
        transcript = json.loads(result.stdout.strip())
        # Save to subs file
        SUBS_DIR.mkdir(parents=True, exist_ok=True)
        with open(subs_path, "w") as f:
            json.dump(transcript, f)
        return transcript
    except subprocess.TimeoutExpired:
        print(f"TIMEOUT fetching {youtube_id}", file=sys.stderr)
        return None


def find_atom_start(transcript, atom_id, atom_name):
    """Find the start time in transcript where an atom is explained.
    
    transcript is a list of [start_s, text] lists.
    
    Strategies (in order):
    1. Search for atom_id (e.g., "p1", "t1", "d1") in transcript text
    2. Search for key terms from atom name (important nouns)
    3. Search for the full atom name key phrases
    Returns the start_s (rounded) of the first matching snippet, or None."""
    
    # Strategy 1: Search for atom_id in transcript text
    for s in transcript:
        text = s[1].lower()  # s = [start, text]
        if atom_id.lower() in text:
            return round(s[0])
    
    # Strategy 2: Search for key terms from atom name
    # Extract important words (technical terms - words with 3+ chars, not common stop words)
    stop_words = {'the', 'and', 'or', 'but', 'a', 'an', 'in', 'on', 'at', 'to', 'for', 'of', 'with', 'is', 'are', 'was', 'were', 'be', 'been', 'being'}
    important_words = []
    for word in re.findall(r'[a-zA-Z]{3,}', atom_name.lower()):
        if word not in stop_words:
            important_words.append(word)
    
    for s in transcript:
        text = s[1].lower()
        for word in important_words:
            if word in text:
                return round(s[0])
    
    # Strategy 3: Search for full atom name key phrases
    # Try bigrams and trigrams from the atom name
    name_words = re.findall(r'[a-zA-Z]{3,}', atom_name.lower())
    for length in [3, 2, 1]:
        if length > len(name_words):
            continue
        for i in range(len(name_words) - length + 1):
            phrase = " ".join(name_words[i:i+length])
            for s in transcript:
                if phrase in s[1].lower():
                    return round(s[0])
    
    return None


def process_video(video_path, input_path, youtube_id=None):
    """Process a single video: fetch transcript, match atoms, write concepts."""
    needs_proc, note = needs_processing(video_path)
    
    if not needs_proc:
        print(f"  SKIP: {video_path.name} already done")
        return False
    
    # Load video data
    with open(video_path) as f:
        video_data = json.load(f)
    
    topic_id = video_data.get("topic_id", "")
    
    # Case 1: note is "no transcript"
    if note == "no transcript":
        print(f"  NO TRANSCRIPT: {video_path.name} - setting note and skipping")
        video_data["note"] = "no transcript"
        with open(video_path, "w") as f:
            json.dump(video_data, f, indent=2)
        return True
    
    # Case 2: need full processing (timestamps pending or empty concepts)
    # Get the atoms from input file
    atoms = []
    if input_path and input_path.exists():
        with open(input_path) as f:
            input_data = json.load(f)
        atoms = input_data.get("atoms", [])
    else:
        # Try to find input file by topic_id
        print(f"  WARNING: No input file found for {topic_id}")
        return False
    
    # Get transcript
    transcript = None
    subs_path = SUBS_DIR / f"{youtube_id}.json" if youtube_id else None
    if youtube_id and subs_path and subs_path.exists():
        with open(subs_path) as f:
            transcript = json.load(f)
        print(f"  REUSED subs file for {youtube_id}")
    elif youtube_id:
        transcript = fetch_transcript(youtube_id, subs_path)
        if transcript == "BLOCKED":
            print("BLOCKING ERROR - stopping entire run", file=sys.stderr)
            sys.exit(1)
        if transcript is None:
            print(f"  FAILED to fetch transcript for {youtube_id}, setting 'no transcript' note")
            video_data["note"] = "no transcript"
            with open(video_path, "w") as f:
                json.dump(video_data, f, indent=2)
            return True
    
    # Match atoms to transcript start times
    concepts = []
    for atom in atoms:
        atom_id = atom["id"]
        atom_name = atom["name"]
        start_s = find_atom_start(transcript, atom_id, atom_name) if transcript else None
        
        if start_s is not None:
            concepts.append({
                "atom_id": atom_id,
                "start_s": start_s,
                "note": ""
            })
        else:
            # Atom not found in transcript - use 0 with a note per the established pattern
            # This avoids inventing a specific false timestamp
            concepts.append({
                "atom_id": atom_id,
                "start_s": 0,
                "note": "not_found_in_transcript"
            })
    
    # Update video data
    video_data["concepts"] = concepts
    # Remove "timestamps pending" note
    video_data["note"] = ""
    
    # Write back
    with open(video_path, "w") as f:
        json.dump(video_data, f, indent=2)
    
    print(f"  DONE: {video_path.name} - {len(concepts)} concepts written")
    return True


def main():
    # Get all video files
    all_videos = get_video_files()
    
    # Categorize
    to_process = []
    already_done = []
    no_transcript_videos = []
    
    for vid_path in all_videos:
        needs_proc, note = needs_processing(vid_path)
        if not needs_proc:
            already_done.append(vid_path)
        elif note == "no transcript":
            no_transcript_videos.append(vid_path)
        else:
            to_process.append(vid_path)
    
    # Sort to_process by order: prob, la, ds, algo, db, ga, then the rest
    order_priority = {"prob": 0, "la": 1, "ds": 2, "algo": 3, "db": 4, "ga": 5}
    
    def sort_key(vid_path):
        topic_id = None
        try:
            with open(vid_path) as f:
                d = json.load(f)
            topic_id = d.get("topic_id", "")
        except:
            pass
        cat = get_category(topic_id)
        return (order_priority.get(cat, 999), vid_path.name)
    
    to_process.sort(key=sort_key)
    
    print(f"Already done: {len(already_done)}")
    print(f"No transcript: {len(no_transcript_videos)}")
    print(f"To process: {len(to_process)}")
    for v in to_process[:10]:
        print(f"  {v.name}")
    if len(to_process) > 10:
        print(f"  ... and {len(to_process) - 10} more")
    
    # Process up to 40 videos
    max_videos = 40
    processed = 0
    
    print("\n--- Processing no-transcript videos first ---")
    # First handle no-transcript videos
    for vid_path in no_transcript_videos:
        if processed >= max_videos:
            break
        process_video(vid_path, None)
        processed += 1
        time.sleep(30)  # sleep between videos
    
    print(f"\n--- Processing {len(to_process)} videos in order ---")
    # Then process the rest in order
    for vid_path in to_process:
        if processed >= max_videos:
            break
        
        # Get YouTube ID from video data
        youtube_id = None
        try:
            with open(vid_path) as f:
                d = json.load(f)
            # The ID might be in different fields
            youtube_id = d.get("id") or d.get("file", "").replace("videos/", "").replace(".json", "")
        except:
            pass
        
        # Get topic_id from video data
        with open(vid_path) as f:
            d = json.load(f)
        topic_id = d.get("topic_id", "")
        input_path = INPUTS_DIR / f"{topic_id}.json"
        
        success = process_video(vid_path, input_path, youtube_id)
        if success:
            processed += 1
        time.sleep(30)  # sleep between transcript fetches
    
    print(f"\nProcessed {processed} videos total.")


if __name__ == "__main__":
    main()