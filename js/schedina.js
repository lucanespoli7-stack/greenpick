// Pannello "schedina": simulatore di calcolo (moltiplicatore + vincita
// potenziale) sulle giocate selezionate dall'utente. Nessun collegamento a
// siti scommesse esterni: solo calcolo, salvato in localStorage.
// Ogni giocata è salvata come {k: "idPartita|codice", teams, label, q}.
// Una sola giocata per partita: sceglierne un'altra sostituisce la precedente.

const SCHEDINA_KEY = 'greenpick-schedina';
const SCHEDINA_STAKE_KEY = 'greenpick-schedina-stake';

let schedinaOpen = false;

function getSchedina() {
  try {
    const raw = localStorage.getItem(SCHEDINA_KEY);
    const list = raw ? JSON.parse(raw) : [];
    // Le vecchie voci (solo id partita) non sono più valide: vengono scartate
    return Array.isArray(list) ? list.filter(x => x && typeof x === 'object' && x.k && x.q) : [];
  } catch (e) {
    return [];
  }
}

function saveSchedina(items) {
  localStorage.setItem(SCHEDINA_KEY, JSON.stringify(items));
}

function getSchedinaStake() {
  const raw = localStorage.getItem(SCHEDINA_STAKE_KEY);
  const value = raw ? parseFloat(raw) : 0;
  return Number.isFinite(value) ? value : 0;
}

function saveSchedinaStake(value) {
  localStorage.setItem(SCHEDINA_STAKE_KEY, String(value));
}

const schedinaMatch = key => key.split('|')[0];

function toggleSchedina(item) {
  let items = getSchedina();
  if (items.some(x => x.k === item.k)) {
    items = items.filter(x => x.k !== item.k);
  } else {
    items = items.filter(x => schedinaMatch(x.k) !== schedinaMatch(item.k));
    items.push(item);
  }
  saveSchedina(items);
  renderSchedinaPanel();
  attachAddButtons();
}

function calcolaMoltiplicatore(items) {
  return items.length ? items.reduce((acc, x) => acc * x.q, 1) : 0;
}

function formatSchedinaNumber(n) {
  const s = n.toFixed(2);
  return getLang() === 'en' ? s : s.replace('.', ',');
}

function escSchedina(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function renderSchedinaPanel() {
  let panel = document.getElementById('schedina-panel');
  if (!panel) {
    panel = document.createElement('div');
    panel.id = 'schedina-panel';
    document.body.appendChild(panel);
  }

  const items = getSchedina();
  const moltiplicatore = calcolaMoltiplicatore(items);
  const stake = getSchedinaStake();
  const vincita = stake * moltiplicatore;

  panel.className = `schedina-panel${schedinaOpen ? ' open' : ''}${items.length ? ' has-items' : ''}`;

  const rows = items.map((x, i) => `
      <li class="schedina-row">
        <div>
          <div class="schedina-row-teams">${escSchedina(x.teams)}</div>
          <div class="schedina-row-pick">${escSchedina(x.label)} · x${formatSchedinaNumber(x.q)}</div>
        </div>
        <button type="button" class="schedina-remove" data-remove-index="${i}" aria-label="×">×</button>
      </li>
    `).join('');

  panel.innerHTML = `
    <button type="button" class="schedina-tab" id="schedina-tab">${t('schedinaTab')(items.length, formatSchedinaNumber(moltiplicatore))}</button>
    <div class="schedina-panel-inner">
      <div class="schedina-header">
        <h3>${t('schedinaTitle')}</h3>
        <button type="button" class="schedina-close" id="schedina-close" aria-label="close">×</button>
      </div>

      ${items.length
        ? `<ul class="schedina-list">${rows}</ul>`
        : `<p class="schedina-empty">${t('schedinaEmpty')}</p>`}

      <div class="schedina-summary-row">
        <span>${t('schedinaMultiplier')}</span>
        <span class="schedina-multiplier-value">x${formatSchedinaNumber(moltiplicatore)}</span>
      </div>

      <label class="schedina-stake-label">
        ${t('schedinaStakeLabel')}
        <input type="number" min="0" step="1" inputmode="decimal" id="schedina-stake-input" class="schedina-stake-input" value="${stake || ''}">
      </label>

      <div class="schedina-summary-row schedina-win-row">
        <span>${t('schedinaPotentialWin')}</span>
        <span class="schedina-win-value">€ ${formatSchedinaNumber(vincita)}</span>
      </div>

      <p class="schedina-bonus-note">${t('schedinaBonusNote')}</p>

      <button type="button" class="schedina-clear" id="schedina-clear">${t('schedinaClear')}</button>
    </div>
  `;

  document.getElementById('schedina-tab').addEventListener('click', () => {
    schedinaOpen = true;
    renderSchedinaPanel();
  });

  document.getElementById('schedina-close').addEventListener('click', () => {
    schedinaOpen = false;
    renderSchedinaPanel();
  });

  document.getElementById('schedina-clear').addEventListener('click', () => {
    saveSchedina([]);
    renderSchedinaPanel();
    attachAddButtons();
  });

  document.getElementById('schedina-stake-input').addEventListener('input', e => {
    const value = e.target.value;
    saveSchedinaStake(value);
    const newStake = parseFloat(value) || 0;
    panel.querySelector('.schedina-win-value').textContent =
      `€ ${formatSchedinaNumber(newStake * moltiplicatore)}`;
  });

  panel.querySelectorAll('.schedina-remove').forEach(btn => {
    btn.addEventListener('click', () => toggleSchedina(items[+btn.dataset.removeIndex]));
  });
}

// Collega i chip delle giocate (data-schedina-add="idPartita|codice") alla schedina
function attachAddButtons() {
  const keys = getSchedina().map(x => x.k);

  document.querySelectorAll('[data-schedina-add]').forEach(el => {
    const item = {
      k: el.dataset.schedinaAdd,
      teams: el.dataset.scTeams || '',
      label: el.dataset.scLabel || '',
      q: parseFloat(el.dataset.scQ) || 0
    };
    const added = keys.includes(item.k);
    el.classList.toggle('is-added', added);
    el.setAttribute('aria-pressed', added);
    el.title = added ? t('schedinaRemoveTitle') : t('schedinaAddTitle');

    const act = e => {
      e.preventDefault();
      e.stopPropagation();
      if (item.q) toggleSchedina(item);
    };
    el.onclick = act;
    el.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') act(e); };
  });
}

renderSchedinaPanel();
attachAddButtons();

const previousOnLangChange = window.onLangChange;
window.onLangChange = function () {
  if (typeof previousOnLangChange === 'function') previousOnLangChange();
  renderSchedinaPanel();
  attachAddButtons();
};
