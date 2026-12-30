import { t, sv, header, id, money, announce } from '../common.js';
import { catalogue, estimate, total } from './estimate.js';

header(
  'Pensel',
  '<svg width="35" height="35" viewBox="0 0 32 32" fill="#983d21"><path d="M1 22V10L16 1l14 1v6L16 7 6 13v5L16 12l14 1v6l-12-1-12 8v5H1z"/></svg>',
  t('Quote studio', 'Offertverkstad')
);

const sample = t(
  'Repaint 42 m² of walls in the living room.\nPaint 18 m² of ceiling.\nInclude 2 interior doors.',
  'Måla om 42 m² väggar i vardagsrummet.\nMåla taket på 18 m².\nTa med 2 innerdörrar.'
);
let rows = [];
const unit = (r) => (r.unit === 'pcs' ? t('pcs', 'st') : r.unit);
const label = (r) => (sv ? r.sv : r.en);
const price = (amount) => money(amount);
let state = 'draft';

id('app').innerHTML = `<div class="headline">
  <div><p class="eyebrow">${t('Painting studio', 'Måleri')} / 024</p>
  <h1>${t('From enquiry to quote', 'Från förfrågan till offert')}</h1></div>
  <span id="status"></span></div>
  <div class="desk">
    <div class="brief">
      <section>
        <div class="row"><h2>${t('Customer enquiry', 'Kundförfrågan')}</h2>
          <span class="initials" aria-hidden="true">EL</span></div>
        <p class="sender">Elin Lind · ${t('Living room', 'Vardagsrum')}</p>
        <label for="request">${t('Describe one job per line', 'Beskriv ett moment per rad')}</label>
        <textarea id="request" rows="6" maxlength="800" spellcheck="false"></textarea>
        <p class="small">${t('Try walls, ceilings, doors or skirting boards. Use whole quantities.', 'Prova väggar, tak, dörrar eller golvlister. Ange heltal.')}</p>
        <button class="primary" id="generate">${t('Draft quote', 'Skapa offertförslag')}</button>
        <p id="feedback" role="status"></p>
      </section>
      <aside><h3>${t('How the draft works', 'Så skapas förslaget')}</h3>
      <p>${t('A small text classifier matches the work to your price list on this device. Check each line before sharing.', 'En lokal textmodell matchar arbetet mot prislistan. Granska varje rad innan du delar offerten.')}</p></aside>
    </div>
    <section class="paper">
      <div class="row"><h2 id="heading"></h2><span class="ref">P / 024</span></div>
      <p class="address">Elin Lind · Uppsala</p>
      <div id="items"></div>
      <div id="add" class="row">
        <select id="type" aria-label="${t('Job type', 'Moment')}">${catalogue.map((job) => `<option value="${job.id}">${label(job)}</option>`).join('')}</select>
        <button id="append">${t('Add line', 'Lägg till rad')}</button>
      </div>
      <div class="row total"><strong>${t('Total', 'Totalt')}</strong><output id="sum" aria-live="polite"></output></div>
      <p class="small">${t('Sample rates include materials and labour.', 'Exempelpriserna inkluderar material och arbete.')}</p>
      <div id="actions" class="row"></div>
    </section>
  </div>`;
id('foot').textContent = t(
  'Sample customer and prices. Approval stays in this tab. No quote is sent or signed.',
  'Exempelkund och fiktiva priser. Godkännandet gäller bara i den här fliken. Ingen offert skickas eller signeras.'
);

function update() {
  let valid = rows.length > 0;
  rows.forEach((row, i) => {
    const amount = id('amount' + i);
    const rate = id('rate' + i);
    if (amount && rate) {
      row.amount = amount.valueAsNumber;
      row.rate = rate.valueAsNumber;
      valid &&= amount.validity.valid && rate.validity.valid;
    }
    id('cost' + i).textContent = valid ? price(total([row])) : '—';
  });
  id('sum').textContent = valid ? price(total(rows)) : '—';
  id('next').disabled = !valid;
}

