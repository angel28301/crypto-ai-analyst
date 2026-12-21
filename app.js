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
let request = 0, controller, records = getSaved("history13", []), pending;
let myTrades = getSaved("myTrades13", []);
let lastSignal = null;

const money = n => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 }).format(n);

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
  return 100 - (100 / (1 + avgGain / avgLoss));
}

function calcMACD(data) {
  const ema12 = calcEMA(data, 12);
  const ema26 = calcEMA(data, 26);
  if (ema12.length < 26 || ema26.length < 1) return null;
  const macdLine = [];
  const offset = ema12.length - ema26.length;
  for (let i = 0; i < ema26.length; i++) {
    macdLine.push(ema12[i + offset] - ema26[i]);
  }
  const signal = calcEMA(macdLine, 9);
  if (!signal.length) return null;
  return {
    macd: macdLine[macdLine.length - 1],
    signal: signal[signal.length - 1],
    hist: macdLine[macdLine.length - 1] - signal[signal.length - 1]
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

function getVotes(data) {
  const votes = [];
  const last = data[data.length - 1];

  const ema9 = calcEMA(data, 9);
  const ema21 = calcEMA(data, 21);
  let emaVote = 'neutral', emaText = 'Мало данных';
  if (ema9.length && ema21.length) {
    const e9 = ema9[ema9.length - 1];
    const e21 = ema21[ema21.length - 1];
    if (last > e9 && e9 > e21) {
      emaVote = 'up'; emaText = 'Цена выше EMA9 и EMA21 (бычий)';
    } else if (last < e9 && e9 < e21) {
      emaVote = 'down'; emaText = 'Цена ниже EMA9 и EMA21 (медвежий)';
    } else {
      emaText = 'Смешанный сигнал EMA';
    }
  }
  votes.push({ name: 'EMA 9/21', vote: emaVote, text: emaText });

  const rsi = calcRSI(data, 14);
  let rsiVote = 'neutral', rsiText = 'Мало данных';
  if (rsi !== null) {
    rsiText = 'RSI = ' + rsi.toFixed(1);
    if (rsi > 55) { rsiVote = 'up'; rsiText += ' (покупатели)'; }
    else if (rsi < 45) { rsiVote = 'down'; rsiText += ' (продавцы)'; }
    else { rsiText += ' (нейтрально)'; }
  }
  votes.push({ name: 'RSI (14)', vote: rsiVote, text: rsiText });

  const macd = calcMACD(data);
  let macdVote = 'neutral', macdText = 'Мало данных';
  if (macd) {
    macdText = 'Hist: ' + macd.hist.toFixed(4);
    if (macd.hist > 0 && macd.macd > macd.signal) {
      macdVote = 'up'; macdText += ' (бычий)';
    } else if (macd.hist < 0 && macd.macd < macd.signal) {
      macdVote = 'down'; macdText += ' (медвежий)';
    } else {
      macdText += ' (слабый)';
    }
  }
  votes.push({ name: 'MACD', vote: macdVote, text: macdText });

  const bb = calcBollinger(data, 20, 2);
  let bbVote = 'neutral', bbText = 'Мало данных';
  if (bb) {
    if (bb.price <= bb.lower * 1.002) {
      bbVote = 'up'; bbText = 'У нижней полосы (отскок вверх)';
    } else if (bb.price >= bb.upper * 0.998) {
      bbVote = 'down'; bbText = 'У верхней полосы (отскок вниз)';
    } else {
      const pos = (bb.price - bb.lower) / (bb.upper - bb.lower);
      bbText = pos > 0.6 ? 'Ближе к верхней полосе' : pos < 0.4 ? 'Ближе к нижней полосе' : 'В середине полос';
    }
  }
  votes.push({ name: 'Bollinger', vote: bbVote, text: bbText });

  return votes;
}

function makeConsensus(votes, rsi = null, higherTfOk = true) {
  let up = 0, down = 0;
  votes.forEach(v => {
    if (v.vote === 'up') up++;
    if (v.vote === 'down') down++;
  });

  let signal = 'none';
  let confidence = 'Нет чёткого сигнала';
  let direction = '—';
  let strength = 0;

  // Strict 4/4 + RSI + higher TF + strength >= 90
  if (up === 4 && higherTfOk && (rsi === null || (rsi > 30 && rsi < 70))) {
    signal = 'up';
    direction = 'ВВЕРХ (Call)';
    confidence = 'Очень высокая (4/4 + 5м тренд + фильтры)';
    strength = 92 + (rsi ? Math.max(0, 8 - Math.abs(rsi - 50) / 6) : 0);
  } else if (down === 4 && higherTfOk && (rsi === null || (rsi > 30 && rsi < 70))) {
    signal = 'down';
    direction = 'ВНИЗ (Put)';
    confidence = 'Очень высокая (4/4 + 5м тренд + фильтры)';
    strength = 92 + (rsi ? Math.max(0, 8 - Math.abs(rsi - 50) / 6) : 0);
  } else if (up >= 3 || down >= 3) {
    confidence = 'Слабый сигнал (не прошло все фильтры или сила < 90%)';
  }

  return { signal, direction, confidence, up, down, strength: Math.round(strength) };
}

// Simple higher TF check: resample last candles into ~5m groups and check EMA direction
function checkHigherTF(series) {
  if (series.length < 30) return true;
  const groups = [];
  for (let i = 0; i < series.length; i += 5) {
    const chunk = series.slice(i, i + 5);
    if (chunk.length) groups.push(chunk[chunk.length - 1]);
  }
  if (groups.length < 10) return true;
  const ema = calcEMA(groups, 9);
  if (!ema.length) return true;
  const last = groups[groups.length - 1];
  const e = ema[ema.length - 1];
  return last > e; // true = bullish higher TF
}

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

  ['delta', 'trend', 'volatility', 'volume', 'rsi', 'macd', 'ema'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.textContent = '—';
  });
  document.getElementById('bigDelta').textContent = '—';
  document.getElementById('resultAsset').textContent = '—';
  document.getElementById('trendPanel').dataset.trend = '';
  document.getElementById('resultTitle').textContent = 'Ожидание анализа';
  document.getElementById('resultText').textContent = 'Выбери актив и таймфрейм, затем нажми «Анализировать рынок».';
  document.getElementById('trend').textContent = '—';
  lastSignal = null;

  const own = controller;
  const timer = setTimeout(() => own.abort(), 15000);

  try {
    const days = Number(period.value);
    const minutes = Math.round(days * 1440);
    const interval = minutes === 3 ? 1 : Math.max(1, minutes);
    const pair = (typeof PAIR_MAP !== 'undefined' && PAIR_MAP[asset.value]) ? PAIR_MAP[asset.value] : asset.value.replace(' / ', '');

    const response = await fetch(
      'https://api.kraken.com/0/public/OHLC?pair=' + encodeURIComponent(pair) + '&interval=' + interval,
      { signal: own.signal, cache: 'no-store' }
    );
    if (!response.ok) throw Error('HTTP ' + response.status);
    const payload = await response.json();
    if (payload.error?.length) throw Error(payload.error.join(', '));

    const rows = Object.entries(payload.result).find(([k, v]) => k !== 'last' && Array.isArray(v))?.[1];
    if (!rows) throw Error('No data');

    let recent = rows.slice(0, -1);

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
        .map(([k, g]) => [k, g[0][1], Math.max(...g.map(r => Number(r[2]))), Math.min(...g.map(r => Number(r[3]))), g[2][4], 0, g.reduce((a, r) => a + Number(r[6]), 0)]);
    }

    if (recent.length < 40) throw Error('Not enough data');

    if (seq !== request) return;

    candles = recent.map(r => r.slice(1, 5).map(Number));
    times = recent.map(r => Number(r[0]) * 1000);
    series = recent.map(r => Number(r[4]));
    draw();

    price.textContent = money(series.at(-1));
    const delta = (series.at(-1) / series[0] - 1) * 100;
    change.textContent = (delta >= 0 ? '+' : '') + delta.toFixed(2) + '%';
    change.style.color = delta < 0 ? '#f59e9e' : '#27d7dc';

    status.dataset.state = 'ok';
    status.textContent = 'KRAKEN';
    stamp.textContent = new Date(times.at(-1) + interval * 60000).toLocaleString('ru-RU');
    document.getElementById('resultText').textContent = 'Данные загружены. Нажми «Анализировать рынок».';
  } catch (e) {
    if (seq !== request) return;
    status.dataset.state = 'error';
    status.textContent = 'НЕТ ДАННЫХ';
    stamp.textContent = 'Ошибка загрузки';
    document.getElementById('resultText').textContent = 'Котировки недоступны. Проверь интернет или выбери другой актив.';
  } finally {
    clearTimeout(timer);
  }
}

