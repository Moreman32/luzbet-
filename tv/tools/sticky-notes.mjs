// Each frame is the previous RGB frame plus exactly one permanent paper layer.
// No generated edits: the host, hands and existing notes never change.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const catalog = JSON.parse(fs.readFileSync(path.join(root, 'gag-catalog.json')));
const gag = catalog.find(g => g.id === 'sticky-notes');
const key = process.argv[2] || gag?.keySource;
if (!key) throw new Error('Provide the clean keyframe path');
const W = 1920, H = 1080;
const rgb = execFileSync('ffmpeg', ['-v','error','-i',key,'-vf',
  'scale=1920:1080:flags=lanczos,format=rgb24','-frames:v','1',
  '-f','rawvideo','-pix_fmt','rgb24','pipe:1'], {maxBuffer:30e6});
const layer = Buffer.alloc(W * H * 4);
const sourceDir = path.join(root, '.cache/gag-sources/sticky-notes');
const layerDir = path.join(root, 'tools/gag-layers/sticky-notes');
fs.mkdirSync(sourceDir, {recursive:true});
fs.mkdirSync(layerDir, {recursive:true});
if (path.resolve(key) !== path.join(sourceDir, 'key.png'))
  fs.copyFileSync(key, path.join(sourceDir, 'key.png'));
// [center x/y, width/height, rotation]. Forehead, cheeks, forehead, nose last.
const notes = [[877,181,74,63,-7], [838,340,65,66,8],
  [1074,340,66,66,-8], [1029,181,74,63,5], [957,338,73,78,-3]];
function paintNote([cx,cy,w,h,degrees]) {
  const radians = degrees * Math.PI / 180, c = Math.cos(radians), s = Math.sin(radians);
  const extent = Math.ceil(Math.max(w,h));
  for (let y=cy-extent; y<=cy+extent; y++) for (let x=cx-extent; x<=cx+extent; x++) {
    const dx=x-cx, dy=y-cy, u=dx*c+dy*s+w/2, v=-dx*s+dy*c+h/2;
    let a=0, color;
    if (u>=0 && u<w && v>=0 && v<h) {
      // Paper shading, narrow adhesive band and a folded lower-right corner.
      const shade = Math.round(8*v/h);
      color = [255-shade, 225-shade, 76-Math.round(shade/2)]; a=255;
      if (v<7) color=[244,210,61];
      if (u>w-13 && v>h-13 && u+v>w+h-13) color=[231,191,46];
    } else if (u>=3 && u<w+4 && v>=3 && v<h+6) {
      color=[55,39,12]; a=65;
    }
    if (!a) continue;
    const p=(y*W+x)*3, q=(y*W+x)*4;
    if (layer[q+3]) throw new Error('Notes must not overlap previous notes or shadows');
    for (let k=0;k<3;k++) {
      rgb[p+k]=Math.round(rgb[p+k]*(1-a/255)+color[k]*a/255);
      layer[q+k]=color[k];
    }
    layer[q+3]=a;
  }
}
for (let index=1;index<=6;index++) {
  if (index>1) paintNote(notes[index-2]);
  const stem=String(index).padStart(2,'0');
  fs.writeFileSync(path.join(sourceDir, stem+'.ppm'),
    Buffer.concat([Buffer.from(`P6\n${W} ${H}\n255\n`), rgb]));
  execFileSync('ffmpeg', ['-y','-v','error','-f','rawvideo','-pixel_format','rgba',
    '-video_size',`${W}x${H}`,'-i','pipe:0','-frames:v','1',path.join(layerDir,stem+'.png')],
    {input:layer,maxBuffer:30e6});
}
console.log('sticky-notes: 6 cumulative frames, 0 → 5 notes; nose last');