function render() {
  const draft = state === 'draft';
  const accepted = state === 'accepted';
  id('status').textContent = draft
    ? t('Draft', 'Utkast')
    : accepted
      ? t('Approved', 'Godkänd')
      : t('Customer view', 'Kundvy');
  id('heading').textContent = draft
    ? t('Edit quote', 'Redigera offert')
    : accepted
      ? t('Quote approved', 'Offert godkänd')
      : t('Your quote', 'Din offert');
  id('app').classList.toggle('customer', !draft);
  document.querySelector('.brief').hidden = !draft;
  document.querySelector('h1').textContent = draft
    ? t('From enquiry to quote', 'Från förfrågan till offert')
    : t('Living room painting', 'Målning av vardagsrum');
  id('add').hidden = !draft;
  id('items').innerHTML = rows
    .map(
      (row, i) => `
    <div class="line">
      <div class="row"><strong>${label(row)}</strong><strong id="cost${i}"></strong></div>
      ${
        draft
          ? `<div class="fields">
        <label>${t('Quantity', 'Antal')} (${unit(row)})<input id="amount${i}" type="number" step="1" min="1" max="999" required value="${Number.isFinite(row.amount) ? row.amount : ''}"></label>
        <label>${t('Rate', 'À-pris')} (SEK)<input id="rate${i}" type="number" step="1" min="1" max="99999" required value="${Number.isFinite(row.rate) ? row.rate : ''}"></label>
        <button class="remove" data-index="${i}" aria-label="${t('Remove', 'Ta bort')} ${label(row)}">${t('Remove', 'Ta bort')}</button>
      </div>`
          : `<p>${row.amount} ${unit(row)} × ${price(row.rate)}</p>`
      }
    </div>`
    )
    .join('');
  id('actions').innerHTML = `${!draft && !accepted ? `<button id="edit">${t('Edit', 'Ändra')}</button>` : ''}
    <button id="next" class="primary">${draft ? t('Preview as customer', 'Visa kundvy') : accepted ? t('New quote', 'Ny offert') : t('Approve quote', 'Godkänn offert')}</button>`;
  update();
}

function generate() {
  const result = estimate(id('request').value);
  rows = result.rows;
  id('feedback').textContent =
    result.skipped || !rows.length
      ? t(
          'Some work could not be matched. Check the draft or add lines manually.',
          'Allt kunde inte matchas. Kontrollera förslaget eller lägg till rader manuellt.'
        )
      : t(
          'Draft ready. You can adjust quantities and prices.',
          'Förslaget är klart. Du kan ändra antal och priser.'
        );
  render();
}
function reset() {
  announce('');
  id('request').value = sample;
  state = 'draft';
  generate();
  id('feedback').textContent = '';
}
id('items').oninput = update;
id('items').onclick = (e) => {
  if (e.target.matches('.remove')) {
    rows.splice(Number(e.target.dataset.index), 1);
    render();
  }
};
id('request').oninput = () => {
  id('feedback').textContent = t(
    'Draft again to replace the current lines with your changes.',
    'Skapa ett nytt förslag för att ersätta raderna med dina ändringar.'
  );
};
id('generate').onclick = () => {
  generate();
  if (matchMedia('(max-width:820px)').matches) id('feedback').scrollIntoView({ block: 'start' });
};
id('append').onclick = () => {
  rows.push({ ...catalogue.find((r) => r.id === id('type').value), amount: 1 });
  render();
  id('amount' + (rows.length - 1)).focus();
};
id('actions').onclick = (e) => {
  if (!e.target.matches('button')) return;
  if (state === 'accepted') {
    reset();
    id('request').focus();
    return;
  }
  state = e.target.id === 'edit' ? 'draft' : state === 'draft' ? 'preview' : 'accepted';
  render();
  announce(id('heading').textContent);
  id('heading').tabIndex = -1;
  id('heading').focus({ preventScroll: true });
  id('app').scrollIntoView({ block: 'nearest' });
};
id('restart').onclick = reset;
reset();
