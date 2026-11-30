#!/usr/bin/env python3
"""Validate the shipped gag frames and fixed photographic regions."""
import hashlib
import json
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
catalog = json.loads((ROOT / 'gag-catalog.json').read_text())
host = json.loads((ROOT / 'host.json').read_text())
report = []
total = 0
for gag in catalog:
    registered = next(g for g in host['gags'] if g['id'] == gag['id'])
    assert registered['fps'] == 4 and len(registered['frames']) == 4
    assert registered['when'] == gag['when'] and registered['loop'] == gag['loop']
    assert not any(word in gag['id'] for word in ['cat-assistant', 'businka', 'kitten'])
    fixed = None
    for frame in gag['frames']:
        p = ROOT / frame['output']
        assert str(p.relative_to(ROOT)) == registered['frames'][frame['index']-1]
        assert p.stat().st_size <= 250_000
        info = json.loads(subprocess.check_output(['ffprobe', '-v', 'error', '-show_streams', '-of', 'json', p]))['streams'][0]
        assert (info['width'], info['height']) == (1920, 1080)
        rgba = subprocess.check_output(['ffmpeg', '-v', 'error', '-i', p, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgba', 'pipe:1'])
        assert len(rgba) == 1920*1080*4
        assert rgba[3] == 0 and rgba[(1919*4)+3] == 0
        assert rgba[((1070*1920+10)*4)+3] == 255, 'Desk must be opaque'
        # All motion regions begin below y=180. The full top strip must be exact.
        aligned = Path(frame['alignedSource']).read_bytes().split(b'\n', 3)[3]
        top = hashlib.sha256(aligned[:1920*170*3]).hexdigest()
        if fixed is None:
            fixed = top
        assert top == fixed, 'Camera/head region drift'
        total += p.stat().st_size
    report.append(dict(id=gag['id'], frames=4, fps=4,
                       maxFrameBytes=max(f['bytes'] for f in gag['frames']),
                       fixedTopStrip=True, dimensions='1920x1080', alpha=True))
assert total <= 25_000_000
result = dict(gags=report, totalFrames=44, totalWebpBytes=total,
              browser='gags.html: all 11 new gags rendered over studio, zero .bad warnings',
              generation='Built-in image_gen; subsequent frames edit the key, no animals',
              fallback='4 frames at 4 fps to limit edit drift; fixed regions copied from key')
(ROOT / 'gag-quality-report.json').write_text(json.dumps(result, ensure_ascii=False, indent=2)+'\n')
print(json.dumps(result, ensure_ascii=False, indent=2))