function schedule() {
  save("period13", period.value);
  save("asset13", asset.value);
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

document.getElementById('analyse').addEventListener('click', () => {
  if (series.length < 40) {
    document.getElementById('resultText').textContent = 'Недостаточно данных. Выбери больший период.';
    return;
  }

  const votes = getVotes(series);
  const rsiVal = calcRSI(series, 14);
  const higherOk = checkHigherTF(series);
  const consensus = makeConsensus(votes, rsiVal, higherOk);

  const delta = (series.at(-1) / series[0] - 1) * 100;
  document.getElementById('delta').textContent = delta.toFixed(2) + '%';
  document.getElementById('bigDelta').textContent = delta.toFixed(2) + '%';
  document.getElementById('resultAsset').textContent = asset.value;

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

  const panel = document.getElementById('trendPanel');
  panel.dataset.trend = consensus.signal === 'up' ? 'Восходящий' : consensus.signal === 'down' ? 'Нисходящий' : 'Боковой';

  document.getElementById('resultTitle').textContent = consensus.direction;
  document.getElementById('trend').textContent = consensus.confidence + (consensus.strength ? ' · Сила ' + consensus.strength + '%' : '');

  let details = votes.map(v => {
    const icon = v.vote === 'up' ? '▲' : v.vote === 'down' ? '▼' : '●';
    return icon + ' ' + v.name + ': ' + v.text;
  }).join('<br>');

  document.getElementById('resultText').innerHTML = 
    '<div style="margin-bottom:12px"><b>Консенсус:</b> ' + consensus.up + ' за рост · ' + consensus.down + ' за снижение</div>' +
    details +
    '<div style="margin-top:14px;font-size:12px;opacity:0.75">Строгий режим 4/4 + фильтры RSI. Цель винрейта >55%. Не является гарантией прибыли.</div>';

  if (consensus.signal !== 'none') {
    lastSignal = {
      id: Date.now(),
      asset: asset.value,
      period: period.selectedOptions[0].textContent,
      direction: consensus.direction,
      signal: consensus.signal,
      confidence: consensus.confidence,
      strength: consensus.strength,
      time: new Date().toLocaleString('ru-RU'),
      price: series.at(-1)
    };
    renderPendingSignal();
  } else {
    lastSignal = null;
    renderPendingSignal();
  }

  records.unshift({
    asset: asset.value,
    period: period.selectedOptions[0].textContent,
    signal: consensus.direction,
    confidence: consensus.confidence,
    time: new Date().toLocaleString('ru-RU')
  });
  records = records.slice(0, 200);
  save("history13", records);
  renderHistory();
});

function renderPendingSignal() {
  const box = document.getElementById('pendingSignals');
  if (!lastSignal) {
    box.innerHTML = '';
    return;
  }
  box.innerHTML = 
    '<div class="card" style="background:#0d2136;margin-bottom:12px;padding:14px">' +
    '<div style="font-weight:700;margin-bottom:6px">' + lastSignal.direction + (lastSignal.strength ? ' · ' + lastSignal.strength + '%' : '') + '</div>' +
    '<div class="muted" style="font-size:12px;margin-bottom:10px">' + lastSignal.asset + ' · ' + lastSignal.period + ' · ' + lastSignal.time + '</div>' +
    '<div style="display:flex;gap:8px">' +
    '<button onclick="markTrade(\'win\')" style="flex:1;background:#10352e;color:#3bd7a3;border:1px solid #3bd7a3;border-radius:8px;padding:10px;cursor:pointer">✓ Прибыль</button>' +
    '<button onclick="markTrade(\'loss\')" style="flex:1;background:#39212b;color:#ed7979;border:1px solid #ed7979;border-radius:8px;padding:10px;cursor:pointer">✗ Убыток</button>' +
    '<button onclick="markTrade(\'skip\')" style="background:#1a2a3a;color:#91a7c0;border:1px solid #294666;border-radius:8px;padding:10px 12px;cursor:pointer">Пропуск</button>' +
    '</div></div>';
}

window.markTrade = function(result) {
  if (!lastSignal) return;
  if (result !== 'skip') {
    myTrades.unshift({
      ...lastSignal,
      result: result,
      markedAt: new Date().toLocaleString('ru-RU')
    });
    myTrades = myTrades.slice(0, 300);
    save("myTrades13", myTrades);
  }
  lastSignal = null;
  renderPendingSignal();
  renderMyStats();
};

function renderMyStats() {
  const total = myTrades.length;
  const wins = myTrades.filter(t => t.result === 'win').length;
  const winrate = total ? ((wins / total) * 100).toFixed(1) + '%' : '—';

  document.getElementById('myTotal').textContent = total;
  document.getElementById('myWin').textContent = wins;
  document.getElementById('myWinrate').textContent = winrate;

  const list = document.getElementById('myTradesList');
  if (!total) {
    list.className = 'empty';
    list.innerHTML = '<div>◷</div><b>Пока нет отмеченных сделок</b><small>Сделай анализ и отметь результат здесь.</small>';
    return;
  }
  list.className = '';
  list.innerHTML = myTrades.slice(0, 30).map(t => 
    '<div class="setting" style="padding:10px 0">' +
    '<div><b style="color:' + (t.result === 'win' ? '#3bd7a3' : '#ed7979') + '">' + (t.result === 'win' ? '✓ Прибыль' : '✗ Убыток') + '</b>' +
    '<small style="display:block;margin-top:2px">' + t.direction + ' · ' + t.asset + ' · ' + t.period + '</small></div>' +
    '<strong style="font-size:11px;color:#91a7c0">' + t.time + '</strong></div>'
  ).join('');
}

document.getElementById('runBacktest').addEventListener('click', () => {
  if (series.length < 80) {
    alert('Недостаточно данных для бэктеста. Выбери больший период или другой актив.');
    return;
  }

  let signals = 0, wins = 0;
  const step = 5;

  for (let i = 50; i < series.length - 3; i += step) {
    const window = series.slice(0, i + 1);
    const votes = getVotes(window);
    const rsi = calcRSI(window, 14);
    const consensus = makeConsensus(votes, rsi);

    if (consensus.signal === 'none') continue;

    signals++;
    const future = series[i + 1];
    const current = series[i];

    if (consensus.signal === 'up' && future > current) wins++;
    if (consensus.signal === 'down' && future < current) wins++;
  }

  const winrate = signals ? ((wins / signals) * 100).toFixed(1) : 0;

  document.getElementById('btTotal').textContent = signals;
  document.getElementById('btWin').textContent = wins;
  document.getElementById('btWinrate').textContent = winrate + '%';
  document.getElementById('btDetails').innerHTML = 
    'Проверено на ' + series.length + ' свечах (' + asset.value + ', ' + period.selectedOptions[0].textContent + ').<br>' +
    'Учитывались только сильные сигналы 4/4 + фильтры.<br>' +
    'Результат: направление следующей свечи после сигнала.';
  document.getElementById('backtestResults').style.display = 'block';
});

function renderHistory() {
  const list = document.getElementById('historyList');
  if (!records.length) {
    list.className = 'empty';
    list.innerHTML = '<div>◷</div><b>История пока пуста</b><small>Выполни анализ.</small>';
    return;
  }
  list.className = '';
  list.innerHTML = records.slice(0, 50).map(x => 
    '<div class="setting"><div><b>' + (x.signal || '—') + '</b><br><small>' + x.asset + ' · ' + x.period + '</small></div>' +
    '<strong style="font-size:11px">' + x.time + '</strong></div>'
  ).join('');
}

document.getElementById('clearStats').addEventListener('click', () => {
  if (confirm('Удалить всю статистику и историю?')) {
    myTrades = [];
    records = [];
    save("myTrades13", []);
    save("history13", []);
    renderMyStats();
    renderHistory();
    lastSignal = null;
    renderPendingSignal();
  }
});

// === Списки активов (v1.5) ===
const CRYPTO_ASSETS = [
  'BTC / USD',
  'ETH / USD',
  'SOL / USD',
  'BNB / USD',
  'ADA / USD',
  'DOGE / USD',
  'LTC / USD',
  'AVAX / USD',
  'LINK / USD',
  'TON / USD',
  'TRX / USD',
  'POL / USD',
  'BCH / USD',
  'DOT / USD',
  'XRP / USD',
  'XLM / USD',
  'DASH / USD'
];

const FOREX_ASSETS = [
  'EUR / USD',
  'GBP / USD',
  'USD / JPY',
  'AUD / USD',
  'USD / CAD',
  'USD / CHF',
  'EUR / GBP',
  'EUR / JPY',
  'GBP / JPY',
  'NZD / USD',
  'AUD / JPY',
  'EUR / AUD',
  'GBP / AUD'
];

const PAIR_MAP = {
  'BTC / USD': 'BTCUSD',
  'ETH / USD': 'ETHUSD',
  'SOL / USD': 'SOLUSD',
  'BNB / USD': 'BNBUSD',
  'ADA / USD': 'ADAUSD',
  'DOGE / USD': 'DOGEUSD',
  'LTC / USD': 'LTCUSD',
  'AVAX / USD': 'AVAXUSD',
  'LINK / USD': 'LINKUSD',
  'TON / USD': 'TONUSD',
  'TRX / USD': 'TRXUSD',
  'POL / USD': 'POLUSD',
  'BCH / USD': 'BCHUSD',
  'DOT / USD': 'DOTUSD',
  'XRP / USD': 'XRPUSD',
  'XLM / USD': 'XLMUSD',
  'DASH / USD': 'DASHUSD',
  'EUR / USD': 'EURUSD',
  'GBP / USD': 'GBPUSD',
  'USD / JPY': 'USDJPY',
  'AUD / USD': 'AUDUSD',
  'USD / CAD': 'USDCAD',
  'USD / CHF': 'USDCHF',
  'EUR / GBP': 'EURGBP',
  'EUR / JPY': 'EURJPY',
  'GBP / JPY': 'GBPJPY',
  'NZD / USD': 'NZDUSD',
  'AUD / JPY': 'AUDJPY',
  'EUR / AUD': 'EURAUD',
  'GBP / AUD': 'GBPAUD'
};

let currentCategory = getSaved('category13', 'crypto');

function fillAssetSelect(category, filter = '') {
  const fullList = category === 'forex' ? FOREX_ASSETS : CRYPTO_ASSETS;
  const list = filter ? fullList.filter(name => name.toLowerCase().includes(filter.toLowerCase())) : fullList;
  const prev = asset.value;
  asset.replaceChildren(...list.map(name => new Option(name, name)));
  if (list.includes(prev)) asset.value = prev;
  else if (list.length) asset.value = list[0];

  document.querySelectorAll('#analysisControls select').forEach(copy => {
    const labelText = (copy.parentElement && copy.parentElement.textContent) || '';
    if (/Криптовалюта|Валюта|Актив|пара/i.test(labelText)) {
      const currentVal = copy.value;
      copy.replaceChildren(...list.map(name => new Option(name, name)));
      copy.value = list.includes(currentVal) ? currentVal : (list[0] || '');
    }
  });
}

document.getElementById('assetSearch')?.addEventListener('input', (e) => {
  fillAssetSelect(currentCategory, e.target.value.trim());
  fillMonitorSelect(e.target.value.trim());
});

document.querySelectorAll('.cat-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.cat-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentCategory = btn.dataset.cat;
    save('category13', currentCategory);
    fillAssetSelect(currentCategory);

    document.querySelectorAll('#analysisControls label').forEach(l => {
      if (l.childNodes[0] && l.childNodes[0].nodeType === 3) {
        const t = l.childNodes[0].textContent.trim();
        if (/Криптовалюта|Валюта|Актив|пара/i.test(t)) {
          l.childNodes[0].textContent = currentCategory === 'forex' ? 'Валютная пара' : 'Криптовалюта';
        }
      }
    });
    schedule();
  });
});

