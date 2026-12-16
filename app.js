const canvas=document.getElementById('chart'),ctx=canvas.getContext('2d');
let series=[];
function draw(){const r=canvas.getBoundingClientRect(),d=window.devicePixelRatio||1;canvas.width=r.width*d;canvas.height=r.height*d;ctx.setTransform(d,0,0,d,0,0);const w=r.width,h=r.height,p=8,min=Math.min(...series),max=Math.max(...series)+Math.max(1e-10,Math.abs(Math.max(...series))*1e-9);ctx.strokeStyle='#203752';ctx.lineWidth=1;for(let i=1;i<4;i++){ctx.beginPath();ctx.moveTo(0,h*i/4);ctx.lineTo(w,h*i/4);ctx.stroke()}if(series.length<2||w<20||h<20)return;const pts=series.map((v,i)=>({x:p+i*(w-2*p)/(series.length-1),y:h-p-(v-min)/(max-min)*(h-2*p)}));const g=ctx.createLinearGradient(0,0,0,h);g.addColorStop(0,'#00d9e833');g.addColorStop(1,'#00d9e800');ctx.beginPath();pts.forEach((q,i)=>i?ctx.lineTo(q.x,q.y):ctx.moveTo(q.x,q.y));ctx.lineTo(w-p,h);ctx.lineTo(p,h);ctx.closePath();ctx.fillStyle=g;ctx.fill();ctx.beginPath();pts.forEach((q,i)=>i?ctx.lineTo(q.x,q.y):ctx.moveTo(q.x,q.y));ctx.strokeStyle='#27d7dc';ctx.lineWidth=2.3;ctx.stroke()}
draw();window.addEventListener('resize',draw);
document.querySelectorAll('.nav').forEach(b=>b.addEventListener('click',()=>{document.querySelectorAll('.nav').forEach(x=>x.classList.toggle('active',x===b));document.querySelectorAll('.tab').forEach(x=>x.classList.toggle('active',x.id===b.dataset.tab));window.scrollTo({top:0,behavior:'smooth'});requestAnimationFrame(draw)}));
const ids=['bitcoin','ethereum','solana','ripple','binancecoin'];
const asset=document.getElementById('asset'), period=document.getElementById('period');
const status=document.querySelector('.live'), stamp=document.querySelector('.chartlabels span:last-child');
const price=document.getElementById('price'), change=document.querySelector('.change');
let request=0, controller, records=[];
const money=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:6}).format(n);
async function load(){
 const seq=++request; controller?.abort(); controller=new AbortController();
 series=[];draw();price.textContent='—';change.textContent='—';status.textContent='ЗАГРУЗКА';stamp.textContent='Ожидание данных';
 for(const id of ['trend','volatility','volume'])document.getElementById(id).textContent='—';
 document.getElementById('resultTitle').textContent='Исторические данные';document.getElementById('resultText').textContent='Загрузка истории цен…';
 const timer=setTimeout(()=>controller.abort(),15000);
 try{
 const days=parseInt(period.value);const url='https://api.coingecko.com/api/v3/coins/'+ids[asset.selectedIndex]+'/market_chart?vs_currency=usd&days='+days;
 const r=await fetch(url,{signal:controller.signal,cache:'no-store'});if(!r.ok)throw Error('HTTP '+r.status);
 const data=await r.json();if(seq!==request)return;
 const points=data.prices;if(!Array.isArray(points)||points.length<2||!points.every(p=>Array.isArray(p)&&Number.isFinite(p[0])&&Number.isFinite(p[1])&&p[1]>0))throw Error('Invalid data');
 series=points.map(p=>p[1]);draw();price.textContent=money(series.at(-1));
 const delta=(series.at(-1)/series[0]-1)*100;change.textContent=(delta>=0?'+':'')+delta.toFixed(2)+'%';change.style.color=delta<0?'#f59e9e':'#27d7dc';
 status.textContent='ИСТОРИЯ ЦЕН';stamp.textContent=new Date(points.at(-1)[0]).toLocaleString('ru-RU');
 document.getElementById('resultText').textContent='Данные получены. Нажми «Разобрать график» для описания прошлого периода.';
 }catch(e){if(seq!==request)return;status.textContent='НЕТ ДАННЫХ';stamp.textContent='Ошибка загрузки';document.getElementById('resultText').textContent='Источник недоступен. Проверь интернет и попробуй снова, изменив период.';}finally{clearTimeout(timer)}
}
asset.addEventListener('change',load);period.addEventListener('change',load);
document.getElementById('analyse').addEventListener('click',()=>{
 if(series.length<2){load();return;}
 const delta=(series.at(-1)/series[0]-1)*100;
 const returns=series.slice(1).map((v,i)=>Math.log(v/series[i]));const mean=returns.reduce((a,b)=>a+b,0)/returns.length;
 const vol=Math.sqrt(returns.reduce((a,b)=>a+(b-mean)**2,0)/returns.length)*100;
 document.getElementById('resultTitle').textContent='Описание прошлого периода';
 document.getElementById('resultText').textContent=`Изменение цены за выбранный период: ${delta.toFixed(2)}%. Это историческое наблюдение, не прогноз.`;
 document.getElementById('trend').textContent=delta>0?'Цена выросла':delta<0?'Цена снизилась':'Без изменения';
 document.getElementById('volatility').textContent=vol.toFixed(2)+'% / отсчёт';document.getElementById('volume').textContent=series.length;
 records.unshift({asset:asset.value,period:period.value,time:new Date().toLocaleString('ru-RU')});
 document.getElementById('historyCount').textContent='Учебных разборов: '+records.length;
 const list=document.getElementById('historyList');list.className='';list.replaceChildren();for(const x of records){const div=document.createElement('div');div.className='setting';div.textContent=x.asset+' · '+x.period+' · '+x.time;list.append(div);}
});
load();setInterval(()=>{if(!document.hidden)load()},300000);
const answers={'Что такое волатильность?':'Волатильность — это мера того, насколько сильно и быстро меняется цена за выбранный период. Высокая волатильность означает более крупные колебания, но не указывает сама по себе направление движения.','Как читать свечной график?':'Свеча обычно показывает цену открытия, закрытия, максимум и минимум за выбранный интервал. Тело отражает разницу между открытием и закрытием, а тени — диапазон колебаний.','Что такое RSI?':'RSI — индикатор относительной силы, который оценивает скорость и величину недавних изменений цены. Его часто используют как один из нескольких признаков, но он не предсказывает рынок самостоятельно.'};
document.querySelectorAll('.suggestions button').forEach(b=>b.addEventListener('click',()=>{document.getElementById('chatReply').textContent=answers[b.textContent]}));
document.getElementById('chatForm').addEventListener('submit',e=>{e.preventDefault();const q=document.getElementById('chatInput').value.trim();if(!q)return;document.getElementById('chatReply').textContent='Это локальный демонстрационный интерфейс без подключённой языковой модели. На следующем этапе можно добавить безопасного учебного помощника для объяснения рыночных понятий. Твой вопрос: '+q;document.getElementById('chatInput').value=''});
if('serviceWorker'in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
