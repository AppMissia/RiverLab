// Only the review application includes this editor. Card values are confirmed
// by the player. Live Flow has neither this code nor a poker engine.
function editShot(row,{odds,update,status}){
  const cards=(row.cards||[]).slice();
  let tournament=!!row.mtt;
  const box=$('#shotCards');
  let suggested=null;
  if(!cards.length)readLabCards(row.image).then(value=>{
    if(value&&box.isConnected&&!cards.length){suggested=value;draw();}
  }).catch(()=>{}); // Unrecognised images can always be transcribed by hand.
  async function confirmScan({chosen,amounts}){
    const values={};
    if(chosen.length)values.cards=chosen;
    for(const [key,value] of Object.entries(amounts))values[key]=String(+value.toPrecision(12));
    if(!await update(values)||!box.isConnected)return false;
    if(chosen.length)cards.splice(0,cards.length,...chosen);
    if(values.pot)$('#flowPot').value=values.pot;
    if(values.bet)$('#flowBet').value=values.bet;
    draw();odds();status('Данные снимка сохранены');
    return true;
  }
  function draw(){
    const enough=[2,5,6,7].includes(cards.length);
    const prompt=cards.length<2?'Укажите две карты на руках':cards.length===2?'Префлоп или добавьте флоп':cards.length<5?'Заполните три карты флопа':street(cards.length-2);
    const slots=(start,len)=>Array.from({length:len},(_,i)=>{
      const n=start+i;
      return `<button data-slot="${n}" aria-label="Карта ${n+1}" ${n>=cards.length?'disabled':''}>${cards[n]==null?'·':short(cards[n])}</button>`;
    }).join('');
    box.innerHTML=`<button id="scanPhoto" class="full">${icon('picture')}Распознать карты и суммы</button><div class="between shotFormat"><label>Формат</label><div class="segments"><button class="${!tournament?'selected':''}" data-type="0">Кэш</button><button class="${tournament?'selected':''}" data-type="1">Турнир</button></div></div>
    ${!cards.length&&suggested?`<button id="suggestShot" class="full">Вставить карты RiverLab ${handText(suggested)}</button>`:''}
    <div class="shotSlots"><div><label>Ваша рука</label><div>${slots(0,2)}</div></div><div><label>Борд</label><div>${slots(2,5)}</div></div></div>
    <div class="between pickHint"><span>${prompt}</span><button class="flat" id="undoShot" ${!cards.length?'disabled':''}>${icon('undo',15)}Назад</button></div>
    <div class="shotDeck">${[0,1,2,3].map(s=>Array.from({length:13},(_,i)=>{
      const c=(12-i)*4+s;
      return `<button data-pick="${c}" aria-label="${rank(c)} ${suitNames[s]}" ${cards.includes(c)||cards.length>=7?'disabled':''}>${short(c)}</button>`;
    }).join('')).join('')}</div>
    <p>Нажмите на карты в колоде по порядку. ${tournament?'После переноса проверьте стеки и выплаты ICM.':'После переноса задайте диапазон соперника и условия рейка.'}</p>
    <button class="primary full" id="analyzeShot" ${enough?'':'disabled'}>Открыть в анализе ${icon('next')}</button>`;
  }
  draw();
  box.onclick=async e=>{
    const b=e.target.closest('button');if(!b||b.disabled)return;
    const {pick,slot,type}=b.dataset;
    if(b.id==='scanPhoto')return scanPhoto(cards,confirmScan);
    if(b.id==='analyzeShot'){
      const amounts=odds();
      if(!amounts){status('Укажите банк до ставки и размер ставки в BB.',true);return;}
      const next={...defaults(),...amounts,hero:cards.slice(0,2),board:cards.slice(2),mtt:tournament,shot:row.id};
      if(tournament){next.stacks=[0,0];next.prizes=[0,0];}
      if(!await update({cards:[...cards],mtt:tournament,opened:true}))return;
      review=null;graph=0;openGame(next);
      return;
    }
    if(b.id==='suggestShot')cards.push(...suggested);
    else if(type!=null)tournament=!!+type;
    else if(pick!=null)cards.push(+pick);
    else if(slot!=null)cards.splice(+slot,1);
    else if(b.id==='undoShot')cards.pop();
    draw();update({cards:[...cards],mtt:tournament});
  };
}
const shots=createFlow({open:()=>location.hash='flow',edit:editShot});
