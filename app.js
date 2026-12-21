const canvas = document.getElementById('chart'), ctx = canvas.getContext('2d');
let series = [], candles = [];
const mode = document.getElementById("chartMode");
function getSaved(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d } catch { return d } }
function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)) } catch { } }
mode.value = getSaved("chartMode", "candles"); mode.onchange = () => { save("chartMode", mode.value); draw() };
let times = [], selected = -1;
let viewCount = 60, offset = 0;
function draw() {
  const all = [series, candles, times];
  const end = Math.max(2, series.length - offset), start = Math.max(0, end - viewCount);
  [series, candles, times] = all.map(a => a.slice(start, end));
  try { render() } finally { [series, candles, times] = all }
}
function clamp() { offset = Math.max(0, Math.min(offset, Math.max(0, series.length - viewCount))); selected = -1; draw() }
const fingers = new Map(); let pinch = 0, carry = 0;
canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); fingers.set(e.pointerId, e.clientX); carry = 0; if (fingers.size === 2) pinch = Math.abs([...fingers.values()][0] - [...fingers.values()][1]) });
canvas.addEventListener('pointermove', e => {
  if (!fingers.has(e.pointerId)) return;
  const dx = e.clientX - fingers.get(e.pointerId);
  fingers.set(e.pointerId, e.clientX);
  if (fingers.size === 2) {
    const d = Math.abs([...fingers.values()][0] - [...fingers.values()][1]);
    if (pinch > 10 && d > 10) { viewCount = Math.max(10, Math.min(720, Math.round(viewCount * pinch / d))); pinch = d; clamp() }
  } else {
    carry += dx * viewCount / Math.max(1, canvas.clientWidth - 80);
    const n = Math.trunc(carry);
    if (n) { offset += n; carry -= n; clamp() }
  }
});
for (const ev of ['pointerup', 'pointercancel']) canvas.addEventListener(ev, e => { fingers.delete(e.pointerId); pinch = 0 });
canvas.addEventListener('click', e => {
  const end = series.length - offset, start = Math.max(0, end - viewCount), r = canvas.getBoundingClientRect();
  const i = Math.max(start, Math.min(end - 1, start + Math.round((e.clientX - r.left - 8) / (r.width - 80) * (end - start - 1))));
  if (!candles[i]) return;
  document.getElementById('pointInfo').textContent = new Date(times[i]).toLocaleString('ru-RU') + ' · O/H/L/C: ' + candles[i].map(money).join(' / ');
});
document.getElementById('latest').onclick = () => { offset = 0; clamp() };
document.getElementById('zoomIn').onclick = () => { viewCount = Math.max(10, Math.round(viewCount / 1.5)); clamp() };
document.getElementById('zoomOut').onclick = () => { viewCount = Math.min(720, Math.round(viewCount * 1.5)); clamp() };

