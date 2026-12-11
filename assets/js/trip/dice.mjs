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
export function paintDie(canvas,t,value,hit){
  const c=canvas.getContext('2d');
  if(!c)return;
  const u=1-t, a=tau*2*u**1.45, b=tau*1.35*u**1.7, spin=-tau*.55*u*u;
  const ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b);
  const cf=Math.cos(spin),sf=Math.sin(spin);
  const hue=value==null?256:hit?165:347;
  c.setTransform(canvas.width/200,0,0,canvas.height/200,0,0);
  c.clearRect(0,0,200,200);
  const lift=32*Math.abs(Math.sin(t*3*Math.PI))*u;
  c.save();
  c.translate(100+17*Math.sin(a*.5)*u,101-lift);
  const vertices=points.map(([x,y,z])=>{
    const dx=x*ca+z*sa, dz=z*ca-x*sa, dy=y*cb-dz*sb, depth=dz*cb+y*sb;
    const k=81/(1-.19*depth);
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
    if(index!==0||value==null){
      c.beginPath();poly.forEach(([px,py])=>c.lineTo(x+.23*(px-x),y+.23*(py-y)));c.closePath();
      c.fillStyle='#ffecbb9c';c.fill();
    }
  }
  if(value!=null){
    c.fillStyle='#fff9dc';c.shadowColor='#080a22';c.shadowBlur=7;
    c.font='bold '+(value===100?42:54)+'px Georgia,serif';c.textAlign='center';c.textBaseline='middle';
    c.fillText(value,0,3);
  }
  c.restore();
}
export function spinDie(canvas,skip){
  let finish,frame,clock;
  const ended=new Promise(resolve=>{finish=resolve});
  function stop(){
    cancelAnimationFrame(frame);clearTimeout(clock);
    skip.disabled=true;finish();
  }
  skip.onclick=stop;
  const start=performance.now();
  function tick(now){
    if(!canvas.isConnected||document.hidden||now-start>=1550){stop();return}
    paintDie(canvas,Math.max(0,(now-start)/1550));
    frame=requestAnimationFrame(tick);
  }
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)stop();
  else{clock=setTimeout(stop,1800);tick(start)}
  return {ended,stop};
}