document.querySelectorAll('.cat-btn').forEach(btn => {
  btn.classList.toggle('active', btn.dataset.cat === currentCategory);
});
fillAssetSelect(currentCategory);

const intervals = [
  ['1 минута', 1 / 1440],
  ['3 минуты', 3 / 1440],
  ['15 минут', 15 / 1440],
  ['1 час', 1 / 24],
  ['1 день', 1],
  ['1 неделя', 7]
];
period.replaceChildren(...intervals.map(([label, value]) => new Option(label, String(value))));
period.value = getSaved('period13', '1');

const savedAsset = getSaved('asset13', null);
if (savedAsset && (CRYPTO_ASSETS.includes(savedAsset) || FOREX_ASSETS.includes(savedAsset))) {
  if (FOREX_ASSETS.includes(savedAsset) && currentCategory !== 'forex') {
    currentCategory = 'forex';
    save('category13', 'forex');
    document.querySelectorAll('.cat-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.cat === 'forex');
    });
    fillAssetSelect('forex');
  }
  asset.value = savedAsset;
}

const controls = document.getElementById('analysisControls');
for (const original of [asset, period]) {
  const label = document.createElement('label');
  label.textContent = original === asset
    ? (currentCategory === 'forex' ? 'Валютная пара' : 'Криптовалюта')
    : 'Таймфрейм';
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
  }
}
period.addEventListener('change', syncBar);
syncBar();