function render() {
  const r = canvas.getBoundingClientRect(), d = window.devicePixelRatio || 1;
  canvas.width = r.width * d; canvas.height = r.height * d;
  ctx.setTransform(d, 0, 0, d, 0, 0);
  const w = r.width, h = r.height, L = 8, R = w - 72, T = 12, B = h - 25;
  if (series.length < 2 || R < L || B < T) return;
  const min = Math.min(...(mode.value === "candles" && candles.length ? candles.map(c => c[2]) : series));
  const max = Math.max(...(mode.value === "candles" && candles.length ? candles.map(c => c[1]) : series));
  const span = max - min || Math.max(max * .01, 1e-8);
  const y = v => B - (v - min) / span * (B - T);
  const x = i => L + i * (R - L) / (series.length - 1);
  ctx.font = '10px sans-serif';
  ctx.fillStyle = '#9bb3ca';
  ctx.strokeStyle = '#203752';
  for (let i = 0; i < 5; i++) {
    const v = min + span * i / 4, yy = y(v);
    ctx.beginPath(); ctx.moveTo(L, yy); ctx.lineTo(R, yy); ctx.stroke();
    ctx.fillText(v.toLocaleString('en-US', { maximumSignificantDigits: 5 }), R + 4, yy + 3);
  }
  if (mode.value === 'candles') {
    candles.forEach((c, i) => {
      const xx = x(i), bw = Math.max(1, Math.min(12, (R - L) / series.length * .65));
      ctx.strokeStyle = ctx.fillStyle = c[3] >= c[0] ? '#3bd7a3' : '#ed7979';
      ctx.beginPath(); ctx.moveTo(xx, y(c[1])); ctx.lineTo(xx, y(c[2])); ctx.stroke();
      ctx.fillRect(xx - bw / 2, Math.min(y(c[0]), y(c[3])), bw, Math.max(1, Math.abs(y(c[0]) - y(c[3]))));
    });
  } else {
    ctx.beginPath();
    series.forEach((v, i) => i ? ctx.lineTo(x(i), y(v)) : ctx.moveTo(x(i), y(v)));
    ctx.strokeStyle = '#27d7dc'; ctx.lineWidth = 2; ctx.stroke();
  }
  ctx.fillStyle = '#9bb3ca';
  if (times.length) {
    const fmt = t => Number(period.value) < 1 ? new Date(t).toLocaleTimeString('ru-RU') : new Date(t).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' });
    ctx.fillText(fmt(times[0]), L, h - 5);
    ctx.fillText(fmt(times.at(-1)), R - 30, h - 5);
  }
}

window.addEventListener('resize', draw);
document.querySelectorAll('.nav').forEach(b => b.addEventListener('click', () => {
  document.querySelectorAll('.nav').forEach(x => x.classList.toggle('active', x.dataset.tab === b.dataset.tab));
  document.querySelectorAll('.tab').forEach(x => x.classList.toggle('active', x.id === b.dataset.tab));
  window.scrollTo({ top: 0, behavior: 'smooth' });
  requestAnimationFrame(draw);
}));

const asset = document.getElementById('asset'), period = document.getElementById('period');
const status = document.querySelector('.live'), stamp = document.querySelector('.chartlabels span:last-child');
const price = document.getElementById('price'), change = document.querySelector('.change');
let request = 0, controller, records = getSaved("history09", []), pending, cache = new Map();
const money = n => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 }).format(n);

// ===================== INDICATOR CALCULATIONS =====================
function calcEMA(data, period) {
  if (data.length < period) return [];
  const k = 2 / (period + 1);
  let ema = data.slice(0, period).reduce((a, b) => a + b, 0) / period;
  const result = [ema];
  for (let i = period; i < data.length; i++) {
    ema = data[i] * k + ema * (1 - k);
    result.push(ema);
  }
  return result;
}

function calcRSI(data, period = 14) {
  if (data.length < period + 1) return null;
  let gains = 0, losses = 0;
  for (let i = 1; i <= period; i++) {
    const diff = data[i] - data[i - 1];
    if (diff >= 0) gains += diff; else losses -= diff;
  }
  let avgGain = gains / period;
  let avgLoss = losses / period;
  for (let i = period + 1; i < data.length; i++) {
    const diff = data[i] - data[i - 1];
    avgGain = (avgGain * (period - 1) + Math.max(diff, 0)) / period;
    avgLoss = (avgLoss * (period - 1) + Math.max(-diff, 0)) / period;
  }
  if (avgLoss === 0) return avgGain === 0 ? 50 : 100;
  const rs = avgGain / avgLoss;
  return 100 - (100 / (1 + rs));
}

function calcMACD(data) {
  const ema12 = calcEMA(data, 12);
  const ema26 = calcEMA(data, 26);
  if (ema12.length < 26 || ema26.length < 1) return null;
  // Align lengths
  const macdLine = [];
  const offset = data.length - ema26.length;
  for (let i = 0; i < ema26.length; i++) {
    const idx12 = i + (ema12.length - ema26.length);
    macdLine.push(ema12[idx12] - ema26[i]);
  }
  const signal = calcEMA(macdLine, 9);
  if (!signal.length) return null;
  const hist = macdLine[macdLine.length - 1] - signal[signal.length - 1];
  return {
    macd: macdLine[macdLine.length - 1],
    signal: signal[signal.length - 1],
    hist
  };
}

