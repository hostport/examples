import { header, id, t, announce } from '../common.js';
import { newOrder, change, sizes, original, stages } from './order.js';

header(
  'Fjällvik',
  '<svg width="40" height="28" viewBox="0 0 42 28" fill="none" stroke="currentColor" stroke-width="3"><path d="M2 25 15 5l5 8M12 25 26 3l14 22H22l6-9"/></svg>',
  t('Exchange an item', 'Byt en vara')
);
const offline = location.protocol === 'file:' || document.documentElement.hasAttribute('data-preview');
const labels = [
  t('Delivered', 'Levererad'),
  t('Reserved', 'Reserverad'),
  t('Returned', 'Returnerad'),
  t('Dispatched', 'Skickad'),
];
const reasons = {
  small: t('Too small', 'För liten'),
  large: t('Too large', 'För stor'),
  fit: t('Different fit', 'Annan passform'),
};
const headings = [
  t('Find your size', 'Hitta rätt storlek'),
  t('Replacement reserved', 'Ny storlek reserverad'),
  t('Return received', 'Returen har kommit fram'),
  t('Your jacket is on its way', 'Din jacka är på väg'),
];
let order = newOrder(),
  selection = 'L',
  reason = 'small',
  pending = false;
let token = offline ? null : (sessionStorage.getItem('order') ?? crypto.randomUUID());

id('app').innerHTML = `<div class="page">
  <figure>
    <div class="photo">
      <img src="shell.svg" alt="${t('Rust orange hooded shell jacket', 'Rostorange skaljacka med huva')}">
    </div>
    <figcaption class="row"><div><strong>${t('Kust shell jacket', 'Kust skaljacka')}</strong>
      <p class="small">${t('Burnt orange', 'Rostorange')} · ${t('Size', 'Storlek')} ${original}</p></div>
      <strong>1 890 kr</strong></figcaption>
  </figure>
  <div class="panel">
    <p class="kicker">${t('Order', 'Beställning')} FV-1048</p>
    <h1 id="heading"></h1>
    <ol id="progress"></ol>
    <div id="step"></div>
    <p class="small" id="feedback" role="status"></p>
  </div>
</div>`;
id('foot').textContent = t(
  'Sample order. No real returns, shipping labels or payments. Each reset starts a new order.',
  'Exempelorder. Inga riktiga returer, fraktsedlar eller betalningar. Börja om för att prova med en ny order.'
);

function choose() {
  id('step').innerHTML =
    `<label for="reason">${t('Why are you exchanging it?', 'Varför vill du byta?')}</label>
    <select id="reason">${Object.entries(reasons)
      .map(([v, name]) => `<option value="${v}">${name}</option>`)
      .join('')}</select>
    <fieldset><legend>${t('Choose a new size', 'Välj en ny storlek')}</legend>
      <div class="sizes">${sizes.map((size) => `<button data-size="${size}" aria-pressed="${size === selection}" ${order.stock[size] ? '' : 'disabled'}>${size}</button>`).join('')}</div>
    </fieldset>
    <p class="small" id="available"></p>
    <div class="row fee"><span>${t('Exchange cost', 'Kostnad för byte')}</span><strong>0 kr</strong></div>
    <button class="primary" id="confirm"></button>`;
  id('reason').value = reason;
  id('reason').onchange = (e) => {
    reason = e.target.value;
  };
  function select(size) {
    selection = size;
    for (const b of document.querySelectorAll('[data-size]'))
      b.setAttribute('aria-pressed', String(b.dataset.size === size));
    id('available').textContent = size + ' · ' + order.stock[size] + t(' left in stock', ' kvar i lager');
    id('confirm').textContent = t('Exchange M for ', 'Byt M mot ') + size;
  }
  document.querySelectorAll('[data-size]').forEach((b) => (b.onclick = () => select(b.dataset.size)));
  select(selection);
  id('confirm').onclick = () => send({ kind: 'exchange', size: selection, reason });
}

function render() {
  const { stage, size } = order;
  id('heading').textContent = headings[stage];
  id('progress').innerHTML = labels
    .map(
      (label, i) =>
        `<li class="${i <= stage ? 'done' : ''}" ${i === stage ? 'aria-current="step"' : ''}>${label}</li>`
    )
    .join('');
  id('feedback').textContent = '';
  if (!stage) return choose();
  const next = [
    null,
    t('Receive and restock M', 'Ta emot och lägg tillbaka M i lager'),
    t('Dispatch replacement', 'Skicka den nya jackan'),
    t('Try a new order', 'Prova en ny order'),
  ];
  const info = [
    null,
    t(
      'We’ve put the last item in your chosen size aside.',
      'Vi har lagt undan den sista jackan i din storlek.'
    ),
    t(
      'We’ve checked your jacket and returned size M to stock.',
      'Vi har kontrollerat jackan och lagt tillbaka storlek M i lager.'
    ),
    t(
      'The exchange is complete. There’s nothing more to pay.',
      'Bytet är klart. Du behöver inte betala något mer.'
    ),
  ];
  if (order.stock[size] > 0)
    info[1] = t(
      'Your new size is reserved while we wait for the return.',
      'Vi håller din nya storlek medan vi väntar på returen.'
    );
  id('step').innerHTML =
    `<p>${info[stage]}</p><div class="row fee"><strong>M → ${size}</strong>${reasons[order.reason]}</div>
    <div class="store">
      <h2>${t('Warehouse view', 'Lagervy')}</h2>
      <p>${t('Available jackets by size', 'Tillgängliga jackor per storlek')}</p>
      <div class="stock">${sizes.map((s) => `<div>${s}<strong>${order.stock[s]}</strong></div>`).join('')}</div>
      <button id="next" class="primary">${next[stage]}</button>
    </div>`;
  id('next').onclick = () => (stage === 3 ? reset() : send({ kind: stage === 1 ? 'receive' : 'ship' }));
}

async function send(action) {
  if (pending) return;
  pending = true;
  id('restart').disabled = true;
  id('step').inert = true;
  try {
    let next;
    if (offline) next = change(order, action);
    else {
      const result = await fetch('/api/order', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-demo-order': token },
        body: JSON.stringify(action),
        signal: AbortSignal.timeout(10000),
      });
      if (!result.ok && result.status !== 409) throw new Error('Unavailable');
      next = await result.json();
      sessionStorage.setItem('order', token);
    }
    if (!next || !Number.isInteger(next.stage) || !stages[next.stage]) throw new Error('Invalid order');
    order = next;
    render();
    if (action.kind !== 'view') announce(headings[order.stage]);
  } catch {
    id('feedback').textContent = t(
      'The order could not be updated. Please try again.',
      'Det gick inte att uppdatera ordern. Försök igen.'
    );
  } finally {
    pending = false;
    id('step').inert = false;
    id('restart').disabled = false;
  }
}
function reset() {
  if (pending) return;
  if (!offline) {
    sessionStorage.removeItem('order');
    token = crypto.randomUUID();
  }
  order = newOrder();
  selection = 'L';
  reason = 'small';
  announce('');
  render();
}
id('restart').onclick = reset;
render();
if (!offline && sessionStorage.getItem('order')) send({ kind: 'view' });
