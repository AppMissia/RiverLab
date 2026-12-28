function lightBoxes(light,w,h){
  const queue=new Int32Array(w*h),boxes=[];
  function find(start){
    let head=0,tail=0,x=w,y=h,right=0,bottom=0;
    function take(i){if(light[i]){queue[tail++]=i;light[i]=0;}}
    take(start);
    while(head<tail){
      const i=queue[head++],a=i%w,b=Math.floor(i/w);
      x=Math.min(x,a);y=Math.min(y,b);right=Math.max(right,a);bottom=Math.max(bottom,b);
      if(a>0)take(i-1);if(a<w-1)take(i+1);take(i+w);take(i-w);
    }
    const width=right-x+1,height=bottom-y+1;
    if(width>=20&&width/height>.5&&width/height<.92&&tail>width*height*.58)boxes.push({x,y,width,height});
  }
  for(let i=0;i<light.length;i++)if(light[i])find(i);
  return boxes;
}
// Read only the four-colour cards on a saved RiverLab "Analysis" screen.
// There is no screen access here. Uncertain matches require manual entry.
async function readLabCards(file){
  const img=await createImageBitmap(file);
  const canvas=document.createElement('canvas'),scale=Math.min(1,2200/Math.max(img.width,img.height));
  const w=canvas.width=Math.round(img.width*scale),h=canvas.height=Math.round(img.height*scale);
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(img,0,0,w,h);img.close();
  const data=ctx.getImageData(0,0,w,h).data;
  const near=(p,r,g,b,t)=>Math.abs(data[p]-r)+Math.abs(data[p+1]-g)+Math.abs(data[p+2]-b)<t;
  const light=new Uint8Array(w*h);
  let panel=0,mint=0;
  for(let i=0;i<light.length;i++){
    const p=i*4;
    if(near(p,26,29,35,10))panel++;
    if(near(p,81,226,174,32))mint++;
    light[i]=data[p]>210&&data[p+1]>210&&data[p+2]>210&&data[p+3]>220;
  }
  if(panel<w*h*.03||mint<25)return null;
  const boxes=lightBoxes(light,w,h).filter(b=>b.width>=32&&Math.abs(b.width/b.height-.74)<.04);
  if(![2,5,6,7].includes(boxes.length))return null;
  const first=boxes[0];
  const hand=boxes.filter(b=>b.y-first.y<first.height*.12).sort((a,b)=>a.x-b.x);
  const board=boxes.filter(b=>!hand.includes(b)).sort((a,b)=>a.x-b.x);
  if(hand.length!==2||boxes.some(b=>Math.abs(b.width-first.width)>3))return null;
  for(const line of [hand,board])for(let i=0;i<line.length;i++){
    const b=line[i];
    if(Math.abs(b.y-line[0].y)>3||Math.abs(b.x-hand[0].x-i*first.width*1.13)>first.width*.29)return null;
  }
  // Compare the normalised rank masks against the same font as .card strong.
  function mask(width,height,isInk){
    const points=[];
    let x=width,y=height,r=0,b=0;
    for(let j=0;j<height;j++)for(let i=0;i<width;i++)if(isInk(i,j)){
      points.push([i,j]);x=Math.min(x,i);y=Math.min(y,j);r=Math.max(r,i);b=Math.max(b,j);
    }
    if(!points.length)return null;
    const bit=new Uint8Array(width*height);
    for(const [i,j] of points)bit[j*width+i]=1;
    return Array.from({length:324},(_,n)=>bit[(y+Math.floor((Math.floor(n/18)+.5)*(b-y+1)/18))*width+x+Math.floor((n%18+.5)*(r-x+1)/18)]);
  }
  canvas.width=canvas.height=80;
  ctx.font='bold 48px Arial';ctx.letterSpacing='-1px';
  const references=[...P.ranks].map(r=>{
    ctx.clearRect(0,0,80,80);ctx.fillText(r==='T'?'10':r,4,57);
    const rgba=ctx.getImageData(0,0,80,80).data;
    return mask(80,80,(i,j)=>rgba[(j*80+i)*4+3]>128);
  });
  const palette=[[35,38,52],[236,65,92],[35,122,218],[17,151,110]];
  const cards=[];
  for(const {x,y,width,height} of [...hand,...board]){
    const suit=palette.findIndex(color=>near(((y+Math.round(.7*height))*w+x+Math.round(.65*width))*4,...color,50));
    if(suit<0)return null;
    const shape=mask(Math.floor(.8*width),Math.floor(.42*height),(i,j)=>{
      if(i<width*.065||j<height*.075)return false;
      return near(((j+y)*w+i+x)*4,...palette[suit],150);
    });
    if(!shape)return null;
    const scores=references.map((ref,rank)=>({rank,error:shape.reduce((n,v,i)=>n+(v!==ref[i]),0)})).sort((a,b)=>a.error-b.error);
    if(scores[0].error>68||scores[1].error-scores[0].error<9)return null;
    cards.push(scores[0].rank*4+suit);
  }
  return new Set(cards).size===cards.length?cards:null;
}
