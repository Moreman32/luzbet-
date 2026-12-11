// A faceted display for the percentile check. Only the server draw determines the number.
export const percentile = n => 100 - Math.floor(n.roll / 100);
const tau = Math.PI * 2;
const ring = (radius,z,phase) => Array.from({length:5},(_,i)=>{
  const a = i*tau/5 + phase - Math.PI/2;
  return [radius*Math.cos(a),radius*Math.sin(a),z];
});
const points = [...ring(.607,.795,0),...ring(.982,.188,0),
  ...ring(.982,-.188,Math.PI/5),...ring(.607,-.795,Math.PI/5)];
const faces = [[0,1,2,3,4],[19,18,17,16,15]];
for(let i=0;i<5;i++){
  const j=(i+1)%5;
  faces.push([j,i,i+5,i+10,j+5],[i+15,j+15,j+10,j+5,i+10]);
}
// The gem is a display, not a second randomizer. Each face keeps its label during a throw.
export const faceValue=(score,index)=>1+(score-1+37*index)%100;
export function paintDie(canvas,t,value,hit){
  const c=canvas.getContext('2d');
  if(!c)return;
  const u=1-t, a=tau*1.52*u**1.6, b=tau*.88*u**1.55, spin=-tau*.55*u*u;
  const ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b);
  const cf=Math.cos(spin),sf=Math.sin(spin);
  const hue=hit==null?252:hit?165:347;
  c.setTransform(canvas.width/200,0,0,canvas.height/200,0,0);
  c.clearRect(0,0,200,200);
  const lift=17*Math.abs(Math.sin(t*3*Math.PI))*u;
  c.save();
  c.translate(100+17*Math.sin(a*.5)*u,101-lift);
  const vertices=points.map(([x,y,z])=>{
    const dx=x*ca+z*sa, dz=z*ca-x*sa, dy=y*cb-dz*sb, depth=dz*cb+y*sb;
    const k=87/(1-.08*depth);
    return [(dx*cf-dy*sf)*k,(dx*sf+dy*cf)*k,depth];
  });
  c.lineJoin='round';
  for(const [index,face] of faces.entries()){
    const poly=face.map(i=>vertices[i]);
    const [p,q,r]=poly;
    if((q[0]-p[0])*(r[1]-p[1])<(q[1]-p[1])*(r[0]-p[0]))continue;
    const x=poly.reduce((v,p)=>v+p[0]/5,0),y=poly.reduce((v,p)=>v+p[1]/5,0);
    const light=34-.13*x-.23*y+index%3*3;
    c.beginPath();poly.forEach(([x,y])=>c.lineTo(x,y));c.closePath();
    const g=c.createLinearGradient(x-23,y-45,x+30,y+39);
    g.addColorStop(0,'hsl('+hue+',65%,'+(light+15)+'%)');
    g.addColorStop(1,'hsl('+(hue+15)+',68%,'+(light-13)+'%)');
    c.fillStyle=g;c.fill();
    c.strokeStyle='#ffdc95';c.lineWidth=1.6;c.stroke();
    c.beginPath();poly.forEach(([px,py])=>c.lineTo(x+.87*(px-x),y+.87*(py-y)));c.closePath();
    c.strokeStyle='#fff3c54f';c.lineWidth=1;c.stroke();
    if(value==null)continue;
    // Map the glyph into the projected face basis. Foreshortening follows both axes.
    const ux=(q[0]-poly[4][0])/1.902,uy=(q[1]-poly[4][1])/1.902;
    const vx=x-p[0],vy=y-p[1];
    if(ux*vy-vx*uy<125)continue;
    const label=faceValue(value,index);
    c.save();
    c.clip();
    c.transform(ux/54,uy/54,vx/54,vy/54,x,y);
    c.fillStyle=index&&hit!=null?'#f7e3bdba':'#fff9e2';
    c.shadowColor='#080a22';c.shadowBlur=5;
    c.font='bold '+(label===100?39:50)+'px Georgia,serif';
    c.textAlign='center';c.textBaseline='middle';
    c.fillText(label,0,2);
    if(label===9||label===6)c.fillRect(-10,22,20,2);
    c.restore();
  }
  c.restore();
}
export function spinDie(canvas,skip){
  let finish,frame,clock,stopped=false;
  const ended=new Promise(resolve=>{finish=resolve});
  function stop(){
    stopped=true;cancelAnimationFrame(frame);clearTimeout(clock);
    skip.disabled=true;finish();
  }
  skip.onclick=stop;
  paintDie(canvas,0);
  const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
  if(reduce)stop();
  function land(score){
    if(stopped)return ended;
    const start=performance.now(),duration=1820;
    function tick(now){
      if(!canvas.isConnected||document.hidden){stop();return}
      const t=Math.min(1,Math.max(0,(now-start)/duration));
      paintDie(canvas,t,score);
      if(t===1)stop();
      else frame=requestAnimationFrame(tick);
    }
    clock=setTimeout(stop,duration+300);
    tick(start);
    return ended;
  }
  return {ended,stop,land};
}
