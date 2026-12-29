let raiseGame={board:[],opener:'BTN',openKeys:P.presets[2].keys,stacks:[39,40,12],prizes:[500,300,0],
  openTo:3,threeTo:9,fourTo:20,pot:1.5,mtt:false,iterations:1000};
let raiseNode=0,raiseHand='AQs',raiseQuiz=null;
const treeColors={fold:'#663546',call:'#176a55',raise:'#51449b',jam:'#995325'};
const treeAmount=x=>x.toLocaleString('ru-RU',{maximumFractionDigits:5});
const treeRate=x=>x>0&&x<.0001?'<0,01%':pct(x,2);
function treeLabel(node){
  const actor=node.actor?raiseGame.opener:'BB';
  const bet=node.level===2?'открытия':node.level+'-бета';
  return actor+' после '+bet+(node.allIn?' олл-ин':'')+' до '+treeAmount(node.to);
}
const treeMove=(n,a)=>a.name==='fold'?'Фолд':a.name==='call'?'Колл':a.name==='jam'?'Олл-ин':(n.level+1)+'-бет';
function raiseSetup(g){
  return `<div class="between preHead openerRow"><h3>Кто открылся</h3>${segments(['BTN','SB'],+(g.opener==='SB'),'openSeat')}</div>
    <p>${g.opener==='BTN'?'Баттон открывается, SB сбрасывает.':'Открывается малый блайнд.'} Диапазон открытия фиксирован. Банк и остатки укажите после обязательных взносов, до рейза.</p>
    <div class="money">${field('Банк до рейза','pot',g.pot)}
    <div><h3>Открытие ${g.opener} · ${pct(P.combos(g.openKeys).length/1326)}</h3>${btn(rangeName(g.openKeys),'range:openKeys','grid','full')}</div></div>
    <div class="triple">${field('Рейз до','openTo',g.openTo)}${field('3-бет до','threeTo',g.threeTo)}${field('4-бет до','fourTo',g.fourTo)}</div>
    <p>Размеры включают блайнд. Укажите 0 для отключения обычного повышения. Олл-ин доступен отдельно.</p>
    <div class="row depthPresets">${[15,25,40,100].map(n=>btn(n+' BB','treeDepth:'+n,'','chip')).join('')}</div>
    <p>Примеры меняют глубину двух стеков, банк и размеры рейзов. Анте сбрасывается.</p>
    ${g.mtt?'':`<div class="money">${field('Остаток BB','s0',g.stacks[0])}${field('Остаток '+g.opener,'s1',g.stacks[1])}</div>`}
    <div class="treeNote"><b>Модель без ставок после флопа</b><br>После любого колла сразу считаем вскрытие. Это может завысить ценность колла, особенно с глубокими стеками.</div>`;
}
function treeCells(n,selected){
  const lookup=new Map(n.rows.map(x=>[x.key,x]));
  return P.matrix.map(key=>{
    const x=lookup.get(key);
    if(!x?.weight)return `<button disabled title="${key} · Нет в этой линии">${key}</button>`;
    let end=0;
    const color=x.freq.map((f,j)=>{
      const start=end;end+=100*f;
      return treeColors[n.actions[j].name]+' '+start+'% '+end+'%';
    }).join(',');
    const hint=n.actions.map((a,i)=>treeMove(n,a)+' '+pct(x.freq[i],2)).join(' · ');
    return `<button data-act="treeHand:${key}" class="${x===selected?'selected':''}" title="${key} · ${hint}" aria-pressed="${x===selected}" style="background:linear-gradient(90deg,${color})">${key}</button>`;
  }).join('');
}
function treeHandTable(n,x){
  return `<div class="between preHead">${heading(handText(x.hero)+' '+x.key,'cards')}<span class="badge">EV относительно фолда</span></div>
    <table class="actionEv"><thead><tr><th>Действие</th><th>Частота</th><th>EV</th></tr></thead>
    <tbody>${n.actions.map((a,i)=>`<tr><td><i style="background:${treeColors[a.name]}"></i>${treeMove(n,a)} ${a.to?treeAmount(a.to):''}</td>
      <td>${treeRate(x.freq[i])}</td><td class="${valueClass(x.ev[i])}">${preMoney(x.ev[i])}</td></tr>`).join('')}</tbody></table>`;
}
function treeReport(r){
  const n=r.nodes[raiseNode],box=$('#labResult'),g=raiseGame;
  if(raiseQuiz){treeQuizView(box,n);return;}
  const x=n.rows.find(y=>y.key===raiseHand&&y.weight)||n.rows.reduce((best,y)=>best.weight>=y.weight?best:y);
  box.innerHTML=`<div class="between preHead">${heading('Решение','grid')}<span class="badge">Доходит ${treeRate(n.reach)}</span></div>
    <select name="decisionNode" aria-label="Решение префлопа">${r.nodes.map(y=>`<option value="${y.id}" ${n===y?'selected':''}>${treeLabel(y)} BB</option>`).join('')}</select>
    <p>Банк ${treeAmount(n.bank)} BB · Доплата ${treeAmount(n.due)} BB · Эквити для колла без рейка и ICM ${pct(n.due/(n.bank+n.due))}</p>
    ${n.reach<.001?'<p class="rareLine">Редкая линия. Частоты и EV могут быть нестабильными.</p>':''}
    <div class="treeRates">${n.actions.map(a=>`<div style="border-color:${treeColors[a.name]}">${treeMove(n,a)}<b>${pct(a.rate)}</b></div>`).join('')}</div>
    <div class="matrix treeMap">${treeCells(n,x)}</div>
    <p>Ширина цвета показывает частоту действия. Серые руки не доходят до этого решения.</p>
    ${n.reach?treeHandTable(n,x):'<p>В этом расчёте игроки не доходят до выбранной линии.</p>'}
    <div class="row preButtons">${n.reach?btn('Тренировка','treeQuiz','trainer','primary'):''}${btn('Все решения CSV','treeCsv','download')}</div>`;
  const detail=$('#labDetail');
  detail.hidden=false;
  detail.innerHTML=`<div class="between preHead">${heading('Дерево решений','solver')}<span class="badge">${num(r.iterations,0)} итераций CFR+</span></div>
    <p>Нажмите на решение, чтобы открыть матрицу. Процент справа — доля раздач после открытия, в которых игроки доходят до этой ставки.</p>
    <div class="treePaths">${r.nodes.map(y=>`<button class="${n===y?'current':''}" data-act="treePath:${y.id}"><span>${treeLabel(y)} BB</span><b>${treeRate(y.reach)}</b></button>`).join('')}</div>
    <div class="preGap">${r.gains.map((gain,k)=>`<div>Возможная прибавка ${k?g.opener:'BB'}<b>${num(gain,6)}${unit(g)}</b></div>`).join('')}</div>
    <p>Каждая прибавка показывает, сколько можно выиграть за раздачу, изменив только свою стратегию во всём дереве. Частоты приближённые. ${g.mtt||g.rake?'При ICM, баунти и рейке сходимость не гарантирована.':'Для проверки увеличьте число итераций.'}</p>`;
}
function treeQuizView(box,n){
  const q=raiseQuiz,x=q.cards[q.i];
  box.innerHTML=`<div class="between preHead">${heading('Тренировка','trainer')}${btn('К матрице','treeBack','undo','flat')}</div>
    <p>${treeLabel(n)} BB · Банк ${treeAmount(n.bank)} BB</p>
    ${x?`<h3>Рука ${q.i+1} из ${q.cards.length} · ${x.key}</h3>${cardRow(x.hero,2)}
    ${q.pick==null?`<p>У какого действия наибольшее EV в этой модели?</p><div class="row preButtons">${n.actions.map((a,j)=>btn(treeMove(n,a)+(a.to?' '+treeAmount(a.to):''),'treePick:'+j)).join('')}</div>`:
      `<p>Ваш выбор — ${treeMove(n,n.actions[q.pick])}. Потеря EV ${num(q.last,4)}${unit(raiseGame)}.</p>${treeHandTable(n,x)}
      ${btn(q.i+1===q.cards.length?'Итоги':'Дальше','treeNext','next','primary')}`}`:
      `<h3>Решено рук · ${q.i}</h3><p>Упущенное EV за упражнения ${num(q.cost,4)}${unit(raiseGame)}. Это сумма по учебным рукам.</p>${btn('Повторить','treeQuiz','trainer','primary')}`}`;
}
function treeAction(key,v){
  const g=raiseGame,r=calcResults.raises,n=r?.nodes[raiseNode];
  switch(key){
    case 'treeDepth':{
      const d=+v;
      [g.openTo,g.threeTo,g.fourTo]=({15:[2,5,0],25:[2.5,7,15],40:[3,9,20],100:[2.5,10,24]})[d];
      g.pot=1.5;g.stacks[0]=d-1;g.stacks[1]=d-(g.opener==='SB'?0.5:0);
      applyChanges();return;
    }
    case 'treeHand':raiseHand=v;break;
    case 'treePath':raiseNode=+v;break;
    case 'treeCsv':{
      const lines=['node,position,facing_bet,facing_all_in,to_bb,pot_bb,call_bb,reach,hand,hand_reach,action,raise_to_bb,frequency,ev_vs_fold,unit'];
      for(const y of r.nodes)for(const x of y.rows)if(x.weight)y.actions.forEach((a,i)=>{
        lines.push([y.id,y.actor?g.opener:'BB',y.level,+y.allIn,y.to,y.bank,y.due,y.reach,x.key,x.weight,a.name,a.to,x.freq[i],x.ev[i],g.mtt?'USD':'BB'].join(','));
      });
      downloadCsv('RiverLab-raises.csv',lines.join('\n'));return;
    }
    case 'treeQuiz':{
      const pool=n.rows.filter(x=>x.weight>0);
      const cards=[];
      while(pool.length&&cards.length<10){
        let draw=Math.random()*pool.reduce((sum,x)=>sum+x.weight,0);
        const index=pool.findIndex(x=>(draw-=x.weight)<=0);
        cards.push(pool.splice(index,1)[0]);
      }
      raiseQuiz={cards,i:0,cost:0,pick:null};break;
    }
    case 'treePick':{
      if(!raiseQuiz||raiseQuiz.pick!=null)return;
      const ev=raiseQuiz.cards[raiseQuiz.i].ev;
      raiseQuiz.pick=+v;raiseQuiz.last=Math.max(...ev)-ev[+v];raiseQuiz.cost+=raiseQuiz.last;break;
    }
    case 'treeNext':raiseQuiz.i++;raiseQuiz.pick=null;break;
    case 'treeBack':raiseQuiz=null;break;
  }
  labReport();
  if(key==='treePath')$('#labResult').scrollIntoView({block:'start'});
}
