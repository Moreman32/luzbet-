#!/usr/bin/env python3
"""Validate the shipped gag frames and fixed photographic regions."""
import hashlib
import argparse
import json
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser()
parser.add_argument('--batch', type=int, help='Validate only the selected batch')
args = parser.parse_args()
catalog = json.loads((ROOT / 'gag-catalog.json').read_text())
if args.batch is not None:
    catalog = [g for g in catalog if g.get('batch', 1) == args.batch]
assert catalog, 'No gags selected'
host = json.loads((ROOT / 'host.json').read_text())
report = []
total = 0
for gag in catalog:
    registered = next(g for g in host['gags'] if g['id'] == gag['id'])
    count = len(gag['frames'])
    if gag.get('batch') == 3:
        assert (count, gag['fps'], registered['seconds']) == (6, 6, 6)
        assert all(gag.get(k) == registered.get(k) for k in ('from', 'until'))
    else:
        assert (count, gag['fps']) in [(4, 4), (6, 6)]
    assert registered['fps'] == gag['fps'] and len(registered['frames']) == count
    assert registered['when'] == gag['when'] and registered['loop'] == gag['loop']
    assert not any(word in gag['id'] for word in ['cat-assistant', 'businka', 'kitten'])
    fixed = None
    for frame in gag['frames']:
        p = ROOT / frame['output']
        assert str(p.relative_to(ROOT)) == registered['frames'][frame['index']-1]
        assert p.stat().st_size <= 250_000
        if gag.get('batch') == 3:
            assert frame['quality'] == 80, 'Batch 3 requires WebP quality 80'
        info = json.loads(subprocess.check_output(['ffprobe', '-v', 'error', '-show_streams', '-of', 'json', p]))['streams'][0]
        assert (info['width'], info['height']) == (1920, 1080)
        rgba = subprocess.check_output(['ffmpeg', '-v', 'error', '-i', p, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgba', 'pipe:1'])
        assert len(rgba) == 1920*1080*4
        assert rgba[3] == 0 and rgba[(1919*4)+3] == 0
        assert rgba[((1070*1920+10)*4)+3] == 255, 'Desk must be opaque'
        assert Path(ROOT / frame['matte']).is_file(), 'Missing matte'
        aligned = Path(frame['alignedSource']).read_bytes().split(b'\n', 3)[3]
        # Check the shipped batch's declared fixed source pixels, including hair
        # or shoulders where they are outside the permitted motion regions.
        digest = hashlib.sha256()
        regions = gag.get('motionRegions')
        if regions:
            for y in range(1080):
                spans = sorted((max(0,x), min(1920,x+w)) for x,ry,w,h in regions if ry <= y <= ry+h)
                start = 0
                for left, right in spans:
                    if left > start:
                        digest.update(aligned[(y*1920+start)*3:(y*1920+left)*3])
                    start = max(start, right)
                digest.update(aligned[(y*1920+start)*3:(y*1920+1920)*3])
        else:
            digest.update(aligned[:1920*170*3])
        top = digest.hexdigest()
        if fixed is None:
            fixed = top
        assert top == fixed, 'Camera/head region drift'
        total += p.stat().st_size
    report.append(dict(id=gag['id'], frames=count, fps=gag['fps'],
                       maxFrameBytes=max(f['bytes'] for f in gag['frames']),
                       fixedRegions=True, dimensions='1920x1080', alpha=True))
assert total <= 25_000_000
result = dict(gags=report, totalFrames=sum(g['frames'] for g in report), totalWebpBytes=total,
              generation='Built-in image_gen; subsequent frames edit the key; no cats')
report_name = f'gag-quality-report-batch-{args.batch}.json' if args.batch else 'gag-quality-report.json'
(ROOT / report_name).write_text(json.dumps(result, ensure_ascii=False, indent=2)+'\n')
print(json.dumps(result, ensure_ascii=False, indent=2))
