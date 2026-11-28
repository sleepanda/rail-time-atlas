'use strict';

const { stations, trips, land, services, feed } = ATLAS_DATA;
const byName = new Map(stations.map(([name], id) => [name, id]));
const cities = {
  上海: ['上海虹桥', '上海', '上海南', '上海西', '上海松江', '安亭北', '安亭西', '金山北'],
  北京: ['北京南', '北京', '北京西', '北京朝阳', '北京北', '清河', '北京丰台', '北京通州', '北京大兴'],
  广州: ['广州南', '广州东', '广州', '广州北', '广州白云', '广州新塘', '庆盛', '南沙北'],
  深圳: ['深圳北', '深圳坪山', '深圳', '深圳东', '福田', '光明城', '深圳机场', '深圳机场北'],
  成都: ['成都东', '成都南', '成都西', '成都', '新都东', '双流机场', '天府机场'],
  重庆: ['重庆西', '重庆东', '重庆北', '沙坪坝', '重庆'],
  杭州: ['杭州东', '杭州西', '杭州', '杭州南', '临平南'],
  武汉: ['武汉', '汉口', '武汉东', '武昌', '天河机场'],
  南京: ['南京南', '南京'],
  天津: ['天津', '天津西', '天津南'],
  西安: ['西安北', '西安西', '西安', '西安东', '鄠邑'],
  郑州: ['郑州东', '郑州西', '郑州'],
  苏州: ['苏州', '苏州北', '苏州南'],
  济南: ['济南', '济南西', '济南东'],
  合肥: ['合肥', '合肥南'],
  福州: ['福州', '福州南'],
  温州: ['温州北', '温州南'],
  厦门: ['厦门北', '厦门'],
  昆明: ['昆明南', '昆明'],
  青岛: ['青岛北', '青岛', '青岛西', '青岛机场'],
  长沙: ['长沙南', '长沙'],
  沈阳: ['沈阳北', '沈阳', '沈阳南'],
  哈尔滨: ['哈尔滨西', '哈尔滨', '哈尔滨北', '哈尔滨东'],
  兰州: ['兰州西', '兰州'],
  昆山: ['昆山南', '昆山'],
  海口: ['海口', '海口东', '美兰'],
  三亚: ['三亚', '亚龙湾', '凤凰机场'],
  贵阳: ['贵阳北', '贵阳', '贵阳东', '龙洞堡'],
  南宁: ['南宁东', '南宁', '南宁北', '南宁西'],
  南昌: ['南昌西', '南昌', '南昌东', '南昌南'],
  大连: ['大连北', '大连'],
  长春: ['长春西', '长春'],
  桂林: ['桂林北', '桂林', '桂林西'],
  乌鲁木齐: ['乌鲁木齐', '乌鲁木齐南'],
  呼和浩特: ['呼和浩特东', '呼和浩特'],
  石家庄: ['石家庄', '石家庄东', '石家庄北'],
  太原: ['太原南', '太原']
};
const normalizeSearch = text => text.toLowerCase().normalize('NFD').replace(/[\p{M}\s'-]/gu, '');
function stationSearchText(id) {
  const [name, , , codes, pinyin] = stations[id];
  return normalizeSearch([name, pinyin, ...codes].join(' '));
}

const origins = [
  ...Object.entries(cities).map(([label, names]) => ({
    label, city: true, ids: names.map(name => byName.get(name)).filter(id => id !== undefined)
  })).filter(x => x.ids.length),
  ...stations.map(([label], id) => ({ label, city: false, ids: [id] }))
];

const serviceStops = new Set(trips.flatMap(([, , stops]) => stops.slice(0, -1).map(([id]) => id)));
const originList = origins
  .filter(entry => entry.ids.some(id => serviceStops.has(id)))
  .map(entry => ({ ...entry, search: entry.ids.map(stationSearchText) }));
const stationLabels = ['乌鲁木齐', '伊宁', '哈密', '敦煌', '西宁', '拉萨', '林芝', '银川', '呼和浩特东', '集宁南', '齐齐哈尔南', '哈尔滨西', '牡丹江', '长春西', '沈阳北', '大连北', '北京南', '天津西', '石家庄', '太原南', '济南西', '青岛北', '徐州东', '郑州东', '兰州西', '西安北', '连云港', '南京南', '上海虹桥', '南通', '合肥', '杭州东', '宁波', '武汉', '成都东', '重庆西', '长沙南', '南昌西', '温州南', '福州南', '贵阳北', '昆明南', '大理', '西双版纳', '厦门北', '南宁东', '桂林北', '广州南', '深圳北', '香港西九龙', '珠海', '海口', '三亚'];
const stationLabelIds = stationLabels.map(name => byName.get(name)).filter(id => id !== undefined);
const majorLabels = new Map(Object.entries(cities).map(([city]) => {
  const id = stationLabelIds.find(key => cities[city].includes(stations[key][0]));
  return [id, city];
}).filter(([id]) => id !== undefined));

const $ = id => document.getElementById(id);
const budgetInput = $('budget');
const originInput = $('origin-search');
const originOptions = $('origin-options');
const dateInput = $('journey-date');
const resultList = $('result-list');
const resultFilter = $('filter');
const map = $('map');
const ctx = map.getContext('2d');
const tooltip = $('tooltip');
const defaultTime = 180;
const maxTime = Number(budgetInput.max);
const dayLength = 1440;
const msPerDay = 86400000;
const serviceDays = services.map(days => new Set(days));
const dateToDay = iso => Date.parse(iso) / msPerDay;
const dayToDate = day => new Date(day * msPerDay).toISOString().slice(0, 10);
const todayParts = new Intl.DateTimeFormat('en', {
  timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit'
}).formatToParts(new Date());
const today = ['year', 'month', 'day'].map(key => todayParts.find(part => part.type === key).value).join('-');
dateInput.min = dayToDate(feed.first_day);
dateInput.max = dayToDate(feed.last_day);
const todayInFeed = today >= dateInput.min && today <= dateInput.max;
dateInput.value = todayInFeed ? today : feed.version;
let travelDay = dateToDay(dateInput.value);
let budget = defaultTime;
let origin = originList.find(x => x.label === '上海' && x.city);
let direct = [];
let reachable = [];
let reachableById = new Map();
let selected = null;
let currentTotal = -1;
let selectedIndex = -1;
let candidates = [];
let interval = null;
let animationStopsAt = maxTime;

function shortDuration(minutes) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return (hours ? hours + ' 小时' : '') + (rest || !hours ? (hours ? ' ' : '') + rest + ' 分钟' : '');
}

function clock(minutes) {
  const day = Math.floor(minutes / dayLength);
  const dayPrefix = day === 1 ? '次日 ' : day > 1 ? '第 ' + (day + 1) + ' 天 ' : '';
  return dayPrefix + String(Math.floor(minutes / 60) % 24).padStart(2, '0') + ':' + String(minutes % 60).padStart(2, '0');
}

function directJourneys(originIds, day) {
  const originSet = new Set(originIds);
  const best = new Map();
  trips.forEach(([code, service, stops]) => {
    const runsOn = serviceDays[service];
    let boardingIndex = -1;
    stops.forEach(([destination, arrival, departure], index) => {
      if (originSet.has(destination)) {
        if (day === null || runsOn.has(day - Math.floor(departure / dayLength))) boardingIndex = index;
        return;
      }
      if (boardingIndex < 0) return;
      const [boarding, , depart] = stops[boardingIndex];
      const duration = arrival - depart;
      if (duration <= 0 || duration > maxTime) return;
      const existing = best.get(destination);
      if (!existing || duration < existing.duration) {
        best.set(destination, { destination, boarding, code, depart, arrival, duration, stops, boardingIndex, index });
      }
    });
  });
  return [...best.values()].sort((a, b) => a.duration - b.duration || stations[a.destination][0].localeCompare(stations[b.destination][0], 'zh-Hans-CN'));
}

function button(text, className) {
  const element = document.createElement('button');
  element.type = 'button';
  element.textContent = text;
  if (className) element.className = className;
  return element;
}

function svgIcon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(svg.namespaceURI, 'use');
  use.setAttribute('href', '#' + name);
  svg.append(use);
  return svg;
}

