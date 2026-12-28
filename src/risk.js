// Heads-up stack collisions at a final table before any forced money.
// Compare the starting prize equity with all-in wins and losses at even odds.
function icmPressure({stacks,prizes,bounties},P){
  P.payoffs({pot:1,bet:Math.min(...stacks),stacks,prizes,mtt:true});
  if(bounties.length!==stacks.length||!bounties.every(x=>Number.isFinite(x)&&x>=0&&x<=1e9))
    throw Error('Проверьте награды за выбивание.');
  const initial=P.icm(stacks,prizes);
  const matrix=stacks.map(()=>stacks.map(()=>null));
  function cell(i,j,w,l){
    const gain=w-initial[i],loss=initial[i]-l;
    const cash=stacks[i]>=stacks[j]?bounties[j]:0;
    const threshold=loss/(gain+loss);
    return {risk:Math.min(stacks[i],stacks[j]),gain,loss,cash,
      factor:gain>1e-9?loss/gain:null,threshold,withKO:loss/(gain+loss+cash)};
  }
  for(let i=0;i<stacks.length;i++)for(let j=0;j<i;j++){
    const risk=Math.min(stacks[i],stacks[j]);
    const outcome=sign=>P.icm(stacks.map((s,k)=>s+(k===i?sign:k===j?-sign:0)*risk),prizes);
    const w=outcome(1),l=outcome(-1);
    matrix[i][j]=cell(i,j,w[i],l[i]);matrix[j][i]=cell(j,i,l[j],w[j]);
  }
  return {initial,matrix};
}

// Normal increments over 100 hands, or iid bootstrap of actual ledger entries.
// The paths are allowed to continue after crossing zero to estimate end results.
function simulateRisk({capital,horizon,rate,sd,history=null}){
  if(!(capital>0&&capital<=1e9))throw Error('Укажите положительный начальный банкролл.');
  if(!Number.isInteger(horizon)||horizon<1||horizon>5000)throw Error('Выберите от 1 до 5 000 шагов.');
  if(history){
    if(history.length<2||!history.every(Number.isFinite))throw Error('Для повторной выборки нужно хотя бы две записи.');
  }else if(!(Number.isFinite(rate)&&Math.abs(rate)<=1e5&&sd>=0&&sd<=1e5))throw Error('Проверьте винрейт и стандартное отклонение.');
  let seed=78311;
  function rand(){seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return ((seed>>>0)+.5)/4294967296;}
  let spare=null;
  function normal(){
    if(spare!==null){const n=spare;spare=null;return n;}
    const rad=Math.sqrt(-2*Math.log(rand())),angle=2*Math.PI*rand();
    spare=rad*Math.sin(angle);
    return rad*Math.cos(angle);
  }
  const paths=3000,steps=Math.min(40,horizon),series=Array.from({length:steps+1},()=>new Float64Array(paths)),dd=new Float64Array(paths);
  let bust=0,negative=0,end=0;
  for(let i=0;i<paths;i++){
    let value=capital,peak=value,low=value,idx=1;
    series[0][i]=value;
    for(let t=1;t<=horizon;t++){
      value+=history?history[Math.floor(rand()*history.length)]:rate+sd*normal();
      peak=Math.max(peak,value);low=Math.min(low,value);
      dd[i]=Math.max(dd[i],peak-value);
      if(t===Math.round(idx*horizon/steps))series[idx++][i]=value;
    }
    end+=value;negative+=+(value<capital);bust+=+(low<=0);
  }
  dd.sort();
  const bands=series.map((v,i)=>{
    v.sort();
    return {t:Math.round(i*horizon/steps),lo:v[150],median:v[1500],hi:v[2849]};
  });
  return {paths,bands,negative:negative/paths,bust:bust/paths,mean:end/paths,dd50:dd[1500],dd95:dd[2849]};
}
if(typeof module!=='undefined')module.exports={icmPressure,simulateRisk};
