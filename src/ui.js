const $=s=>document.querySelector(s);
const P=Poker;
const paths={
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
function stakes(g,sol=false){
  return `<div class="money">${field('Банк до ставки','pot',g.pot)}${field(sol?'Ваша ставка':'Ставка соперника','bet',g.bet)}</div>
  ${g.mtt?`<div class="mtt"><h3>Финальный стол · 3 игрока ${info('icm','Что такое ICM')}</h3><p>Стеки до ставки, без банка. Третий игрок уже сбросил карты.</p>
  <div class="triple">${g.stacks.map((v,i)=>field(['Ваш стек','Соперник','Третий'][i],'s'+i,v)).join('')}</div>
  <div class="triple">${g.prizes.map((v,i)=>field((i+1)+' место','p'+i,v,'$')).join('')}</div></div>`:''}`;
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
 eq:['Эквити и диапазоны','Эквити — средняя доля банка при вскрытии. Против одного игрока это вероятность победы плюс половина вероятности дележа. Каждая доступная комбинация соперника в выбранном диапазоне равновероятна. Карты на руках и на столе исключаются. Нажмите на рубашки, чтобы задать конкретную руку.'],
 ev:['Цена колла','Банк P указан до ставки B. После колла в банке P + 2B. Шансы банка равны B / (P + 2B). EV колла в больших блайндах (BB) равняется эквити × (P + 2B) − B. Фолд имеет EV 0 относительно текущего решения. Если в банке 10 BB и соперник ставит 5 BB, нужно 5 / 20 = 25% эквити. Модель исключает рейк, рейзы и последующие ставки.'],
 icm:['Турниры и ICM','Модель ICM переводит стеки в ожидаемые выплаты. Шанс первого места равен доле фишек. Для второго места учитываются все возможные победители и оставшиеся фишки. Для каждого исхода вычисляем выплату и сравниваем с фолдом. Порог эквити учитывает текущую вероятность дележа. В турнире возможен прибыльный по фишкам, но убыточный по деньгам колл. Баунти и разница в уровне игры не учтены.'],
 solver:['Как работает солвер','Игра на ривере после чека соперника. Вы в позиции (IP) выбираете чек или ставку. Соперник (OOP) отвечает фолдом или коллом. Алгоритм минимизации сожаления (CFR с отсечением отрицательных значений) уточняет стратегии обеих сторон и усредняет их с линейными весами. Сумма выгод от лучших односторонних отклонений показывает остаточную ошибку равновесия в этой модели. Для ICM игра не имеет постоянной суммы, сходимость не гарантирована.'],
 stats:['Точность расчётов','От флопа до ривера перебираются все совместимые комбинации и варианты борда. На префлопе используется 120 000 воспроизводимых случайных раздач. Интервал ± для EV — приближённая 95%-ная погрешность симуляции, без учёта ошибок в выборе диапазона. Все данные сохраняются только в данном браузере.']
};
function help(key){
 const entries=key?[tips[key]]:Object.values(tips);
 showDialog(key?entries[0][0]:'Справка',entries.map(([title,body])=>`${key?'':'<h3>'+title+'</h3>'}<p>${body}</p>`).join(''));
}
