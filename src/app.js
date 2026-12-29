const modes={analysis:'Анализ',trainer:'Тренажёр',solver:'Солвер',stats:'Статистика',bank:'Банкролл',history:'История'};
const main=$('main'), modal=$('dialog');
const base={pot:12,bet:6,rake:0,cap:0,mtt:false,stacks:[20,32,8],prizes:[500,300,200]};
const defaults=()=>({...structuredClone(base),hero:P.parse('AhKh'),board:P.parse('Qh9s4h'),keys:[...P.matrix],exact:null});
let game=defaults(), river={...structuredClone(base),board:P.parse('Qh9s4h2c8d'),ip:P.presets[2].keys,oop:P.presets[1].keys,iterations:1200};
let page, result, choice, graph=0, draft, job, solved, side=0, query='',historyMode=0,threshold=0;
let quiz, quizMode=0,answer,score=[0,0],saved=[];
try {saved=JSON.parse(localStorage.getItem('riverlab-v1')||'[]');}catch{}
const active=()=>page==='field'?fieldGame:page==='turn'?turnGame:page==='push'?pushGame:page==='resteal'?restealGame:page==='raises'?raiseGame:page==='solver'?river:game;
const modeBar=g=>segments(['Кэш','Турнир'],+g.mtt,'mode');
const saveButton=()=>btn('Сохранить','save','save','primary');
function render(){
  const routeName=location.hash.slice(1);
  page=Object.hasOwn(modes,routeName)||['turn','resteal','raises','push','library','flow','field','pressure','variance'].includes(routeName)?routeName:'analysis';
  if(page!=='field')stopField();
  if(page!=='flow')shots.release();
  const tab=['flow','field','pressure','variance'].includes(page)?'analysis':['turn','resteal','raises','push'].includes(page)?'solver':page==='library'?'trainer':page;
  if(page!=='analysis')review=null;
  if(page!=='trainer')drill=null;
  $('nav').innerHTML=Object.entries(modes).map(([k,v])=>`<a href="#${k}" class="${k===tab?'current':''}">${icon(k)}${v}</a>`).join('');
  ({analysis,field:fieldView,pressure:pressureView,variance:varianceView,trainer,solver,stats,bank,flow:shots.render,turn:lab,push:lab,resteal:lab,raises:lab,library,history:historyView})[page]();
}
function analysis(){
  const g=game;
  main.innerHTML=top('Анализ раздачи','<a href="#flow" class="openShots" title="Ctrl+V">'+icon('picture')+'Скриншоты <kbd>Ctrl+V</kbd></a>'+btn('Примеры','examples','trainer','flat')+btn('Случайная','random','shuffle')+saveButton())+studioTabs()+`
    ${g.shot?`<div class="between fromPhoto">${btn('К снимку № '+g.shot,'backPhoto:'+g.shot,'picture','flat')}<span>${g.mtt?'Введите все стеки и выплаты за места. ':''}Проверьте диапазон соперника перед разбором.</span></div>`:''}
    ${review?`<div class="call neutral replay">${icon('history')}<div><b>${review.demo?'Учебный пример':review.mtt?'Турнир':'Кэш'} · ${review.pos} · Ваше действие — ${review.call?'колл':'фолд'}</b>
    <p>Решение на момент ставки. Выберите предполагаемый диапазон соперника. Расчёт ведётся в BB без будущих ставок, рейка и ICM.</p></div>${btn('К статистике','backStats')}</div>`:''}
    <div class="layout">
    <section>
      <div class="between">${heading('Параметры раздачи','cards')}${modeBar(g)}</div>
      <div class="players">
      <div><h3>Ваша рука</h3>${cardRow(g.hero,2,'hero')}</div>
      <div class="versus">VS</div>
      <div><h3>Соперник</h3><div class="opp">${cardRow(g.exact||[],2,'exact',true)}
      <button class="rangeBtn" data-act="range:keys">${icon('grid',17)}${g.exact?'Две карты':rangeName(g.keys)}${icon('down',15)}</button></div></div>
      </div>
      <div class="between board"><h3>Борд <small>${street(g.board.length)}</small></h3>${btn('Сбросить','clear','undo','flat')}</div>
      ${cardRow(g.board,5,'board')}
      ${stakes(g)}
      <div class="sizes"><span>Ставка от банка</span>${[33,50,75,100].map(x=>btn(x+'%','size:'+x)).join('')}</div>
    </section>
    <section id="result" aria-live="polite"></section>
    </div><section id="graph"></section>`;
  result=null;
  try {result=P.analyze(g);} catch(e){$('#result').textContent=e.message;}
  refresh();chart();
}
function refresh(){
  choice=null;
  document.querySelectorAll('.sizes button').forEach(el=>{
    el.classList.toggle('on',Math.abs(game.bet/game.pot*100-Number(el.dataset.act.split(':')[1]))<.01);
  });
  if(!result)return;
  const r=result;
  const slices=[['Победа',r.win,'var(--green)'],['Делёж',r.tie,'var(--yellow)'],['Поражение',r.lose,'var(--purple)']];
  let offset=0;
  const arcs=slices.map(([,v,color])=>{
    const start=offset;
    offset+=v*100;
    const gap=v>=.03&&v<1?.5:0;
    return `<circle cx="60" cy="60" r="53" pathLength="100" fill="none" stroke="${color}" stroke-width="10" stroke-dasharray="${v*100-gap} 100" stroke-dashoffset="${-start-gap/2}"/>`;
  }).join('');
  $('#result').innerHTML=`<div class="between">${heading('Результат расчёта','pie')}<span class="badge ${r.sim?'sim':''}">${r.sim?'Монте-Карло':'Точный расчёт'}</span></div>
    <div class="donutArea"><div class="donut"><svg viewBox="0 0 120 120">${arcs}</svg><div><strong>${pct(r.eq)}</strong><span>Эквити ${info('eq','Что такое эквити')}</span></div></div>
    <div class="legend">${slices.map(([name,v,color])=>`<div><i style="background:${color}"></i>${name}<b>${pct(v)}</b></div>`).join('')}</div></div>
    <div id="decision"></div>`;
  try{
    choice=P.decision(game,r);
    $('#decision').innerHTML=decisionView(game,r,choice)+betAnalysis(game,r,choice);
  }catch(e){$('#decision').textContent=e.message;}
}
function decisionView(g,r,d){
  const uncertain=Math.abs(d.ev)<=d.margin+1e-9;
  const title=uncertain?(r.sim?'В пределах погрешности':'Колл и фолд равноценны'):d.ev>0?'Колл выгоден':'Фолд выгоднее';
  const note=uncertain?'Измените диапазон и сравните результаты.':`Эквити ${d.ev>0?'выше':'ниже'} порога ${d.pko?'PKO ':g.mtt?'ICM ':''}на ${num(100*Math.abs(r.eq-d.threshold))} п. п. `;
  return `<div class="metrics"><div><span>Шансы банка ${info('ev','Расчёт шансов банка')}</span><strong>${pct(d.odds)}</strong></div>
    <div><span>EV колла ${info(g.mtt?'icm':'ev','Ожидаемый результат')}</span><strong class="${d.ev>=0?'good':'bad'}">${signed(d.ev)}${unit(g)}</strong></div></div>
    ${g.mtt?`<p>Порог ${d.pko?'PKO':'ICM'} <b>${pct(d.threshold)}</b> · Премия за риск ${signed(100*(d.threshold-d.odds),1)} п. п.<br>EV в фишках ${signed(d.chip)} BB<br>Оценка при фолде ${num(d.fold,2)} $ · При колле ${num(d.fold+d.ev,2)} $</p>
    <details class="payouts"><summary>Оценки по исходам</summary>${d.outcomes.map((x,i)=>`<div class="between"><span>${['Поражение','Делёж','Победа'][i]}</span><b>${num(x,2)} $</b></div>`).join('')}</details>`:d.rake?`<p>Комиссия с банка ${num(d.rake,2)} BB · Порог с рейком <b>${pct(d.threshold,2)}</b><br>EV без рейка ${signed(d.chip)} BB</p>`:''}
    ${bountyBreakdown(g,d)}
    <div class="call ${uncertain?'neutral':d.ev<0?'negative':''}">${icon(uncertain?'info':d.ev>0?'trend':'undo',22)}<div><b>${title}</b><p>${note}Расчёт без дальнейших ставок${d.rake?' с учётом рейка':''}.</p></div></div>
    <div class="footnote">${num(r.n,0)} ${r.sim?'симуляций · EV ± '+num(d.margin,2)+unit(g):'вариантов · Рук соперника '+num(r.count,0)} ${info('stats','Метод расчёта')}</div>`;
}
function chart(){
  const box=$('#graph'),r=result;
  box.hidden=!r;
  if(!r)return;
  const next=game.board.length===3||game.board.length===4;
  const showNext=next&&graph===0;
  const title=showNext?'Эквити на '+(game.board.length===3?'тёрне':'ривере'):'Ваши комбинации к вскрытию';
  box.innerHTML=`<div class="between">${heading(title,'bars')}${next?segments(['Эквити','Комбинации'],graph,'graph'):''}</div>`;
  if(!showNext){
    box.innerHTML+=`<div class="dist">${P.names.map((label,i)=>`<div>${label}<div class="meter"><i style="width:${r.hist[i]*100}%"></i></div><b>${pct(r.hist[i],2)}</b></div>`).join('')}</div>`;
    return;
  }
  box.innerHTML+=`<div class="between caption"><span id="hint">Выберите карту, чтобы добавить её на борд</span><div class="suits">${suitNames.map((s,i)=>`<span class="s${i}">${pip(i)}<em>${s}</em></span>`).join('')}</div></div>
    <div class="plot">${[100,75,50,25,0].map(n=>`<div class="line" style="bottom:${n}%"><span>${n}%</span></div>`).join('')}
    ${[...P.ranks].reverse().map((name,i)=>`<div class="group"><label>${name.replace('T','10')}</label>${[0,1,2,3].map(s=>{
      const c=(12-i)*4+s,v=r.next[c];
      return `<button aria-label="${rank(c)} ${suitNames[s]} ${pct(v)}" class="stick s${s}" ${v==null?'disabled':'data-act="next:'+c+'"'}><i style="height:${(v||0)*100}%"></i></button>`;
    }).join('')}</div>`).join('')}</div>`;
}
function pick(key,index){
  const g=active(),max=key==='board'?(page==='turn'?4:5):2,source=g[key]||[];
  const dead=page==='field'?fieldDead(key):['hero','board','exact'].filter(k=>k!==key).flatMap(k=>g[k]||[]);
  draft={key,cards:[...source],index:Math.min(index,source.length),dead,max};
  showDeck();
}
function showDeck(){
  const {cards,key,dead,max,index}=draft;
  const valid=key==='board'?(page==='solver'||page==='turn'?cards.length===max:[0,3,4,5].includes(cards.length)):cards.length===2;
  showDialog(({hero:'Ваша рука',board:'Карты борда',exact:'Карты соперника'})[key]||'Карты игрока '+(+key.slice(4)+1),`
    <div class="selector">${cardRow(cards,max,'slot')}</div>
    <div class="deck">${[0,1,2,3].map(s=>[...P.ranks].reverse().map((_,i)=>{
      const c=(12-i)*4+s;
      return `<button class="s${s}" data-act="choose:${c}" ${dead.includes(c)||cards.includes(c)?'disabled':''}>${short(c)}</button>`;
    }).join('')).join('')}</div>
    <div class="between actions">${btn('Очистить','erase','trash','flat')}${btn('Применить','applyCards','check','primary')}</div>`,'wide');
  modal.querySelectorAll('.card')[index]?.classList.add('focus');
  modal.querySelector('[data-act="applyCards"]').disabled=!valid;
}
function rangeEditor(key,item){
  const g=active();
  draft={key,keys:new Set(key==='library'?item?.keys||[]:g[key]),edit:item?.id,dead:key==='library'?[]:page==='field'?fieldDead(key):g.board.concat(g.hero||[])};
  showDialog('Диапазон '+(({openKeys:'открытия '+g.opener,lockKeys:'с фиксированным ответом',library:'по позиции',keys:'соперника',ip:'в позиции',oop:'без позиции'})[key]||'игрока '+(+key.slice(5)+1)),`
    <p>Выберите группы рук. Выше диагонали — одномастные (s), ниже — разномастные (o). На диагонали пары.</p>
    ${rangeControls()}<div class="row presets">${P.presets.map((p,i)=>btn(p.name,'preset:'+i)).join('')}${btn('Очистить','preset:4')}</div>
    <div class="matrix">${P.matrix.map(k=>btn(k,'toggle:'+k)).join('')}</div>
    <div class="between actions"><span id="combos"></span>${key==='library'?btn('Закрыть','close'):btn('Применить','applyRange','check','primary')}</div>`,'wide');
  loadOptions();refreshRange();
}
function refreshRange(){
  const {keys,dead}=draft;
  const count=P.combos(keys,dead).length,n=52-dead.length;
  $('#combos').textContent=num(count,0)+' из '+num(n*(n-1)/2,0)+' · '+pct(count*2/n/(n-1));
  modal.querySelectorAll('.matrix button').forEach(el=>el.classList.toggle('on',keys.has(el.textContent)));
  const apply=modal.querySelector('[data-act="applyRange"]');if(apply)apply.disabled=!count;
}
function solver(){
  const g=river;
  main.innerHTML=top('Солвер ривера',labTabs())+`<div class="layout solver"><section>
    <div class="between">${heading('Сценарий','cards')}${modeBar(g)}</div>
    <p>${info('solver','Как работает солвер')} Соперник сыграл чек. Вы можете сделать чек или поставить. В ответ возможны колл, фолд и при включённой опции чек-рейз.</p>
    <div class="between board"><h3>Борд</h3>${btn('Случайный','random','shuffle','flat')}</div>
    ${cardRow(g.board,5,'board')}
    <div class="money">${['ip','oop'].map((k,i)=>`<div><h3>${i?'Соперник · OOP':'Вы · IP'}</h3>${btn(rangeName(g[k]),'range:'+k,'grid','full')}</div>`).join('')}</div>
    ${stakes(g,true)}${raiseOptions(g)}
    <div class="between actions"><label>Итерации <select name="iterations">${[300,1200,5000].map(n=>`<option ${n===g.iterations?'selected':''}>${n}</option>`).join('')}</select></label>${btn('Рассчитать','run','play','primary')}</div>
    </section><section id="strategy"></section></div>
    <section id="frequencies" hidden></section>`;
  strategy();
}
let branch=0,rankFilter='';
function strategy(){
  if(page!=='solver')return;
  $('#frequencies').hidden=!solved;
  $('#strategy').innerHTML=heading('Стратегия на ривере','solver');
  if(!solved){
    $('#strategy').innerHTML+=job?`<p id="progress">Считаем стратегии…</p>${btn('Остановить','stop')}`:`<div class="emptyState">${icon('solver',52)}<h2>Задайте два диапазона</h2><p>Выберите до трёх размеров ставки. Солвер построит одну стратегию, в которой они конкурируют с чеком.</p></div>`;
    return;
  }
  const r=solved,line=r.lines[branch],colors=['var(--green)','#6caffe','#f7c46c'];
  $('#strategy').innerHTML+=`<p>${num(r.total,0)} пар рук · ${r.iterations} итераций · ${river.mtt?'ICM':'Кэш'}</p>
    <h3>Ваши действия после чека</h3>
    <div class="split" style="display:flex">${r.lines.map((l,i)=>`<i style="width:${100*l.ip.freq}%;background:${colors[i]}"></i>`).join('')}</div>
    <table class="choices"><thead><tr><th>Действие</th><th>Частота</th><th>Колл в ответ</th></tr></thead><tbody>
    ${r.lines.map((l,i)=>`<tr class="${branch===i?'chosen':''}"><td>${btn('Ставка '+l.bet+' BB','branch:'+i,'','flat')}</td><td style="color:${colors[i]}">${pct(l.ip.freq)}</td><td>${pct(l.oop.freq)}</td></tr>`).join('')}
    <tr><td>Чек</td><td style="color:var(--purple)">${pct(r.check)}</td><td>—</td></tr></tbody></table>
    ${raiseReport(r,line)}
    <div class="call neutral"><div><b>Ошибка равновесия ${num(r.gapA+r.gapB,5)}${unit(river)} ${info('solver','Как измеряется ошибка')}</b><p>Выгода от лучшего ответа для вас ${num(r.gapA,5)}, для соперника ${num(r.gapB,5)}${unit(river)} за раздачу. ${river.mtt||river.rake?'При переменной сумме выплат сходимость не гарантирована.':''}</p></div></div>`;
  $('#frequencies').innerHTML=`<div class="between">${heading('Частоты по рукам','grid')}${segments(river.allowRaise?['Ставка','Колл','Чек-рейз','На рейз']:['Вы','Соперник'],side,'side')}</div>
    <div class="between branchBar">${segments(r.lines.map(l=>l.bet+' BB'),branch,'branch')}${btn('Экспорт CSV','solverCsv','download','flat')}</div>
    <p>Частота действия «${actionTitles[side]}» в ветке ставки ${line.bet} BB. Яркость ячейки показывает частоту от 0 до 100%. Выберите группу, чтобы увидеть её комбинации.</p>
    <div class="solverDetail"><div><div id="heat" class="matrix"></div><div class="between heatKey"><span>0%</span><i></i><span>100%</span></div></div>
    <div><div class="between"><input name="search" placeholder="Найти руку, например AKs" aria-label="Поиск руки">${btn('Все','rank:all','','flat')}</div>
    <div id="rows"></div><p>Δ EV показывает преимущество ${actionNotes[side]}. Частоты учитывают блокеры.</p></div></div>`;
  $('input[name=search]').value=query;
  const groups=new Map();
  for(const x of line[routeKeys[side]].rows){
    const key=P.label(...x.hand);
    const cell=groups.get(key)||{count:0,sum:0};
    cell.count+=x.weight;cell.sum+=x.weight*x.freq;
    groups.set(key,cell);
  }
  $('#heat').innerHTML=P.matrix.map(key=>{
    const cell=groups.get(key);
    if(!cell)return `<button disabled>${key}</button>`;
    const f=cell.sum/cell.count;
    return `<button data-act="rank:${key}" title="${key} · ${pct(f)}" style="background:rgba(81,226,174,${.06+.94*f});color:${f>.5?'#071d16':'#e5f8f2'}">${key}</button>`;
  }).join('');
  freqRows();
}
function freqRows(){
  const rows=solved.lines[branch][routeKeys[side]].rows.filter(x=>{
    const label=P.label(...x.hand);
    return rankFilter?label===rankFilter:label.toLowerCase().includes(query.toLowerCase());
  });
  document.querySelectorAll('#heat button').forEach(el=>el.classList.toggle('focus',el.textContent===rankFilter));
  const alt=side===3?'Фолд':side===0&&solved.lines.length===1?'Чек':side===1&&!river.allowRaise?'Фолд':'Остальные';
  $('#rows').innerHTML=rows.length?`<table><thead><tr><th>Рука</th><th>${actionTitles[side]}</th><th>${alt}</th><th>Δ EV${unit(river)}</th></tr></thead><tbody>${rows.map(x=>`<tr><td>${handText(x.hand)}</td><td class="good">${pct(x.freq)}</td><td>${pct(1-x.freq)}</td><td>${signed(x.delta,3)}</td></tr>`).join('')}</tbody></table>`:'<p>Нет подходящих комбинаций</p>';
}
function solverCsv(){
  const lines=['mode,board,pot,bet,side,hand,action,frequency,deltaEV,raiseTo,locked'];
  for(const l of solved.lines)for(const who of routeKeys.filter(k=>l[k]))for(const row of l[who].rows){
    lines.push([river.mtt?'ICM':'cash',river.board.map(P.code).join(''),river.pot,l.bet,['ip','stay'].includes(who)?'ip':'oop',row.hand.map(P.code).join(''),{ip:'bet',oop:'call',raise:'raise',stay:'callRaise'}[who],row.freq,row.delta,river.allowRaise?river.raiseTo:'',Number(!!river.lock&&['oop','raise'].includes(who)&&river.lockKeys.includes(P.label(...row.hand)))].join(','));
  }
  downloadCsv('RiverLab-solver.csv',lines.join('\n'));
}
function stop(){
  job?.terminate();job=null;solved=null;query='';side=0;branch=0;rankFilter='';
}
function runSolver(){
  stop();
  const source=`const Poker=${mathFactory.toString()};const engine=Poker();${solve.toString()}
    onmessage=e=>{try{postMessage({result:solve(e.data,engine,progress=>postMessage({progress}))})}catch(err){postMessage({error:err.message})}}`;
  const url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
  job=new Worker(url);
  URL.revokeObjectURL(url);
  job.onmessage=({data})=>{
    if(data.progress){if($('#progress'))$('#progress').textContent='Считаем стратегии… '+pct(data.progress,0);return;}
    stop();solved=data.result;
    if(data.error)notify(data.error);
    strategy();
  };
  job.onerror=()=>{stop();strategy();notify('Не удалось запустить вычисления в этом браузере.');};
  job.postMessage(river);strategy();
}
function deal(n){
  const cards=[...P.deck];
  return Array.from({length:n},()=>cards.splice(Math.floor(Math.random()*cards.length),1)[0]);
}
function newQuiz(){
  answer=null;
  for(let i=0;i<50;i++){
    const cards=deal(5+Math.floor(Math.random()*3));
    const bet=[3,6,9,12,18][Math.floor(Math.random()*5)];
    const g={...defaults(),mtt:!!quizMode,hero:cards.slice(0,2),board:cards.slice(2),bet,
      stacks:[bet,32,5],keys:P.presets[Math.floor(Math.random()*3)].keys};
    if(quizMode===2){
      const bounty=[60,100,200][Math.floor(Math.random()*3)];
      const stacks=Math.random()<.25?[bet,bet+12,5]:[bet+12,bet,5];
      Object.assign(g,{pko:true,cashShare:50,bounties:[40,bounty,30],stacks});
    }
    const r=P.analyze(g),d=P.decision(g,r);
    if(Math.abs(d.ev)>.01){quiz={g,r,d};break;}
  }
}
function trainer(){
  if(drill){drillView();return;}
  if(!quiz)newQuiz();
  const {g,r,d}=quiz;
  const done=answer!=null;
  main.innerHTML=top('Тренажёр',trainingTabs())+`<div class="layout"><section>${segments(['Кэш','Турнир','PKO'],quizMode,'quizMode')}<div style="height:16px"></div>
    <div class="between">${heading('Колл или фолд?','trainer')}<small>${street(g.board.length)}</small></div>
    <p>После колла больше нет ставок. ${g.mtt?'Цель — максимальная ожидаемая выплата.':'Цель — максимальное EV в BB.'}</p>
    <h3>Ваша рука</h3>${cardRow(g.hero,2)}
    <h3>Борд</h3>${cardRow(g.board,5)}
    <p>Банк до ставки <b>${g.pot} BB</b> · Ставка <b>${g.bet} BB</b></p>
    ${g.mtt?`<p>Стеки до ставки (вы, соперник, третий игрок) <b>${g.stacks.join(' / ')} BB</b><br>Призы <b>${g.prizes.join(' / ')} $</b>. Третий игрок сбросил карты.</p>`:''}
    ${g.pko?`<p>Полные баунти <b>${g.bounties.join(' / ')} $</b>. Сразу выплачивается ${g.cashShare}%, будущие награды оцениваются по доле фишек.</p>`:''}
    <h3>Диапазон соперника · ${rangeName(g.keys)}</h3>
    <p>${g.keys.join(' ')}</p>
    <div class="row">${done?btn('Следующая раздача','new','next','primary')+btn('Разобрать','openQuiz','analysis'):btn('Фолд','answer:0','','full')+btn('Колл','answer:1','','primary full')}</div></section>
    <section>${heading('Верно за сессию · '+score[0]+' из '+score[1],'check')}
    ${done?`<h3>${answer===(d.ev>0)?'Верно':'Ошибка'}. Ваш ответ — ${answer?'колл':'фолд'}.</h3>
    ${decisionView(g,r,d)}
    <p>Вы платите ${g.bet} BB за итоговый банк ${g.pot+2*g.bet} BB. Для безубыточного колла в фишках нужно ${pct(d.odds)}. Против заданных рук у вас ${pct(r.eq,2)} эквити. EV в фишках равно ${signed(d.chip)} BB.</p>
    ${g.mtt?`<p>С учётом выплат сравните эквити с порогом ${d.pko?'PKO':'ICM'} ${pct(d.threshold,2)}. Фолд сохраняет ожидаемую выплату ${num(d.fold,2)} $.</p>`:''}`:
    `<div class="emptyState">${icon('trainer',58)}<h2>Оцените свою руку</h2><p>Сравните долю банка, которую надо оплатить, со своими шансами. После ответа появится разбор.</p>${btn('Вспомнить формулу','help:ev','help')}</div>`}
    </section></div>`;
}
function persist(items){
  try{localStorage.setItem('riverlab-v1',JSON.stringify(items));saved=items;return true;}
  catch{notify('Браузер не разрешает запись или закончилось место.');return false;}
}
function historyView(){
  const items=saved.map((item,i)=>({...item,i})).filter(x=>+x.g.mtt===historyMode);
  const rows=hiddenTest&&lockedThreshold===null?Scenarios.split(items).early.reverse():items;
  main.innerHTML=top('История',btn('Импорт CSV','import:csv','upload')+segments(['Кэш','Турниры'],historyMode,'historyMode'))+
  (!items.length?`<section class="emptyState">${icon('save',50)}<h2>Нет сохранённых раздач</h2><p>Сохраните раздачи в анализаторе, чтобы сравнить стратегии колла на своей выборке.</p>${btn('К анализу','analyze','analysis','primary')}</section>`:
  `<section><div class="between">${heading('Проверка стратегии','analysis')}${btn('Скачать CSV','csv','download')}</div>
  <p>Колл, если эквити превышает ${historyMode?'порог ICM или PKO':'шансы банка'} как минимум на <b id="limit"></b> п. п. В остальных случаях фолд.</p>
  <input type="range" name="threshold" aria-label="Запас эквити" min="-20" max="30" step="1" value="${threshold}"><div class="metrics" id="test"></div><div id="checkPolicy"></div>
  <p>Среднее EV решения относительно фолда по сохранённым сценариям, с одинаковым весом каждой записи. Это оценка модели, а не фактический выигрыш.</p></section>
  <section>${heading('Раздачи · '+rows.length,'history')}
  ${rows.map(({g,d,r,time,i})=>`<div class="record"><div>${g.mtt&&g.pko?'<small>PKO</small> ':''}${handText(g.hero)}</div><div>${handText(g.board)||'Префлоп'}</div><div>${new Date(time).toLocaleDateString('ru-RU')}<br>${g.bet} в ${g.pot} BB</div><div>Эквити ${pct(r.eq)}<br>EV ${signed(d.ev)}${unit(g)}</div><div class="row">${btn('Открыть','load:'+i)}<button aria-label="Удалить" data-act="delete:${i}" class="flat">${icon('trash')}</button></div></div>`).join('')}</section>`);
  historyStats();
}
function historyStats(){
  if(!$('#test'))return;
  const items=saved.filter(x=>+x.g.mtt===historyMode);
  testView(items);
}
function csv(){
  const list=saved.filter(x=>+x.g.mtt===historyMode);
  downloadCsv('RiverLab.csv',Scenarios.exportData(list));
}
function downloadCsv(filename,data){
  const a=document.createElement('a');
  a.download=filename;
  a.href=URL.createObjectURL(new Blob([data],{type:'text/csv'}));
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
function applyChanges(){
  if(page==='field')resetField();
  if(['turn','push','resteal','raises'].includes(page))invalidateLab();
  if(page==='solver')stop();
  render();
}
function openGame(g){
  game=structuredClone(g);location.hash='analysis';
}
function handle(action){
  const [key,v]=action.split(':'),n=Number(v),g=active();
  if(page==='raises'&&key.startsWith('tree')){treeAction(key,v);return;}
  if(page==='raises'&&key==='openSeat'){preAction(key,v);return;}
  if(page==='resteal'&&key==='expandTree'){
    raiseGame={...structuredClone(g),threeTo:0,fourTo:0,solveMode:'both'};
    const cap=Math.min(g.stacks[0]+1,g.stacks[1]+(g.opener==='SB'?0.5:0));
    const three=3*g.openTo;
    if(three<cap)raiseGame.threeTo=three;
    if(2.2*three<cap)raiseGame.fourTo=+(2.2*three).toFixed(6);
    calcResults.raises=null;raiseNode=0;location.hash='raises';return;
  }
  if((page==='push'||page==='resteal')&&(['openSeat','openSize','preMode','preDepth','preSeat','preCsv','preQuiz','preAnswer','preNext','preBack'].includes(key)||key==='keepPush')){preAction(key,v);return;}
  if(studioAction(key,v))return;
  if(['compute','cancelLab','route','streetView','turnSide','runout','inspect'].includes(key)){labAction(key,v);return;}
  if((key.endsWith('Range')&&key!=='applyRange')||key==='rangeAnswer'){rangeAction(key,v);return;}
  if(key.startsWith('book')||key==='pendingPage'){bookAction(key,v);return;}
  switch(key){
    case 'toStats':clearReport();opponent='';depthFilter=0;gameType=bookType;demo=false;positionFilter='Все';onlySpots=false;listPage=0;location.hash='stats';break;
    case 'movie':handMovie(v);break;
    case 'step':frame=Math.max(0,Math.min(replayHand.events.length-1,frame+n));showFrame();break;
    case 'gameType':case 'demo':case 'period':case 'position':case 'onlySpots':changeStats(key,v);break;
    case 'startDrills':startDrills();if(page==='trainer')trainer();break;
    case 'endDrill':drill=null;location.hash='stats';break;
    case 'respond':respond(!!n);break;
    case 'advance':drill.index++;drill.started=false;drill.result=null;drillView();scrollTo(0,0);break;
    case 'profileHelp':profileHelp();break;
    case 'opponent':case 'resetFilters':changeStats(key,v);break;
    case 'profilePage':profilePage=n;stats();$('#profiles').scrollIntoView();break;
    case 'auditStart':runAudit();break;
    case 'auditStop':cancelAudit();$('#auditReport').innerHTML='';break;
    case 'auditOpen':replay(v,[...P.presets,...ranges][auditRange].keys);break;
    case 'drillGroup':startDrills(trainingGroups(auditRows)[n].spots.map(x=>x.h),auditRange);break;
    case 'auditPage':auditDetails(n);break;
    case 'drillMissed':startDrills(auditRows.filter(x=>x.loss>1e-8).map(x=>x.h),auditRange);break;
    case 'againDrill':startDrills(drill.hands,drill.range);trainer();break;
    case 'retryDrill':startDrills(drill.wrong,drill.range);trainer();break;
    case 'statHelp':statHelp();break;
    case 'replay':replay(v);break;
    case 'backPhoto':shots.show(n);break;
    case 'backStats':location.hash='stats';break;
    case 'list':listPage=n;renderHands(selectedHands().filter(h=>positionFilter==='Все'||h.pos===positionFilter));$('#played').scrollIntoView();break;
    case 'clearHands':showDialog('Удалить импортированные раздачи?',`<p>Будут удалены импортированные руки и рассчитанные по ним кэш-результаты. Сохранённые сценарии и введённые вручную итоги останутся.</p>${btn('Удалить все раздачи','removePlayed','trash')}`);break;
    case 'removePlayed':modal.close();if(storePlayed([]))changeStats('gameType',gameType);break;
    case 'import':importDialog(v);break;
    case 'acceptImport':acceptImport();break;
    case 'partition':
      if(n && Scenarios.split(saved.filter(x=>+x.g.mtt===historyMode)).n<2){notify('Нужны хотя бы два разных сценария');break;}
      hiddenTest=!!n;lockedThreshold=null;historyView();break;
    case 'holdout':lockedThreshold=lockedThreshold===null?threshold:null;historyView();break;
    case 'examples':examples();break;
    case 'example':review=null;loadExample(n);break;
    case 'size':
      review=null;$('.replay')?.remove();
      game.bet=+(game.pot*n/100).toFixed(4);
      $('input[name=bet]').value=game.bet;
      refresh();break;
    case 'close':modal.close();break;
    case 'help':help(v);break;
    case 'mode':review=null;g.mtt=!!n;applyChanges();break;
    case 'random':{
      review=null;
      const a=deal(7);
      if(page==='turn')turnGame.board=a.slice(2,6);
      else if(page==='solver')river.board=a.slice(2);
      else {delete game.shot;game.hero=a.slice(0,2);game.board=a.slice(2,2+game.board.length);game.exact=null;}
      applyChanges();break;
    }
    case 'clear':review=null;game.board=[];render();break;
    case 'hand0':case 'hand1':case 'hand2':case 'hand3':case 'hand4':case 'hand5':case 'hero':case 'exact':case 'board':pick(key,n);break;
    case 'slot':
      if(n===draft.index&&n<draft.cards.length)draft.cards.splice(n,1);
      draft.index=Math.min(n,draft.cards.length);showDeck();break;
    case 'choose':
      draft.cards[draft.index]=n;
      draft.index=Math.min(draft.index+1,draft.max-1);
      showDeck();break;
    case 'erase':draft.cards=[];draft.index=0;showDeck();break;
    case 'applyCards':if(draft.key!=='exact')review=null;g[draft.key]=draft.cards;modal.close();applyChanges();break;
    case 'range':rangeEditor(v);break;
    case 'preset':draft.keys=new Set(P.presets[n]?.keys||[]);refreshRange();break;
    case 'toggle':if(!draft.keys.delete(v))draft.keys.add(v);refreshRange();break;
    case 'applyRange':g[draft.key]=Array.from(draft.keys);if(draft.key==='keys')g.exact=null;if(page==='field')delete g['hand'+draft.key.slice(5)];modal.close();applyChanges();break;
    case 'next':review=null;game.board.push(n);render();break;
    case 'graph':graph=n;chart();break;
    case 'side':side=n;rankFilter='';query='';strategy();break;
    case 'rank':rankFilter=v==='all'?'':v;query='';$('input[name=search]').value=rankFilter;freqRows();break;
    case 'branch':branch=n;strategy();break;
    case 'solverCsv':solverCsv();break;
    case 'sizing':{
      const bets=g.extraBets||[];
      while(bets.length<n){
        const candidate=[1,.5,.33,1.5,2].map(k=>+(g.pot*k).toFixed(4)).find(x=>x!==g.bet&&!bets.includes(x));
        bets.push(candidate||g.bet+1);
      }
      g.extraBets=bets.slice(0,n);applyChanges();break;
    }
    case 'presetBets':{
      const [first,...rest]=(n?[.5,1,1.5]:[1/3,2/3,1]).map(x=>+(g.pot*x).toFixed(4));
      g.bet=first;g.extraBets=rest;applyChanges();break;
    }
    case 'effectiveBet':
      review=null;game.bet=Math.min(game.stacks[0],game.stacks[1]);$('input[name=bet]').value=game.bet;refresh();break;
    case 'setBet':review=null;$('.replay')?.remove();g.bet=n;$('input[name=bet]').value=n;refresh();break;
    case 'run':runSolver();break;
    case 'stop':stop();strategy();break;
    case 'quizMode':quizMode=n;newQuiz();trainer();break;
    case 'answer':if(answer!=null)break;answer=!!n;score[1]++;score[0]+=+(answer===(quiz.d.ev>0));trainer();break;
    case 'new':newQuiz();trainer();break;
    case 'openQuiz':openGame(quiz.g);break;
    case 'save':
      if(!choice){notify('Проверьте параметры раздачи.');break;}
      if(persist([{g:structuredClone(game),r:{eq:result.eq},d:choice,time:Date.now()},...saved])){
        resetSplit();historyMode=+game.mtt;notify('Раздача сохранена в истории');
      }break;
    case 'historyMode':resetSplit();historyMode=n;historyView();break;
    case 'analyze':location.hash='analysis';break;
    case 'load':openGame(saved[n].g);break;
    case 'delete':showDialog('Удалить раздачу?',`<p>${handText(saved[n].g.hero)} · ${handText(saved[n].g.board)}</p>${btn('Удалить','confirm:'+n,'trash')}`);break;
    case 'confirm':resetSplit();persist(saved.filter((_,i)=>i!==n));modal.close();historyView();break;
    case 'csv':csv();break;
  }
}
$('#help').innerHTML=icon('help')+'Справка';
modal.addEventListener('close',cancelImport);
$('#help').onclick=()=>help();
document.addEventListener('click',e=>{
  const el=e.target.closest('[data-act]');
  if(el&&!el.disabled)handle(el.dataset.act);
});
document.addEventListener('input',e=>{
  const {name,value}=e.target,g=active();
  if(name==='decisionNode'){raiseNode=+value;labReport();return;}
  if(studioInput(name,value))return;
  if(name==='allowRaise'||name==='lock'){
    g[name]=e.target.checked;
    g.lockKeys??=P.matrix.slice();g.lockCall??=45;g.lockRaise??=10;
    g.raiseTo??=Math.max(g.bet,...(g.extraBets||[]))*2.5;
    applyChanges();return;
  }
  if(name==='depthFilter'){depthFilter=+value;changeStats('depth');return;}
  if(name==='auditRange'){auditRange=+value;cancelAudit();$('#auditReport').innerHTML='';return;}
  if(name==='currency'||name==='bookRoom'){
    if(name==='currency')currency=value;else bookRoom=value;
    bookPage=0;bank();return;
  }
  if(name==='frame'){frame=+value;showFrame();return;}
  if(name==='drillRange'){drill.range=+value;drillView();return;}
  if(name==='search'){rankFilter='';query=value;freqRows();return;}
  if(name==='threshold'){threshold=+value;historyStats();return;}
  if(name==='players'){resizeField(g,+value);review=null;applyChanges();return;}
  if(name==='pko'){
    g.pko=e.target.checked;g.cashShare??=50;g.bounties??=g.stacks.map(()=>0);
    applyChanges();return;
  }
  if(name==='cashShare')g.cashShare=value===''?NaN:+value;
  else if(/^head[0-9]$/.test(name))g.bounties[+name[4]]=value===''?NaN:+value;
  else if(['bet','pot','openTo','threeTo','fourTo','iterations','rake','cap','riverBet','samples','raiseTo','lockCall','lockRaise'].includes(name))g[name]=+value;
  else if(/^b[01]$/.test(name))g.extraBets[+name[1]]=+value;
  else if(/^[sp][0-9]$/.test(name))g[name[0]==='s'?'stacks':'prizes'][+name[1]]=+value;
  else return;
  review=null;$('.replay')?.remove();
  if(page==='solver'){stop();strategy();}else if(['turn','push','resteal','raises'].includes(page))invalidateLab();else refresh();
});
function hint(e){
  const el=e.target.closest('.stick');
  if(el?.dataset.act && $('#hint')){
    const c=Number(el.dataset.act.split(':')[1]);
    $('#hint').innerHTML=handText([c])+' · Эквити '+pct(result.next[c],2);
  }
}
document.addEventListener('mouseover',hint);
document.addEventListener('focusin',hint);
window.addEventListener('hashchange',()=>{modal.close();cancelCalculation();pushSeat=0;cancelAudit();render();scrollTo(0,0);});
render();

// Fixed cases let a learner change one assumption at a time.
function examples(){
  showDialog('Учебные раздачи',`
    <h3>Флеш-дро на флопе</h3><p>Оцените A♥ K♥ против случайной руки. Сузьте диапазон соперника до премиум-рук и сравните EV.</p>
    ${btn('Открыть в анализе','example:0','cards')}
    <h3>Цена вылета из турнира</h3><p>У вас A♠ 9♣. Соперник с узким диапазоном ставит весь ваш оставшийся стек. Сравните решение в турнире и в кэше для одного и того же борда.</p>
    ${btn('Открыть пример ICM','example:1','pie')}
    <h3>Стоит ли коллировать за баунти?</h3><p>На ривере вы покрываете стек соперника с наградой 200 $. Сравните обычный ICM с PKO, затем уменьшите ставку на 1 BB.</p>
    ${btn('Открыть пример PKO','example:3','pie')}
    <h3>Сколько нужно блефов?</h3><p>Вы ставите размер банка или делаете чек. У вас AA или 22, у соперника QQ. Запустите солвер. Сравните частоты ставки с сильной рукой и с блефом.</p>
    ${btn('Открыть в солвере','example:2','solver')}`);
}
function loadExample(n){
  modal.close();
  if(n===2){
    stop();
    river={...structuredClone(base),pot:10,bet:10,board:P.parse('Ks9h8c6d3s'),ip:['AA','22'],oop:['QQ'],iterations:1200};
    location.hash='solver';
    return;
  }
  graph=0;game=defaults();
  if(n===3)Object.assign(game,{hero:P.parse('As9c'),board:P.parse('Qh9s4h2c8d'),keys:P.presets[1].keys,mtt:true,pko:true,pot:10,bet:12,stacks:[24,12,8,5],prizes:[500,300,200,0],bounties:[30,200,50,20],cashShare:50});
  if(n===1)Object.assign(game,{hero:P.parse('As9c'),board:P.parse('Qh9s4h2c8d'),keys:P.presets[1].keys,mtt:true,bet:12,stacks:[12,32,3]});
  render();
}
