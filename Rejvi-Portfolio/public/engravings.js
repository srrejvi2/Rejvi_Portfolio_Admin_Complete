// Inks and washes inherit the colours of the sheet. No external assets or SVG IDs.
const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
const ring=(x,y,r,fill='none')=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
const lines=(x,y,n,step,w)=>repeat(n,i=>`<path d="M${x} ${y+step*i}h${w}"/>`);
const move=(name,shape)=>`<g class="engrave en-${name}">${shape}</g>`;
const phone=(x,y,s,contents)=>`<g transform="translate(${x} ${y}) matrix(.92 .37 -.82 .59 0 0) scale(${s})">
 <rect y="7" width="82" height="145" rx="11" fill="currentColor"/>
 <rect width="82" height="145" rx="11" fill="var(--wash)"/>
 <rect x="4" y="5" width="74" height="134" rx="9" fill="var(--trace,#f9fbff)"/>
 <path d="M31 12h20M30 133h22" stroke-width="3"/>${contents}</g>`;
const file=`<path fill="var(--wash)" d="M20 45h27l15 15v44H20z"/><path d="M47 45v15h15M28 71h26M28 78h26M28 85h14"/>`;
const qr=repeat(9,i=>repeat(9,j=>(i*j+i+j)%5<2?`<rect x="${19+i*5}" y="${51+j*5}" width="4" height="4" fill="currentColor" stroke="none"/>`:''));
const bubble=`<path d="M15 40h51v28H35l-14 9v-9h-6z" fill="var(--wash)"/><path d="M24 50h32m-32 8h20"/>
 ${move('reply',`<path d="M29 88h38v22h-6v6l-9-6H29Z"/>${repeat(3,i=>ring(39+9*i,99,1.5,'currentColor'))}`)}`;
const monitor=`<g transform="translate(43 62) skewY(-12)">
 <rect x="-7" y="8" width="166" height="112" rx="6" fill="currentColor"/>
 <rect width="166" height="112" rx="6" fill="var(--trace,#f9fbff)"/><path d="M0 20h166"/>
 ${repeat(3,i=>ring(10+8*i,10,1.8,'currentColor'))}
 <rect x="12" y="31" width="142" height="66" rx="2" fill="var(--wash)"/>
 <path d="M34 48l-10 10 10 10m14-20 10 10-10 10m-5-20-5 21M72 51h56M72 59h37M72 67h62"/>
 <path d="M25 84h109" opacity=".27" stroke-width="3"/>
 ${move('load','<path d="M25 84h109" stroke-width="3"/>')}</g>`;
const node=(x,y,i)=>`<g transform="translate(${x} ${y})">
 ${i<3?move('echo'+i,ring(0,0,24)):''}
 ${ring(0,0,24,'var(--wash)')}${ring(0,0,19,'var(--trace,#f9fbff)')}
 ${i===1?'<path d="M-7-7L6 6 0 12V-12L6-6-7 7" stroke-width="2.4"/>':ring(0,0,5,'currentColor')}</g>`;
const packet=ring(0,0,5.5,'var(--trace,#f9fbff)')+ring(0,0,2,'currentColor');
const figures={
 transfer:phone(137,44,.91,file)+phone(273,79,.91,qr+
    move('received',ring(41,72,25,'var(--trace,#f9fbff)')+'<path d="M29 71l9 10 17-20" stroke-width="4"/>'))+
    `<path d="M138 83Q207 -9 260 74" stroke-dasharray="4 5"/><path d="M249 71l11 3 1-12" stroke-width="2"/>`+
    move('flight','<path d="M-12-15H3L12-6V15H-12Z" fill="var(--trace,#f9fbff)"/><path d="M3-15v9h9M-7 0H6M-7 5H3"/>'),
 mesh:`<path d="M65 139L126 55 278 70 298 153 153 176 65 139 188 113 278 70M126 55l27 121 125-106M188 113l110 40M126 55l62 58" stroke-dasharray="3 4"/>
 <path d="M65 139l123-26 90-43" stroke-width="2.5"/>
 ${move('relay',packet)}${[[65,139],[188,113],[278,70],[126,55],[298,153],[153,176]].map(([x,y],i)=>node(x,y,i)).join('')}`,
 browser:monitor+phone(262,62,1.04,`${ring(41,70,26,'var(--wash)')}
 ${move('longitude', '<path d="M41 44q-42 26 0 52 42-26 0-52Z"/>')}
 <path d="M15 70h52M19 57h44M19 83h44M41 44v52"/>`)+
 `<path stroke-dasharray="3 4" d="M210 65Q237 31 269 57"/>${move('sync',packet)}`,
 messenger:phone(140,39,.99,bubble)+phone(269,73,.94,bubble),
 wallet:phone(197,39,1.08,lines(16,44,6,10,50))+repeat(5,i=>{
   const coin=`<ellipse cx="246" cy="${167-i*6}" rx="42" ry="14" fill="var(--wash)"/>`;
   return i===4?move('coin',coin+'<ellipse cx="246" cy="143" rx="32" ry="9"/>'):coin;
 }),
 chart:monitor+repeat(4,i=>move('bar'+i,`<rect x="${181+31*i}" y="${148-24*i}" width="22" height="${31+i*24}" fill="var(--trace,#f9fbff)"/>`)),
 sound:repeat(41,i=>{const h=9+Math.abs(Math.sin(i*.76)*Math.cos(i*.2))*64;return move('tone',`<path d="M${50+6.5*i} ${115-h}v${2*h}" stroke-width="3"/>`)}),
 pages:repeat(3,i=>move('sheet'+i,`<g transform="translate(164 ${82-i*21}) matrix(1 .4 -.9 .57 0 0)"><rect width="139" height="124" fill="var(--trace,#f9fbff)"/>${lines(15,28,6,12,107)}</g>`)),
 clock:`${ring(180,112,80,'var(--trace,#f9fbff)')}${ring(180,112,73)}${repeat(60,i=>`<path transform="rotate(${6*i} 180 112)" d="M180 46v${i%5===0?9:3}"/>`)}<path d="M140 91l40 21 48-32" stroke-width="4"/>
 ${move('hand','<path d="M180 122V50"/>')}${ring(180,112,5,'var(--wash)')}`,
 update:`${ring(180,110,76,'var(--wash)')}${ring(180,110,63,'var(--trace,#f9fbff)')}${move('arrow','<path d="M180 65v70m-28-27 28 28 28-28" stroke-width="5"/>')}<path d="M144 146h72" stroke-width="5"/>`,
 code:monitor+move('window',`<g transform="translate(108 52) scale(.88)">${monitor}</g>`)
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
 <g stroke="#f2f6ff" fill="none" stroke-width=".7">${ring(60,60,54)}${ring(60,60,33)}
 ${repeat(16,i=>`<path d="M60 31L${i%2?63:61.5} 58L60 61L${i%2?57:58.5} 58Z" transform="rotate(${22.5*i} 60 60)" fill="${i%2?'none':'#f2f6ff'}"/>`)}</g>
 <text fill="#f2f6ff" font-size="9" letter-spacing="2.3" font-family="DM Sans, sans-serif"><textPath href="#seal-ring" textLength="262">SAMIUR RAHAMAN REJVI  •  PORTFOLIO  •  </textPath></text></svg>`;