document.getElementById('refreshData').onclick = load;
document.querySelector('.avatar').onclick = () => document.querySelector('.bottomnav [data-tab="profile"]').click();

// === Сканер лучших сделок (v1.5) ===
document.getElementById('scanBest')?.addEventListener('click', async () => {
  const resultsEl = document.getElementById('scanResults');
  resultsEl.innerHTML = '<div class="muted">Сканирование криптовалют... (может занять 20–40 сек)</div>';
  const list = CRYPTO_ASSETS.slice(0, 8); // ограничение чтобы не перегружать API
  const results = [];

  for (const name of list) {
    try {
      const pair = PAIR_MAP[name];
      const res = await fetch('https://api.kraken.com/0/public/OHLC?pair=' + pair + '&interval=1');
      const data = await res.json();
      const rows = Object.entries(data.result).find(([k, v]) => Array.isArray(v))?.[1];
      if (!rows || rows.length < 50) continue;
      const s = rows.slice(-80).map(r => Number(r[4]));
      const votes = getVotes(s);
      const rsi = calcRSI(s, 14);
      const higherOk = checkHigherTF(s);
      const cons = makeConsensus(votes, rsi, higherOk);
      if (cons.signal !== 'none' && cons.strength >= 90) {
        results.push({ name, direction: cons.direction, strength: cons.strength, rsi: rsi?.toFixed(1) });
      }
      await new Promise(r => setTimeout(r, 800)); // пауза между запросами
    } catch (e) { /* skip */ }
  }

  if (!results.length) {
    resultsEl.innerHTML = '<div class="muted">Сейчас нет сильных сигналов (4/4 + фильтры). Попробуй позже.</div>';
    return;
  }

  results.sort((a, b) => b.strength - a.strength);
  resultsEl.innerHTML = results.slice(0, 5).map(r => 
    '<div class="card" style="margin-bottom:10px;padding:12px">' +
    '<b>' + r.name + '</b> · ' + r.direction + '<br>' +
    '<small>Сила: ' + r.strength + '% · RSI: ' + r.rsi + '</small>' +
    '</div>'
  ).join('');
});

