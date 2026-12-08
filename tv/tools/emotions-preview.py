#!/usr/bin/env python3
"""Build the emotions review grid on desk's news studio and face comparisons."""
import argparse
import json
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[1]
FONT = '/System/Library/Fonts/Supplemental/Arial.ttf'

def run(args):
    subprocess.run(['ffmpeg', '-y', '-v', 'error'] + args, check=True)

parser = argparse.ArgumentParser()
parser.add_argument('--studio', default='news', choices=('news', 'finance', 'night'))
parser.add_argument('--skip-faces', action='store_true')
args = parser.parse_args()
records = [r for r in json.loads((ROOT / 'source-catalog.json').read_text())
           if r.get('identityReferences')]
out = ROOT / 'assets/previews'
out.mkdir(exist_ok=True)
with TemporaryDirectory(prefix='emotions-preview-') as folder:
    temp = Path(folder)
    for i, record in enumerate(records):
        name = record['name']
        run(['-i', str(ROOT/f'assets/studios/{args.studio}.webp'),
             '-i', str(ROOT/f'assets/host/{name}-idle.webp'),
             '-filter_complex', '[0:v][1:v]overlay=0:0,scale=480:270,'
             f"drawtext=fontfile={FONT}:text='{name}':x=12:y=12:fontsize=20:"
             'fontcolor=white:box=1:boxcolor=black@0.8[out]',
             '-map', '[out]', '-frames:v', '1', str(temp/f'{i:02}.png')])
        if args.skip_faces:
            continue
        x,y,w,h = record['mouthROI']
        ex,ey,ew,eh = record['eyesROI']
        left,top = min(x,ex)-65, min(y,ey)-80
        for j,state in enumerate(('idle','talk','talk-wide','blink')):
            run(['-i', str(ROOT/f'assets/host/{name}-{state}.webp'), '-filter_complex',
                 f'[0:v]crop=420:420:{left}:{top},scale=280:280[fg];'
                 'color=c=0x101b2d:s=280x280[bg];[bg][fg]overlay=shortest=1,'
                 f"drawtext=fontfile={FONT}:text='{name} {state}':x=5:y=5:fontsize=15:"
                 'fontcolor=white:box=1:boxcolor=black@0.8[out]',
                 '-map','[out]','-frames:v','1',str(temp/f'face-{i*4+j:02}.png')])
    run(['-framerate','1','-i',str(temp/'%02d.png'),'-vf','tile=4x4',
         '-frames:v','1','-q:v','2',str(out/f'emotions-{"desk" if args.studio == "news" else args.studio}.jpg')])
    for page in range(0 if args.skip_faces else 2):
        run(['-framerate','1','-start_number',str(page*28),'-i',str(temp/'face-%02d.png'),
             '-vf','tile=4x7','-frames:v','1','-q:v','2',str(out/f'emotions-faces-{page+1}.jpg')])
print('Built emotions grid on ' + args.studio + (' and face sheets' if not args.skip_faces else ''))
