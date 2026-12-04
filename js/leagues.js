// Elenco dei campionati supportati e relative icone bandiera (SVG inline,
// per una resa coerente delle bandiere su tutti i browser/dispositivi).

function stripeFlagSvg(clipId, colors, direction) {
  const bands = colors.map((color, i) => {
    return direction === 'v'
      ? `<rect x="${i * 8}" y="0" width="8" height="24" fill="${color}"/>`
      : `<rect x="0" y="${i * 8}" width="24" height="8" fill="${color}"/>`;
  }).join('');

  return `
    <svg viewBox="0 0 24 24" width="22" height="22" role="img" aria-hidden="true">
      <clipPath id="${clipId}"><circle cx="12" cy="12" r="12"/></clipPath>
      <g clip-path="url(#${clipId})">${bands}</g>
      <circle cx="12" cy="12" r="11.25" fill="none" stroke="#D9E3DC" stroke-width="1.5"/>
    </svg>
  `;
}

function englandFlagSvg(clipId) {
  return `
    <svg viewBox="0 0 24 24" width="22" height="22" role="img" aria-hidden="true">
      <clipPath id="${clipId}"><circle cx="12" cy="12" r="12"/></clipPath>
      <g clip-path="url(#${clipId})">
        <rect x="0" y="0" width="24" height="24" fill="#FFFFFF"/>
        <rect x="9.5" y="0" width="5" height="24" fill="#CE1124"/>
        <rect x="0" y="9.5" width="24" height="5" fill="#CE1124"/>
      </g>
      <circle cx="12" cy="12" r="11.25" fill="none" stroke="#D9E3DC" stroke-width="1.5"/>
    </svg>
  `;
}

function turkeyFlagSvg(clipId) {
  return `
    <svg viewBox="0 0 24 24" width="22" height="22" role="img" aria-hidden="true">
      <clipPath id="${clipId}"><circle cx="12" cy="12" r="12"/></clipPath>
      <g clip-path="url(#${clipId})">
        <rect x="0" y="0" width="24" height="24" fill="#E30A17"/>
        <circle cx="10" cy="12" r="5" fill="#FFFFFF"/>
        <circle cx="11.3" cy="12" r="4" fill="#E30A17"/>
        <polygon points="14.10,12.00 15.63,11.44 15.69,9.81 16.69,11.10 18.26,10.65 17.35,12.00 18.26,13.35 16.69,12.90 15.69,14.19 15.63,12.56" fill="#FFFFFF"/>
      </g>
      <circle cx="12" cy="12" r="11.25" fill="none" stroke="#D9E3DC" stroke-width="1.5"/>
    </svg>
  `;
}

const LEAGUES = [
  { id: 'serie-a', nome: 'Serie A', attivo: true, bandieraSvg: stripeFlagSvg('clip-serie-a', ['#009246', '#FFFFFF', '#CE2B37'], 'v') },
  { id: 'bundesliga', nome: 'Bundesliga', attivo: false, bandieraSvg: stripeFlagSvg('clip-bundesliga', ['#000000', '#DD0000', '#FFCE00'], 'h') },
  { id: 'ligue-1', nome: 'Ligue 1', attivo: false, bandieraSvg: stripeFlagSvg('clip-ligue-1', ['#0055A4', '#FFFFFF', '#EF4135'], 'v') },
  { id: 'laliga', nome: 'LaLiga', attivo: false, bandieraSvg: stripeFlagSvg('clip-laliga', ['#AA151B', '#F1BF00', '#AA151B'], 'h') },
  { id: 'premier-league', nome: 'Premier League', attivo: false, bandieraSvg: englandFlagSvg('clip-premier-league') },
  { id: 'serie-b', nome: 'Serie B', attivo: false, bandieraSvg: stripeFlagSvg('clip-serie-b', ['#009246', '#FFFFFF', '#CE2B37'], 'v') },
  { id: 'super-lig', nome: 'Süper Lig', attivo: false, bandieraSvg: turkeyFlagSvg('clip-super-lig') }
];
