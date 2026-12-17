const canvas=document.getElementById('chart'),ctx=canvas.getContext('2d');
let series=[], candles=[];
const mode=document.getElementById("chartMode");
function getSaved(k,d){try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}}
function save(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{}}
mode.value=getSaved("chartMode","candles");mode.onchange=()=>{save("chartMode",mode.value);draw()};
let times=[], selected=-1;
let viewCount=60, offset=0;
function draw(){const all=[series,candles,times];const end=Math.max(2,series.length-offset),start=Math.max(0,end-viewCount);[series,candles,times]=all.map(a=>a.slice(start,end));try{render()}finally{[series,candles,times]=all}}
function clamp(){offset=Math.max(0,Math.min(offset,Math.max(0,series.length-viewCount)));selected=-1;draw()}
const fingers=new Map();let pinch=0,carry=0;
canvas.addEventListener('pointerdown',e=>{canvas.setPointerCapture(e.pointerId);fingers.set(e.pointerId,e.clientX);carry=0;if(fingers.size===2)pinch=Math.abs([...fingers.values()][0]-[...fingers.values()][1])});
canvas.addEventListener('pointermove',e=>{if(!fingers.has(e.pointerId))return;const dx=e.clientX-fingers.get(e.pointerId);fingers.set(e.pointerId,e.clientX);if(fingers.size===2){const d=Math.abs([...fingers.values()][0]-[...fingers.values()][1]);if(pinch>10&&d>10){viewCount=Math.max(10,Math.min(720,Math.round(viewCount*pinch/d)));pinch=d;clamp()}}else{carry+=dx*viewCount/Math.max(1,canvas.clientWidth-80);const n=Math.trunc(carry);if(n){offset+=n;carry-=n;clamp()}}});
for(const ev of ['pointerup','pointercancel'])canvas.addEventListener(ev,e=>{fingers.delete(e.pointerId);pinch=0});
canvas.addEventListener('click',e=>{const end=series.length-offset,start=Math.max(0,end-viewCount),r=canvas.getBoundingClientRect();const i=Math.max(start,Math.min(end-1,start+Math.round((e.clientX-r.left-8)/(r.width-80)*(end-start-1))));if(!candles[i])return;document.getElementById('pointInfo').textContent=new Date(times[i]).toLocaleString('ru-RU')+' · O/H/L/C: '+candles[i].map(money).join(' / ')});
document.getElementById('latest').onclick=()=>{offset=0;clamp()};document.getElementById('zoomIn').onclick=()=>{viewCount=Math.max(10,Math.round(viewCount/1.5));clamp()};document.getElementById('zoomOut').onclick=()=>{viewCount=Math.min(720,Math.round(viewCount*1.5));clamp()};
function render(){const r=canvas.getBoundingClientRect(),d=window.devicePixelRatio||1;canvas.width=r.width*d;canvas.height=r.height*d;ctx.setTransform(d,0,0,d,0,0);const w=r.width,h=r.height,L=8,R=w-72,T=12,B=h-25;if(series.length<2||R<L||B<T)return;const min=Math.min(...(mode.value==="candles"&&candles.length?candles.map(c=>c[2]):series)),max=Math.max(...(mode.value==="candles"&&candles.length?candles.map(c=>c[1]):series)),span=max-min||Math.max(max*.01,1e-8);const y=v=>B-(v-min)/span*(B-T),x=i=>L+i*(R-L)/(series.length-1);ctx.font='10px sans-serif';ctx.fillStyle='#9bb3ca';ctx.strokeStyle='#203752';for(let i=0;i<5;i++){const v=min+span*i/4,yy=y(v);ctx.beginPath();ctx.moveTo(L,yy);ctx.lineTo(R,yy);ctx.stroke();ctx.fillText(v.toLocaleString('en-US',{maximumSignificantDigits:5}),R+4,yy+3)}if(mode.value==='candles'){candles.forEach((c,i)=>{const xx=x(i),bw=Math.max(1,Math.min(12,(R-L)/series.length*.65));ctx.strokeStyle=ctx.fillStyle=c[3]>=c[0]?'#3bd7a3':'#ed7979';ctx.beginPath();ctx.moveTo(xx,y(c[1]));ctx.lineTo(xx,y(c[2]));ctx.stroke();ctx.fillRect(xx-bw/2,Math.min(y(c[0]),y(c[3])),bw,Math.max(1,Math.abs(y(c[0])-y(c[3]))));});}else{ctx.beginPath();series.forEach((v,i)=>i?ctx.lineTo(x(i),y(v)):ctx.moveTo(x(i),y(v)));ctx.strokeStyle='#27d7dc';ctx.lineWidth=2;ctx.stroke();}ctx.fillStyle='#9bb3ca';if(times.length){const fmt=t=>Number(period.value)<1?new Date(t).toLocaleTimeString('ru-RU'):new Date(t).toLocaleDateString('ru-RU',{day:'2-digit',month:'2-digit'});ctx.fillText(fmt(times[0]),L,h-5);ctx.fillText(fmt(times.at(-1)),R-30,h-5)}if(selected>=0&&selected<series.length){ctx.beginPath();ctx.moveTo(x(selected),T);ctx.lineTo(x(selected),B);ctx.strokeStyle='#91b8cc';ctx.stroke();ctx.beginPath();ctx.arc(x(selected),y(series[selected]),4,0,Math.PI*2);ctx.fillStyle='#27d7dc';ctx.fill()}}
window.addEventListener('resize',draw);
document.querySelectorAll('.nav').forEach(b=>b.addEventListener('click',()=>{document.querySelectorAll('.nav').forEach(x=>x.classList.toggle('active',x.dataset.tab===b.dataset.tab));document.querySelectorAll('.tab').forEach(x=>x.classList.toggle('active',x.id===b.dataset.tab));window.scrollTo({top:0,behavior:'smooth'});requestAnimationFrame(draw)}));
const ids=['bitcoin','ethereum','solana','ripple','binancecoin','cardano','dogecoin','litecoin','avalanche-2','chainlink','polkadot','stellar'];
const asset=document.getElementById('asset'), period=document.getElementById('period');
const status=document.querySelector('.live'), stamp=document.querySelector('.chartlabels span:last-child');
const price=document.getElementById('price'), change=document.querySelector('.change');
let request=0, controller, records=getSaved("history09",[]), pending, cache=new Map();
const money=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:2}).format(n);
async function load(){
 const seq=++request; controller?.abort(); controller=new AbortController();
 series=[];candles=[];times=[];selected=-1;offset=0;document.getElementById("pointInfo").textContent="";draw();price.textContent='—';change.textContent='—';status.dataset.state='loading';status.textContent='ЗАГРУЗКА';stamp.textContent='Ожидание данных';
 for(const id of ['delta','trend','volatility','volume','rsi','macd','ema'])document.getElementById(id).textContent='—';
 document.getElementById('bigDelta').textContent='—';document.getElementById('resultAsset').textContent='—';document.getElementById('trendPanel').dataset.trend='';document.getElementById('resultTitle').textContent='Исторические данные';document.getElementById('resultText').textContent='Загрузка истории цен…';
 const own=controller; const timer=setTimeout(()=>own.abort(),15000);
 try{
 const days=Number(period.value), minutes=Math.round(days*1440); const interval=minutes===3?1:minutes;
 const pair=asset.value.split(' / ')[0]+'USD';
 const response=await fetch('https://api.kraken.com/0/public/OHLC?pair='+encodeURIComponent(pair)+'&interval='+interval,{signal:own.signal,cache:'no-store'});
 if(!response.ok)throw Error('HTTP '+response.status);const payload=await response.json();if(payload.error?.length)throw Error(payload.error.join(', '));
 const rows=Object.entries(payload.result).find(([k,v])=>k!=='last'&&Array.isArray(v))?.[1];if(!rows)throw Error('No data');
 let recent=rows.slice(0,-1);if(minutes===3){const groups=new Map();for(const r of recent){const k=Math.floor(Number(r[0])/180)*180;const g=groups.get(k)||[];g.push(r);groups.set(k,g)}recent=[...groups].filter(([k,g])=>g.length===3&&g.every((r,i)=>Number(r[0])===k+i*60)).map(([k,g])=>[k,g[0][1],Math.max(...g.map(r=>Number(r[2]))),Math.min(...g.map(r=>Number(r[3]))),g[2][4],0,g.reduce((a,r)=>a+Number(r[6]),0)])}if(recent.length<2)throw Error('Not enough data');
 const data={prices:recent.map(r=>[Number(r[0])*1000,Number(r[4])])};
 const nextCandles=recent.map(r=>r.slice(1,5).map(Number));
 if(seq!==request)return;
 const points=data.prices;if(!Array.isArray(points)||points.length<2||!points.every(p=>Array.isArray(p)&&Number.isFinite(p[0])&&Number.isFinite(p[1])&&p[1]>0))throw Error('Invalid data');
 candles=nextCandles;times=points.map(p=>p[0]);series=points.map(p=>p[1]);draw();price.textContent=money(series.at(-1));
 const delta=(series.at(-1)/series[0]-1)*100;change.textContent=(delta>=0?'+':'')+delta.toFixed(2)+'%';change.style.color=delta<0?'#f59e9e':'#27d7dc';
 status.dataset.state='ok';status.textContent='KRAKEN';stamp.textContent=new Date(points.at(-1)[0]+interval*60000).toLocaleString('ru-RU');
 document.getElementById('resultText').textContent='Публичные закрытые свечи загружены. Нажми «Анализировать рынок» для описания прошлого периода.';
 }catch(e){if(seq!==request)return;status.dataset.state='error';status.textContent='НЕТ ДАННЫХ';stamp.textContent='Ошибка загрузки';document.getElementById('resultText').textContent='Котировки недоступны. Проверь интернет или выбери другой актив.';}finally{clearTimeout(timer)}
}
function schedule(){save("period09",period.value);save("asset09",asset.value);document.getElementById('trendPanel').dataset.trend='';for(const id of ['bigDelta','resultAsset','trend','delta','rsi','macd','ema','volatility','volume'])document.getElementById(id).textContent='—';document.getElementById('resultTitle').textContent='Исторические данные';clearTimeout(pending);++request;controller?.abort();series=[];candles=[];times=[];draw();status.textContent='ЗАГРУЗКА';price.textContent='—';change.textContent='—';load()} asset.addEventListener('change',schedule);period.addEventListener('change',schedule);
document.getElementById('analyse').addEventListener('click',()=>{
 if(series.length<2){document.getElementById('resultText').textContent='Дождись загрузки данных и повтори анализ.';return;}
 const delta=(series.at(-1)/series[0]-1)*100;
 const returns=series.slice(1).map((v,i)=>Math.log(v/series[i]));const mean=returns.reduce((a,b)=>a+b,0)/returns.length;
 const vol=Math.sqrt(returns.reduce((a,b)=>a+(b-mean)**2,0)/returns.length)*100;
 document.getElementById('resultTitle').textContent='Описание прошлого периода';
 document.getElementById('resultText').textContent=`Изменение цены за выбранный период: ${delta.toFixed(2)}%. Это описание закрытых свечей, не прогноз.`;
 document.getElementById('delta').textContent=delta.toFixed(2)+'%'; const trend=Math.abs(delta)<1?'Боковой':delta>0?'Восходящий':'Нисходящий';
 document.getElementById('trendPanel').dataset.trend=trend;document.getElementById('trend').textContent=trend==='Восходящий'?'Рост в прошлом':trend==='Нисходящий'?'Снижение в прошлом':'— БОКОВОЙ';document.getElementById('bigDelta').textContent=delta.toFixed(2)+'%';document.getElementById('resultAsset').textContent=asset.value;document.getElementById('resultTitle').textContent=trend+' тренд (история)';
 const ema=(a,n)=>{if(a.length<n)return [];let v=a.slice(0,n).reduce((x,y)=>x+y,0)/n;const out=[v];for(const z of a.slice(n)){v+=(z-v)*2/(n+1);out.push(v)}return out};
 const e20=ema(series,20);document.getElementById('ema').textContent=e20.length?money(e20.at(-1)):'Мало данных';
 const a=ema(series,12),b=ema(series,26);const m=b.map((v,i)=>a[i+14]-v),sig=ema(m,9);document.getElementById('macd').textContent=sig.length?money(m.at(-1))+' / '+money(sig.at(-1)):'Мало данных';
 if(series.length>=15){let g=0,l=0;for(let i=1;i<=14;i++){const d=series[i]-series[i-1];g+=Math.max(d,0)/14;l+=Math.max(-d,0)/14}for(let i=15;i<series.length;i++){const d=series[i]-series[i-1];g=(13*g+Math.max(d,0))/14;l=(13*l+Math.max(-d,0))/14}document.getElementById('rsi').textContent=(l===0?(g===0?50:100):100-100/(1+g/l)).toFixed(1)}else document.getElementById('rsi').textContent='Мало данных';
 document.getElementById('resultText').textContent+= ' Боковым условно считается изменение менее 1% по модулю. Индикаторы рассчитаны по доступным отсчётам, не обязательно дневным.';
 document.getElementById('volatility').textContent=vol.toFixed(2)+'% / отсчёт';document.getElementById('volume').textContent=series.length;
 records.unshift({asset:asset.value,period:period.selectedOptions[0].textContent,time:new Date().toLocaleString('ru-RU')}); records=records.slice(0,200);save("history09",records);renderHistory();
 document.getElementById('historyCount').textContent='Учебных разборов: '+records.length;
 const list=document.getElementById('historyList');list.className='';list.replaceChildren();for(const x of records){const div=document.createElement('div');div.className='setting';div.textContent=x.asset+' · '+x.period+' · '+x.time;list.append(div);}
});