function calcBollinger(data, period = 20, mult = 2) {
  if (data.length < period) return null;
  const slice = data.slice(-period);
  const mean = slice.reduce((a, b) => a + b, 0) / period;
  const variance = slice.reduce((a, b) => a + (b - mean) ** 2, 0) / period;
  const std = Math.sqrt(variance);
  return {
    upper: mean + mult * std,
    middle: mean,
    lower: mean - mult * std,
    price: data[data.length - 1]
  };
}

// ===================== SIGNAL LOGIC =====================
function getVotes(data) {
  const votes = [];
  const last = data[data.length - 1];

  // 1. EMA 9 / 21
  const ema9 = calcEMA(data, 9);
  const ema21 = calcEMA(data, 21);
  let emaVote = 'neutral';
  let emaText = 'Мало данных';
  if (ema9.length && ema21.length) {
    const e9 = ema9[ema9.length - 1];
    const e21 = ema21[ema21.length - 1];
    if (last > e9 && e9 > e21) {
      emaVote = 'up';
      emaText = 'Цена выше EMA9 и EMA21 (бычий)';
    } else if (last < e9 && e9 < e21) {
      emaVote = 'down';
      emaText = 'Цена ниже EMA9 и EMA21 (медвежий)';
    } else {
      emaText = 'Смешанный сигнал EMA';
    }
  }
  votes.push({ name: 'EMA 9/21', vote: emaVote, text: emaText });

  // 2. RSI (14)
  const rsi = calcRSI(data, 14);
  let rsiVote = 'neutral';
  let rsiText = 'Мало данных';
  if (rsi !== null) {
    rsiText = `RSI = ${rsi.toFixed(1)}`;
    if (rsi > 55) { rsiVote = 'up'; rsiText += ' (давление покупателей)'; }
    else if (rsi < 45) { rsiVote = 'down'; rsiText += ' (давление продавцов)'; }
    else { rsiText += ' (нейтральная зона)'; }
  }
  votes.push({ name: 'RSI (14)', vote: rsiVote, text: rsiText });

  // 3. MACD
  const macd = calcMACD(data);
  let macdVote = 'neutral';
  let macdText = 'Мало данных';
  if (macd) {
    macdText = `Hist: ${macd.hist.toFixed(4)}`;
    if (macd.hist > 0 && macd.macd > macd.signal) {
      macdVote = 'up';
      macdText += ' (бычий импульс)';
    } else if (macd.hist < 0 && macd.macd < macd.signal) {
      macdVote = 'down';
      macdText += ' (медвежий импульс)';
    } else {
      macdText += ' (слабый / смешанный)';
    }
  }
  votes.push({ name: 'MACD', vote: macdVote, text: macdText });

  // 4. Bollinger Bands
  const bb = calcBollinger(data, 20, 2);
  let bbVote = 'neutral';
  let bbText = 'Мало данных';
  if (bb) {
    const pos = (bb.price - bb.lower) / (bb.upper - bb.lower);
    bbText = `Цена внутри полос`;
    if (bb.price <= bb.lower * 1.002) {
      bbVote = 'up';
      bbText = 'Цена у нижней полосы (возможен отскок вверх)';
    } else if (bb.price >= bb.upper * 0.998) {
      bbVote = 'down';
      bbText = 'Цена у верхней полосы (возможен отскок вниз)';
    } else if (pos > 0.6) {
      bbText = 'Цена ближе к верхней полосе';
    } else if (pos < 0.4) {
      bbText = 'Цена ближе к нижней полосе';
    }
  }
  votes.push({ name: 'Bollinger', vote: bbVote, text: bbText });

  return votes;
}