renderMyStats();
renderHistory();
load();

// === Монитор (v1.7) ===
let watchlist = getSaved("watchlist17", []);
let monitorData = {};
let lastCandleMinute = -1;

function fillMonitorSelect(filter = '') {
  const sel = document.getElementById('monitorAddSelect');
  if (!sel) return;
  const fullList = currentCategory === 'forex' ? FOREX_ASSETS : CRYPTO_ASSETS;
  const list = filter ? fullList.filter(name => name.toLowerCase().includes(filter.toLowerCase())) : fullList;
  sel.replaceChildren(...list.map(name => new Option(name, name)));
}

function renderMonitor() {
  const grid = document.getElementById('monitorGrid');
  if (!grid) return;
  if (!watchlist.length) {
    grid.innerHTML = '<div class="empty"><div>📡</div><b>Монитор пуст</b><small>Добавь активы выше, чтобы следить за сигналами.</small></div>';
    return;
  }
  grid.innerHTML = watchlist.map(name => {
    const d = monitorData[name] || {};
    const dir = d.direction || '—';
    const cls = d.signal === 'up' ? 'up' : d.signal === 'down' ? 'down' : 'sideways';
    const strength = d.strength ? d.strength + '%' : '—';
    const price = d.price ? money(d.price) : '—';
    return `<div class="monitor-card ${cls}">
      <button class="monitor-remove" data-name="${name}">×</button>
      <h3>${name}</h3>
      <div class="monitor-direction">${dir}</div>
      <div class="muted tiny">${price} · Сила: ${strength}</div>
    </div>`;
  }).join('');

  grid.querySelectorAll('.monitor-remove').forEach(btn => {
    btn.onclick = () => {
      watchlist = watchlist.filter(n => n !== btn.dataset.name);
      save("watchlist17", watchlist);
      renderMonitor();
    };
  });
}

