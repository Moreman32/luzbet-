// Prepare aligned photographic sources and neutral-gray mattes for layered.finalize.
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
const [source, key, output, matte, id, motionRegions, backgroundRegions, glassEllipses] = process.argv.slice(2);
const W=1920,H=1080,N=W*H;
const decode=p=>execFileSync('ffmpeg',['-v','error','-i',p,'-vf','scale=1920:1080:flags=lanczos,format=rgb24','-frames:v','1','-f','rawvideo','-pix_fmt','rgb24','pipe:1'],{maxBuffer:30e6});
const base=decode(key), edit=decode(source), rgb=Buffer.from(base);
const regions=motionRegions ? JSON.parse(motionRegions) : {
 'money-fan':[[240,540,1450,510]],
 'spinner':[[440,340,300,190]],
 'cards-shuffle':[[510,790,890,260]],
 'dice-throw':[[180,650,1600,400]],
 'chips-stack':[[210,440,1520,610]],
 'coffee-sip':[[200,360,1500,690]],
 'watch-check':[[550,640,850,390]],
 'champagne':[[230,180,1350,870]],
 'calculator-tears':[[260,290,1460,760]],
 'tie-adjust':[[280,540,1410,510]],
 'yawn':[[210,250,1500,800]],
}[id];
const locked={
 'chips-stack':[830,0,430,550],
 'champagne':[850,0,460,530],
 'calculator-tears':[920,0,380,530],
};
// A generous motion region with a 12px feather; everything outside is byte-identical.
for(let y=0;y<H;y++)for(let x=0;x<W;x++){
 let a=0;
 for(const [rx,ry,rw,rh] of regions) a=Math.max(a,Math.min(1,Math.max(0,Math.min(x-rx,rx+rw-x,y-ry,ry+rh-y)/12)));
 const lock=locked[id];
 if(lock){const [lx,ly,lw,lh]=lock;const d=Math.min(x-lx,lx+lw-x,y-ly,ly+lh-y);if(d>0)a*=1-Math.min(1,d/12);}
 const p=(y*W+x)*3;
 for(let c=0;c<3;c++)rgb[p+c]=Math.round(base[p+c]*(1-a)+edit[p+c]*a);
}
// Flood only externally connected neutral gray. Interior skin, shirt and props stay opaque.
const candidate=new Uint8Array(N), bg=new Uint8Array(N),queue=new Int32Array(N);
// The low desk is part of the foreground, even when its surface is neutral gray.
let deskY=H-1;
for(let y=950;y<H-3;y++){
 const p=(y*W+12)*3,q=((y-3)*W+12)*3;
 if((base[q]+base[q+1]+base[q+2]-base[p]-base[p+1]-base[p+2])/3>18){deskY=y;break;}
}
for(let p=0;p<N;p++){
 const r=rgb[p*3],g=rgb[p*3+1],b=rgb[p*3+2],hi=Math.max(r,g,b),lo=Math.min(r,g,b);
 candidate[p]=(p<deskY*W && hi-lo<17 && lo>57 && hi<190)?1:0;
}
let head=0,tail=0;
function add(p){if(p>=0&&p<N&&!bg[p]&&candidate[p]){bg[p]=1;queue[tail++]=p;}}
for(let x=0;x<W;x++)add(x);
for(let y=0;y<H;y++){add(y*W);add(y*W+W-1);}
while(head<tail){const p=queue[head++],x=p%W;if(x)add(p-1);if(x<W-1)add(p+1);add(p-W);add(p+W);}
// Open the three enclosed spinner holes, without keying the gray watch face.
if(id==='spinner')for(let y=350;y<480;y++)for(let x=460;x<710;x++)if(candidate[y*W+x])bg[y*W+x]=1;
// Some arm poses enclose a real background hole between sleeve and torso.
// Restrict extra keying to catalogued holes so gray props and cuff shadows survive.
if(backgroundRegions)for(const [rx,ry,rw,rh] of JSON.parse(backgroundRegions)){
 for(let y=ry;y<Math.min(H,ry+rh);y++)for(let x=rx;x<Math.min(W,rx+rw);x++){
  if(candidate[y*W+x])bg[y*W+x]=1;
 }
}
const alpha=Buffer.alloc(N,255);
// Contract the cutout edge one pixel to remove gray spill; feather inside the silhouette.
for(let y=0;y<H;y++)for(let x=0;x<W;x++){
 const p=y*W+x;if(bg[p]){alpha[p]=0;continue;}
 let count=0;
 for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)if(x+dx>=0&&x+dx<W&&y+dy>=0&&y+dy<H)count+=bg[(y+dy)*W+x+dx];
 alpha[p]=count?Math.round(255*Math.max(0,1-count/4)):255;
}
// Clear glass can connect neutral-gray interior pixels to the backdrop flood.
// Restore a translucent pane and its rim only inside explicitly traced ellipses.
if(glassEllipses)for(const [cx,cy,rx,ry] of JSON.parse(glassEllipses)){
 for(let y=Math.max(0,Math.floor(cy-ry));y<Math.min(H,cy+ry);y++)
 for(let x=Math.max(0,Math.floor(cx-rx));x<Math.min(W,cx+rx);x++){
  const radius=Math.hypot((x-cx)/rx,(y-cy)/ry);
  if(radius>=1)continue;
  const rim=radius>0.96?180:48;
  const floor=Math.round(rim*Math.min(1,(1-radius)*Math.min(rx,ry)/2));
  const p=y*W+x;alpha[p]=Math.max(alpha[p],floor);
 }
}
fs.mkdirSync(path.dirname(output),{recursive:true});fs.mkdirSync(path.dirname(matte),{recursive:true});
fs.writeFileSync(output,Buffer.concat([Buffer.from(`P6\n${W} ${H}\n255\n`),rgb]));
const pgm=Buffer.concat([Buffer.from(`P5\n${W} ${H}\n255\n`),alpha]);
execFileSync('ffmpeg',['-y','-v','error','-f','image2pipe','-i','pipe:0','-frames:v','1',matte],{input:pgm,maxBuffer:30e6});