function showOptions(query = '') {
  const phrase = normalizeSearch(query.trim());
  candidates = originList.filter(entry => entry.label.includes(phrase) || entry.search.some(text => text.includes(phrase))).sort((a, b) =>
    Number(b.label.startsWith(phrase)) - Number(a.label.startsWith(phrase)) || Number(b.city) - Number(a.city)
  );
  const ordered = candidates.slice(0, 25);
  selectedIndex = -1;
  originInput.removeAttribute('aria-activedescendant');
  originOptions.replaceChildren();
  if (!ordered.length) {
    const empty = document.createElement('div');
    empty.className = 'empty';
    empty.textContent = '时刻表中没有匹配的出发地。';
    originOptions.append(empty);
  }
  ordered.forEach((entry, index) => {
    const option = button(entry.label, 'origin-option');
    option.id = 'origin-option-' + index;
    option.setAttribute('role', 'option');
    option.setAttribute('aria-selected', 'false');
    option.tabIndex = -1;
    const label = document.createElement('small');
    label.textContent = entry.city ? '城市' : '车站';
    option.append(label);
    option.addEventListener('click', () => chooseOrigin(entry));
    originOptions.append(option);
  });
  originOptions.hidden = false;
  originInput.setAttribute('aria-expanded', 'true');
}

