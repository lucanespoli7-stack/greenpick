// Pagina di dettaglio partita (?id=campionato--casa-ospite): scheda completa
// di analisi. Nei campionati non ancora attivi i segnali sono sostituiti da
// un riquadro GreenPick PRO; le statistiche restano consultabili.

function getMatchIdFromUrl() {
  return new URLSearchParams(window.location.search).get('id');
}

function renderMatch() {
  const m = findMatch(getMatchIdFromUrl());
  const box = document.getElementById('analysis');

  if (!m) {
    document.getElementById('match-title').textContent = t('matchNotFound');
    document.getElementById('match-meta').textContent = '';
    box.innerHTML = '';
    return;
  }

  const league = LEAGUES.find(l => l.id === m.k);
  const locked = !(league && league.attivo);
  setLeague(m.k);

  document.title = `${m.h} — ${m.a} · GreenPick`;
  document.getElementById('match-title').textContent = `${m.h} — ${m.a}`;
  document.getElementById('match-meta').textContent = `${fmtWhen(m.when)} · ${LEAGUE_DATA[m.k].nome} · ${t('matchdayLabel')(LEAGUE_DATA[m.k].giornata, '').replace(/ · $/, '')}`;
  const back = document.getElementById('back-link');
  back.href = `campionato.html?id=${encodeURIComponent(m.k)}`;

  box.innerHTML = cardHTML(m.when, m.h, m.a, locked) + `<div class="gp-notes"><h3>${t('notesHeading')}</h3>${leagueNotesHTML(m.k)}</div>`;
  growBars(box);
  if (typeof attachAddButtons === 'function') attachAddButtons();
}

renderMatch();
const analysisBox = document.getElementById('analysis');
initResultTooltip(analysisBox);
initCardModes(analysisBox);
window.onLangChange = renderMatch;
