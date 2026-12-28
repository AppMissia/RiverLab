// Blind replay. Only the street and contributions known before the decision enter the model.
let drill=null;
function availableDrills(){
  return selectedHands().filter(h=>h.spot&&(positionFilter==='Все'||h.pos===positionFilter));
}
function startDrills(hands=availableDrills(),range=2){
  if(!hands.length){notify('В выборке нет подходящих решений.');return;}
  drill={hands,index:0,range,demo,correct:0,loss:0,oldLoss:0,wrong:[]};
  location.hash='trainer';
}
function drillView(){
  const s=drill,h=s.hands[s.index];
  const finish=btn('К статистике','endDrill','stats');
  if(!h){
    main.innerHTML=top('Итоги тренировки',finish)+`<section>${heading('Верно · '+s.correct+' из '+s.hands.length,'check')}
      <div class="metrics"><div>Упущенное EV в игре<strong>${num(s.oldLoss,2)} BB</strong></div>
      <div>Упущенное EV в тренировке<strong>${num(s.loss,2)} BB</strong></div></div>
      <p>Потери считаются относительно лучшего из двух действий при выбранных диапазонах. Это оценка в фишках без учёта будущих ставок, рейка и выплат ICM.</p>
      ${s.wrong.length?btn('Повторить ошибки · '+s.wrong.length,'retryDrill','trainer','primary'):''} ${btn('Пройти ещё раз','againDrill','undo')}</section>`;
    return;
  }
  const {board,pot,bet}=h.spot;
  if(h.retryRange!=null&&!s.started){s.range=h.retryRange;s.started=true;}
  const done=!!s.result;
  main.innerHTML=top('Тренировка по раздачам',finish)+`<div class="layout"><section>
    <div class="between">${heading('Рука '+(s.index+1)+' из '+s.hands.length,'cards')}<small>${s.demo?'Пример':h.mtt?'Турнир':'Кэш'} · ${h.pos} · ${street(board.length)}</small></div>
    <h3>Ваша рука</h3>${cardRow(h.hero,2)}
    <h3>Борд</h3>${cardRow(board,5)}
    <p>Банк до ставки <b>${num(pot,2)} BB</b> · Ставка <b>${num(bet,2)} BB</b></p>
    <label>Предполагаемый диапазон <select name="drillRange" ${done?'disabled':''}>${[...P.presets,...ranges].map((p,i)=>`<option value="${i}" ${s.range===i?'selected':''}>${rangeLabel(p)}</option>`).join('')}</select></label>
    <p>${s.range===3?'Все доступные комбинации':[...P.presets,...ranges][s.range].keys.join(' ')}</p>
    ${done?btn(s.index+1===s.hands.length?'Посмотреть итоги':'Следующая рука','advance','next','primary'):
      `<div class="row">${btn('Фолд','respond:0','','full')}${btn('Колл','respond:1','','full primary')}</div>`}
    </section><section>
    ${done?drillResult(s.result,h):
    `${heading('Колл или фолд?','trainer')}<p>Задайте возможные руки соперника по своему предположению. После колла считаем, что ставок больше не будет. Цель — максимальное EV в фишках. Влияние турнирных выплат и рейк исключены.</p>
    <div class="call neutral">${icon('history')}<div><b>Решение вслепую</b><p>Ваш фактический ход и расчёт появятся после ответа. Будущие карты скрыты.</p></div></div>`}
    </section></div>`;
}
function respond(call){
  if(!drill||drill.result)return;
  const h=drill.hands[drill.index];
  const g={...defaults(),hero:h.hero,board:h.spot.board,pot:h.spot.pot,bet:h.spot.bet,keys:[...P.presets,...ranges][drill.range].keys};
  try{
    const r=P.analyze(g),d=P.decision(g,r);
    const missed=called=>Math.max(0,d.ev)-(called?d.ev:0);
    const loss=missed(call),oldLoss=missed(h.spot.call);
    drill.loss+=loss;drill.oldLoss+=oldLoss;
    if(loss<=1e-9)drill.correct++;else drill.wrong.push({...h,retryRange:drill.range});
    drill.result={r,d,g,call,loss,oldLoss};
    drillView();
  }catch(e){notify(e.message);}
}
function drillResult({r,d,g,call,loss,oldLoss},h){
  const action=x=>x?'Колл':'Фолд';
  return `${heading(loss<=1e-9?'Верно':'Проверьте решение',loss<=1e-9?'check':'info')}
    <p>Эквити <b>${pct(r.eq,2)}</b> против выбранного диапазона. Порог для колла <b>${pct(d.odds,2)}</b>.</p>
    ${decisionView(g,r,d)}
    <h3>Сравнение действий</h3>
    <table><thead><tr><th>Ситуация</th><th>Ход</th><th>Потеря EV</th></tr></thead><tbody>
    <tr><td>В игре</td><td>${action(h.spot.call)}</td><td>${num(oldLoss,2)} BB</td></tr>
    <tr><td>Сейчас</td><td>${action(call)}</td><td>${num(loss,2)} BB</td></tr></tbody></table>
    <p>Потеря EV — разница с лучшим решением в этой модели.</p>`;
}