function closeOptions() {
  originOptions.hidden = true;
  originInput.setAttribute('aria-expanded', 'false');
  originInput.removeAttribute('aria-activedescendant');
  originInput.value = origin.label;
}

function chooseOrigin(entry) {
  origin = entry;
  selected = null;
  resultFilter.value = '';
  closeOptions();
  hideTooltip();
  stopAnimation();
  direct = directJourneys(origin.ids, travelDay);
  $('map-origin').textContent = origin.label;
  $('map-origin-detail').textContent = origin.city ? origin.ids.length + ' 个车站' : '按站出发';
  $('quick').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(origin.city && b.textContent === origin.label)));
  resultList.scrollTop = 0;
  updateBudget(budget);
  fitMap();
}

originInput.addEventListener('focus', () => {
  originInput.select();
  showOptions();
});
originInput.addEventListener('input', () => showOptions(originInput.value));
$('origin-toggle').addEventListener('click', () => {
  if (originOptions.hidden) originInput.focus();
  else closeOptions();
});
document.addEventListener('pointerdown', event => {
  if (!event.target.closest('.origin-control')) closeOptions();
});
document.addEventListener('focusin', event => {
  if (!event.target.closest('.origin-control')) closeOptions();
});
originInput.addEventListener('keydown', event => {
  const count = Math.min(25, candidates.length);
  if (event.key === 'Escape') {
    closeOptions();
    return;
  }
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault();
    if (originOptions.hidden) showOptions();
    const size = Math.min(25, candidates.length);
    if (!size) return;
    const movement = event.key === 'ArrowDown' ? 1 : -1;
    selectedIndex = selectedIndex < 0 && movement < 0 ? size - 1 : (selectedIndex + movement + size) % size;
    originOptions.querySelectorAll('[role=option]').forEach((option, index) => option.setAttribute('aria-selected', String(index === selectedIndex)));
    const active = $('origin-option-' + selectedIndex);
    originInput.setAttribute('aria-activedescendant', active.id);
    active.scrollIntoView({ block: 'nearest' });
  }
  if (event.key === 'Enter' && !originOptions.hidden && count) {
    event.preventDefault();
    chooseOrigin(candidates[Math.max(0, selectedIndex)]);
  }
});