async function updateOneMonitor(name) {
  try {
    const pair = PAIR_MAP[name] || name.replace(' / ', '');
    const res = await fetch('https://api.kraken.com/0/public/OHLC?pair=' + encodeURIComponent(pair) + '&interval=1');
    const data = await res.json();
    const rows = Object.entries(data.result).find(([k, v]) => Array.isArray(v))?.[1];
    if (!rows || rows.length < 40) return;
    const s = rows.slice(0, -1).map(r => Number(r[4]));
    const votes = getVotes(s);
    const rsi = calcRSI(s, 14);
    const higherOk = checkHigherTF(s);
    const cons = makeConsensus(votes, rsi, higherOk);
    monitorData[name] = {
      signal: cons.signal,
      direction: cons.direction || 'Боковой',
      strength: cons.strength,
      price: s.at(-1)
    };
  } catch (e) { /* skip */ }
}

async function updateMonitor() {
  if (!watchlist.length) return;
  for (const name of watchlist) {
    await updateOneMonitor(name);
    await new Promise(r => setTimeout(r, 400));
  }
  renderMonitor();
}

function startMonitorTimer() {
  setInterval(() => {
    const now = new Date();
    const sec = 60 - now.getSeconds();
    const el = document.getElementById('monitorTimer');
    if (el) el.textContent = 'До новой свечи: 00:' + String(sec).padStart(2, '0');

    const minute = now.getMinutes();
    if (minute !== lastCandleMinute && now.getSeconds() < 8) {
      lastCandleMinute = minute;
      updateMonitor();
    }
  }, 1000);
}

document.getElementById('monitorAddBtn')?.addEventListener('click', () => {
  const sel = document.getElementById('monitorAddSelect');
  const name = sel.value;
  if (!name || watchlist.includes(name) || watchlist.length >= 10) return;
  watchlist.push(name);
  save("watchlist17", watchlist);
  renderMonitor();
  updateOneMonitor(name).then(renderMonitor);
});

document.getElementById('monitorRefresh')?.addEventListener('click', updateMonitor);

document.querySelectorAll('.cat-btn').forEach(btn => {
  btn.addEventListener('click', () => setTimeout(fillMonitorSelect, 50));
});

fillMonitorSelect();
renderMonitor();
startMonitorTimer();
if (watchlist.length) updateMonitor();
