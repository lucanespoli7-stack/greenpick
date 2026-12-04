// Pagina di un campionato (?id=): partite della prossima giornata con i
// segnali del modello e le quote, classifica con rating Elo e fasce di forza,
// note su dati e quote. Serie A gratuita; negli altri campionati partite e
// classifica sono visibili, i segnali sono "Coming soon PRO".

function getLeagueIdFromUrl() {
  return new URLSearchParams(window.location.search).get('id');
}

function renderMatches(k, isActive) {
  const L = LEAGUE_DATA[k];
  document.getElementById('matches-title').textContent = t('matchesTitle')(L.giornata);

  const tickets = L.FX.map(([when, h, a]) => {
    const r = analyze(h, a), md = r.md;
    const probs = `1 ${pc(md.p1)}% · X ${pc(md.px)}% · 2 ${pc(md.p2)}%`;
    let right;
    if (!isActive) right = `<span class="pro-tag">${t('proTag')}</span>`;
    else if (r.signals.length) right = `<div class="gp-sigs">${r.signals.map(s => signalChip(r, s)).join('')}</div>`;
    else right = `<span class="gp-nosig">${t('noSignal')}</span>`;
    return `<a class="ticket gp-ticket${isActive && r.signals.length ? ' ticket--picked' : ''}" href="partita.html?id=${encodeURIComponent(matchId(k, h, a))}" style="--hc:${tcol(h)};--ac:${tcol(a)}">
      <div class="match">
        <div class="teams gp-teams">${flag(h)}<span>${esc(h)}</span><span class="gp-dash">—</span><span>${esc(a)}</span>${flag(a)}</div>
        <div class="meta">${esc(fmtWhen(when))}${isActive ? ` · ${probs}` : ''}</div>
      </div>
      <div class="ticket-actions">${right}</div>
    </a>`;
  }).join('');

  const legend = isActive ? `<div class="gp-legend">${legendHTML('')}${Object.keys(L.ODDS || {}).length ? `<p class="gp-qnote">${t('oddsNote')(L.QUOTE.book, L.QUOTE.data)}</p>` : ''}</div>` : '';
  document.getElementById('match-list').innerHTML = legend + tickets;
}

function renderClassifica(k) {
  const S = standings(), er = Object.keys(ELO).sort((p, q) => ELO[q] - ELO[p]), fn = FN();
  document.getElementById('classifica-tag').textContent = LEAGUE_DATA[k].nome;
  document.getElementById('elo-info').innerHTML = `<details class="einfo"><summary aria-label="info">i</summary><div>${eloInfoText()}</div></details>`;
  document.getElementById('classifica-body').innerHTML = S.map((s, i) => `<tr>
      <td>${i + 1}</td>
      <td class="team"><span class="gp-tm">${flag(s.n)}${esc(s.n)}</span></td>
      <td>${s.pg}</td><td>${s.v}</td><td>${s.p}</td><td>${s.s}</td>
      <td>${s.gf}</td><td>${s.gs}</td><td>${s.gf - s.gs > 0 ? '+' : ''}${s.gf - s.gs}</td>
      <td class="gp-pt">${s.pt}</td>
      <td>${Math.round(ELO[s.n] || 1500)} <small>(${er.indexOf(s.n) + 1})</small></td>
      <td><span class="gp-fz f${FASCIA[s.n]}">${fn[FASCIA[s.n]] || ''}</span></td>
    </tr>`).join('');
}

function renderNotFound() {
  document.getElementById('league-title').textContent = t('leagueNotFound');
  document.getElementById('league-sub').textContent = '';
  ['classifica-section', 'matches-section', 'coming-soon-section', 'notes-section'].forEach(id => {
    document.getElementById(id).style.display = 'none';
  });
}

function renderPage() {
  const k = getLeagueIdFromUrl();
  const league = LEAGUES.find(l => l.id === k);
  if (!league || !LEAGUE_DATA[k]) { renderNotFound(); return; }

  setLeague(k);
  const L = LEAGUE_DATA[k];
  document.title = `${league.nome} · GreenPick`;
  document.getElementById('league-title').textContent = league.nome;
  document.getElementById('league-sub').textContent = t('matchdayLabel')(L.giornata, league.nome);

  renderMatches(k, league.attivo);
  renderClassifica(k);
  document.getElementById('notes-body').innerHTML = leagueNotesHTML(k);

  const cs = document.getElementById('coming-soon-section');
  cs.style.display = league.attivo ? 'none' : '';
  document.getElementById('coming-soon-text').textContent = t('comingSoonText')(league.nome);

  if (typeof attachAddButtons === 'function') attachAddButtons();
}

renderPage();
initResultTooltip(document.body);
window.onLangChange = renderPage;