['上海', '北京', '广州', '深圳', '成都', '武汉'].forEach(label => {
  const entry = originList.find(x => x.label === label && x.city);
  if (!entry) return;
  const control = button(label);
  control.addEventListener('click', () => chooseOrigin(entry));
  $('quick').append(control);
});

const allDates = $('all-dates');
allDates.addEventListener('click', () => {
  const showAll = travelDay !== null;
  allDates.setAttribute('aria-pressed', String(showAll));
  dateInput.disabled = showAll;
  travelDay = showAll ? null : dateToDay(dateInput.value);
  chooseOrigin(origin);
});
dateInput.addEventListener('change', () => {
  if (!dateInput.value || !dateInput.validity.valid) {
    dateInput.value = dayToDate(travelDay);
    return;
  }
  travelDay = dateToDay(dateInput.value);
  chooseOrigin(origin);
});

const mapColors = ['#a2ffca', '#70ebb1', '#50d79a', '#43bc8b'];
const dotColors = ['#1e7c51', '#288e61', '#429d74', '#59a98b'];
function timeBand(minutes) {
  return minutes <= 60 ? 0 : minutes <= 180 ? 1 : minutes <= 360 ? 2 : 3;
}

function renderResults() {
  const phrase = resultFilter.value.trim().toLowerCase();
  const matches = reachable.filter(trip => stations[trip.destination][0].includes(phrase) || trip.code.toLowerCase().includes(phrase));
  const keepFocus = document.activeElement?.dataset?.stop;
  const holder = document.createDocumentFragment();
  if (!matches.length) {
    const empty = document.createElement('p');
    empty.className = 'empty';
    empty.textContent = !reachable.length
      ? direct.length ? '当前时间内没有直达车站。可以试试拉长时间。' : '所选日期没有该出发地的直达班次。可以试试其他日期。'
      : '没有匹配的可达车站。';
    holder.append(empty);
  }
  matches.forEach(trip => {
    const row = button('', 'row');
    row.dataset.stop = trip.destination;
    row.setAttribute('aria-pressed', String(selected?.destination === trip.destination));
    const dot = document.createElement('span');
    dot.className = 'row-dot';
    dot.style.setProperty('--dot', dotColors[timeBand(trip.duration)]);
    const name = document.createElement('span');
    name.className = 'row-name';
    name.append(stations[trip.destination][0]);
    const code = document.createElement('small');
    code.textContent = trip.code + ' · ' + stations[trip.boarding][0] + '出发';
    name.append(code);
    const duration = document.createElement('span');
    duration.className = 'row-time';
    duration.textContent = shortDuration(trip.duration);
    row.append(dot, name, duration);
    row.addEventListener('click', () => selectTrip(trip, false));
    holder.append(row);
  });
  resultList.replaceChildren(holder);
  if (keepFocus !== undefined) resultList.querySelector('[data-stop="' + keepFocus + '"]')?.focus({ preventScroll: true });
}

function renderDetail() {
  const element = $('detail');
  element.hidden = !selected;
  element.replaceChildren();
  if (!selected) return;
  const title = document.createElement('div');
  title.className = 'detail-head';
  const heading = document.createElement('strong');
  heading.textContent = selected.code + ' · ' + shortDuration(selected.duration);
  const close = button('');
  close.setAttribute('aria-label', '关闭班次详情');
  close.append(svgIcon('close-icon'));
  close.addEventListener('click', () => {
    const id = selected.destination;
    selectTrip(null, false);
    resultList.querySelector('[data-stop="' + id + '"]')?.focus();
  });
  title.append(heading, close);
  const line = document.createElement('p');
  const dayStart = Math.floor(selected.depart / dayLength) * dayLength;
  line.textContent = stations[selected.boarding][0] + ' ' + clock(selected.depart - dayStart) +
    ' → ' + stations[selected.destination][0] + ' ' + clock(selected.arrival - dayStart);
  const link = document.createElement('a');
  link.href = 'https://www.12306.cn/';
  link.target = '_blank';
  link.rel = 'noopener';
  link.textContent = '去 12306 核对班次';
  element.append(title, line, link);
}