function makeConsensus(votes) {
  let up = 0, down = 0;
  votes.forEach(v => {
    if (v.vote === 'up') up++;
    if (v.vote === 'down') down++;
  });

  let signal = 'none';
  let confidence = 'Нет чёткого сигнала';
  let direction = '—';
  let colorClass = '';

  if (up >= 3 && up > down) {
    signal = 'up';
    direction = 'ВВЕРХ (Call)';
    confidence = up === 4 ? 'Очень высокая (4 из 4)' : 'Высокая (3 из 4)';
    colorClass = 'up';
  } else if (down >= 3 && down > up) {
    signal = 'down';
    direction = 'ВНИЗ (Put)';
    confidence = down === 4 ? 'Очень высокая (4 из 4)' : 'Высокая (3 из 4)';
    colorClass = 'down';
  } else if (up === 2 && down <= 1) {
    signal = 'up';
    direction = 'ВВЕРХ (Call)';
    confidence = 'Слабая (2 из 4)';
    colorClass = 'up-weak';
  } else if (down === 2 && up <= 1) {
    signal = 'down';
    direction = 'ВНИЗ (Put)';
    confidence = 'Слабая (2 из 4)';
    colorClass = 'down-weak';
  }

  return { signal, direction, confidence, up, down, colorClass };
}

// ===================== DATA LOADING =====================
async function load() {
  const seq = ++request;
  controller?.abort();
  controller = new AbortController();
  series = []; candles = []; times = []; selected = -1; offset = 0;
  document.getElementById("pointInfo").textContent = "";
  draw();
  price.textContent = '—';
  change.textContent = '—';
  status.dataset.state = 'loading';
  status.textContent = 'ЗАГРУЗКА';
  stamp.textContent = 'Ожидание данных';

  // Reset result panel
  ['delta', 'trend', 'volatility', 'volume', 'rsi', 'macd', 'ema'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.textContent = '—';
  });
  document.getElementById('bigDelta').textContent = '—';
  document.getElementById('resultAsset').textContent = '—';
  document.getElementById('trendPanel').dataset.trend = '';
  document.getElementById('resultTitle').textContent = 'Ожидание анализа';
  document.getElementById('resultText').textContent = 'Выбери актив и таймфрейм, затем нажми «Анализировать рынок».';
  document.getElementById('signalBox')?.remove();

  const own = controller;
  const timer = setTimeout(() => own.abort(), 15000);

  try {
    const days = Number(period.value);
    const minutes = Math.round(days * 1440);
    const interval = minutes === 3 ? 1 : Math.max(1, minutes);
    const pair = asset.value.split(' / ')[0] + 'USD';

    const response = await fetch(
      'https://api.kraken.com/0/public/OHLC?pair=' + encodeURIComponent(pair) + '&interval=' + interval,
      { signal: own.signal, cache: 'no-store' }
    );
    if (!response.ok) throw Error('HTTP ' + response.status);
    const payload = await response.json();
    if (payload.error?.length) throw Error(payload.error.join(', '));

    const rows = Object.entries(payload.result).find(([k, v]) => k !== 'last' && Array.isArray(v))?.[1];
    if (!rows) throw Error('No data');

    let recent = rows.slice(0, -1); // exclude forming candle

    // Special aggregation for 3 minutes
    if (minutes === 3) {
      const groups = new Map();
      for (const r of recent) {
        const k = Math.floor(Number(r[0]) / 180) * 180;
        const g = groups.get(k) || [];
        g.push(r);
        groups.set(k, g);
      }
      recent = [...groups]
        .filter(([k, g]) => g.length === 3 && g.every((r, i) => Number(r[0]) === k + i * 60))
        .map(([k, g]) => [
          k,
          g[0][1],
          Math.max(...g.map(r => Number(r[2]))),
          Math.min(...g.map(r => Number(r[3]))),
          g[2][4],
          0,
          g.reduce((a, r) => a + Number(r[6]), 0)
        ]);
    }

    if (recent.length < 30) throw Error('Not enough data');

    const data = { prices: recent.map(r => [Number(r[0]) * 1000, Number(r[4])]) };
    const nextCandles = recent.map(r => r.slice(1, 5).map(Number));

    if (seq !== request) return;

    const points = data.prices;
    if (!Array.isArray(points) || points.length < 30) throw Error('Invalid data');

    candles = nextCandles;
    times = points.map(p => p[0]);
    series = points.map(p => p[1]);
    draw();

    price.textContent = money(series.at(-1));
    const delta = (series.at(-1) / series[0] - 1) * 100;
    change.textContent = (delta >= 0 ? '+' : '') + delta.toFixed(2) + '%';
    change.style.color = delta < 0 ? '#f59e9e' : '#27d7dc';

    status.dataset.state = 'ok';
    status.textContent = 'KRAKEN';
    stamp.textContent = new Date(points.at(-1)[0] + interval * 60000).toLocaleString('ru-RU');
    document.getElementById('resultText').textContent = 'Данные загружены. Нажми «Анализировать рынок» для получения сигнала.';
  } catch (e) {
    if (seq !== request) return;
    status.dataset.state = 'error';
    status.textContent = 'НЕТ ДАННЫХ';
    stamp.textContent = 'Ошибка загрузки';
    document.getElementById('resultText').textContent = 'Котировки недоступны. Проверь интернет или выбери другой актив/таймфрейм.';
  } finally {
    clearTimeout(timer);
  }
}

