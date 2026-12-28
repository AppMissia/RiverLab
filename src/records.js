// Parse supported PokerStars histories locally. Never retain raw lines or player names.
function recordsFactory(poker) {
  const group = /\[([2-9TJQKA][shdc](?: [2-9TJQKA][shdc])*)\]/g;
  const fail = reason => { throw new Error(reason); };
  function amount(input){
    const value = (input||'').replace(/^[$€£]/,'').replaceAll(',','');
    if(!/^\d+(?:\.\d+)?$/.test(value) || Number(value)>1e12) fail('Неверная сумма');
    return Number(value);
  }
  const lineCards = line => [...line.matchAll(group)].flatMap(m=>poker.parse(m[1]));
  const positionNames = ['BTN','SB','BB','UTG','UTG+1','UTG+2','MP','LJ','HJ','CO'];
  function position(seats, button, seat) {
    const ids = [...seats].sort((a,b)=>a-b);
    if(!ids.includes(button)||!ids.includes(seat)||ids.length>10) return '—';
    const offset = (ids.indexOf(seat)-ids.indexOf(button)+ids.length)%ids.length;
    if(ids.length===2) return offset?'BB':'BTN';
    if(offset<3) return positionNames[offset];
    if(offset===3 && ids.length>=6) return 'UTG';
    return positionNames[10-ids.length+offset];
  }
  function parseHand(block,identify) {
    const lines = block.split('\n').map(x=>x.trim()).filter(Boolean);
    const head = lines[0];
    const id = head.match(/^PokerStars(?: Zoom)? Hand #(\d+):/i)?.[1];
    const date = head.match(/(\d{4})\/(\d\d)\/(\d\d) (\d\d?):(\d\d):(\d\d)/);
    const blind = head.match(/\([\$€£]?[\d.,]+\/([\$€£]?[\d.,]+)(?: [A-Z]{3})?\)/);
    const tourId = head.match(/Tournament #(\d+)/i)?.[1];
    const mtt = !!tourId;
    const fee = head.match(/Tournament #\d+,\s+((?:[$€£]?[\d.]+\+)*[$€£]?[\d.]+)\s+(USD|EUR|GBP|CAD)\b/);
    const currency = mtt?fee?.[2]:head.match(/ (USD|EUR|GBP|CAD)\)/)?.[1];
    const buyIn = fee?fee[1].split('+').reduce((s,v)=>s+amount(v),0):null;
    if(!id || !date || !blind || !/Hold'em No Limit/i.test(head)) fail('Нужна история NL Hold’em');
    const time = Date.UTC(+date[1],date[2]-1,+date[3],+date[4],+date[5],+date[6]);
    const bb = amount(blind[1]);
    if(!bb || !lines.includes('*** HOLE CARDS ***')) fail('Нет блайндов или карт');
    const summary = lines.indexOf('*** SUMMARY ***');
    if(summary<0)fail('Нет итогов раздачи');
    const heroLine = lines.find(x=>x.startsWith('Dealt to ')) || '';
    const name = heroLine.match(/^Dealt to (.+) \[/)?.[1];
    const hero = lineCards(heroLine);
    const button = Number(lines.find(x=>x.startsWith('Table '))?.match(/Seat #(\d+) is the button/)?.[1]);
    const players = new Map();
    const events=[];
    // Event tuple: street, seat (0 denotes hero), action, amount and running pot in BB.
    function event(who,move,value=0){
      const seat=who===name?0:players.get(who)?.seat;
      events.push([board.length,seat,move,+(value/bb).toFixed(5),+((pot-returned-awarded)/bb).toFixed(5)]);
    }
    let pot=0, net=0, board=[], vpip=false, pfr=false;
    let actionCount=0, returned=0, paid=0, awarded=0, firstRaise=0, threeBet=null;
    let streetBets=0, high=0, spot=null, showdown=false;
    function pay(player,delta){
      if(delta < -1e-6 || delta>player.left+1e-5)fail('Несовпадение ставок и стеков');
      player.left-=delta;
      pot+=delta;
      if(player===players.get(name))net-=delta;
    }
    for(const line of lines.slice(1,summary)){
      const seat = line.match(/^Seat (\d+): (.+) \(([\d.,$€£]+) in chips(?:, [^)]*)?\)(.*)$/);
      if(seat){
        if(!seat[4].includes('sitting out'))players.set(seat[2],{seat:+seat[1],left:amount(seat[3]),start:amount(seat[3]),put:0,live:true,canThree:null});
        continue;
      }
      if(/^\*\*\* (FLOP|TURN|RIVER) \*\*\*/.test(line)){
        const next=lineCards(line);
        if(next.length!==(board.length?board.length+1:3)||board.some((c,i)=>next[i]!==c))fail('Неверный борд');
        board=next;high=0;streetBets=0;event(null,'board');
        for(const p of players.values())p.put=0;
        continue;
      }
      if(/^\*\*\* (FIRST|SECOND|THIRD)/.test(line))fail('Несколько бордов');
      if(line==='*** SHOW DOWN ***'){showdown=true;continue;}
      const refund=line.match(/^Uncalled bet \(([^)]+)\) returned to (.+)$/);
      if(refund){
        const value=amount(refund[1]);
        if(!players.has(refund[2]))fail('Неизвестный возврат');
        returned+=value;event(refund[2],'refund',value);
        if(refund[2]===name)net+=value;
        continue;
      }
      const win=line.match(/^(.+) collected ([\d.,$€£]+) from (?:main |side )?pot(?:-\d+)?$/);
      if(win){
        const value=amount(win[2]);
        if(!players.has(win[1]))fail('Неизвестный получатель');
        awarded+=value;event(win[1],'collect',value);
        if(win[1]===name)net+=value;
        continue;
      }
      const delimiter=line.indexOf(': ');
      if(delimiter<0)continue;
      const playerName=line.slice(0,delimiter), p=players.get(playerName);
      const command=line.slice(delimiter+2);
      if(!p)continue;
      const self=playerName===name;
      if(command.startsWith('posts ')){
        const post=command.match(/^posts (small blind|big blind|the ante) ([\d.,$€£]+)/);
        if(!post)fail('Нестандартные блайнды');
        const value=amount(post[2]);
        pay(p,value);event(playerName,post[1],value);
        if(post[1]!=='the ante'){
          p.put+=value;
          high=Math.max(high,p.put);
        }
        continue;
      }
      const move=command.split(' ')[0];
      if(!['bets','calls','raises','checks','folds'].includes(move))continue;
      if(!board.length){
        if(firstRaise===1 && !p.raised && p.canThree===null && p.put+p.left>high+1e-6 && [...players.values()].some(q=>q!==p&&q.live&&q.left+q.put>high+1e-6))
          p.canThree=move==='raises';
        p.raised ||= move==='raises';
      }
      if(self){
        actionCount++;
        if(!board.length){
          vpip ||= ['raises','calls'].includes(move);
          pfr ||= move==='raises';
          threeBet=p.canThree;
        }
        // Keep only the last heads-up decision facing a single postflop bet.
        if(board.length && streetBets===1 && high>0 && pot>high && !p.put && high<=p.left+1e-6 &&
           ['calls','folds'].includes(move) && [...players.values()].filter(q=>q.live).length===2){
          spot={board:[...board],pot:(pot-high)/bb,bet:high/bb,call:move==='calls'};
        }
      }
      if(move==='folds'||move==='checks')event(playerName,move);
      if(move==='folds'){p.live=false;continue;}
      if(move==='checks')continue;
      let delta;
      if(move==='raises'){
        const target=amount(command.match(/ to ([\d.,$€£]+)/)?.[1]);
        delta=target-p.put;
        if(!board.length)firstRaise++;
      }else delta=amount(command.split(' ')[1]);
      if(move!=='calls')streetBets++;
      pay(p,delta);p.put+=delta;high=Math.max(high,p.put);event(playerName,move,move==='raises'?p.put:delta);
    }
    const end=lines.slice(summary).find(x=>x.startsWith('Total pot '))||'';
    const total=end.match(/^Total pot ([\d.,$€£]+).*?\| Rake ([\d.,$€£]+)/);
    if(!total || !awarded)fail('Нет подтверждения банка');
    paid=amount(total[1]);
    if(Math.abs(paid-(pot-returned))>1e-5 || Math.abs(paid-awarded-amount(total[2]))>1e-5)fail('Не сходится сумма банка');
    if(!name || !players.has(name) || hero.length!==2 || new Set([...hero,...board]).size!==hero.length+board.length)fail('Нет корректных карт игрока');
    const pos=position([...players.values()].map(p=>p.seat),button,players.get(name).seat);
    const rivals={},canThree={};
    for(const [player,v] of players){
      canThree[player===name?0:v.seat]=v.canThree;
      if(identify&&player!==name)rivals[v.seat]=identify(player);
    }
    const depth=players.get(name).start/bb;
    return {id,time,mtt,pos,hero,board,depth,rivals,canThree,bb,currency,buyIn,tourId,events,realNet:+net.toFixed(5),net:Math.round(net/bb*1e6)/1e6,vpip,pfr,threeBet,
      active:actionCount>0,showdown:showdown&&players.get(name).live,spot};
  }
  function parseFile(text,identify){
    const hands=[],errors={};
    const blocks=text.replace(/\r/g,'').replace(/\uFEFF/g,'').split(/(?=^PokerStars(?: Zoom)? Hand #)/im);
    for(const block of blocks){
      if(!/^PokerStars(?: Zoom)? Hand #/i.test(block))continue;
      try{hands.push(parseHand(block,identify));}
      catch(e){errors[e.message]=(errors[e.message]||0)+1;}
    }
    if(!hands.length&&!Object.keys(errors).length)errors['Нет раздач PokerStars на английском языке']=1;
    return {hands,errors};
  }
  async function profileFile(text,salt){
    if(!globalThis.crypto?.subtle||!salt)return parseFile(text);
    const cache=new Map(),encoder=new TextEncoder();
    const result=parseFile(text,name=>{
      if(!cache.has(name))cache.set(name,cache.size);
      return cache.get(name);
    });
    const ids=await Promise.all([...cache.keys()].map(async name=>{
      const bytes=await crypto.subtle.digest('SHA-256',encoder.encode(salt+'\n'+name));
      return [...new Uint8Array(bytes).slice(0,8)].map(x=>x.toString(16).padStart(2,'0')).join('');
    }));
    for(const hand of result.hands)for(const seat of Object.keys(hand.rivals))hand.rivals[seat]=ids[hand.rivals[seat]];
    return result;
  }
  // Per-seat observations share the same opportunity definition. A missing
  // opportunity is represented by null, not by a negative response.
  function observe(hand,seat){
    let pre=false,vpip=false,pfr=false,aggressor=null,raised=0,three=null;
    let cbet=null,foldCbet=null,opened=false,facing=false,folded=false,saw=false;
    let aggression=0,actions=0;
    for(const [street,id,move] of hand.events||[]){
      if(move==='board'&&street===3)saw=!folded;
      if(!['calls','raises','folds','checks','bets'].includes(move))continue;
      const mine=id===seat;
      if(mine&&move==='folds')folded=true;
      if(street===0){
        if(mine){
          pre=true;
          if(raised===1&&!pfr&&three===null)three=move==='raises';
          vpip ||= move==='calls'||move==='raises';
          pfr ||= move==='raises';
        }
        if(move==='raises'){aggressor=id;raised++;}
        continue;
      }
      if(mine){actions++;if(move==='raises'||move==='bets')aggression++;}
      if(street!==3)continue;
      if(mine&&aggressor===seat&&!opened&&cbet===null)cbet=move==='bets';
      if(mine&&facing&&aggressor!==seat&&foldCbet===null)foldCbet=move==='folds';
      if(move==='bets'){opened=true;facing=id===aggressor;}
      if(move==='raises')facing=false;
    }
    if(hand.canThree&&Object.hasOwn(hand.canThree,seat))three=hand.canThree[seat];
    return {vpip:pre?vpip:null,pfr:pre?pfr:null,three,cbet,foldCbet,aggression,actions,
      wtsd:seat===0&&saw?hand.showdown:null};
  }
  function profiles(hands){
    const groups=new Map();
    function add(id,x){
      if(!groups.has(id))groups.set(id,{id,n:0});
      const row=groups.get(id);
      row.n++;
      for(const key of ['vpip','pfr','three','cbet','foldCbet','wtsd','af']){
        const stat=row[key]??={yes:0,n:0,value:null};
        if(key==='af'){stat.yes+=x.aggression;stat.n+=x.actions;}
        else if(x[key]!==null){stat.n++;stat.yes+=Number(x[key]);}
        stat.value=stat.n?stat.yes/stat.n:null;
      }
    }
    for(const h of hands)if(h.events){
      add('me',observe(h,0));
      for(const [seat,id] of Object.entries(h.rivals||{}))add(id,observe(h,+seat));
    }
    return [...groups.values()].sort((a,b)=>b.n-a.n);
  }

  function merge(older,newer){
    const ids=new Map(older.map(x=>[x.id,x]));
    let updated=0;
    const fresh=newer.filter(x=>{
      const prev=ids.get(x.id);
      if(prev){
        const richer=(!prev.events&&x.events)||(prev.depth==null&&x.depth!=null)||
          (!Object.keys(prev.rivals||{}).length&&Object.keys(x.rivals||{}).length);
        if(!richer||prev.hero.join()!==x.hero.join())return false;
        updated++;
      }
      ids.set(x.id,x);return true;
    });
    return {updated,all:[...ids.values()].sort((x,y)=>x.time-y.time||x.id.length-y.id.length||x.id.localeCompare(y.id)),
      fresh,duplicates:newer.length-fresh.length};
  }
  function summary(hands){
    const n=hands.length;
    let net=0,high=0,drawdown=0;
    const curve=[0];
    for(const hand of hands){
      net+=hand.net;
      curve.push(net);
      high=Math.max(high,net);
      drawdown=Math.max(drawdown,high-net);
    }
    const active=hands.filter(x=>x.active);
    const rate=(arr,key)=>arr.length?arr.filter(x=>x[key]).length/arr.length:null;
    const faced=active.filter(x=>x.threeBet!==null);
    return {n,net,per100:n?100*net/n:null,drawdown,curve,
      vpip:rate(active,'vpip'),pfr:rate(active,'pfr'),threeBet:rate(faced,'threeBet'),opportunities:faced.length};
  }
  return {parseFile,profileFile,profiles,merge,summary,positionNames};
}
if(typeof module!=='undefined')module.exports=recordsFactory;