function selectTrip(trip, revealRow) {
  selected = trip;
  if (revealRow && trip) {
    resultFilter.value = '';
    renderResults();
    const row = resultList.querySelector('[data-stop="' + trip.destination + '"]');
    if (row) resultList.scrollTop = Math.max(0, row.offsetTop - resultList.offsetTop - 8);
  } else {
    resultList.querySelectorAll('.row').forEach(row => row.setAttribute('aria-pressed', String(Number(row.dataset.stop) === trip?.destination)));
  }
  renderDetail();
  requestPaint();
}

resultFilter.addEventListener('input', renderResults);

function updateBudget(value) {
  budget = Math.max(0, Math.min(maxTime, value));
  budgetInput.value = budget;
  budgetInput.style.setProperty('--progress', (100 * budget / maxTime) + '%');
  budgetInput.setAttribute('aria-valuetext', shortDuration(budget));
  $('budget-value').textContent = shortDuration(budget);
  const former = reachable;
  reachable = direct.filter(x => x.duration <= budget);
  if (former.length !== reachable.length || former[0] !== reachable[0]) {
    reachableById = new Map(reachable.map(x => [x.destination, x]));
    renderResults();
  } else if (!resultList.childElementCount) {
    renderResults();
  }
  if (selected && !reachableById.has(selected.destination)) {
    selectTrip(null, false);
  } else if (!selected) {
    $('detail').hidden = true;
  }
  if (currentTotal !== reachable.length) {
    currentTotal = reachable.length;
    $('total').textContent = currentTotal;
  }
  $('ticks').querySelectorAll('button').forEach(b => b.classList.toggle('current', Number(b.dataset.time) === budget));
  hideTooltip();
  requestPaint();
}

const play = $('play');
function stopAnimation() {
  if (interval !== null) {
    clearInterval(interval);
    interval = null;
  }
  play.querySelector('use').setAttribute('href', '#play-icon');
  play.querySelector('span').textContent = '播放';
  play.setAttribute('aria-pressed', 'false');
}
play.addEventListener('click', () => {
  if (interval !== null) {
    stopAnimation();
    return;
  }
  animationStopsAt = Math.min(maxTime, Math.max(defaultTime, direct.at(-1)?.duration ?? maxTime));
  if (budget >= animationStopsAt || budget === defaultTime) updateBudget(0);
  play.querySelector('use').setAttribute('href', '#pause-icon');
  play.querySelector('span').textContent = '暂停';
  play.setAttribute('aria-pressed', 'true');
  interval = setInterval(() => {
    updateBudget(Math.min(animationStopsAt, budget + 7));
    if (budget >= animationStopsAt) stopAnimation();
  }, 70);
});
budgetInput.addEventListener('input', () => {
  stopAnimation();
  updateBudget(Number(budgetInput.value));
});
$('reset').addEventListener('click', () => {
  stopAnimation();
  updateBudget(defaultTime);
});
[0, 60, 120, 180, 240, 360, 480, 600, 720].forEach(time => {
  const tick = button(time / 60 + 'h');
  tick.dataset.time = time;
  tick.setAttribute('aria-label', time / 60 + ' 小时');
  tick.addEventListener('click', () => {
    stopAnimation();
    updateBudget(time);
  });
  $('ticks').append(tick);
});

function mercator(latitude) {
  const rad = latitude * Math.PI / 180;
  return Math.log(Math.tan(Math.PI / 4 + rad / 2)) * 180 / Math.PI;
}