function schedule() {
  save("period09", period.value);
  save("asset09", asset.value);
  document.getElementById('trendPanel').dataset.trend = '';
  ['bigDelta', 'resultAsset', 'trend', 'delta', 'rsi', 'macd', 'ema', 'volatility', 'volume'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.textContent = '—';
  });
  document.getElementById('resultTitle').textContent = 'Ожидание анализа';
  document.getElementById('signalBox')?.remove();
  clearTimeout(pending);
  ++request;
  controller?.abort();
  series = []; candles = []; times = [];
  draw();
  status.textContent = 'ЗАГРУЗКА';
  price.textContent = '—';
  change.textContent = '—';
  load();
}

asset.addEventListener('change', schedule);
period.addEventListener('change', schedule);

// ===================== ANALYSE BUTTON =====================
document.getElementById('analyse').addEventListener('click', () => {
  if (series.length < 30) {
    document.getElementById('resultText').textContent = 'Недостаточно данных для надёжного анализа. Выбери больший период или подожди загрузки.';
    return;
  }

  const votes = getVotes(series);
  const consensus = makeConsensus(votes);

  // Update basic metrics
  const delta = (series.at(-1) / series[0] - 1) * 100;
  document.getElementById('delta').textContent = delta.toFixed(2) + '%';
  document.getElementById('bigDelta').textContent = delta.toFixed(2) + '%';
  document.getElementById('resultAsset').textContent = asset.value;

  // RSI, MACD, EMA values for the cards
  const rsiVal = calcRSI(series, 14);
  document.getElementById('rsi').textContent = rsiVal !== null ? rsiVal.toFixed(1) : '—';

  const macdVal = calcMACD(series);
  document.getElementById('macd').textContent = macdVal ? macdVal.hist.toFixed(4) : '—';

  const ema9 = calcEMA(series, 9);
  document.getElementById('ema').textContent = ema9.length ? money(ema9[ema9.length - 1]) : '—';

  const returns = series.slice(1).map((v, i) => Math.log(v / series[i]));
  const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
  const vol = Math.sqrt(returns.reduce((a, b) => a + (b - mean) ** 2, 0) / returns.length) * 100;
  document.getElementById('volatility').textContent = vol.toFixed(2) + '%';
  document.getElementById('volume').textContent = series.length;

  // Main signal display
  const panel = document.getElementById('trendPanel');
  panel.dataset.trend = consensus.signal === 'up' ? 'Восходящий' : consensus.signal === 'down' ? 'Нисходящий' : 'Боковой';

  document.getElementById('resultTitle').textContent = consensus.direction;
  document.getElementById('trend').textContent = consensus.confidence;

  // Detailed text
  let details = votes.map(v => {
    const icon = v.vote === 'up' ? '▲' : v.vote === 'down' ? '▼' : '●';
    return `${icon} ${v.name}: ${v.text}`;
  }).join('<br>');

  document.getElementById('resultText').innerHTML = `
    <div style="margin-bottom:12px"><b>Консенсус:</b> ${consensus.up} за рост · ${consensus.down} за снижение</div>
    ${details}
    <div style="margin-top:14px;font-size:12px;opacity:0.75">
      Это аналитический сигнал на основе 4 индикаторов. Не является гарантией прибыли и не призывом к сделке.
    </div>
  `;

  // Save to history
  records.unshift({
    asset: asset.value,
    period: period.selectedOptions[0].textContent,
    signal: consensus.direction,
    confidence: consensus.confidence,
    time: new Date().toLocaleString('ru-RU')
  });
  records = records.slice(0, 200);
  save("history09", records);
  renderHistory();
  document.getElementById('historyCount').textContent = 'Разборов: ' + records.length;
});

