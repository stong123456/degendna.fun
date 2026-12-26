// All illustrations are decorative, with fixed geometry independent of local answers.
const svg = (el, cls, box, content) => el('span', {class: cls, 'aria-hidden': 'true',
  html: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" fill="none" focusable="false">${content}</svg>`});
const series = (n, draw) => Array.from({length:n}, (_,i)=>draw(i)).join('');
const stop = (a,b,c) => `<stop stop-color="${a}"/><stop offset=".52" stop-color="${b}"/><stop offset="1" stop-color="${c}"/>`;

// Split the helix at each depth reversal. The rungs sit between rear and front rails.
export function helix(el) {
  const rails = front => series(5, i => {
    const sign = (i % 2 ? -1 : 1) * (front ? 1 : -1);
    const x = i * 188, y = sign * 76;
    const d = `M${x} ${y} c74 0 114 ${-2*y} 188 ${-2*y}`;
    return `<g opacity="${front ? 1 : .58}" stroke-linecap="round">
      <path d="${d}" stroke="url(#strand)" stroke-width="23"/>
      <path d="${d}" stroke="url(#gleam)" stroke-width="12" transform="translate(0 -4)"/>
      <path d="${d}" stroke="#fff" stroke-opacity=".66" stroke-width="2" transform="translate(0 -8)"/>
      <path d="${d}" stroke="url(#strand)" stroke-width="1.3" stroke-opacity=".52" transform="translate(0 ${sign * 19})"/>
      <path d="${d}" stroke="url(#strand)" stroke-dasharray="1 6" stroke-width="2" transform="translate(0 ${sign * 27})"/>
    </g>`;
  });
  const rungs = series(65, i => {
    const x = i * 188/13, y = Math.abs(76*Math.cos(i*Math.PI/13));
    if (y < 13) return '';
    return `<path d="M${x} ${-y}v${2*y}" stroke="url(#strand)" stroke-opacity=".58" stroke-width="6"/>
      <path d="M${x-1.4} ${-y}v${2*y}" stroke="#fff" stroke-opacity=".78" stroke-width="1.6"/>`;
  });
  const points = [[132,193,5],[209,60,8],[304,216,9],[416,42,4],[551,210,14],[592,83,6],[368,153,6],[459,238,3]];
  return svg(el,'helix-art','0 0 644 286',`
    <defs>
      <linearGradient id="strand" gradientUnits="userSpaceOnUse" x1="180" x2="772">${stop('#12cbae','#49b4f5','#9678ef')}</linearGradient>
      <linearGradient id="gleam" gradientUnits="userSpaceOnUse" x1="180" x2="772">${stop('#91fff4','#a2e6ff','#e1caff')}</linearGradient>
      <radialGradient id="orb" cx=".31" cy=".22" r=".8">${stop('#fff','#8aebea','#689eea')}</radialGradient>
      <pattern id="pin" width="16" height="16" patternUnits="userSpaceOnUse"><circle cx="1.5" cy="1.5" r="1.2" fill="#5899ad" opacity=".26"/></pattern>
    </defs>
    <path fill="url(#pin)" d="M42 6h591v290H42z"/>
    <g stroke="#609fb8" stroke-width=".8">
      <circle cx="362" cy="140" r="126" opacity=".32"/><circle cx="362" cy="140" r="154" stroke-dasharray="3 5" opacity=".44"/>
      <path d="M38 144h600M362 0v286" stroke-dasharray="6 5" opacity=".35"/>
    </g>
    <g transform="translate(356 144) rotate(-24) translate(-470 0)">${rails(false)}${rungs}${rails(true)}</g>
    ${points.map(([x,y,r])=>`<circle cx="${x}" cy="${y}" r="${r}" fill="url(#orb)" stroke="#fff" stroke-opacity=".8"/>`).join('')}
    <g fill="#fff">${[[163,123],[477,191],[316,46],[593,129]].map(([x,y])=>`<path transform="translate(${x} ${y})" d="M0 -10Q0 0 9 0Q0 0 0 10Q0 0 -9 0Q0 0 0 -10"/>`).join('')}</g>`);
}

// Small motifs distinguish the four tools without encoding a score or market price.
export function toolArt(el, id) {
  const shapes = {
    trading: `<g transform="translate(11 4) skewY(-13)" stroke="currentColor" stroke-width="2" stroke-linecap="round">
      ${[29,16,25,7].map((y,i)=>`<g transform="translate(${14+i*16} ${y+9})"><path d="M0 -7V29"/><rect x="-5" width="10" height="22" rx="3" fill="currentColor"/><path d="M-2 3v14" stroke="#fff" opacity=".55"/></g>`).join('')}</g>`,
    library: series(6,i=>`<ellipse cx="48" cy="38" rx="15" ry="31" transform="rotate(${i*30} 48 38)" fill="currentColor" fill-opacity=".17" stroke="currentColor" stroke-width="1.3"/>`) + '<circle cx="48" cy="38" r="7" fill="white" opacity=".8"/>',
    play: `<rect x="17" y="13" width="39" height="49" rx="7" transform="rotate(-14 37 37)" fill="currentColor" opacity=".45"/>
      <g transform="rotate(11 54 39)"><rect x="35" y="12" width="41" height="53" rx="7" fill="currentColor" stroke="white" stroke-width="2"/>
      <path fill="white" d="M55 24Q56 37 68 38Q56 39 55 52Q54 39 42 38Q54 37 55 24"/></g>`,
    reset: series(8,i=>`<path d="M7 ${29+i*4} q18 -19 39 -6 t42 -8" stroke="currentColor" stroke-opacity="${1-i*.09}" stroke-width="2.8" stroke-linecap="round"/>`)
  };
  return svg(el,'tool-art','0 0 96 76',shapes[id]);
}
