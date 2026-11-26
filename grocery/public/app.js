'use strict';
const $ = (s) => document.querySelector(s);
const money = (n) => '$' + n.toFixed(2);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const UNIT = { lb: 'lb', gal: 'gal', each: 'each', dozen: 'dozen' };
let catalog = [];
let near = null;

async function api(path) {
  const r = await fetch(path);
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || r.statusText);
  return r.json();
}

// Tabs
document.querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', () => {
  document.querySelectorAll('.tabs button').forEach((x) => x.setAttribute('aria-selected', x === b));
  $('#shop').hidden = b.dataset.tab !== 'shop';
  $('#prices').hidden = b.dataset.tab !== 'prices';
  if (b.dataset.tab === 'prices') showPrices();
}));

function renderItems() {
  $('#items').innerHTML = catalog.map((i) => `
    <div class="item" data-id="${i.id}">
      <label><input type="checkbox" value="${i.id}"> <span>${esc(i.name)}</span></label>
      <input type="number" min="0.25" step="0.25" value="1" aria-label="${esc(i.name)} amount"> <small>${UNIT[i.unit]}</small>
    </div>`).join('');
  $('#items').addEventListener('change', () => {
    document.querySelectorAll('.item').forEach((el) => el.classList.toggle('on', el.querySelector('input[type=checkbox]').checked));
    $('#go').disabled = !selected().length;
  });
  $('#priceItem').innerHTML = catalog.map((i) => `<option value="${i.id}">${esc(i.name)}</option>`).join('');
}

function selected() {
  return [...document.querySelectorAll('.item.on')].map((el) => ({ item: el.dataset.id, qty: Number(el.querySelector('input[type=number]').value) || 1 }));
}

function nearQuery() {
  return $('#useNear').checked && near ? `&lat=${near.lat}&lon=${near.lon}&radiusKm=${Number($('#radius').value) || 15}` : '';
}

$('#useNear').addEventListener('change', (e) => {
  if (!e.target.checked || near) return;
  if (!navigator.geolocation) { e.target.checked = false; return alert('Location isn’t available in this browser.'); }
  navigator.geolocation.getCurrentPosition(
    (p) => { near = { lat: p.coords.latitude, lon: p.coords.longitude }; },
    () => { e.target.checked = false; alert('Couldn’t get your location.'); });
});

$('#go').addEventListener('click', async () => {
  const list = selected();
  const out = $('#result');
  out.innerHTML = '<p class="muted">Comparing stores…</p>';
  try {
    const r = await api(`/api/best?items=${list.map((l) => `${l.item}:${l.qty}`).join(',')}${nearQuery()}`);
    out.innerHTML = renderResult(r, list);
  } catch (e) { out.innerHTML = `<p class="warn">${esc(e.message)}</p>`; }
});

const name = (id) => (catalog.find((c) => c.id === id) || {}).name || id;

function linesTable(lines) {
  return `<table><thead><tr><th>Item</th><th>Product</th><th class="num">Price</th><th class="num">You pay</th></tr></thead><tbody>${
    lines.map((l) => `<tr><td>${esc(l.name)} <small class="muted">× ${l.qty} ${UNIT[l.unit]}</small></td>
      <td>${l.url ? `<a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.product)}</a>` : esc(l.product)}<br><small class="muted">${esc(l.size)} · ${money(l.unitPrice)}/${UNIT[l.unit]} · ${esc(l.date)}</small></td>
      <td class="num">${money(l.price)}</td><td class="num">${money(l.cost)}</td></tr>`).join('')}</tbody></table>`;
}

function storeHead(s, total, tag) {
  const where = [s.store.address, s.store.distanceKm != null ? `${s.store.distanceKm} km away` : ''].filter(Boolean).join(' · ');
  return `<div class="store"><div>${tag || ''}<h3>${esc(s.store.name)}</h3><p class="muted">${esc(where)}</p></div><div class="total">${money(total)}</div></div>`;
}

function renderResult(r, list) {
  if (!r.ranked.length) return '<div class="card"><p class="warn">No store has prices for these items yet.</p></div>';
  let html = '';
  const top = r.best || r.ranked[0];
  if (r.best) {
    html += `<div class="card best">${storeHead(top, top.total, '<span class="tag">Best single store</span>')}${linesTable(top.lines)}`;
  } else {
    html += `<div class="card">${storeHead(top, top.total, '<span class="tag">Closest match</span>')}
      <p class="warn">No store has all ${list.length} items. Missing here: ${top.missing.map(name).map(esc).join(', ')}.</p>${linesTable(top.lines)}`;
  }
  const extra = top.total - r.split.total;
  if (r.split.stores > 1 && extra > 0.009 && top.missing.length === 0) {
    html += `<p class="muted">Buying each item wherever it’s cheapest would save ${money(extra)} but means ${r.split.stores} stores.</p>`;
  }
  if (r.unavailable.length) html += `<p class="warn">No prices anywhere for: ${r.unavailable.map(name).map(esc).join(', ')}.</p>`;
  html += '</div>';
  const others = r.ranked.slice(1, 10);
  if (others.length) {
    html += `<div class="card"><h2 style="margin-top:0">Other stores</h2><ul class="others">${others.map((s) =>
      `<li><span>${esc(s.store.name)}${s.missing.length ? ` <small class="warn">missing ${s.missing.map(name).map(esc).join(', ')}</small>` : ''}</span>
       <strong>${money(s.total)}${!s.missing.length && r.best ? ` <small class="muted">+${money(s.total - r.best.total)}</small>` : ''}</strong></li>`).join('')}</ul></div>`;
  }
  return html;
}

async function showPrices() {
  const id = $('#priceItem').value;
  const recs = (await api(`/api/prices?item=${id}${nearQuery()}`)).sort((a, b) => a.unitPrice - b.unitPrice);
  $('#priceTable').innerHTML = recs.length ? `<table><thead><tr><th>Store</th><th>Product</th><th class="num">Price</th><th class="num">Per unit</th></tr></thead><tbody>${
    recs.map((r) => `<tr><td>${esc(r.store.name)}<br><small class="muted">${esc(r.store.address)}</small></td>
      <td>${r.url ? `<a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.product)}</a>` : esc(r.product)}<br><small class="muted">${esc(r.size)} · ${esc(r.date)} · ${esc(r.source)}</small></td>
      <td class="num">${money(r.price)}</td><td class="num">${money(r.unitPrice)}/${UNIT[r.unit]}</td></tr>`).join('')}</tbody></table>`
    : '<p class="muted">No prices for this item yet.</p>';
}
$('#priceItem').addEventListener('change', showPrices);

(async () => {
  catalog = await api('/api/catalog');
  renderItems();
  const loadStatus = async () => {
    const s = await api('/api/status');
    $('#status').textContent = s.count
      ? `${s.count} prices from ${s.stores} stores · updated ${new Date(s.updatedAt).toLocaleString()}`
      : 'Collecting prices…';
    if (!s.count) setTimeout(loadStatus, 2000);
  };
  loadStatus();
})();