const points = stations.map(([, lon, lat]) => [lon, mercator(lat)]);
const landRings = land.map(ring => ring.map(([lon, lat]) => [lon, mercator(lat)]));
const fullNetwork = new Map();
trips.forEach(([, , stops]) => {
  for (let i = 1; i < stops.length; i += 1) {
    const a = stops[i - 1][0];
    const b = stops[i][0];
    const key = Math.min(a, b) + ':' + Math.max(a, b);
    fullNetwork.set(key, [a, b]);
  }
});
const camera = { x: 114, y: mercator(33), scale: 20 };
let width = 0;
let height = 0;
let pixelRatio = 1;
let frame = 0;
let screen = [];
let drag = null;
let skipClick = false;

function pointToScreen([x, y]) {
  return [(x - camera.x) * camera.scale + width / 2, (camera.y - y) * camera.scale + height / 2];
}

function resizeMap() {
  const rect = map.getBoundingClientRect();
  const first = !width;
  if (!rect.width || !rect.height) return;
  width = rect.width;
  height = rect.height;
  pixelRatio = Math.min(window.devicePixelRatio || 1, 2.5);
  map.width = Math.round(width * pixelRatio);
  map.height = Math.round(height * pixelRatio);
  if (first) fitMap();
  requestPaint();
}

function fitMap() {
  if (!width || !height) return;
  const focus = [...origin.ids, ...reachable.map(x => x.destination)];
  const xs = focus.map(id => points[id][0]);
  const ys = focus.map(id => points[id][1]);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  camera.x = (minX + maxX) / 2;
  camera.y = (minY + maxY) / 2;
  const xSpread = Math.max(maxX - minX, 17);
  const ySpread = Math.max(maxY - minY, 16);
  camera.scale = Math.max(6, Math.min(46, (width - 106) / xSpread, (height - 112) / ySpread));
  hideTooltip();
  requestPaint();
}

function zoom(factor, x = width / 2, y = height / 2) {
  const before = camera.scale;
  camera.scale = Math.min(185, Math.max(6, before * factor));
  camera.x += (x - width / 2) * (1 / before - 1 / camera.scale);
  camera.y -= (y - height / 2) * (1 / before - 1 / camera.scale);
  hideTooltip();
  requestPaint();
}

function strokeLine(a, b) {
  ctx.moveTo(screen[a][0], screen[a][1]);
  ctx.lineTo(screen[b][0], screen[b][1]);
}

function dot(x, y, radius, fill, stroke = null, size = 1) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, 2 * Math.PI);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = size;
    ctx.stroke();
  }
}