const answers={'Что такое волатильность?':'Волатильность — это мера того, насколько сильно и быстро меняется цена за выбранный период. Высокая волатильность означает более крупные колебания, но не указывает сама по себе направление движения.','Как читать свечной график?':'Свеча обычно показывает цену открытия, закрытия, максимум и минимум за выбранный интервал. Тело отражает разницу между открытием и закрытием, а тени — диапазон колебаний.','Что такое RSI?':'RSI — индикатор относительной силы, который оценивает скорость и величину недавних изменений цены. Его часто используют как один из нескольких признаков, но он не предсказывает рынок самостоятельно.'};
document.querySelectorAll('.suggestions button').forEach(b=>b.addEventListener('click',()=>{document.getElementById('chatReply').textContent=answers[b.textContent]}));
document.getElementById('chatForm').addEventListener('submit',e=>{e.preventDefault();const q=document.getElementById('chatInput').value.trim();if(!q)return;document.getElementById('chatReply').textContent='Это локальный демонстрационный интерфейс без подключённой языковой модели. На следующем этапе можно добавить безопасного учебного помощника для объяснения рыночных понятий. Твой вопрос: '+q;document.getElementById('chatInput').value=''});
if('serviceWorker'in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));


const intervals=[['1 минута',1/1440],['3 минуты',3/1440],['15 минут',15/1440],['1 час',1/24],['1 день',1],['1 неделя',7]];
period.replaceChildren(...intervals.map(([label,value])=>new Option(label,String(value))));period.value=getSaved('period09','1');asset.value=getSaved('asset09','BTC / USD');
const controls=document.getElementById('analysisControls');
for(const original of [asset,period]){const label=document.createElement('label');label.textContent=original===asset?'Криптовалюта':'Период истории';const copy=original.cloneNode(true);copy.removeAttribute('id');copy.value=original.value;label.append(copy);controls.append(label);copy.addEventListener('change',()=>{original.value=copy.value;original.dispatchEvent(new Event('change'));});original.addEventListener('change',()=>copy.value=original.value);}
function renderHistory(){document.getElementById('historyCount').textContent='Учебных разборов: '+records.length;const list=document.getElementById('historyList');if(!records.length)return;list.className='';list.replaceChildren();for(const x of records){const div=document.createElement('div');div.className='setting';div.textContent=x.asset+' · '+x.period+' · '+x.time;list.append(div);}}
const bar=document.getElementById('intervalBar');
const shortLabels=['1м','3м','15м','1ч','1д','1н'];
for(const [i,opt] of Array.from(period.options).entries()){const b=document.createElement('button');b.type='button';b.textContent=shortLabels[i];b.title=opt.textContent;b.dataset.value=opt.value;b.onclick=()=>{period.value=opt.value;period.dispatchEvent(new Event('change'))};bar.append(b)}
function syncBar(){for(const b of bar.children){b.classList.toggle('chosen',b.dataset.value===period.value);b.setAttribute('aria-pressed',String(b.dataset.value===period.value))}}
period.addEventListener('change',syncBar);syncBar();
document.getElementById('refreshData').onclick=load;
document.querySelector('.avatar').onclick=()=>document.querySelector('.bottomnav [data-tab="profile"]').click();
renderHistory();load();

