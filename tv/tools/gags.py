#!/usr/bin/env python3
"""Finalize the gag catalog using the existing layered exporter, then budget WebP/GIFs."""
import json
import subprocess
from pathlib import Path
from layered import ROOT, finalize

def run(args):
    subprocess.run([str(x) for x in args], check=True, stderr=subprocess.PIPE)

def build():
    catalog = json.loads((ROOT / 'gag-catalog.json').read_text())
    for gag in catalog:
        key = gag['frames'][0]['source']
        for frame in gag['frames']:
            stem = f"{frame['index']:02}"
            aligned = ROOT / '.cache/gags' / gag['id'] / (stem + '.ppm')
            matte = ROOT / 'tools/gag-masks' / gag['id'] / (stem + '.png')
            output = ROOT / 'assets/gags' / gag['id'] / (stem + '.webp')
            run(['node', ROOT / 'tools/gag-matte.mjs', frame['source'], key,
                 aligned, matte, gag['id']])
            # Preserve disconnected foam droplets and airborne dice as well as the host.
            lossless = aligned.with_suffix('.webp')
            finalize(str(aligned), str(matte), lossless,
                     keep_components=256 if gag['id'] == 'champagne' else 8,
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
        run(['ffmpeg', '-y', '-v', 'error', '-framerate', gag['fps'], '-i',
             ROOT / 'assets/gags' / gag['id'] / '%02d.webp', '-filter_complex',
             'scale=640:360:flags=lanczos,split[a][b];[a]palettegen=reserve_transparent=1[p];[b][p]paletteuse=dither=bayer',
             '-loop', '0', preview])
        gag['preview'] = str(preview.relative_to(ROOT))
    (ROOT / 'gag-catalog.json').write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + '\n')

if __name__ == '__main__':
    build()
