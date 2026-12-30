import { header, id, t, announce } from '../common.js';
import { clock, runners, distances, replay } from './model.js';

header(
  'Mellantid',
  '<svg width="37" height="30" viewBox="0 0 37 30" fill="currentColor" aria-hidden="true"><path d="M0 26 11 4h6L6 26zm10 0L21 4h6L16 26zm10 0L31 4h6L26 26z"/></svg>',
  t('Race replay', 'Följ loppet')
);
const checkpoints = ['5 km', '10 km', t('Finish', 'Mål')];
let result = replay;
let point = 0;
let focus = 0;

id('app').innerHTML = `
  <div class="row lead"><div><p class="label" id="source"></p><h1>Sundet 15 km</h1></div>
    <div role="group" aria-label="${t('Checkpoint', 'Passering')}" class="checkpoints">
    ${checkpoints.map((label, i) => `<button data-point="${i}">${label}</button>`).join('')}
    </div>
  </div>
  <div class="board">
    <section class="field">
      <h2>${t('Race positions', 'Placeringar')}</h2>
      <div id="tracks" aria-hidden="true"></div>
      <div class="ranking">
        <div class="line labels"><span>${t('Runner', 'Löpare')}</span><span>${t('Time', 'Tid')}</span><span>${t('Gap', 'Efter')}</span></div>
        <div id="times"></div>
      </div>
    </section>
    <section class="detail">
      <div id="athlete"></div>
      <div id="splits"></div>
      <p class="small">${t('Select a runner in the standings to compare their five-kilometre splits.', 'Välj en löpare i resultatlistan för att jämföra tiderna för varje femkilometerssträcka.')}</p>
    </section>
  </div>`;
id('foot').innerHTML = `
  <h2>${t('How the results reach this page', 'Så kommer tiderna in på sidan')}</h2>
  <p>${t('For this fictional race, a private function checks the recording from the timing mats. Events passes the same recording to two services that work independently.', 'I det här fiktiva loppet kontrollerar en privat funktion tiderna från tidtagningsmattorna. Events skickar samma tider till två tjänster som arbetar oberoende av varandra.')}</p>
  <div class="explanation">
    <div><h3>${t('Standings service', 'Placeringar')}</h3><p id="placing"></p></div>
    <div><h3>${t('Pace service', 'Tempo')}</h3><p id="calculation"></p></div>
  </div>
  <p>${t('The app combines the two results for the same race. Switching runners or checkpoints reuses the data already on your device.', 'Appen visar resultaten när båda tjänsterna är klara med samma lopp. När du byter löpare eller passering används tiderna som redan finns på din enhet.')}</p>`;

function explain() {
  const name = runners[focus].name;
  const km = distances[point];
  const row = result.standings[point];
  const rank = row.findIndex((entry) => entry.runner === focus) + 1;
  const time = row[rank - 1].time;
  const last = point ? result.standings[point - 1].find((entry) => entry.runner === focus).time : 0;
  const speed = clock(result.pace[point][focus]);
  id('placing').textContent = t(
    `At ${km} km the service compares all three times. ${name} ranks ${rank} of 3 with a time of ${clock(time)}.`,
    `Tjänsten jämför de tre löparnas tider vid ${km} km. ${name} ligger på plats ${rank} med tiden ${clock(time)}.`
  );
  id('calculation').textContent = t(
    `${name} ran the last 5 km in ${clock(time - last)}. Dividing that time by five gives a pace of ${speed} min/km.`,
    `${name} sprang de senaste 5 km på ${clock(time - last)}. Delar man tiden med fem blir tempot ${speed} min/km.`
  );
}

function draw() {
  const pos = (i, runner) => 16 + result.standings[i].findIndex((r) => r.runner === runner) * 55;
  const x = [14, 280, 546];
  const paths = runners
    .map((_, runner) => {
      const [a, b, c] = distances.map((_, i) => pos(i, runner));
      return `<g class="bib${runner}" opacity="${focus === runner ? 1 : 0.53}">
      <path d="M14 ${a} C155 ${a} 139 ${b} 280 ${b} S405 ${c} 546 ${c}" stroke="currentColor" stroke-width="5" fill="none"/>
      ${x.map((cx, i) => `<circle cx="${cx}" cy="${pos(i, runner)}" r="${i === point ? 9 : 5}" stroke="white" stroke-width="3" fill="currentColor"/>`).join('')}
    </g>`;
    })
    .join('');
  id('tracks').innerHTML =
    `<svg viewBox="0 0 560 142"><path d="M14 4v134M280 4v134M546 4v134" stroke="#d3dae4"/>${paths}</svg>
    <div>${checkpoints.map((v, i) => `<span class="${i === point ? 'here' : ''}">${v}</span>`).join('')}</div>`;
}

function render() {
  const rows = result.standings[point];
  id('source').textContent = result.run
    ? t('Race replay', 'Repris') + ' · ' + result.run
    : t('Sample race', 'Exempellopp');
  document
    .querySelectorAll('[data-point]')
    .forEach((b, i) => b.setAttribute('aria-pressed', String(i === point)));
  draw();
  explain();
  id('times').innerHTML = rows
    .map(
      ({ runner, time }, index) =>
        `<button class="line" data-runner="${runner}" aria-pressed="${runner === focus}">
      <span><b class="bib${runner}">${index + 1}</b>${runners[runner].name}</span>
      <span>${clock(time)}</span><span>${index ? '+' + clock(time - rows[0].time) : '—'}</span>
    </button>`
    )
    .join('');
  const athlete = runners[focus];
  id('athlete').innerHTML = `<p class="label">#${athlete.bib} · ${athlete.name}</p>
    <h2>${clock(result.pace[point][focus])} <small>min/km</small></h2>
    <p>${t('Pace', 'Tempo')} · ${distances[point] - 5}–${distances[point]} km</p>`;
  id('splits').innerHTML =
    `<div class="line labels"><span>${t('Section', 'Sträcka')}</span><span>${t('Time', 'Tid')}</span><span>min/km</span></div>` +
    distances
      .map((km, i) => {
        const elapsed = (n) => result.standings[n].find((r) => r.runner === focus).time;
        return `<div class="line ${i === point ? 'current' : ''}"><span>${km - 5}–${km} km</span>
        <span>${clock(elapsed(i) - (i ? elapsed(i - 1) : 0))}</span><span>${clock(result.pace[i][focus])}</span></div>`;
      })
      .join('');
  announce(
    checkpoints[point] +
      ' · 1. ' +
      runners[rows[0].runner].name +
      ' · ' +
      athlete.name +
      ' ' +
      clock(result.pace[point][focus]) +
      ' min/km'
  );
}

document.querySelectorAll('[data-point]').forEach((b, i) => {
  b.onclick = () => {
    point = i;
    render();
  };
});
id('times').onclick = (e) => {
  const button = e.target.closest('button');
  if (!button) return;
  focus = Number(button.dataset.runner);
  render();
  document.querySelector('[data-runner="' + focus + '"]').focus({ preventScroll: true });
};
id('restart').onclick = () => {
  point = 0;
  focus = 0;
  render();
};
render();
if (location.protocol !== 'file:' && !document.documentElement.hasAttribute('data-preview')) {
  fetch('/api/race', { signal: AbortSignal.timeout(4000) })
    .then((response) => (response.ok ? response.json() : replay))
    .then((data) => {
      if (data.run) {
        result = data;
        render();
      }
    })
    .catch(() => {
      result = replay;
      render();
    });
}