// ===================== CHAT & HISTORY =====================
const answers = {
  'Что такое волатильность?': 'Волатильность — это мера того, насколько сильно и быстро меняется цена за выбранный период. Высокая волатильность означает более крупные колебания, но не указывает сама по себе направление движения.',
  'Как читать свечной график?': 'Свеча обычно показывает цену открытия, закрытия, максимум и минимум за выбранный интервал. Тело отражает разницу между открытием и закрытием, а тени — диапазон колебаний.',
  'Что такое RSI?': 'RSI — индикатор относительной силы, который оценивает скорость и величину недавних изменений цены. Его часто используют как один из нескольких признаков, но он не предсказывает рынок самостоятельно.'
};
document.querySelectorAll('.suggestions button').forEach(b => b.addEventListener('click', () => {
  document.getElementById('chatReply').textContent = answers[b.textContent];
}));
document.getElementById('chatForm').addEventListener('submit', e => {
  e.preventDefault();
  const q = document.getElementById('chatInput').value.trim();
  if (!q) return;
  document.getElementById('chatReply').textContent = 'Это локальный демонстрационный интерфейс без подключённой языковой модели. Твой вопрос: ' + q;
  document.getElementById('chatInput').value = '';
});

if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => { }));

// ===================== INIT =====================
const intervals = [
  ['1 минута', 1 / 1440],
  ['3 минуты', 3 / 1440],
  ['15 минут', 15 / 1440],
  ['1 час', 1 / 24],
  ['1 день', 1],
  ['1 неделя', 7]
];
period.replaceChildren(...intervals.map(([label, value]) => new Option(label, String(value))));
period.value = getSaved('period09', '1');
asset.value = getSaved('asset09', 'BTC / USD');

const controls = document.getElementById('analysisControls');
for (const original of [asset, period]) {
  const label = document.createElement('label');
  label.textContent = original === asset ? 'Криптовалюта' : 'Таймфрейм';
  const copy = original.cloneNode(true);
  copy.removeAttribute('id');
  copy.value = original.value;
  label.append(copy);
  controls.append(label);
  copy.addEventListener('change', () => {
    original.value = copy.value;
    original.dispatchEvent(new Event('change'));
  });
  original.addEventListener('change', () => copy.value = original.value);
}

function renderHistory() {
  document.getElementById('historyCount').textContent = 'Разборов: ' + records.length;
  const list = document.getElementById('historyList');
  if (!records.length) return;
  list.className = '';
  list.replaceChildren();
  for (const x of records) {
    const div = document.createElement('div');
    div.className = 'setting';
    div.innerHTML = `<b>${x.signal || '—'}</b><br>${x.asset} · ${x.period} · ${x.time}`;
    list.append(div);
  }
}

const bar = document.getElementById('intervalBar');
const shortLabels = ['1м', '3м', '15м', '1ч', '1д', '1н'];
for (const [i, opt] of Array.from(period.options).entries()) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = shortLabels[i];
  b.title = opt.textContent;
  b.dataset.value = opt.value;
  b.onclick = () => {
    period.value = opt.value;
    period.dispatchEvent(new Event('change'));
  };
  bar.append(b);
}
function syncBar() {
  for (const b of bar.children) {
    b.classList.toggle('chosen', b.dataset.value === period.value);
    b.setAttribute('aria-pressed', String(b.dataset.value === period.value));
  }
}
period.addEventListener('change', syncBar);
syncBar();

document.getElementById('refreshData').onclick = load;
document.querySelector('.avatar').onclick = () => document.querySelector('.bottomnav [data-tab="profile"]').click();

renderHistory();
load();
