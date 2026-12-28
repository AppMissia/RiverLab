// Native RiverLab CSV uses unquoted fields, ISO dates and a dot for decimals.
function scenarioFactory(poker) {
  const original='date,mode,hero,board,villain,pot,bet,stacks,prizes,equity,threshold,chipEV,EV';
  const header=original.replace('equity,','rake,cap,equity,');
  const extended=header.replace('equity,','cashShare,bounties,equity,');
  function inputFields(g,time){
    return [new Date(time).toISOString(),g.mtt?g.pko?'PKO':'ICM':'cash',g.hero.map(poker.code).join(''),
      g.board.map(poker.code).join(''),g.exact?g.exact.map(poker.code).join(''):g.keys.join(' '),
      g.pot,g.bet,g.mtt?g.stacks.join('/'):'',g.mtt?g.prizes.join('/'):'',g.mtt?0:g.rake||0,g.mtt?0:g.cap||0,...(g.mtt&&g.pko?[g.cashShare,g.bounties.join('/')]:[])];
  }
  function exportData(list){
    const pko=list.some(({g})=>g.mtt&&g.pko);
    return [pko?extended:header,...list.map(({g,r,d,time})=>{
      const inputs=inputFields(g,time);
      if(pko&&!(g.mtt&&g.pko))inputs.push('','');
      return [...inputs,r.eq,d.threshold,d.chip,d.ev].join(',');
    })].join('\n');
  }
  function parseRow(row,legacy,withPKO){
    const fields=row.split(',');
    const [date,mode,hero,board,villain,pot,bet,stacks,prizes]=fields;
    if(fields.length!==(legacy?13:withPKO?17:15)||!['ICM','cash','PKO'].includes(mode)||(mode==='PKO'&&!withPKO)||!Number.isFinite(Date.parse(date)))throw Error('Неверные поля');
    const number=v=>{
      if(!/^\d+(?:\.\d+)?(?:e[+-]?\d+)?$/.test(v))throw Error('Неверное число');
      return Number(v);
    };
    const validCards=str=>/^(?:[2-9TJQKA][shdc])*$/.test(str);
    if(!validCards(hero)||hero.length!==4||!validCards(board)||![0,6,8,10].includes(board.length))throw Error('Карты руки или борда');
    const exact=validCards(villain)&&villain.length===4?poker.parse(villain):null;
    const keys=exact?poker.matrix:[...new Set(villain.trim().split(/\s+/))];
    if(keys.some(k=>!poker.matrix.includes(k)))throw Error('Неверный диапазон');
    const mtt=mode!=='cash';
    const g={hero:poker.parse(hero),board:poker.parse(board),exact,keys,mtt,rake:legacy?0:number(fields[9]),cap:legacy?0:number(fields[10]),pot:number(pot),bet:number(bet),
      stacks:mtt?stacks.split('/').map(number):[20,32,8],prizes:mtt?prizes.split('/').map(number):[500,300,200]};
    if(mode==='PKO'){
      Object.assign(g,{pko:true,cashShare:number(fields[11]),bounties:fields[12].split('/').map(number)});
      poker.bountyValue(g,g.stacks);
    }else if(withPKO&&(fields[11]||fields[12]))throw Error('Баунти требуют режима PKO');
    poker.payoffs(g);
    return {g,time:Date.parse(date)};
  }
  function parseFile(text,known,progress=()=>{}){
    const lines=text.replace(/^\uFEFF/,'').trim().split(/\r?\n/);
    const columns=lines.shift(),legacy=columns===original;
    if(!legacy&&columns!==header&&columns!==extended)throw Error('Нужен CSV из раздела «История» RiverLab.');
    const fresh=[],errors={},seen=new Set(known);
    let duplicates=0;
    for(let i=0;i<lines.length;i++){
      try{
        const {g,time}=parseRow(lines[i],legacy,columns===extended);
        const id=inputFields(g,time).join(',');
        if(seen.has(id))duplicates++;
        else{
          const result=poker.analyze(g);
          fresh.push({g,time,r:{eq:result.eq},d:poker.decision(g,result)});
          seen.add(id);
        }
      }catch(e){errors[e.message]=(errors[e.message]||0)+1;}
      if(i%5===0)progress(i+1,lines.length);
    }
    return {fresh,duplicates,errors};
  }
  function split(items){
    const ordered=[...items].sort((a,b)=>a.time-b.time);
    // Keep repeat saves of the exact same scenario in the same partition.
    const key=g=>JSON.stringify([g.mtt,[...g.hero].sort(),g.board,g.exact?[...g.exact].sort():[...g.keys].sort(),g.pot,g.bet,g.mtt&&g.stacks,g.mtt&&g.prizes,g.mtt?0:g.rake||0,g.mtt?0:g.cap||0,g.mtt&&g.pko?[g.cashShare,g.bounties]:null]);
    const cases=new Map();
    for(const item of ordered){
      const k=key(item.g);
      if(!cases.has(k))cases.set(k,item);
    }
    const unique=Array.from(cases.values());
    const cutoff=Math.floor(unique.length*.7);
    return {early:unique.slice(0,cutoff),late:unique.slice(cutoff),n:unique.length};
  }
  function compare(items,threshold){
    let calls=0,total=0,always=0;
    for(const {r,d} of items){
      if(r.eq-d.threshold>=threshold/100-1e-12){total+=d.ev;calls++;}
      always+=d.ev;
    }
    return {calls,avg:total/items.length,always:always/items.length};
  }
  return {exportData,parseFile,split,compare,inputFields};
}
if(typeof module!=='undefined')module.exports=scenarioFactory;
