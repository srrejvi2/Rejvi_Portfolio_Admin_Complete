// Small vector plates. Lines, labels and the paper colours stay crisp at any scale.
const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
const ring=(x,y,r,fill='none')=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
const lines=(x,y,n,step,w)=>repeat(n,i=>`<path d="M${x} ${y+step*i}h${w}"/>`);
const phone=(x,y,s,contents)=>`<g transform="translate(${x} ${y}) matrix(.92 .37 -.82 .59 0 0) scale(${s})">
 <rect y="7" width="82" height="145" rx="11" fill="currentColor"/>
 <rect width="82" height="145" rx="11" fill="var(--wash)"/>
 <rect x="4" y="5" width="74" height="134" rx="9" fill="#fbfaf4"/>
 <path d="M31 12h20M30 133h22" stroke-width="3"/>${contents}</g>`;
const file=`<path fill="var(--wash)" d="M20 45h27l15 15v44H20z"/><path d="M47 45v15h15M28 71h26M28 78h26M28 85h14"/>`;
const qr=repeat(9,i=>repeat(9,j=>(i*j+i+j)%5<2?`<rect x="${19+i*5}" y="${51+j*5}" width="4" height="4" fill="currentColor" stroke="none"/>`:''));
const bubble=`<path d="M15 40h51v28H35l-14 9v-9h-6z" fill="var(--wash)"/><path d="M24 50h32m-32 8h20M32 88h34v22h-5v6l-9-6H32Z"/>`;
const monitor=`<g transform="translate(50 43) skewY(-12)">
 <rect x="-7" y="8" width="166" height="112" rx="6" fill="currentColor"/>
 <rect width="166" height="112" rx="6" fill="#fbfaf4"/><path d="M0 20h166"/>
 ${repeat(3,i=>ring(10+8*i,10,1.8,'currentColor'))}
 <rect x="12" y="31" width="142" height="66" rx="2" fill="var(--wash)"/>
 <path d="M34 48l-10 10 10 10m14-20 10 10-10 10m-5-20-5 21M72 51h56M72 59h37M72 67h62M25 84h109"/>
 </g>`;
const node=(x,y,i)=>`<g transform="translate(${x} ${y})">${ring(0,0,24,'var(--wash)')}${ring(0,0,19,'#fbfaf4')}
 ${i===0?'<path d="M-7-7L6 6 0 12V-12L6-6-7 7" stroke-width="2.4"/>':ring(0,0,5,'currentColor')}</g>`;
const figures={
 transfer:phone(147,37,.91,file)+phone(286,84,.91,qr)+`<path d="M146 86C194 28 304 30 292 80" stroke-dasharray="4 5"/><path d="M286 70l6 10 8-9" stroke-width="2"/>`,
 mesh:`<path d="M70 137L138 56 262 73 303 156 160 178 70 137 193 113 262 73M138 56l22 122 102-105M193 113l110 43M138 56l55 57" stroke-dasharray="3 4"/><path d="M70 137l123-24 69-40" stroke-width="2.5"/>${[[193,113],[70,137],[138,56],[262,73],[303,156],[160,178]].map(([x,y],i)=>node(x,y,i)).join('')}`,
 browser:monitor+phone(295,54,1.1,`${ring(41,70,26,'var(--wash)')}<path d="M19 70h44M41 44q-30 26 0 52 30-26 0-52M22 57h38M22 83h38"/>`),
 messenger:phone(138,35,1.06,bubble)+phone(285,72,.94,bubble),
 wallet:phone(219,40,1.18,lines(16,44,6,10,50))+repeat(5,i=>`<ellipse cx="246" cy="${167-i*6}" rx="42" ry="14" fill="var(--wash)"/>`),
 chart:monitor+repeat(4,i=>`<rect x="${181+31*i}" y="${148-24*i}" width="22" height="${31+i*24}" fill="#fbfaf4"/>`),
 sound:repeat(41,i=>{const h=9+Math.abs(Math.sin(i*.76)*Math.cos(i*.2))*64;return `<path d="M${50+6.5*i} ${115-h}v${2*h}" stroke-width="3"/>`}),
 pages:repeat(3,i=>`<g transform="translate(164 ${93-i*25}) matrix(1 .4 -.9 .57 0 0)"><rect width="139" height="124" fill="#fbfaf4"/>${lines(15,28,6,12,107)}</g>`),
 clock:`${ring(180,112,80,'#fbfaf4')}${ring(180,112,73)}${repeat(60,i=>`<path transform="rotate(${6*i} 180 112)" d="M180 46v${i%5===0?9:3}"/>`)}<path d="M140 91l40 21 48-32" stroke-width="4"/>${ring(180,112,5,'var(--wash)')}`,
 update:`${ring(180,110,76,'var(--wash)')}${ring(180,110,63,'#fbfaf4')}<path d="M180 65v70m-28-27 28 28 28-28M144 146h72" stroke-width="5"/>`,
 code:monitor+`<g transform="translate(115 58)">${monitor}</g>`
};
export function plate(project){
 const index={'share-and-drop':'transfer','bluetooth-mesh':'mesh','sr-browser':'browser',linkverse:'messenger',orbitpay:'wallet',pricepulse:'chart','sr-cloud':'pages',remember:'clock','sr-update-center':'update','voice-assistant':'sound',portfolio:'code'};
 return `<svg viewBox="0 0 360 225" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">
 <g opacity=".25" stroke-width=".7">${repeat(3,i=>`<ellipse cx="180" cy="113" rx="${100+i*31}" ry="${41+i*19}" transform="rotate(-18 180 113)" stroke-dasharray="2 3"/>`)}
 <path d="M30 111h300M180 20v184" stroke-dasharray="12 4 2 4"/></g>
 <g class="plate-drawing">${figures[index[project.id]]||figures.pages}</g></svg>`;
}
export const seal=`<svg viewBox="0 0 120 120" aria-hidden="true" class="seal">
 <defs><path id="seal-ring" d="M60 60m-42 0a42 42 0 1 1 84 0a42 42 0 1 1-84 0"/></defs>
 <circle cx="60" cy="60" r="59" fill="var(--seal)"/>
 <g stroke="#f4f0df" fill="none" stroke-width=".7">${ring(60,60,54)}${ring(60,60,33)}
 ${repeat(16,i=>`<path d="M60 31L${i%2?63:61.5} 58L60 61L${i%2?57:58.5} 58Z" transform="rotate(${22.5*i} 60 60)" fill="${i%2?'none':'#f4f0df'}"/>`)}</g>
 <text fill="#f4f0df" font-size="9" letter-spacing="2.3" font-family="DM Sans, sans-serif"><textPath href="#seal-ring" textLength="262">SAMIUR RAHAMAN REJVI  •  PORTFOLIO  •  </textPath></text></svg>`;