function paintGeography() {
  ctx.fillStyle = '#101e23';
  ctx.fillRect(0, 0, width, height);
  ctx.beginPath();
  landRings.forEach(ring => {
    ring.forEach((point, index) => {
      const [x, y] = pointToScreen(point);
      if (index === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
  });
  const landFill = ctx.createLinearGradient(0, 0, width, height);
  landFill.addColorStop(0, '#243631');
  landFill.addColorStop(1, '#1d322d');
  ctx.fillStyle = landFill;
  ctx.fill();
  ctx.strokeStyle = '#526c62';
  ctx.lineWidth = .85;
  ctx.stroke();
  ctx.beginPath();
  for (let lon = 70; lon <= 150; lon += 5) {
    const [x] = pointToScreen([lon, 0]);
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
  }
  for (let lat = 10; lat <= 60; lat += 5) {
    const [, y] = pointToScreen([0, mercator(lat)]);
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
  }
  ctx.strokeStyle = '#8aaba51c';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.font = '11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#8da9adad';
  [[124, 36.2, '黄 海'], [126.5, 28.8, '东 海'], [117, 17.9, '南 海']].forEach(([lon, lat, label]) => {
    const [x, y] = pointToScreen([lon, mercator(lat)]);
    ctx.fillText(label, x, y);
  });
}

function paintRoutes() {
  const active = new Map();
  reachable.forEach(trip => {
    for (let i = trip.boardingIndex + 1; i <= trip.index; i += 1) {
      const [a] = trip.stops[i - 1];
      const [b, arrival] = trip.stops[i];
      const key = Math.min(a, b) + ':' + Math.max(a, b);
      const duration = arrival - trip.depart;
      const old = active.get(key);
      if (!old || old.duration > duration) active.set(key, { a, b, duration });
    }
  });
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#90a79538';
  ctx.lineWidth = 1;
  ctx.beginPath();
  fullNetwork.forEach(([a, b]) => strokeLine(a, b));
  ctx.stroke();
  ctx.strokeStyle = '#4fe5a323';
  ctx.lineWidth = 10;
  ctx.beginPath();
  active.forEach(({ a, b }) => strokeLine(a, b));
  ctx.stroke();
  mapColors.forEach((color, band) => {
    ctx.beginPath();
    active.forEach(({ a, b, duration }) => {
      if (timeBand(duration) === band) strokeLine(a, b);
    });
    ctx.strokeStyle = color + 'ad';
    ctx.lineWidth = 2;
    ctx.stroke();
  });
  if (selected) {
    ctx.beginPath();
    for (let i = selected.boardingIndex + 1; i <= selected.index; i += 1) {
      strokeLine(selected.stops[i - 1][0], selected.stops[i][0]);
    }
    ctx.strokeStyle = '#e0fff0';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
}

function paintStations() {
  const originIds = new Set(origin.ids);
  const prominent = new Set(stationLabelIds);
  screen.forEach(([x, y], id) => {
    if (x < -12 || x > width + 12 || y < -12 || y > height + 12) return;
    const route = reachableById.get(id);
    if (originIds.has(id)) return;
    if (route) {
      const color = mapColors[timeBand(route.duration)];
      dot(x, y, 6.4, color + '31');
      dot(x, y, prominent.has(id) ? 3.4 : 2.5, color);
    } else {
      dot(x, y, prominent.has(id) ? 2.55 : 1.25, prominent.has(id) ? '#90a696' : '#788f825e');
    }
  });
  if (selected) {
    const [x, y] = screen[selected.destination];
    dot(x, y, 9.5, '#ccffe533', '#dcffea', 1.6);
  }
  origin.ids.filter(id => serviceStops.has(id)).forEach(id => {
    const [x, y] = screen[id];
    dot(x, y, 11, '#bdffe745');
    dot(x, y, 5, '#10261f', '#ddffeb', 2);
  });
}

function paintLabels() {
  const anchor = origin.ids.find(id => serviceStops.has(id));
  const priority = [...new Set([anchor, selected?.destination, ...stationLabelIds, ...(camera.scale > 42 ? reachable.map(x => x.destination) : [])])];
  const boxes = [{ x: 0, y: 0, w: 135, h: 89 }, { x: 0, y: height - 51, w: 279, h: 51 }];
  priority.forEach(id => {
    if (id === undefined) return;
    const [x, y] = screen[id];
    const primary = id === anchor || id === selected?.destination;
    const name = id === anchor ? origin.label : selected?.destination === id ? stations[id][0] : majorLabels.get(id) || stations[id][0];
    const font = primary ? 14 : 12;
    ctx.font = (primary ? '720 ' : '560 ') + font + 'px "PingFang SC", "Microsoft YaHei", sans-serif';
    const labelWidth = ctx.measureText(name).width;
    const right = { x: x + 8, y: y - 9, w: labelWidth + 5, h: 15 };
    const left = { ...right, x: x - labelWidth - 12 };
    const position = [right, left].find(box => box.x > 3 && box.x + box.w < width - 8 && box.y > 3 && box.y + box.h < height - 3 && !boxes.some(other =>
      box.x < other.x + other.w && box.x + box.w > other.x && box.y < other.y + other.h && box.y + box.h > other.y
    ));
    if (!position) return;
    boxes.push(position);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = '#172622';
    ctx.lineWidth = 3;
    ctx.strokeText(name, position.x, y);
    ctx.fillStyle = primary ? '#f2fff8' : reachableById.has(id) ? '#c2f4d8' : '#a4b8ae';
    ctx.fillText(name, position.x, y);
    ctx.textBaseline = 'alphabetic';
  });
}

function requestPaint() {
  if (!width || frame) return;
  frame = requestAnimationFrame(() => {
    frame = 0;
    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    screen = points.map(pointToScreen);
    paintGeography();
    paintRoutes();
    paintStations();
    paintLabels();
  });
}

function mapPosition(event) {
  const rect = map.getBoundingClientRect();
  return [event.clientX - rect.left, event.clientY - rect.top];
}

function stationAt(x, y) {
  let best = null;
  let distance = 11 ** 2;
  reachable.forEach(trip => {
    const [sx, sy] = screen[trip.destination] ?? [-999, -999];
    const squared = (sx - x) ** 2 + (sy - y) ** 2;
    if (squared < distance) {
      distance = squared;
      best = trip;
    }
  });
  return best;
}

function hideTooltip() {
  tooltip.hidden = true;
  map.classList.remove('over-station');
}

map.addEventListener('pointerdown', event => {
  if (event.button !== 0) return;
  const [x, y] = mapPosition(event);
  drag = { x, y, initialX: camera.x, initialY: camera.y };
  skipClick = false;
  map.setPointerCapture(event.pointerId);
  hideTooltip();
});

map.addEventListener('pointermove', event => {
  const [x, y] = mapPosition(event);
  if (drag) {
    if (Math.hypot(x - drag.x, y - drag.y) > 3) skipClick = true;
    if (skipClick) {
      camera.x = Math.min(147, Math.max(73, drag.initialX - (x - drag.x) / camera.scale));
      camera.y = Math.min(mercator(57), Math.max(mercator(8), drag.initialY + (y - drag.y) / camera.scale));
      map.classList.add('dragging');
      requestPaint();
    }
    return;
  }
  const hit = stationAt(x, y);
  if (!hit) {
    hideTooltip();
    return;
  }
  tooltip.textContent = stations[hit.destination][0] + ' · ' + shortDuration(hit.duration);
  tooltip.hidden = false;
  tooltip.style.left = Math.max(5, Math.min(x + 12, width - tooltip.offsetWidth - 7)) + 'px';
  tooltip.style.top = Math.max(5, y - 40) + 'px';
  map.classList.add('over-station');
});

function endPan() {
  drag = null;
  map.classList.remove('dragging');
}
map.addEventListener('pointerup', endPan);
map.addEventListener('pointercancel', endPan);
map.addEventListener('pointerleave', hideTooltip);
map.addEventListener('click', event => {
  if (skipClick) {
    skipClick = false;
    return;
  }
  const trip = stationAt(...mapPosition(event));
  if (trip) selectTrip(trip, true);
});
map.addEventListener('wheel', event => {
  if (!event.ctrlKey && !event.metaKey) return;
  event.preventDefault();
  zoom(Math.exp(-event.deltaY * .003), ...mapPosition(event));
}, { passive: false });

$('zoom-in').addEventListener('click', () => zoom(1.28));
$('zoom-out').addEventListener('click', () => zoom(1 / 1.28));
$('fit-map').addEventListener('click', fitMap);
$('about-button').addEventListener('click', () => $('about').showModal());
$('about').addEventListener('click', event => {
  if (event.target !== $('about')) return;
  const bounds = $('about').getBoundingClientRect();
  if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) $('about').close();
});
$('coverage').textContent = '全国动车时刻表 · ' + trips.length.toLocaleString('en-US') + ' 个车次 · ' +
  stations.length.toLocaleString('en-US') + ' 个车站 · ' + feed.version + ' 快照';
$('about-coverage').textContent = '已接入 ' + feed.version + ' 的全国铁路 GTFS，覆盖 G、D、C 字头车次。' +
  '开行日期范围为 ' + dateInput.min + ' 至 ' + dateInput.max + '，各日期的车次以快照收录为准。';
$('release-link').href = feed.source;
chooseOrigin(origin);
if (ctx) {
  new ResizeObserver(resizeMap).observe(map);
  resizeMap();
}
