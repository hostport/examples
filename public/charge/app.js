import { id, t, money, number, header, sv } from '../common.js';
import { time, day, plan, sampleNight } from './planner.js';

const mark =
  '<svg width="35" height="35" viewBox="0 0 34 34" fill="none" stroke="#baf58c" stroke-width="2.8" stroke-linecap="round"><path d="M4 13v8M10 7v20M16 3v28M22 9v16M28 13v8"/></svg>';
header('Nattström', mark, t('Charge planner', 'Laddplanering'));
id('app').innerHTML = `<div class="heading">
  <div><h1>${t('When should I charge?', 'När ska jag ladda?')}</h1>
  <p>${t('Find the cheapest continuous charge from 18:00 until departure.', 'Hitta den billigaste sammanhängande laddningen från kl. 18 till avresa.')}</p></div>
  <span id="night"></span></div>
  <section class="layout">
    <div class="settings">
      <h2>${t('Your car', 'Din bil')}</h2>
      <label for="zone">${t('Electricity area', 'Elområde')}</label>
      <select id="zone"><option value="SE1">SE1 · Luleå</option><option value="SE2">SE2 · Sundsvall</option>
        <option value="SE3" selected>SE3 · Stockholm</option><option value="SE4">SE4 · Malmö</option></select>
      <div class="pair">
      <label>${t('Ready by', 'Klar senast')}<select id="departure">
        ${['04:00', '05:00', '06:00', '06:30', '07:00', '07:30', '08:00', '09:00'].map((h) => `<option ${h === '07:00' ? 'selected' : ''}>${h}</option>`).join('')}
      </select></label>
      <label>${t('Power', 'Effekt')}<select id="power"><option value="3.7">3.7 kW</option><option value="7.4">7.4 kW</option><option value="11" selected>11 kW</option></select></label>
      </div>
      ${['level', 'target']
        .map(
          (
            key,
            i
          ) => `<label class="row" for="${key}">${i ? t('Charge to', 'Ladda till') : t('Current battery', 'Batterinivå')}<output id="${key}Value"></output></label>
      <input type="range" min="${i ? 5 : 0}" max="${i ? 100 : 95}" step="5" id="${key}" value="${i ? 80 : 25}">`
        )
        .join('')}
      <p class="small">${t('60 kWh battery · fixed charging power', '60 kWh batteri · konstant laddeffekt')}</p>
    </div>
    <div class="forecast">
      <div id="result" aria-live="polite"></div>
      <div class="row chart-head"><strong>${t('Spot price', 'Spotpris')} · öre/kWh</strong>
        <span class="key">${t('Charging', 'Laddning')}</span></div>
      <div id="chart"></div>
      <p class="small" id="hover"></p>
      <div class="totals" id="comparison"></div>
    </div>
  </section>`;
id('foot').innerHTML =
  `${t('Market data from', 'Marknadsdata från')} <a href="https://www.elprisetjustnu.se/elpris-api">Elpriset just nu</a>.
  ${t('Spot prices only. Estimates exclude losses, taxes, markups and grid fees. This planner never controls a charger.', 'Endast spotpris. Laddförluster, skatter, påslag och nätavgifter ingår inte. Planeringen styr ingen laddare.')}`;

let night,
  requestId = 0;
