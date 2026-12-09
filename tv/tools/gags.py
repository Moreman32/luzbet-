#!/usr/bin/env python3
"""Finalize the gag catalog using the existing layered exporter, then budget WebP/GIFs."""
import json
import argparse
import subprocess
from pathlib import Path
from layered import ROOT, finalize

def run(args):
    result = subprocess.run([str(x) for x in args], stderr=subprocess.PIPE)
    if result.returncode:
        raise RuntimeError(result.stderr.decode(errors='replace'))

def build(batch=None, ids=None, frame_indices=None):
    catalog = json.loads((ROOT / 'gag-catalog.json').read_text())
    for gag in catalog:
        if batch is not None and gag.get('batch', 1) != batch:
            continue
        if ids and gag['id'] not in ids:
            continue
        key = gag['frames'][0]['source']
        for frame in gag['frames']:
            if frame_indices and frame['index'] not in frame_indices:
                continue
            stem = f"{frame['index']:02}"
            aligned = ROOT / '.cache/gags' / gag['id'] / (stem + '.ppm')
            matte = ROOT / 'tools/gag-masks' / gag['id'] / (stem + '.png')
            output = ROOT / 'assets/gags' / gag['id'] / (stem + '.webp')
            args = ['node', ROOT / 'tools/gag-matte.mjs', frame['source'], key,
                    aligned, matte, gag['id']]
            if gag.get('motionRegions'):
                args.append(json.dumps(gag['motionRegions']))
                if gag.get('backgroundRegions') or frame.get('glassEllipses'):
                    args.append(json.dumps(gag.get('backgroundRegions', [])))
                if frame.get('glassEllipses'):
                    args.append(json.dumps(frame['glassEllipses']))
            run(args)
            # Preserve disconnected foam droplets and airborne dice as well as the host.
            lossless = aligned.with_suffix('.webp')
            finalize(str(aligned), str(matte), lossless,
                     keep_components=gag.get('keepComponents', 256 if gag['id'] == 'champagne' else 8),
                     matte_is_gray=True)
            output.parent.mkdir(parents=True, exist_ok=True)
            for quality in [80, 76, 72, 68]:
                run(['ffmpeg', '-y', '-v', 'error', '-i', lossless,
                     '-c:v', 'libwebp', '-quality', quality, '-compression_level', '6', output])
                if output.stat().st_size <= 250_000:
                    break
            assert output.stat().st_size <= 250_000, output
            frame.update(matte=str(matte.relative_to(ROOT)), matteIsGray=True,
                         alignedSource=str(aligned), output=str(output.relative_to(ROOT)),
                         quality=quality, bytes=output.stat().st_size)
            print(gag['id'], stem, output.stat().st_size, flush=True)
        preview = ROOT / 'assets/previews/gags' / (gag['id'] + '.gif')
        preview.parent.mkdir(parents=True, exist_ok=True)
        if gag.get('batch', 1) >= 2:
            hold = '' if gag['loop'] else ',tpad=stop_mode=clone:stop_duration=2'
            run(['ffmpeg', '-y', '-v', 'error', '-loop', '1', '-framerate', gag['fps'],
                 '-i', ROOT / 'assets/studios/news.webp',
                 '-framerate', gag['fps'], '-i', ROOT / 'assets/gags' / gag['id'] / '%02d.webp',
                 '-filter_complex', '[0:v]scale=640:360[bg];[1:v]scale=640:360:flags=lanczos[fg];'
                 '[bg][fg]overlay=shortest=1' + hold + ',split[a][b];'
                 '[a]palettegen[p];[b][p]paletteuse=dither=bayer', '-loop', '0', preview])
        else:
            run(['ffmpeg', '-y', '-v', 'error', '-framerate', gag['fps'], '-i',
                 ROOT / 'assets/gags' / gag['id'] / '%02d.webp', '-filter_complex',
                 'scale=640:360:flags=lanczos,split[a][b];[a]palettegen=reserve_transparent=1[p];[b][p]paletteuse=dither=bayer',
                 '-loop', '0', preview])
        gag['preview'] = str(preview.relative_to(ROOT))
    (ROOT / 'gag-catalog.json').write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + '\n')

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--batch', type=int, help='Build only this batch; leave other assets untouched')
    parser.add_argument('--id', action='append', dest='ids', help='Build only this gag (repeatable)')
    parser.add_argument('--frame', type=int, action='append', help='Rebuild selected frames (repeatable)')
    args = parser.parse_args()
    build(args.batch, args.ids, args.frame)
