// Layered pixel scenery. Draw only while travelling, with a static reduced-motion frame.
const colors=[
 ['#4175be','#ffa486','#fff2ab','#ad6c85','#645080','#31688a','#43a9bb','#ffc381'],
 ['#4f8ac3','#ffcc92','#ffedca','#c39086','#915e71','#50688c','#60989f','#eba975'],
 ['#204575','#f08694','#ffd38d','#95587d','#564270','#213e60','#387494','#ae8090'],
 ['#241753','#b04c95','#ff9b9a','#733279','#432b70','#192650','#494284','#9772af'],
 ['#0c102e','#281e55','#866eac','#5a5085','#42396e','#29254e','#665d8a','#bcb7d6']
];
export function render(canvas,z,turn,progress=1,lane=0,stop='',variant=0,intro=false){
 const ctx=canvas.getContext('2d'),[sky,haze,sun,far,mid,ink,water,road]=colors[z];
 const w=384,h=148,walk=progress<1,dist=turn+progress-1;
 const rect=(x,y,b,d,c)=>{ctx.fillStyle=c;ctx.fillRect(Math.floor(x),Math.floor(y),b,d)};
 const dot=(x,y,r,c)=>{for(let a=-r;a<=r;a++){let n=Math.round(Math.sqrt(r*r-a*a));rect(x-n,y+a,n*2+1,1,c)}};
 const gradient=ctx.createLinearGradient(0,0,0,98);
 gradient.addColorStop(0,sky);gradient.addColorStop(.74,haze);gradient.addColorStop(1,sun);
 rect(0,0,w,h,gradient);
 const rng=i=>Math.abs(Math.sin(i*973.76+z*381+1)*319)%1;
 if(z>=3)for(let i=0;i<96;i++)rect(rng(i)*384,rng(i+77)*70,i%9?1:2,1,'#ffecce');
 const sx=267-dist*2;
 dot(sx,46,27,z===4?'#64cef5':sun);
 if(z===4){
  dot(sx-4,42,22,'#5097df');
  for(let i=0;i<22;i++)rect(sx-18+rng(i)*25,29+rng(i+18)*31,3+i%8,2,'#d7f9ff');
  for(let i=0;i<18;i++)rect(sx-15+rng(i)*20,28+rng(i+4)*31,6+i%6,3,'#55cfbc');
 }else{
  for(let i=0;i<12;i++){
   let x=(rng(i)*490-dist*3+490)%490-65,y=9+rng(i+7)*52;
   for(let j=0;j<6;j++)rect(x+j*7,y-Math.sin(j*.6)*4,12+Math.floor(rng(i+j)*19),3,sun+'85');
   rect(x-12,y+4,42,1,sun+'70');
  }
  for(let i=0;i<5;i++){
   const x=88+i*11-dist*1.5,y=28+Math.sin(i*2)*6;
   rect(x,y,2,1,ink);rect(x+2,y+1,2,1,ink);rect(x+4,y,2,1,ink);
  }
 }
 for(let layer=0;layer<2;layer++)for(let x=0;x<w;x+=2){
  let a=x+dist*(layer?10:4);
  let y=68+layer*11+Math.sin(a*.058+layer)*6+Math.cos(a*.028)*7+Math.sin(a*.17)*2;
  if(z===3&&!layer)y=Math.min(y,23+Math.abs(x-105)*.56);
  rect(x,y,2,102-Math.floor(y),layer?mid:far);
  if(y<39)rect(x,y,2,40-Math.floor(y)+Math.floor(rng(x)*4),'#ffdfce');
 }
 const cream='#fff0c1',gold='#ffb844',red='#eb5150',dark='#191835';
 for(let i=0;i<37;i++){
  const x=i*15-(dist*14)%540-34+((i*15-dist*14%540)<0?540:0);
  const height=Math.floor(rng(i+4)*(z<2?16:41))+9;
  if(z===4){if(i%6===0){dot(x,94,12,road);dot(x,94,10,ink);rect(x-9,90,18,4,mid)}continue}
  const y=95-height,c=i%3?ink:mid;
  rect(x,y,16,height,c);rect(x,y,3,height,far);
  if(z<2){rect(x-1,y-2,18,3,z?cream:'#f5805b');rect(x+6,y-5,4,3,c)}
  else{rect(x+7,y-7,1,7,c);rect(x+7,y-7,1,1,red)}
  for(let a=0;a<3;a++)for(let j=0;j<height-4;j+=5)rect(x+4+a*4,y+2+j,2,2,rng(a+i+j)>.5?sun:water);
 }
 // Distinct silhouettes: lighthouse, temple, tower, pagoda, landing pad.
 const bx=73-((dist*6+30)%66)+32;
 if(z===0){
   for(let i=0;i<39;i++)rect(bx-6+i*.09,91-i,14-Math.floor(i*.17),1,i%20<9?cream:red);
   rect(bx-6,50,14,3,ink);rect(bx-3,43,8,7,gold);rect(bx-5,41,12,3,ink);rect(bx,37,2,5,ink);
 }else if(z===1){
   rect(bx-23,57,51,28,ink);
   for(let i=0;i<7;i++){rect(bx-23+i*8,56,4,27,cream);rect(bx-24+i*8,57,6,3,road)}
   for(let i=0;i<12;i++)rect(bx-27+i*2,56-i,60-4*i,1,i<3?cream:road);
   rect(bx-29,81,62,4,cream);
 }else if(z===2){
   rect(bx,24,4,67,ink);rect(bx+1,10,1,20,cream);rect(bx,10,3,2,red);
   rect(bx-8,32,20,9,ink);rect(bx-10,34,24,3,gold);
 }else if(z===3){
   rect(bx,20,2,60,dark);
   for(let i=0;i<4;i++){let b=10+i*3;rect(bx-b,39+i*13,b*2,11,red);
    for(let j=0;j<7;j++)rect(bx-b-6+j*2,40+i*13-j,2*b+12-4*j,1,dark);
    for(let j=-1;j<2;j++)rect(bx+j*7,42+i*13,3,4,gold)}
 }else{
   rect(bx-13,55,26,27,cream);rect(bx-9,58,18,11,ink);rect(bx-8,59,12,3,water);
   for(let i=0;i<12;i++){rect(bx-12-i,80+i,3,1,gold);rect(bx+9+i,80+i,3,1,gold)}
   rect(bx,41,1,15,cream);rect(bx,41,12,7,red);
 }
 rect(0,94,w,21,water);
 for(let i=0;i<140;i++)rect(rng(i)*384,94+rng(i+1)*16,2+i%13,1,i%4?ink+'80':sun+'95');
 for(let i=0;i<22;i++)rect(sx-18+rng(i)*34,94+i%15,3+i%12,1,sun);
 rect(0,108,w,40,ink);rect(0,113,w,22,road);rect(0,115,w,1,cream);rect(0,132,w,2,mid);
 for(let i=0;i<42;i++)rect((i*17-progress*128+714)%714,118+Math.floor(rng(i)*13),2+i%6,1,ink+'55');
 for(let i=0;i<12;i++){
  const x=(i*44-progress*176+528)%528;
  rect(x,103,3,10,ink);rect(x,103,3,3,cream);rect(x,107,3,2,red);
  for(let j=0;j<14;j++)dot(x+j*3,140+rng(j+i)*8,3+j%3,j%2?dark:mid);
 }
 if(z===0||z===3)for(const x of [18,368]){
  for(let i=0;i<48;i++)rect(x+Math.sin(i/17)*6,65+i,5,1,ink);
  for(let i=0;i<9;i++)for(let j=0;j<21;j++)rect(x+j*Math.cos(i*1.5),66+Math.sin(i*1.5)*j*.67+j*j*.025,5,3,i%2?ink:mid);
 }
 const sign=295+(1-progress)*102;
 rect(sign,86,4,34,dark);rect(sign-15,84,38,16,dark);rect(sign-14,85,36,13,gold);
 ctx.fillStyle=dark;ctx.font='bold 10px monospace';ctx.fillText(stop==='boss'?'БОСС':'0'+Math.min(turn+1,9)+' >',sign-9,96);
 const step=progress*8*Math.PI,bob=walk?Math.abs(Math.sin(step))*3:0;
 function person(x,y,suit,pose,chief){
   const b=(dx,dy,a,d,c)=>rect(x+dx,y+dy,a,d,c);
   b(-13,0,28,3,ink+'70');
   for(let side of [-1,1]){
    let stride=side*(walk&&!chief?Math.sin(pose)*6:3);
    b(stride-2,-11,5,10,ink);b(stride-2,-3,8,3,dark);
   }
   y-=chief?0:bob;
   b(-8,-24,16,15,dark);b(-7,-23,14,12,suit);b(1,-23,4,5,cream);b(2,-21,2,8,red);
   b(-7,-37,16,14,dark);b(-5,-35,14,11,'#ffb079');b(8,-31,3,4,'#ffb079');
   b(5,-32,2,3,dark);b(6,-26,3,1,dark);b(-8,-39,15,7,chief?'#b9becb':dark);
   b(-6,-40,10,2,dark);b(-8,-34,5,6,dark);b(-4,-31,2,4,'#ffb079');
   if(chief){
    b(-2,-33,12,2,dark);b(3,-32,7,3,dark);b(-5,-27,4,2,cream);
    switch(2*z+variant){
     case 0:b(-12,-38,26,2,gold);b(-6,-44,14,6,road);b(-6,-40,14,2,red);break;
     case 1:b(-9,-42,17,5,sky);b(-12,-41,5,5,cream);b(-7,-38,16,2,cream);break;
     case 2:b(-5,-28,13,6,cream);b(-2,-22,7,4,cream);b(3,-26,4,1,dark);break;
     case 3:for(let j=-2;j<3;j++)b(3*j,-39-Math.abs(j),2,4,gold);break;
     case 4:b(11,-17,9,13,cream);b(12,-15,6,1,ink);b(12,-12,5,1,ink);b(7,-13,6,4,dark);break;
     case 5:b(-10,-38,23,3,gold);b(-7,-44,16,7,gold);b(-1,-45,3,7,cream);break;
     case 6:b(-9,-40,20,16,'#92acbd');b(-6,-36,16,8,dark);b(0,-34,2,4,'#46ffe2');b(6,-34,2,4,'#46ffe2');b(0,-46,1,6,dark);b(-1,-47,3,3,red);break;
     case 7:b(-9,-43,18,6,dark);b(-11,-38,23,3,red);b(1,-45,4,8,gold);b(-4,-46,13,2,gold);break;
     default:b(-11,-42,23,20,cream);b(-7,-39,18,14,dark);b(-5,-37,14,9,variant?sky:gold);b(-3,-36,7,2,cream);b(-15,-24,7,13,cream);
    }
   }
   else{
    b(-9,-25,7,2,red);b(-15,-24,9,3,red);b(-19,-26,6,3,red);
    b(-9,-21,5,10,ink);b(-9,-14,5,4,'#ffb079');
    b(-12,-11,9,4,dark);b(-16,-9,18,11,dark);b(-15,-8,16,9,'#c55930');
    b(-15,-8,16,3,gold);b(-12,-8,2,9,'#7c3825');b(-5,-8,2,9,'#7c3825');
   }
 }
 person((intro?164:52+Math.min(8,Math.max(0,dist))*16)+Math.sin(progress*Math.PI)*3,125+(lane?4:-4)*Math.sin(progress*Math.PI), '#227893',step,false);
 if(stop==='boss'){ctx.save();ctx.translate(260,126);ctx.scale(-1.45,1.45);person(0,0,['#278687','#bd7939','#784262','#9d3e50','#c1ccdb'][z],0,true);ctx.restore()}
 // The roadside stop is part of the landscape until the player uses it.
 if(typeof stop==='number'||stop==='safe'||stop==='cache'){
  const x=235,b=(dx,y,w,h,c)=>rect(x+dx,y,w,h,c);
  b(-20,125,40,3,ink+'88');
  if([2,3,4].includes(stop)){
    ctx.save();ctx.translate(x,125);ctx.scale(-1,1);
    person(0,0,['#37507d',cream,'#713c95'][stop-2],0,false);ctx.restore();
    if(stop===2){
      b(-22,102,17,11,dark);b(-17,99,7,3,cream);b(-24,104,4,7,ink);b(-23,104,2,6,'#80e5ff');b(-10,104,3,3,red);
    }else if(stop===3){
      b(-9,82,18,10,cream);for(let dx of [-7,0,7])dot(x+dx,82,5,cream);
      b(-9,89,18,2,red);b(-23,105,22,2,cream);b(-20,102,16,3,gold);
    }else{
      b(-14,89,28,3,dark);b(-9,74,18,16,dark);b(-9,84,18,4,'#bd65ea');b(-8,74,16,2,'#9470af');
      b(-22,96,10,2,gold);b(-18,92,2,10,cream);
    }
  }else if(stop===1){
    dot(x,114,11,cream);dot(x+8,101,12,cream);
    for(let i=0;i<8;i++)for(let dx of [0,16])b(dx-i/2,85+i,1+i,1,'#674343');
    for(let dx of [3,13]){dot(x+dx,100,5,'#69423f');dot(x+dx,100,2,'#71caff');b(dx,99,1,2,dark);b(dx-8,121,6,4,cream)}
    b(6,104,4,2,'#ed8888');dot(x-14,117,8,red);
    for(let i=0;i<10;i++)b(-20+i,120-i,2,2,'#ffb1be');
  }else if(stop===0||stop===5){
    const c=stop===0?'#42c69a':cream;
    for(let dx of [-6,4])b(dx,121,7,4,gold);
    dot(x,111,12,c);dot(x-6,99,10,c);dot(x-9,97,4,cream);dot(x-10,97,2,dark);
    b(-21,101,10,5,gold);b(-20,105,8,2,'#c45b29');
    dot(x+6,111,8,stop===0?'#2874bf':'#c6cbe2');
    if(stop===0){b(-7,87,10,5,red);b(12,114,5,11,red)}
    else{b(-9,87,14,3,dark);b(3,89,3,11,dark);dot(x+3,99,5,'#344368');b(-3,104,8,2,dark)}
  }else{
    const safe=stop==='safe';
    b(-17,99,34,26,dark);b(-15,101,30,22,safe?'#7b869e':'#ac5738');
    b(-15,109,30,3,safe?ink:gold);b(-5,107,10,9,gold);b(-1,109,3,5,dark);
    if(safe){b(9,102,3,6,cream);b(9,115,3,6,cream)}
  }
  b(-2,56,6,13,dark);b(-2,70,6,6,dark);b(0,57,3,10,gold);b(0,71,3,3,gold);
 }
 if(stop==='shop'){
  rect(212,75,60,44,dark);rect(215,78,54,30,'#835956');
  for(let i=0;i<8;i++)rect(210+i*8,71,8,10,i%2?cream:red);
  dot(242,100,14,cream);
  for(let i=0;i<9;i++)for(let x of [231,250])rect(x-i/2,83+i,2+i,1,'#70443c');
  for(let x of [236,248]){dot(x,97,5,'#664041');dot(x,97,2,'#62caff');rect(x,96,1,2,dark)}
  rect(241,101,3,2,red);rect(208,106,68,16,'#c4633c');rect(208,106,68,3,gold);
  for(let x of [232,252])dot(x,107,3,cream);
 }
}
export function travel(canvas,z,t,lane){
 if(matchMedia('(prefers-reduced-motion: reduce)').matches||document.hidden)return Promise.resolve();
 let start=performance.now();
 return new Promise(resolve=>{
  function frame(now){
   if(!canvas.isConnected||document.hidden||now-start>=690){resolve();return}
   render(canvas,z,t,Math.max(0,(now-start)/690),lane);
   requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
 });
}
