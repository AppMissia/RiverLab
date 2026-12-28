// Every compatible tuple of concrete hole cards has equal weight.
// For two players sort once per completed board and subtract both blockers
// from the cumulative distribution. For 3+ seats reject entire colliding tuples.
function fieldEquity({board,seats,samples=60000},P,progress=()=>{}){
  const legal=c=>Number.isInteger(c)&&c>=0&&c<52;
  if(![0,3,4,5].includes(board.length)||!board.every(legal)||new Set(board).size!==board.length)
    throw Error('Проверьте карты на столе.');
  if(seats.length<2||seats.length>6)throw Error('Нужно от двух до шести игроков.');
  const fixed=seats.flatMap(x=>x.exact||[]).concat(board);
  if(!fixed.every(legal)||new Set(fixed).size!==fixed.length)throw Error('Карты повторяются.');
  const hands=seats.map(s=>{
    if(s.exact&&s.exact.length!==2)throw Error('Укажите две карты для каждого игрока.');
    const list=s.exact?[s.exact]:P.combos(s.keys,fixed);
    if(!list.length)throw Error('Нет доступных комбинаций. Проверьте диапазоны.');
    return list.map(cards=>({cards,key:P.label(...cards),made:board.length?P.evaluate(cards.concat(board))>>20:null,
      win:0,tie:0,n:0,share:0,squared:0}));
  });
  const next=P.deck.map(()=>({n:0,share:0}));
  const exact=seats.length===2;
  const dead=new Uint8Array(52);
  for(const c of board)dead[c]=1;
  const live=P.deck.filter(c=>!dead[c]);
  const runout=[...board];
  let total=0;
  function add(t,n,win,tie,fraction){
    t.n+=n;t.win+=win;t.tie+=tie;t.share+=win+tie*fraction;t.squared+=win+tie*fraction*fraction;
  }
  if(exact&&!board.length){
    if(seats.every(s=>s.exact)){
      // The relative suits of two specific hands cannot be recovered from
      // a class average. Enumerate all C(48,5) boards in the worker.
      const cards=P.deck.filter(c=>!fixed.includes(c));
      const [hero,other]=hands.map(list=>list[0]);
      const a=hero.cards.slice(),b=other.cards.slice();
      function visit(start,depth){
        if(depth===5){
          const s=P.evaluate(a),t=P.evaluate(b);
          add(hero,1,+(s>t),+(s===t),.5);add(other,1,+(t>s),+(s===t),.5);
          total++;return;
        }
        for(let c=start;c<=cards.length-5+depth;c++){
          a[depth+2]=b[depth+2]=cards[c];visit(c+1,depth+1);
        }
      }
      visit(0,0);
    }else{
      const groups=P.matchups(typeof showdowns!=='undefined'?showdowns:require('./showdowns'));
      const sides=hands.map(list=>{
        const map=new Map();
        for(const h of list){
          if(!map.has(h.key))map.set(h.key,[]);
          map.get(h.key).push(h);
        }
        return groups.flatMap(({key,count},i)=>map.has(key)?[{list:map.get(key),count,i}]:[]);
      });
      for(const a of sides[0])for(const b of sides[1]){
        const x=groups[a.i].match[b.i];
        // One fixed combo represents a symmetric fraction of that class.
        const scale=seats[0].exact?a.count:seats[1].exact?b.count:1;
        const n=x.n/scale,win=x.win/scale,tie=x.tie/scale;
        // Only class totals are reported in the preflop view.
        add(a.list[0],n,win,tie,.5);add(b.list[0],n,n-win-tie,tie,.5);
        total+=n;
      }
      for(const list of hands){
        const counts=new Map();
        for(const h of list)counts.set(h.key,(counts.get(h.key)||0)+1);
        for(const h of list)h.combos=counts.get(h.key);
      }
    }
  }else if(exact){
    const counts=()=>({n:0,c:new Int32Array(52)});
    function plus(s,h){
      s.n++;s.c[h.cards[0]]++;s.c[h.cards[1]]++;
    }
    function weight(s,h){return s.n-s.c[h.cards[0]]-s.c[h.cards[1]];}
    // A hand present in both ranges is subtracted twice for equality.
    const id=h=>Math.max(...h.cards)*52+Math.min(...h.cards);
    const ids=hands.map(list=>new Set(list.map(id)));
    for(let i=0;i<2;i++)for(const h of hands[i])h.same=Number(ids[1-i].has(id(h)));
    function score(){
      const sorted=[],all=[counts(),counts()],less=[counts(),counts()],equal=[counts(),counts()];
      for(let i=0;i<2;i++)for(const h of hands[i]){
        if(dead[h.cards[0]]||dead[h.cards[1]])continue;
        h.score=P.evaluate(h.cards.concat(runout));
        h.i=i;sorted.push(h);plus(all[i],h);
      }
      sorted.sort((a,b)=>a.score-b.score);
      let n=0,share=0;
      for(let start=0,end;start<sorted.length;start=end){
        end=start;
        do{const h=sorted[end++];plus(equal[h.i],h);}while(end<sorted.length&&sorted[end].score===sorted[start].score);
        for(let j=start;j<end;j++){
          const h=sorted[j],opp=1-h.i;
          const ways=weight(all[opp],h)+h.same,win=weight(less[opp],h),tie=weight(equal[opp],h)+h.same;
          add(h,ways,win,tie,.5);
          if(h.i===0){n+=ways;share+=win+tie*.5;}
        }
        for(let j=start;j<end;j++){
          const h=sorted[j],s=equal[h.i];
          plus(less[h.i],h);s.n=0;s.c[h.cards[0]]=s.c[h.cards[1]]=0;
        }
      }
      total+=n;
      for(let k=board.length;k<5;k++){const out=next[runout[k]];out.n+=n;out.share+=share;}
    }
    if(board.length===5)score();
    else for(let i=0;i<live.length;i++){
      const c=live[i];dead[c]=1;runout[board.length]=c;
      if(board.length===4)score();
      else for(let j=0;j<i;j++){
        const d=live[j];dead[d]=1;runout[4]=d;score();dead[d]=0;
      }
      dead[c]=0;progress((i+1)/live.length);
    }
  }else{
    if(!Number.isInteger(samples)||samples<1||samples>500000)throw Error('Проверьте число симуляций.');
    let seed=76157;
    const random=n=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return Math.floor(n*(seed>>>0)/4294967296);};
    const draw=[],used=new Int32Array(52);
    for(let tries=1;total<samples;tries++){
      if(tries>Math.max(250000,samples*100))throw Error('Слишком мало совместимых рук. Расширьте пересекающиеся диапазоны.');
      let collision=false;
      for(let i=0;i<hands.length;i++){
        const t=hands[i][random(hands[i].length)],a=t.cards[0],b=t.cards[1];
        if(used[a]===tries||used[b]===tries){collision=true;break;}
        used[a]=used[b]=tries;draw[i]=t;
      }
      if(collision)continue;
      for(let i=board.length;i<5;i++){
        let c;
        do{c=live[random(live.length)];}while(used[c]===tries);
        runout[i]=c;used[c]=tries;
      }
      let best=-1,winners=0;
      for(const h of draw){
        h.score=P.evaluate(h.cards.concat(runout));
        if(h.score>best){best=h.score;winners=1;}else if(h.score===best)winners++;
      }
      for(const h of draw)add(h,1,+(h.score===best&&winners===1),+(h.score===best&&winners>1),1/winners);
      total++;
      if(total%5000===0)progress(total/samples);
    }
  }
  if(!total)throw Error('У выбранных диапазонов нет совместимых рук.');
  const players=hands.map(list=>{
    const groups={},made=Array(9).fill(0);
    let win=0,tie=0,share=0,sq=0;
    for(const h of list)if(h.n){
      win+=h.win;tie+=h.tie;share+=h.share;sq+=h.squared;
      if(h.made!==null)made[h.made]+=h.n/total;
      const group=groups[h.key]??={n:0,share:0,combos:0};
      group.n+=h.n;group.share+=h.share;group.combos+=h.combos||1;
    }
    const eq=share/total;
    return {eq,win:win/total,tie:tie/total,groups,made,
      margin:exact?0:1.96*Math.sqrt(Math.max(0,sq/total-eq*eq)/total)};
  });
  return {players,total,exact,next:next.map(x=>x.n?x.share/x.n:null)};
}
if(typeof module!=='undefined')module.exports=fieldEquity;
