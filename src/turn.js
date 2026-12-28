// Two-street, two-player game. OOP checks to IP on each street.
// Perfect recall: river nodes are indexed by own hand, river and the turn line.
function solveTurn(g,P,progress=()=>{}){
  const {board,bet,pot,riverBet,iterations}=g;
  if(board.length!==4||new Set(board).size!==4)throw Error('Выберите четыре карты.');
  if(!Number.isInteger(iterations)||iterations<1||iterations>1000)throw Error('Допустимо от 1 до 1000 итераций.');
  const turn=P.payoffs(g);
  const u0=P.payoffs({...g,bet:riverBet});
  const u1=P.payoffs({...g,pot:pot+2*bet,bet:riverBet,
    stacks:g.mtt?g.stacks.map((x,i)=>i<2?x-bet:x):g.stacks});
  // Cash payoffs are net of the money already committed on the turn.
  // ICM payoffs already account for that investment through the stacks.
  const paid=g.mtt?0:bet;
  const a=P.combos(g.ip,board),b=P.combos(g.oop,board);
  const A=a.length,B=b.length,cards=P.deck.filter(c=>!board.includes(c));
  const pairs=[];
  for(let i=0;i<A;i++)for(let j=0;j<B;j++){
    if(a[i].includes(b[j][0])||a[i].includes(b[j][1]))continue;
    pairs.push([i,j]);
    if(pairs.length>25000)throw Error('Больше 25 000 пар рук. Сузьте диапазоны для двух улиц.');
  }
  if(!pairs.length)throw Error('Нет совместимых рук.');
  const total=pairs.length*44;
  const N=n=>new Float64Array(n);
  const ia=new Uint16Array(total),ib=new Uint16Array(total),rank=new Uint8Array(total);
  const starts=[];
  let count=0;
  for(const c of cards){
    starts.push(count);
    const scores=range=>range.map(h=>h.includes(c)?-1:P.evaluate(board.concat(h,c)));
    const sa=scores(a),sb=scores(b);
    for(const [i,j] of pairs){
      if(sa[i]<0||sb[j]<0)continue;
      ia[count]=i;ib[count]=j;rank[count++]=1+Math.sign(sa[i]-sb[j]);
    }
  }
  starts.push(count);
  if(count!==total)throw Error('Нарушено число исходов.');
  function node(n){
    return {x:N(n).fill(.5),d:N(n),r0:N(n),r1:N(n),sum:N(n),weight:N(n),reach:N(n)};
  }
  const ta=node(A),tb=node(B);
  const ra=[node(A*48),node(A*48)],rb=[node(B*48),node(B*48)];
  const nodes=[ta,tb,...ra,...rb];
  const constants=(u,cost)=>({
    check:u.check.map(x=>x[0]-cost),
    gain:u.check.map(x=>u.take[0]-x[0]),
    callA:u.call.map(x=>x[0]-u.take[0]),
    callB:u.call.map(x=>x[1]-u.take[1]),
    checkB:u.check.map(x=>x[1]-cost),
    gainB:u.check.map(x=>u.take[1]-x[1])
  });
  const v=constants(u0,0),w=constants(u1,paid);
  // Counterfactual values exclude own reach. The player's own reach is
  // used separately for the realization-weighted average and reported mix.
  function walk(last){
    for(const n of nodes)n.d.fill(0);
    for(let c=0;c<48;c++){
      for(let z=starts[c];z<starts[c+1];z++){
        const i=ia[z],j=ib[z],k=rank[z],ai=c*A+i,bj=c*B+j;
        const x=ta.x[i],y=tb.x[j];
        const p=ra[0].x[ai],q=rb[0].x[bj],s=ra[1].x[ai],t=rb[1].x[bj];
        const d0=v.gain[k]+q*v.callA[k],d1=w.gain[k]+t*w.callA[k];
        const e0=v.check[k]+p*d0,e1=w.check[k]+s*d1;
        const e1b=w.checkB[k]+s*(w.gainB[k]+t*w.callB[k]);
        ta.d[i]+=(1-y)*turn.take[0]+y*e1-e0;
        tb.d[j]+=x*(e1b-turn.take[1]);
        ra[0].d[ai]+=d0;rb[0].d[bj]+=(1-x)*p*v.callB[k];
        ra[1].d[ai]+=y*d1;rb[1].d[bj]+=x*s*w.callB[k];
        if(last){
          ta.reach[i]++;tb.reach[j]+=x;
          ra[0].reach[ai]+=1-x;rb[0].reach[bj]+=(1-x)*p;
          ra[1].reach[ai]+=x*y;rb[1].reach[bj]+=x*y*s;
        }
      }
    }
  }
  function update(n,step,parent,complement=false){
    for(let i=0;i<n.x.length;i++){
      let reach=parent?parent.x[i%parent.x.length]:1;
      if(complement)reach=1-reach;
      const x=n.x[i],d=n.d[i];
      n.weight[i]+=step*reach;n.sum[i]+=step*reach*x;
      const l=n.r0[i]=Math.max(0,n.r0[i]-x*d);
      const r=n.r1[i]=Math.max(0,n.r1[i]+(1-x)*d);
      n.x[i]=l+r?r/(l+r):.5;
    }
  }
  for(let i=1;i<=iterations;i++){
    // Alternate the players. Average each river decision before updating
    // its parent so the reach weight belongs to the same strategy.
    walk(false);
    update(ra[0],i,ta,true);update(ra[1],i,ta);
    update(ta,i);
    walk(false);
    update(rb[0],i);update(rb[1],i,tb);
    update(tb,i);
    if(i%10===0)progress(i/iterations);
  }
  for(const n of nodes)for(let i=0;i<n.x.length;i++)n.x[i]=n.weight[i]?n.sum[i]/n.weight[i]:.5;
  walk(true);
  // Best responses first optimize river actions, then reconsider turn
  // actions. Summing local deviations alone would underestimate this gap.
  function gain(n,i){return Math.max(0,n.d[i])-n.x[i]*n.d[i];}
  let gapA=0,gapB=0;
  for(let i=0;i<A;i++){
    let check=0,betValue=ta.d[i];
    for(let c=0;c<48;c++){check+=gain(ra[0],c*A+i);betValue+=gain(ra[1],c*A+i);}
    gapA+=Math.max(check,betValue)-ta.x[i]*ta.d[i];
  }
  for(let j=0;j<B;j++){
    let afterCheck=0,call=tb.d[j];
    for(let c=0;c<48;c++){afterCheck+=gain(rb[0],c*B+j);call+=gain(rb[1],c*B+j);}
    gapB+=afterCheck+Math.max(0,call)-tb.x[j]*tb.d[j];
  }
  function summarize(n,hands,c=0){
    let reach=0,action=0;
    const rows=[];
    for(let i=0;i<hands.length;i++){
      const idx=c*hands.length+i,w=n.reach[idx];
      if(w<=1e-12)continue;
      reach+=w;action+=w*n.x[idx];
      rows.push({hand:hands[i],freq:n.x[idx],weight:w});
    }
    rows.sort((l,r)=>r.freq-l.freq);
    return {freq:reach?action/reach:null,reach,rows};
  }
  const routes=ra.map((n,k)=>cards.map((card,c)=>({
    card,ip:summarize(n,a,c),oop:summarize(rb[k],b,c)
  })));
  return {ip:summarize(ta,a),oop:summarize(tb,b),routes,total,iterations,gapA:gapA/total,gapB:gapB/total};
}
if(typeof module!=='undefined')module.exports=solveTurn;
