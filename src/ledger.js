// Cash flows are stored as decimal amounts in their original currency.
// Do not infer a tournament cash prize from chip movements or a bust-out.
function ledgerFactory(){
  const currencies=['USD','EUR','GBP','CAD','UAH','RUB'];
  const day=time=>new Date(time).toISOString().slice(0,10);
  const money=n=>Math.round(n*100)/100;
  function groups(hands){
    const byId=new Map();
    for(const h of hands){
      if(!h.mtt&&(!h.currency||!Number.isFinite(h.realNet)||!h.bb))continue;
      if(h.mtt&&!h.tourId)continue;
      const date=day(h.time);
      const id=h.mtt?'t'+h.tourId:'c'+date+'-'+h.currency+'-'+h.bb;
      const row=byId.get(id)||{id,date,mtt:h.mtt,room:'PokerStars',currency:h.currency,
        cost:h.buyIn??null,bb:h.bb,count:0,net:0,paid:null,prize:null};
      if(!h.mtt)row.net=money(row.net+h.realNet);
      row.count++;
      if(date<row.date)row.date=date;
      byId.set(id,row);
    }
    return [...byId.values()];
  }
  function clean(row){
    const date=new Date(row.date);
    if(!Number.isFinite(+date)||day(+date)!==row.date)throw Error('Проверьте дату.');
    if(!currencies.includes(row.currency))throw Error('Выберите валюту.');
    if(!row.room||row.room.length>40||!/[\p{L}\p{N}]/u.test(row.room[0]))throw Error('Название рума должно начинаться с буквы или цифры.');
    const value=v=>{
      if(v===''||!Number.isFinite(+v)||Math.abs(+v)>1e9)throw Error('Укажите суммы до 1 миллиарда включительно.');
      return money(+v);
    };
    if(!row.mtt)return {...row,net:value(row.net)};
    const cost=value(row.cost),prize=value(row.prize),bonus=value(row.bonus);
    if(Math.min(cost,prize,bonus)<0)throw Error('Суммы турнира не могут быть отрицательными.');
    return {...row,cost,prize,bonus,net:money(prize+bonus-cost),paid:prize>0};
  }
  function combine(hands,entries){
    const grouped=groups(hands);
    const saved=new Map(entries.map(x=>[x.id,x]));
    const cash=grouped.filter(x=>!x.mtt);
    const pending=grouped.filter(x=>x.mtt&&!saved.has(x.id));
    return {pending,rows:cash.concat(entries).sort((a,b)=>a.date.localeCompare(b.date))};
  }
  function stats(rows){
    const n=rows.length;
    let peak=0,net=0,drawdown=0,cost=0,paid=0,wins=0,curve=[0];
    for(const r of rows){
      net=money(net+r.net);peak=Math.max(peak,net);drawdown=Math.max(drawdown,money(peak-net));
      if(r.mtt){cost=money(cost+r.cost);paid+=+r.paid;}
      if(r.net>0)wins++;
      curve.push(net);
    }
    return {n,curve,net,drawdown,cost,roi:cost>0?net/cost:null,itm:n?paid/n:null,avg:n?net/n:0,wins};
  }
  return {currencies,clean,combine,stats,day};
}
if(typeof module!=='undefined')module.exports=ledgerFactory;
