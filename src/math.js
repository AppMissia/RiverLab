// Each card is four times its rank index plus its suit index.
function mathFactory() {
  const ranks = "23456789TJQKA", suits = "shdc";
  const deck = Array.from({length:52}, (_,i)=>i);
  const card = str => ranks.indexOf(str[0])*4 + suits.indexOf(str[1]);
  const code = c => ranks[c>>2]+suits[c&3];
  const parse = str => (str.match(/[2-9TJQKA][shdc]/g)||[]).map(card);
  function label(a,b) {
    const hi=Math.max(a,b)>>2, lo=Math.min(a,b)>>2;
    return ranks[hi]+ranks[lo]+(hi===lo?"":(a&3)===(b&3)?"s":"o");
  }
  const matrix=Array.from({length:169},(_,i)=>{
    let a=12-Math.floor(i/13), b=12-i%13;
    return ranks[Math.max(a,b)]+ranks[Math.min(a,b)]+(a===b?"":a>b?"s":"o");
  });
  const presets = [
    ["Премиум","AA KK QQ JJ TT AKs AKo AQs"],
    ["Узкий","AA KK QQ JJ TT 99 88 77 AKs AQs AJs ATs KQs KJs QJs JTs AKo AQo AJo KQo"],
    ["Средний","AA KK QQ JJ TT 99 88 77 66 55 44 33 22 AKs AQs AJs ATs A9s A8s A7s A6s A5s A4s A3s A2s KQs KJs KTs K9s QJs QTs Q9s JTs J9s T9s 98s 87s 76s 65s AKo AQo AJo ATo KQo KJo QJo"],
    ["Любые две",matrix.join(" ")]
  ].map(([name,str])=>({name,keys:str.split(" ")}));
  function combos(keys, dead=[]) {
    const selected=new Set(keys), live=deck.filter(c=>!dead.includes(c)), out=[];
    for(let i=1;i<live.length;i++) for(let j=0;j<i;j++)
      if(selected.has(label(live[i],live[j]))) out.push([live[i],live[j]]);
    return out;
  }
  // Ordered class pairs. Count legal opponent combinations against one
  // representative of each class, then recover both directions by symmetry.
  function matchups(table){
    const hands=deck.map(()=>[]);
    const rows=matrix.map(key=>({key,count:0,hero:null,match:[]}));
    const lookup=new Map(matrix.map((key,i)=>[key,i]));
    for(let i=1;i<52;i++)for(let j=0;j<i;j++){
      const idx=lookup.get(label(i,j)),row=rows[idx];
      row.hero??=[i,j];row.count++;
      hands[i].push([j,idx]);
    }
    let index=0;
    for(const [i,row] of rows.entries()){
      const possible=new Uint8Array(169);
      const [a,b]=row.hero;
      for(let c=1;c<52;c++)if(c!==a&&c!==b)
        for(const [d,k] of hands[c])if(d!==a&&d!==b)possible[k]++;
      for(let j=i;j<169;j++){
        const n=row.count*possible[j]*1712304;
        const win=table[index++],tie=table[index++];
        if(!Number.isInteger(win)||!Number.isInteger(tie)||win<0||tie<0||win+tie>n)
          throw Error('Повреждена таблица префлопа.');
        row.match[j]={n,win,tie};
        if(i!==j)rows[j].match[i]={n,win:n-win-tie,tie};
      }
    }
    return rows;
  }
  // Lookup tables for the best straight and the five highest distinct ranks.
  const straight=new Int8Array(8192), high=new Int32Array(8192);
  for(let m=1;m<8192;m++){
    if((m&4111)===4111) straight[m]=5;
    for(let r=0;r<=8;r++) if(((m>>r)&31)===31) straight[m]=r+6;
    let shift=16;
    for(let r=12;r>=0 && shift>=0;r--) if(m&(1<<r)){
      high[m]|=(r+2)<<shift;
      shift-=4;
    }
  }
  const names=["Старшая карта","Пара","Две пары","Сет или трипс","Стрит","Флеш","Фулл-хаус","Каре","Стрит-флеш"];
  const suitMasks=new Int32Array(4);
  // Scores compare as integers: category in the high bits, kickers in four-bit lanes.
  function evaluate(cards) {
    suitMasks.fill(0);
    let one=0,two=0,three=0,four=0;
    for(let i=0;i<cards.length;i++){
      const c=cards[i], bit=1<<(c>>2);
      four|=three&bit; three|=two&bit; two|=one&bit; one|=bit;
      suitMasks[c&3]|=bit;
    }
    let flush=0;
    for(let i=0;i<4;i++){
      const mask=suitMasks[i];
      if(high[mask]&15){
        if(straight[mask]) return 0x800000+straight[mask];
        flush=high[mask];
      }
    }
    if(four) return 0x700000+(high[four]&0xf0000)+((high[one^four]>>4)&0xf000);
    const trip=three?1<<(31-Math.clz32(three)):0;
    if(trip && two!==trip) return 0x600000+(high[trip])+((high[two^trip]>>4)&0xf000);
    if(flush) return 0x500000+flush;
    if(straight[one]) return 0x400000+straight[one];
    if(trip) return 0x300000+high[trip]+((high[one^trip]>>4)&0xff00);
    if(two){
      const pair=1<<(31-Math.clz32(two));
      if(two!==pair){
        const second=1<<(31-Math.clz32(two^pair));
        return 0x200000+(high[two]&0xff000)+((high[one^pair^second]>>8)&0xf00);
      }
      return 0x100000+high[pair]+((high[one^pair]>>4)&0xfff0);
    }
    return high[one];
  }

  function analyze({hero,board,keys,exact},samples=120000){
    const known=hero.concat(board);
    if(hero.length!==2||![0,3,4,5].includes(board.length)) throw Error("Выберите две карты и заполните флоп или оставьте борд пустым.");
    if(new Set(known).size!==known.length) throw Error("Карты повторяются.");
    const hands=exact? [exact].filter(h=>h.length===2 && h[0]!==h[1] && !h.some(c=>known.includes(c))):combos(keys,known);
    if(!hands.length) throw Error("В диапазоне не осталось доступных карт. Измените диапазон.");
    const live=deck.filter(x=>!known.includes(x));
    let win=0,tie=0,n=0;
    const hist=Array(9).fill(0), next=deck.map(()=>[0,0]);
    const a=known.slice(), b=[0,0,...board];
    function record(x,y) {
      const s=evaluate(a), t=evaluate(b), value=s>t?1:s===t?0.5:0;
      win+=+(s>t); tie+=+(s===t); n++;
      hist[s>>20]++;
      // Both orders of an unordered turn/river pair have equal probability.
      if(x!==undefined){next[x][0]+=value;next[x][1]++;}
      if(y!==undefined){next[y][0]+=value;next[y][1]++;}
    }
    if(board.length===0){
      let seed=12345;
      function random(max){
        seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;
        return Math.floor((seed>>>0)/4294967296*max);
      }
      for(let i=0;i<samples;i++){
        [b[0],b[1]]=hands[random(hands.length)];
        for(let k=2;k<7;k++){
          let c;
          do { c=live[random(live.length)]; } while(b.indexOf(c)>=0 && b.indexOf(c)<k);
          a[k]=b[k]=c;
        }
        record();
      }
    } else {
      for(const [u,v] of hands){
        b[0]=u;b[1]=v;
        if(board.length===5){record();continue;}
        for(let i=0;i<live.length;i++){
          const x=live[i];
          if(x===u||x===v)continue;
          a[known.length]=b[known.length]=x;
          if(board.length===4){record(x);continue;}
          for(let j=0;j<i;j++){
            const y=live[j];
            if(y===u||y===v)continue;
            a[6]=b[6]=y;record(x,y);
          }
        }
      }
    }
    return {n,win:win/n,tie:tie/n,lose:(n-win-tie)/n,eq:(win+tie/2)/n,
      hist:hist.map(x=>x/n),next:next.map(([x,count])=>count?x/count:null),
      count:hands.length,sim:!board.length};
  }
  // Probability DP on the subset of players still to place. A player with
  // no chips after an all-in gets the final remaining place.
  function icm(stacks,prizes){
    const n=stacks.length;
    if(n<2 || n>10 || prizes.length!==n)throw Error("Укажите от 2 до 10 стеков и столько же мест.");
    const remaining = 1 << n;
    const prob=new Float64Array(remaining),ev=Array(n).fill(0);
    prob[remaining-1]=1;
    for(let mask=remaining-1;mask>0;mask--){
      if(!prob[mask])continue;
      let total=0,left=0;
      for(let i=0;i<n;i++)if(mask&(1<<i)){total+=stacks[i];left++;}
      for(let i=0;i<n;i++)if(mask&(1<<i)){
        const chance=prob[mask]*(total?stacks[i]/total:1/left);
        ev[i]+=chance*prizes[n-left];
        prob[mask^(1<<i)]+=chance;
      }
    }
    return ev;
  }
  function payoffs({pot:p,bet:b,mtt,stacks,prizes,rake=0,cap=0}){
    if(!(p>0 && b>0 && p<=1e6 && b<=1e6)) throw Error("Банк и ставка должны быть больше 0 и не выше 1 000 000 BB.");
    if(mtt){
      if(stacks.length<2||stacks.length>10||stacks.length!==prizes.length)
        throw Error("Нужны стеки и выплаты для 2–10 игроков.");
      if(!stacks.every(x=>x>0&&x<=1e6)||Math.min(stacks[0],stacks[1])<b)
        throw Error("Проверьте стеки. Ставка не может превышать меньший из двух активных стеков.");
      if(!prizes.every((x,i)=>x>=0&&x<=1e9&&(!i||x<=prizes[i-1]))||prizes[0]===prizes.at(-1))
        throw Error("Укажите выплаты по убыванию с разницей между первым и последним местом.");
    }else if(!(rake>=0&&rake<100&&cap>=0&&cap<=1e6)){
      throw Error("Рейк должен быть от 0 до 100% (не включая 100), а лимит — от 0 до 1 000 000 BB.");
    }
    const fee=pot=>mtt?0:Math.min(pot*rake/100,cap||Infinity);
    const callFee=fee(p+2*b),checkFee=fee(p);
    function settle(a,c,share,cost){
      if(!mtt)return [a-share*cost,c-(1-share)*cost];
      const [x,y,...others]=stacks;
      return icm([x+a,y+c,...others],prizes);
    }
    const fold=settle(0,p,0,checkFee),take=settle(p,0,1,checkFee);
    return {fold,take,callFee,checkFee,check:[fold,settle(p/2,p/2,.5,checkFee),take],
      call:[settle(-b,p+b,0,callFee),settle(p/2,p/2,.5,callFee),settle(p+b,-b,1,callFee)]};
  }
  // Distribute the remaining bounty pool by chip share. The winner of the
  // tournament also keeps their own bounty. Immediate payouts leave the pool.
  function bountyValue({bounties,cashShare},stacks,winner=-1,loser=-1){
    if(!Array.isArray(bounties)||bounties.length!==stacks.length||
        !bounties.every(b=>Number.isFinite(b)&&b>=0&&b<=1e9))
      throw Error('Укажите полную награду каждого игрока от 0 до 1 млрд $.');
    if(!Number.isFinite(cashShare)||cashShare<0||cashShare>100)
      throw Error('Доля немедленной выплаты должна быть от 0 до 100%.');
    const pool=bounties.reduce((s,x)=>s+x,0);
    const chips=stacks.reduce((s,x)=>s+x,0);
    const eliminated=loser>=0&&stacks[loser]===0;
    const award=eliminated?bounties[loser]:0;
    const paid=award*cashShare/100;
    const future=stacks.map(x=>(pool-paid)*(x/chips));
    const values=future.map((x,i)=>x+(i===winner?paid:0));
    return {paid,added:award-paid,eliminated,future,values};
  }
  function pkoDecision(g,r,u){
    const [x,y,...rest]=g.stacks,{pot:p,bet:b}=g;
    const fold=bountyValue(g,[x,y+p,...rest]);
    const loss=bountyValue(g,[x-b,y+p+b,...rest],1,0);
    const tie=bountyValue(g,[x+p/2,y+p/2,...rest]);
    const win=bountyValue(g,[x+p+b,y-b,...rest],0,1);
    const weights=[r.lose,r.tie,r.win];
    const expected=deltas=>deltas.reduce((s,x,i)=>s+weights[i]*x,0);
    const baseEV=expected(u.call.map(v=>v[0]-u.fold[0]));
    const futureEV=expected([loss,tie,win].map(v=>v.future[0]-fold.future[0]));
    const cashEV=r.win*win.paid;
    const foldTotal=u.fold[0]+fold.values[0];
    const totals=[loss,tie,win].map((v,i)=>u.call[i][0]+v.values[0]);
    return {baseEV,futureEV,cashEV,foldTotal,totals,cash:win.paid,added:win.added,
      knockOut:win.eliminated,knockOutChance:win.eliminated?r.win:0,exitChance:loss.eliminated?r.lose:0};
  }
  function decision(config,r){
    const {pot:p,bet:b}=config,u=payoffs(config);
    const chip=r.eq*(p+2*b)-b;
    const pko=config.mtt&&config.pko?pkoDecision(config,r,u):null;
    const outcomes=pko?pko.totals:u.call.map(pay=>pay[0]);
    const fold=pko?pko.foldTotal:u.fold[0];
    const ev=config.mtt?r.win*outcomes[2]+r.tie*outcomes[1]+r.lose*outcomes[0]-fold:chip-r.eq*u.callFee;
    // Equity threshold holding tie probability fixed.
    const span=outcomes[2]-outcomes[0];
    const threshold=(fold-outcomes[0]-r.tie*(outcomes[1]-outcomes[0]))/span+r.tie/2;
    const variance=[r.lose,r.tie,r.win].reduce((sum,prob,i)=>sum+prob*(outcomes[i]-fold-ev)**2,0);
    return {chip,ev,odds:b/(p+2*b),threshold,margin:r.sim?1.96*Math.sqrt(variance/r.n):0,fold,
      rake:u.callFee,outcomes,...(pko?{pko}:{})};
  }
  return {ranks,suits,deck,parse,card,code,label,matrix,presets,combos,evaluate,names,analyze,icm,payoffs,decision,bountyValue,matchups};
}
const Poker=mathFactory();
if(typeof module!=="undefined")module.exports=Poker;
