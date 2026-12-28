// Offline template matching for manually supplied screenshots. No screen or clipboard access.
// Input regions are expressed as fractions of the image, so a layout can be reused.
let readerTemplates;
function makeReader(image){
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true});
  const factor=Math.min(1,3200/Math.max(image.naturalWidth,image.naturalHeight));
  const W=canvas.width=Math.max(1,Math.round(image.naturalWidth*factor));
  const H=canvas.height=Math.max(1,Math.round(image.naturalHeight*factor));
  ctx.drawImage(image,0,0,W,H);
  function mask({data,width:w,height:h}){
    // Estimate the background with channel medians around the perimeter.
    const edge=[];
    for(let x=0;x<w;x++)edge.push(x*4,((h-1)*w+x)*4);
    for(let y=1;y<h-1;y++)edge.push(y*w*4,((y+1)*w-1)*4);
    const [r,g,b]=[0,1,2].map(k=>edge.map(p=>data[p+k]).sort((a,b)=>a-b)[edge.length>>1]);
    const bits=new Uint8Array(w*h);
    let peak=0;
    for(let i=0;i<w*h;i++){
      const p=i*4;
      bits[i]=Math.max(Math.abs(data[p]-r),Math.abs(data[p+1]-g),Math.abs(data[p+2]-b));
      peak=Math.max(peak,bits[i]);
    }
    const cut=Math.max(55,peak*.48);
    for(let i=0;i<bits.length;i++)bits[i]=+(bits[i]>=cut);
    return {w,h,bits};
  }
  function glyph({w,h,bits},x0=0,y0=0,x1=w,y1=h){
    let l=w,t=h,r=-1,b=-1;
    for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++)if(bits[y*w+x]){
      l=Math.min(l,x);t=Math.min(t,y);r=Math.max(x,r);b=Math.max(y,b);
    }
    if(r<l)return null;
    const width=r-l+1,height=b-t+1,grid=new Uint8Array(20*24);
    // Four samples per cell reduce the effect of font hinting at small sizes.
    for(let y=0;y<48;y++)for(let x=0;x<40;x++){
      grid[(y>>1)*20+(x>>1)]+=bits[(t+Math.floor((y+.5)*height/48))*w+l+Math.floor((x+.5)*width/40)];
    }
    return {width,height,t,b,grid};
  }
  function runs(m,rows){
    const list=[];
    let active=false;
    for(let i=0;i<(rows?m.h:m.w);i++){
      let ink=false;
      for(let j=0;j<(rows?m.w:m.h);j++)if(m.bits[rows?i*m.w+j:j*m.w+i]){ink=true;break;}
      if(ink){
        if(!active)list.push([i,i+1]);
        else list.at(-1)[1]=i+1;
      }
      active=ink;
    }
    return list;
  }
  const suits='♠♥♦♣';
  function buildTemplates(){
    const ref=document.createElement('canvas');
    ref.width=100;ref.height=80;
    const pen=ref.getContext('2d',{willReadFrequently:true});
    const templates=[];
    for(const [font,size,suitOnly] of [['Arial',52],['Open',52],['Segoe UI',52],['Verdana',52],['Georgia',52],['Tahoma',52],['Arial',22],['Arial',34],['Arial',28],...Array.from({length:29},(_,i)=>['Arial',14+i,true])]){
      for(const weight of ['normal','bold'])for(const c of suitOnly?suits:[...('0123456789TJQKA'+suits),'10']){
        pen.fillStyle='white';pen.fillRect(0,0,100,80);
        pen.fillStyle='black';pen.font=weight+' '+size+'px '+font;
        pen.fillText(c,4,58);
        const shape=glyph(mask(pen.getImageData(0,0,100,80)));
        if(shape)templates.push({c,shape});
      }
    }
    return templates;
  }
  const templates=readerTemplates??=buildTemplates();
  function match(g,alphabet){
    if(!g||g.height<8||g.width<3)return null;
    const scores=new Map();
    for(const {c,shape} of templates){
      if(!alphabet.includes(c))continue;
      const ratio=g.width*shape.height/(g.height*shape.width);
      if(ratio<.52||ratio>1.6)continue;
      let sum=0;
      for(let i=0;i<g.grid.length;i++)sum+=Math.abs(g.grid[i]-shape.grid[i]);
      const score=sum/(4*g.grid.length)+.11*Math.abs(Math.log(ratio));
      const key=c==='10'?'T':c;
      scores.set(key,Math.min(score,scores.get(key)??Infinity));
    }
    const [best,next]=[...scores].sort((a,b)=>a[1]-b[1]);
    return best&&best[1]<.205&&(!next||next[1]-best[1]>.022)?best[0]:null;
  }
  function card(m){
    for(const rows of [true,false]){
      const bands=runs(m,rows);
      if(bands.length!==2&&(rows||bands.length!==3))continue;
      const mid=bands.at(-1)[0];
      const a=rows?glyph(m,0,0,m.w,mid):glyph(m,0,0,mid,m.h);
      const b=rows?glyph(m,0,mid):glyph(m,mid,0);
      const rank=match(a,[...P.ranks,'10']),suit=match(b,suits);
      if(rank&&suit)return P.ranks.indexOf(rank)*4+suits.indexOf(suit);
    }
    return null;
  }
  function digits(m){
    const bands=runs(m,false);
    if(!bands.length||bands.length>10)return null;
    const parts=bands.map(([l,r])=>glyph(m,l,0,r,m.h));
    const tallest=Math.max(...parts.map(g=>g.height));
    let value='';
    for(const g of parts){
      if(g.height<tallest*.52&&g.width<tallest*.38&&g.t>=parts[0].t+tallest*.55){value+='.';continue;}
      if(g.height<tallest*.75)return null;
      const digit=match(g,'0123456789');
      if(digit==null)return null;
      value+=digit;
    }
    return /^\d{1,7}(\.\d{1,2})?$/.test(value)&&+value>0?value:null;
  }
  function read(rect,amount=false){
    const [x,y,w,h]=rect.map((n,i)=>Math.round(n*(i%2?H:W)));
    if(w<4||h<8||w*h>600000)return null;
    const m=mask(ctx.getImageData(Math.min(x,W-w),Math.min(y,H-h),w,h));
    return amount?digits(m):card(m);
  }
  function detect(){
    const {data}=ctx.getImageData(0,0,W,H),white=new Uint8Array(W*H);
    for(let i=0;i<white.length;i++){
      const j=i*4;
      white[i]=data[j]>205&&data[j+1]>205&&data[j+2]>205&&data[j+3]>215;
    }
    const boxes=lightBoxes(white,W,H).filter(b=>b.height>=36&&b.width<W*.37);
    if(![2,5,6,7].includes(boxes.length))return [];
    boxes.sort((a,b)=>b.y-a.y);
    const hero=boxes.slice(0,2),board=boxes.slice(2);
    if(board.length&&hero[1].y-board[0].y<board[0].height*.45)return [];
    for(const line of [hero,board]){
      if(line.some(b=>Math.abs(b.y-line[0].y)>b.height*.2||Math.abs(b.width-line[0].width)>b.width*.18))return [];
      line.sort((a,b)=>a.x-b.x);
    }
    return [...hero,...board].map(({x,y,width:w,height:h})=>{
      // Try the whole face, then the upper left index on illustrated decks.
      const candidates=[[.94,.94],[.6,.66],[.46,.55],[.5,.75]].map(([rw,rh])=>[(x+.03*w)/W,(y+.03*h)/H,rw*w/W,rh*h/H]);
      return candidates.find(rect=>read(rect)!=null)||candidates[0];
    });
  }
  return {read,detect};
}
