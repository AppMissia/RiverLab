const $=s=>document.querySelector(s);
const P=Poker;
const paths={
  picture:'M3 6Q3 4 5 4H19Q21 4 21 6V18Q21 20 19 20H5Q3 20 3 18ZM3 17L9 11L14 16L17 13L21 17M14 9a1.3 1.3 0 1 0 2.6 0a1.3 1.3 0 1 0-2.6 0',
  bank:'M4 5h15V3L4 5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h17V7H4m17 4h-6v6h6m-3-3h-1',
  stats:'M4 20v-7m5 7V3m5 17V8m5 12V5',
  upload:'M12 16V3M6 9l6-6 6 6M3 16v5h18v-5',
  analysis:'M3 3v17h18 M7 15l5-6 4 3 5-7m-5 0h5v5',
  trainer:'M2 9l10-5 10 5-10 5z M6 11v6q6 5 12 0v-6 M22 9v7',
  solver:'M9 3h6v5H9z M12 8v4m-7 4v-4h14v4 M2 16h6v5H2z M16 16h6v5h-6z',
  history:'M3 11a9 9 0 1 1 2 7m-2-14v7h6 M12 7v5l4 2',
  help:'M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0 M9.4 9a2.65 2.65 0 1 1 4 2.4Q12 12 12 14m0 3h.01',
  info:'M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0 M12 11v5m0-9v.2',
  shuffle:'M3 6h2q3 0 6 5l2 3q2 4 5 4h3m-3-3 3 3-3 3M3 18h2q2 0 4-3m5-6q2-3 4-3h3m-3-3 3 3-3 3',
  save:'M6 3h12a1 1 0 0 1 1 1v17l-7-5-7 5V4a1 1 0 0 1 1-1z',
  close:'M6 6l12 12M6 18 18 6',plus:'M5 12h14M12 5v14',
  down:'M6 9l6 6 6-6',next:'M5 12h14m-6-6 6 6-6 6',
  pie:'M10 3a9 9 0 1 0 11 11H10z M14 2v8h8a9 9 0 0 0-8-8z',
  cards:'M9 6h11v15H9z M6 18l-4-13 11-3 .5 1.5 M14.5 11l2 2.5-2 2.5-2-2.5z',
  check:'M4 12l5 5L20 6',trend:'M2 17l7-7 4 4 8-9m-7 0h7v7',
  bars:'M4 20v-6m5 6V5m5 15V9m5 11V3',
  grid:'M3 3h18v18H3z M3 9h18M3 15h18M9 3v18m6-18v18',
  trash:'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
  download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  undo:'M4 10a8 8 0 1 1 1 7M4 4v6h6',
  play:'M6 3v18l14-9z',
};
const icon=(name,size=19)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`;
const pip=s=>`<svg viewBox="0 0 32 32" aria-hidden="true" fill="currentColor"><path d="${[
  "M16 1C13 6 1 13 1 20a8 8 0 0 0 13 6l-3 5h10l-3-5a8 8 0 0 0 13-6C31 13 19 6 16 1Z",
  "M16 30C12 24 1 18 1 10a8 8 0 0 1 15-3 8 8 0 0 1 15 3C31 18 20 24 16 30Z",
  "M16 0L29 16 16 32 3 16Z",
  "M11 14a8 8 0 1 1 10 0 8 8 0 1 1-3 12l3 5H11l3-5a8 8 0 1 1-3-12"
][s]}"/></svg>`;
const num=(n,d=1)=>n.toLocaleString('ru-RU',{minimumFractionDigits:d,maximumFractionDigits:d});
const pct=(n,d=1)=>n===null?'—':num(n*100,d)+'%';
const signed=(n,d=2)=>(n>=.5*10**-d?'+':'')+num(Math.abs(n)<.5*10**-d?0:n,d);
const suitNames=['пики','червы','бубны','трефы'];
const rank=c=>P.ranks[c>>2].replace('T','10');
const short=c=>`<span class="s${c&3} mini">${rank(c)}${pip(c&3)}</span>`;
const handText=cards=>cards.map(short).join('');
const btn=(text,act,ic='',cls='')=>`<button class="${cls}" data-act="${act}">${ic?icon(ic):''}${text}</button>`;
const heading=(text,ic)=>`<h2>${icon(ic,21)}${text}</h2>`;
const top=(title,buttons='')=>`<div class="top"><h1>${title}</h1><div class="row">${buttons}</div></div>`;
const segments=(labels,selection,act)=>`<div class="segments">${labels.map((label,i)=>btn(label,act+':'+i,'',selection===i?'selected':'')).join('')}</div>`;
const street=n=>['Префлоп','','','Флоп','Тёрн','Ривер'][n];
const unit=g=>g.mtt?' $':' BB';
const rangeName=keys=>P.presets.find(p=>p.keys.length===keys.length&&p.keys.every(k=>keys.includes(k)))?.name||'Свой диапазон';
const info=(type,title)=>`<button class="tiny" aria-label="${title}" data-act="help:${type}">${icon('info',15)}</button>`;
function cardRow(cards,n,act,back=false){
  return `<div class="cards">${Array.from({length:n},(_,i)=>{
    const c=cards[i], empty=c==null;
    const aria=empty?back?'Выбрать руку соперника':'Добавить карту':rank(c)+' '+suitNames[c&3];
    return `<button ${act?'data-act="'+act+':'+i+'"':'disabled'} aria-label="${aria}" class="card ${empty?back?'back':'empty':'s'+(c&3)}">${empty?back?pip(0):icon('plus',23):`<strong>${rank(c)}</strong>${pip(c&3)}`}</button>`;
  }).join('')}</div>`;
}
const field=(label,name,value,suffix='BB')=>`<label>${label}<span class="field"><input type="number" min="0" step="any" inputmode="decimal" name="${name}" value="${value}"><b>${suffix}</b></span></label>`;
function bountyInputs(g,blinds=false){
  if(!g.mtt)return '';
  return `<div class="pkoForm"><label><input type="checkbox" name="pko" ${g.pko?'checked':''}>Прогрессивные нокауты · PKO</label>
    ${g.pko?`<p>Введите полное баунти каждого игрока, ${g.opener?'включая BB и '+g.opener:blinds?'включая обоих блайндов':'включая свою награду'}. Призы за места указывайте отдельно.</p>
    <div class="triple">${g.bounties.map((b,i)=>field((g.opener?['Баунти BB','Баунти '+g.opener]:blinds?['Баунти SB','Баунти BB']:['Ваше баунти','Соперник'])[i]||'Игрок '+(i+1),'head'+i,b,'$')).join('')}</div>
    <div class="pkoPercent">${field('Выплата сразу','cashShare',g.cashShare,'%')}
    <p>Остаток увеличивает награду за победителя раздачи. Чемпион получает собственное баунти.</p></div>
    ${blinds?'':btn('Уравнять ставку с меньшим стеком','effectiveBet','','chip')}`:''}</div>`;
}
function bountyBreakdown(g,d){
  const k=d.pko;
  if(!k)return '';
  const cashOnly=k.baseEV+k.cashEV;
  const rows=[['Только призы ICM',k.baseEV],['С выплатой за выбивание',cashOnly],['С будущими баунти',d.ev]];
  const scale=Math.max(...rows.map(x=>Math.abs(x[1])),.001);
  return `<div class="pkoBreakdown"><div class="between"><h3>Как баунти меняют EV колла</h3><span class="badge">PKO</span></div>
  ${rows.map(([label,v])=>`<div class="pkoLine"><span>${label}</span><b class="${valueClass(v)}">${signed(v)} $</b>
   <div><i style="width:${50*Math.abs(v)/scale}%;${v<0?'right':'left'}:50%;background:${v<0?'#f57884':'var(--green)'}"></i></div></div>`).join('')}
  <p>${k.knockOut?`При победе вы получаете <b>${num(k.cash,2)} $</b> сразу. ${g.stacks.length===2?'Как чемпион вы также получаете свою награду с прибавкой':'Прибавка к вашему баунти составит'} ${num(k.added,2)} $.`:'Соперник сохранит фишки при поражении. Немедленной выплаты нет.'}</p>
  <div class="between"><span>Шанс выбить соперника</span><b>${pct(k.knockOutChance)}</b></div>
  <div class="between"><span>Риск вылета при колле</span><b>${pct(k.exitChance)}</b></div>
  <details><summary>Из чего складывается оценка</summary>
    <p>Ожидаемая выплата за выбивание ${signed(k.cashEV)} $. Изменение ценности будущих баунти относительно фолда ${signed(k.futureEV)} $.</p>
    <p>После каждого исхода остаток фонда баунти оценивается пропорционально фишкам. Это приближение. Конкретные будущие столкновения и сила игроков не моделируются. При дележе никто не вылетает.</p>
  </details></div>`;
}
function stakes(g,sol=false){
  const extras=g.extraBets||[];
  const sizes=sol?`<div class="betOptions">
    <div class="between"><span>Размеры ставки</span>${segments(['1','2','3'],extras.length,'sizing')}</div>
    ${extras.length?`<div class="money">${extras.map((b,i)=>field('Ставка '+(i+2),'b'+i,b)).join('')}</div>`:''}
    <div class="row">${btn('⅓ · ⅔ · банк','presetBets:0','','chip')}${btn('½ · банк · 1½','presetBets:1','','chip')}</div>
  </div>`:'';
  return `<div class="money">${field('Банк до ставки','pot',g.pot)}${field(sol?extras.length?'Ставка 1':'Ваша ставка':'Ставка соперника','bet',g.bet)}</div>${sizes}${tableRules(g)}${sol?'':bountyInputs(g)}`;
}
function tableRules(g,blinds=false){
  return g.mtt?`<div class="mtt">
    <div class="between"><h3>Выплаты ICM ${info('icm','Что такое ICM')}</h3>
    <label>Игроков <select name="players">${Array.from({length:9},(_,i)=>`<option ${g.stacks.length===i+2?'selected':''}>${i+2}</option>`).join('')}</select></label></div>
    <p>${g.opener?'Остатки после блайндов и анте, до рейза. Сначала BB и '+g.opener+'.':blinds?'Остатки стеков после блайндов и анте. Первые два места — SB и BB.':'Стеки до ставки, без банка. Только вы и соперник участвуете в раздаче.'} Укажите 0 для мест без выплат.</p>
    <div class="triple">${g.stacks.map((v,i)=>field((g.opener?['Остаток BB','Остаток '+g.opener]:blinds?['Остаток SB','Остаток BB']:['Ваш стек','Соперник'])[i]||'Игрок '+(i+1),'s'+i,v)).join('')}</div>
    <div class="triple">${g.prizes.map((v,i)=>field((i+1)+' место','p'+i,v,'$')).join('')}</div></div>`:
    `<details class="rake" ${g.rake?'open':''}><summary>Рейк и лимит комиссии</summary>
    <div class="money">${field('Рейк','rake',g.rake||0,'%')}${field('Лимит на банк','cap',g.cap||0)}</div>
    <p>Укажите условия своего стола. Рейк 0% отключает комиссию. Лимит 0 снимает ограничение суммы.</p></details>`;

}
function resizeField(g,n){
  if(g.bounties)g.bounties=Array.from({length:n},(_,i)=>g.bounties[i]??0);
  g.stacks=g.stacks.slice(0,n);g.prizes=g.prizes.slice(0,n);
  while(g.stacks.length<n){g.stacks.push(15);g.prizes.push(0);}
}
function betAnalysis(g,r,d){
  const limit=g.mtt?Math.min(g.stacks[0],g.stacks[1]):1e6;
  const sizes=[...new Set([.25,.5,.75,1,1.5,2].map(k=>+(g.pot*k).toFixed(4)).concat(g.bet,g.mtt?limit:[]))].filter(v=>v>0&&v<=limit).sort((a,b)=>a-b);
  return `<details class="whatIf" ${g.mtt?'open':''}><summary>Если соперник поставит больше или меньше</summary>
    <table><thead><tr><th>Ставка</th><th>Порог</th><th>EV колла</th></tr></thead><tbody>
    ${sizes.map(bet=>{
      const v=bet===g.bet?d:P.decision({...g,bet},r);
      return `<tr class="${bet===g.bet?'chosen':''}"><td>${btn(num(bet,2)+' BB','setBet:'+bet,'','flat')}</td><td>${pct(v.threshold)}</td><td class="${valueClass(v.ev)}">${signed(v.ev)}${unit(g)}</td></tr>`;
    }).join('')}</tbody></table>
    <p>Нажмите на ставку для пересчёта. Диапазон во всех строках одинаковый.</p></details>`;
}
function showDialog(title,content,cls=''){
  const dialog=$('dialog');
  dialog.className=cls;
  dialog.innerHTML=`<div class="between"><h2>${title}</h2><button aria-label="Закрыть" class="flat" data-act="close">${icon('close')}</button></div>${content}`;
  if(!dialog.open)dialog.showModal();
}
function notify(message){
  $('#toast').textContent=message;
  $('#toast').className='shown';
  clearTimeout(notify.timer);
  notify.timer=setTimeout(()=>$('#toast').className='',3000);
}
const tips={
 photos:['Скриншоты и Flow','Сделайте снимок выделенной области (Win + Shift + S) и вставьте его в окно (Ctrl + V). Для разбора укажите карты и суммы вручную. Снимки хранятся локально и не попадают в CSV. Пока открыт PokerStars, закройте полный анализатор. Для заметок предусмотрено отдельное приложение Flow.'],
 eq:['Эквити и диапазоны','Эквити — средняя доля банка при вскрытии. Против одного игрока это вероятность победы плюс половина вероятности дележа. Каждая доступная комбинация соперника в выбранном диапазоне равновероятна. Карты на руках и на столе исключаются. Нажмите на рубашки, чтобы задать конкретную руку.'],
 ev:['Цена колла','Банк P указан до ставки B. После колла в банке P + 2B. Шансы банка равны B / (P + 2B). EV колла в больших блайндах (BB) равняется эквити × (P + 2B) − B. Фолд имеет EV 0 относительно текущего решения. Если в банке 10 BB и соперник ставит 5 BB, нужно 5 / 20 = 25% эквити. При рейке из итогового банка вычитается комиссия с учётом лимита. Ставка, которую не уравняли, в комиссию не входит. Рейзы и последующие ставки исключены.'],
 icm:['Турниры и ICM','Модель ICM переводит стеки в ожидаемые выплаты. Шанс первого места равен доле фишек. Для каждого следующего места учитываются все возможные наборы победителей и оставшиеся фишки. Поддерживается от 2 до 10 стеков. Для каждого исхода вычисляем выплату и сравниваем с фолдом. Порог эквити учитывает текущую вероятность дележа. В турнире возможен прибыльный по фишкам, но убыточный по деньгам колл. Режим PKO в анализе раздачи отдельно учитывает выплаты за выбивание и оценивает будущие баунти по доле фишек. Разница в уровне игры не учитывается.'],
 solver:['Как работает солвер','На ривере можно задать до трёх размеров ставки. В режиме двух улиц доступен один размер на каждой. Соперник начинает каждую улицу с чека. Вы в позиции (IP) выбираете чек или одну из заданных ставок. Соперник (OOP) отвечает фолдом или коллом. В отдельном режиме ривера можно включить чек-рейз одного размера и задать ответ части диапазона. Алгоритм минимизации сожаления (CFR с отсечением отрицательных значений) уточняет стратегии обеих сторон и усредняет их с линейными весами. Сумма выгод от лучших односторонних отклонений показывает остаточную ошибку равновесия в этой модели. Для ICM и зависящего от ставки рейка игра не имеет постоянной суммы, сходимость не гарантирована.'],
 raises:['3-бет и 4-бет','После открытия BTN или SB большой блайнд может сбросить, уравнять, повысить или пойти олл-ин. Задайте полную сумму каждого повышения. Размер 0 отключает обычное повышение. На любой колл модель открывает оставшиеся карты без дальнейших ставок. Частоты и EV зависят от этого допущения. Выберите решение в списке над матрицей для разбора ответа соперника.'],
 resteal:['Рестил с BB','Задайте позицию, размер рейза и диапазон открытия. Банк и стеки указываются после обязательных взносов до рейза. При открытии с BTN малый блайнд сбрасывает. BB может сделать пуш или фолд, открывший игрок — колл или фолд. Сравнение размеров сохраняет исходный диапазон открытия и пересчитывает обе стратегии с учётом фиксации.'],
 push:['Пуш или фолд','Стеки задаются после блайндов и анте. SB выбирает пуш или фолд. BB выбирает колл или фолд. Для двух стратегий используется CFR+, для фиксированного диапазона рассчитывается лучший ответ. Учитываются блокеры и все возможные борды. В кэше рейк действует при колле. В турнире можно включить PKO.'],
 ranges:['Свои диапазоны','Создайте диапазон в разделе «Тренажёр → Диапазоны» или сохраните его прямо из окна выбора рук. Из «Пуш или фолд» в библиотеку попадут руки с частотой действия от 50%. Полные частоты обеих сторон доступны в CSV. Для проверки памяти нажмите «Тренировка» напротив названия.'],
 stats:['Точность расчётов','От флопа до ривера перебираются все совместимые комбинации и варианты борда. До флопа анализатор проводит 120 000 воспроизводимых симуляций. В «Эквити 2–6 игроков» для двоих и в «Пуш или фолд» эквити точное с префлопа. Для трёх и более игроков применяется симуляция. Интервал ± для EV — приближённая 95%-ная погрешность симуляции, без учёта ошибок в выборе диапазона. Все данные сохраняются только в данном браузере.']
};
function help(key){
 const entries=key?[tips[key]]:Object.values(tips);
 showDialog(key?entries[0][0]:'Справка',entries.map(([title,body])=>`${key?'':'<h3>'+title+'</h3>'}<p>${body}</p>`).join(''));
}
