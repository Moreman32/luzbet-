#!/usr/bin/env python3
"""Build truthful manifests; --complete requires every resource in asset-spec.json."""
import argparse
import hashlib
import json
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
STATES = {'idle': 'idle', 'talk': 'talk', 'talkWide': 'talk-wide', 'blink': 'blink'}

def write_json(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n')

def describe(path, name, category, purpose):
    relative = path.relative_to(ROOT).as_posix()
    metadata = json.loads(subprocess.check_output([
        'ffprobe', '-v', 'error', '-select_streams', 'v:0',
        '-show_entries', 'stream=width,height,pix_fmt', '-of', 'json', str(path)
    ]))['streams'][0]
    assert (metadata['width'], metadata['height']) == (1920, 1080), relative
    alpha = metadata['pix_fmt'] in ('argb', 'rgba', 'bgra', 'yuva420p')
    assert category not in ('host', 'reactions', 'gags') or alpha, 'Missing alpha: ' + relative
    return dict(id=name, category=category, relativePath=relative,
                purpose=purpose, width=1920, height=1080,
                format='webp', alpha=alpha, bytes=path.stat().st_size,
                sha256=hashlib.sha256(path.read_bytes()).hexdigest())

def build(complete=False):
    spec = json.loads((ROOT / 'asset-spec.json').read_text())
    host, assets, missing = {}, [], []
    for category, items in spec.items():
        for item in items:
            states = STATES.items() if category == 'host' else [(None, None)]
            for key, suffix in states:
                name = item['name'] + ('-' + suffix if suffix else '')
                path = ROOT / 'assets' / category / (name + '.webp')
                if not path.exists():
                    missing.append(path.relative_to(ROOT).as_posix())
                    continue
                entry = describe(path, name, category, item['purpose'])
                if key:
                    entry.update(pose=item['name'], state=key)
                    host.setdefault(item['name'], {})[key] = entry['relativePath']
                if category == 'intros':
                    entry['overlayTitle'] = item['purpose']
                    entry['titleSafeArea'] = [0.15, 0.35, 0.70, 0.30]
                assets.append(entry)
    host_path = ROOT / 'host.json'
    previous_host = json.loads(host_path.read_text()) if host_path.exists() else {}
    extras = {key: previous_host[key] for key in ('gags', 'emotions') if key in previous_host}
    write_json(host_path, {**host, **extras})
    expected = sum(len(items) * (4 if category == 'host' else 1)
                   for category, items in spec.items())
    # Keep core assets separate from gag frames for layered previews and packaging.
    gag_frames = []
    for gag in extras.get('gags', []):
        for index, frame in enumerate(gag['frames'], 1):
            gag_frames.append(describe(ROOT / frame, f"{gag['id']}-{index:02}", 'gags', gag['id']))
    result = dict(schemaVersion=1, canvas=dict(width=1920, height=1080, aspectRatio='16:9'),
                  layering=dict(background='studios', foreground='host', blending='source-over',
                                sharedCanvas=True, hostHasAlpha=True),
                  generator='built-in image_gen; deterministic FFmpeg finalization',
                  expectedAssetCount=expected, assetCount=len(assets),
                  complete=not missing, missing=missing, assets=assets, gagFrames=gag_frames)
    write_json(ROOT / 'assets-manifest.json', result)
    if complete:
        assert not missing, 'Missing assets: ' + ', '.join(missing)
        assert len(host) == len(spec['host']) and all(len(v) == 4 for v in host.values())
    print(json.dumps(dict(created=len(assets), expected=expected, missing=len(missing),
                          bytes=sum(a['bytes'] for a in assets))))
    return result

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--complete', action='store_true')
    build(parser.parse_args().complete)