function plot(prices, best) {
  const data = prices.slice(0, -1);
  const rates = data.map((s) => s.price * 100);
  const max = Math.max(1, ...rates),
    min = Math.min(0, ...rates);
  const y = (value) => 15 + ((max - value) * 182) / (max - min);
  const w = 720 / data.length;
  const title = (i) => time(data[i].at) + ' · ' + number(rates[i], 1) + ' öre/kWh';
  id('chart').innerHTML =
    `<svg viewBox="0 0 780 235" role="img" aria-label="${t('Electricity price per quarter hour', 'Elpris per kvart')}">
    ${[max, (max + min) / 2, min].map((p) => `<path d="M46 ${y(p)}h720" stroke="#37524e"/><text x="37" y="${y(p) + 5}" text-anchor="end">${Math.round(p)}</text>`).join('')}
    ${data
      .map((s, i) => {
        const active = best && i >= best.index && i < best.index + best.length;
        const x = 46 + i * w;
        return `<rect x="${x}" y="${Math.min(y(0), y(rates[i]))}" width="${w - 2}" height="${Math.max(1, Math.abs(y(0) - y(rates[i])))}" fill="${active ? '#baf58c' : best && i >= best.cutoff ? '#47635f' : '#74aaa3'}" rx="2"/>
      <rect x="${x}" y="0" height="205" width="${w}" data-slot="${i}" fill="transparent"><title>${title(i)}</title></rect>
      ${i % 8 === 0 ? `<text x="${x}" y="225">${time(s.at)}</text>` : ''}`;
      })
      .join('')}</svg>`;
  const hint = t('15-minute intervals · Stockholm time', 'Kvartspriser · svensk tid');
  id('hover').textContent = hint;
  id('chart').onpointermove = (e) => {
    const i = e.target.dataset.slot;
    id('hover').textContent = i !== undefined ? title(i) : hint;
  };
  id('chart').onpointerleave = () => (id('hover').textContent = hint);
}

function render() {
  const level = Number(id('level').value),
    target = Number(id('target').value);
  id('levelValue').textContent = level + '%';
  id('targetValue').textContent = target + '%';
  const energy = ((target - level) * 60) / 100;
  const best = plan(night.prices, id('departure').value, energy, Number(id('power').value));
  id('result').innerHTML = best
    ? `<p>${t('Lowest cost window', 'Billigaste laddtid')} · ${number(energy)} kWh</p><h2>${time(best.start)} – ${time(best.finish)}</h2>`
    : `<p>${t('Charging plan', 'Laddplan')}</p><h2 class="warning">${energy <= 0 ? t('Target already reached', 'Laddmålet är redan uppnått') : t('Allow more time or lower your target', 'Välj en senare avresa eller sänk målet')}</h2>`;
  id('comparison').innerHTML = best
    ? [
        [t('Start at 18:00', 'Start kl. 18'), best.immediate],
        [t('Planned cost', 'Planerad kostnad'), best.cost],
        [t('You save', 'Du sparar'), best.immediate - best.cost],
      ]
        .map(([label, value]) => `<div>${label}<strong>${money(value, 2)}</strong></div>`)
        .join('')
    : '';
  plot(night.prices, best);
}

async function load() {
  const key = ++requestId;
  const zone = id('zone').value;
  night = sampleNight(zone);
  id('night').textContent = t(
    'Sample prices · checking market data…',
    'Exempelpriser · hämtar marknadsdata…'
  );
  render();
  if (location.protocol !== 'file:' && !document.documentElement.hasAttribute('data-preview')) {
    try {
      const response = await fetch('/api/prices/' + zone, { signal: AbortSignal.timeout(9000) });
      if (!response.ok) throw new Error('Price service unavailable');
      const data = await response.json();
      if (key !== requestId) return;
      if (data.prices?.length > 2) night = data;
    } catch {
      /* Keep the clearly labelled sample when the feed is unavailable. */
    }
  }
  if (key !== requestId) return;
  const date = new Intl.DateTimeFormat(sv ? 'sv-SE' : 'en-GB', {
    month: 'short',
    day: 'numeric',
    timeZone: 'Europe/Stockholm',
  });
  const dates = date.formatRange(night.prices[0].at, night.prices.at(-1).at);
  const past = day(night.prices[0].at) < day(Date.now());
  id('night').textContent =
    zone +
    ' · ' +
    (night.sample
      ? t('Sample prices', 'Exempelpriser')
      : (past ? t('Previous night', 'Föregående natt') : t('Published prices', 'Publicerade priser')) +
        ' · ' +
        dates);
  render();
}

for (const name of ['power', 'departure', 'level', 'target']) id(name).oninput = render;
id('zone').onchange = load;
id('restart').onclick = () => {
  for (const key of ['zone', 'power', 'departure', 'level', 'target']) {
    const control = id(key);
    control.value = control.defaultValue ?? control.querySelector('[selected]').value;
  }
  load();
};
load();
