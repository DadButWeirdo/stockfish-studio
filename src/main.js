import './style.css';
import { api, importScreenshot, warmup } from './backend.js';
const $=id=>document.getElementById(id),G={K:'♚',Q:'♛',R:'♜',B:'♝',N:'♞',P:'♟'},START='rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR';
let grid=Array(64).fill(''),mode='setup',turn='w',flipped=false,sel=null,pal=null,cur=null,hist=[],last=null,paused=false,over=false,busy=false,gen=0,msg='',startTurn='w';
const sqName=i=>'abcdefgh'[i%8]+(1+(i>>3)),side=t=>t=='w'?$('pw').value:$('pb').value;
function load(p){grid=Array(64).fill('');p.split('/').forEach((row,ri)=>{let f=0;for(const ch of row){if(/\d/.test(ch))f+=+ch;else grid[(7-ri)*8+f++]=ch}})}
function place(){const o=[];for(let r=7;r>=0;r--){let s='',n=0;for(let f=0;f<8;f++){const c=grid[r*8+f];if(!c)n++;else{s+=(n||'')+c;n=0}}o.push(s+(n||''))}return o.join('/')}
function render(){let h='';const play=mode=='play',king=play&&cur&&cur.check?cur.king:null,
tg=play&&sel!=null?cur.legal.filter(m=>m.startsWith(sqName(sel))).map(m=>m.slice(2,4)):[];
for(let i=0;i<64;i++){const col=i%8,row=i>>3,f=flipped?7-col:col,r=flipped?row:7-row,sq=r*8+f,n=sqName(sq),p=grid[sq];
let c='sq '+((f+r)%2?'l':'d');if(sq===sel)c+=' sel';if(play&&last&&(last.slice(0,2)==n||last.slice(2,4)==n))c+=' last';
if(n===king)c+=' chk';if(tg.includes(n))c+=p?' tc':' t';
h+=`<div class="${c}" data-sq="${sq}">${p?`<span class="${p==p.toUpperCase()?'w':'b'}">${G[p.toUpperCase()]}\uFE0E</span>`:''}</div>`}
$('board').innerHTML=h;$('setup').hidden=play;$('bStart').hidden=play;$('bEdit').hidden=!play;$('bPause').hidden=!play;$('bUndo').hidden=!play;
$('bPause').textContent=paused?'▶ Resume':'⏸ Pause';
let s=!play?'Arrange pieces, then press Start.':over?cur.result:(cur.turn=='w'?'White':'Black')+' to move'+(cur.check?' (check)':'')+(paused?' — paused':'')+(busy?' — thinking…':'');
$('status').textContent=s+(msg?'  '+msg:'');
let m=[];hist.forEach((x,i)=>{const ply=i+(startTurn=='b'?1:0);m.push((ply%2==0?(ply/2+1)+'. ':(i==0?'1… ':''))+x.san)});$('moves').textContent=m.join(' ')}
async function click(sq){if(mode=='setup'){if(pal==='x')grid[sq]='';else if(pal)grid[sq]=pal;return render()}
if(paused||over||busy||side(cur.turn)=='Stockfish')return;
if(sel!=null){const a=sqName(sel)+sqName(sq),ms=cur.legal.filter(m=>m.startsWith(a));
if(ms.length==1){sel=null;return applyMove(ms[0])}if(ms.length>1)return promo(a)}
const p=grid[sq];sel=p&&(p==p.toUpperCase())==(cur.turn=='w')?sq:null;render()}
function promo(a){const d=$('promo').firstElementChild;d.innerHTML='';for(const q of 'qrbn'){const b=document.createElement('button');b.textContent=G[q.toUpperCase()]+'\uFE0E';
b.onclick=()=>{$('promo').hidden=true;sel=null;applyMove(a+q)};d.appendChild(b)}$('promo').hidden=false}
async function applyMove(u){try{const r=await api('/api/push',{fen:cur.fen,uci:u});hist.push({fen:cur.fen,san:r.san,uci:u});cur=r;load(r.fen.split(' ')[0]);last=u;over=r.over;sel=null;msg='';render();setTimeout(engineMaybe,250)}catch(e){alert(e.message)}}
async function engineMaybe(){if(mode!='play'||paused||over||busy||side(cur.turn)!='Stockfish')return;busy=true;const g=gen;render();
try{const w=cur.turn=='w',r=await api('/api/engine',{fen:cur.fen,ms:$('st').value*1000,skill:+(w?$('sw'):$('sb')).value});busy=false;
if(g===gen&&mode=='play'&&!paused)await applyMove(r.uci);else{render();engineMaybe()}}catch(e){busy=false;paused=true;render();alert(e.message)}}
async function start(){try{const r=await api('/api/validate',{placement:place(),turn});if(!r.ok)return alert('Illegal position:\n• '+r.problems.join('\n• '));
if(r.over)return alert('That position is already finished: '+r.result);cur=r;startTurn=turn;hist=[];last=null;load(r.fen.split(' ')[0]);mode='play';paused=false;over=false;sel=null;msg='';gen++;render();engineMaybe()}catch(e){alert(e.message)}}
async function undo(){if(!hist.length)return;gen++;paused=true;over=false;sel=null;let x=hist.pop();
if((side('w')=='Human'||side('b')=='Human')&&hist.length&&side(x.fen.split(' ')[1])=='Stockfish')x=hist.pop();
cur=await api('/api/info',{fen:x.fen});load(x.fen.split(' ')[0]);last=hist.length?hist[hist.length-1].uci:null;render()}
async function doImport(f){try{msg='';$('status').textContent='Reading screenshot…';const r=await importScreenshot(f);
let b=r.bottom;if(!b)b=confirm('Is WHITE at the bottom of the screenshot?')?'white':'black';
gen++;mode='setup';busy=false;grid=Array(64).fill('');r.rows.forEach((row,i)=>[...row].forEach((ch,j)=>{if(ch!='.'){const rk=b=='white'?7-i:i,fl=b=='white'?j:7-j;grid[rk*8+fl]=ch}}));
flipped=b=='black';turn=b=='white'?'w':'b';document.querySelector(`input[name=turn][value=${turn}]`).checked=true;
msg='Imported — check the board. '+(b=='white'?'White':'Black')+' (bottom) to move.'+(r.unknown.length?' Unsure: '+r.unknown.join(', '):'');render()}catch(e){alert(e.message);render()}}
$('board').onclick=e=>{const d=e.target.closest('.sq');if(d)click(+d.dataset.sq)};
for(const c of 'KQRBNPkqrbnp'){const b=document.createElement('button');b.textContent=G[c.toUpperCase()]+'\uFE0E';b.className=c==c.toUpperCase()?'pw':'pb';
b.onclick=()=>{pal=pal===c?null:c;[...$('pal').children].forEach(x=>x.classList.remove('on'));if(pal)b.classList.add('on')};$('pal').appendChild(b)}
const ex=document.createElement('button');ex.textContent='⌫';ex.onclick=()=>{pal=pal==='x'?null:'x';[...$('pal').children].forEach(x=>x.classList.remove('on'));if(pal)ex.classList.add('on')};$('pal').insertBefore(ex,$('pal').children[6]);
$('bClear').onclick=()=>{grid.fill('');render()};$('bStartPos').onclick=()=>{load(START);render()};$('bStart').onclick=start;
$('bEdit').onclick=()=>{gen++;mode='setup';paused=false;over=false;sel=null;last=null;busy=false;turn=cur.turn;document.querySelector(`input[name=turn][value=${turn}]`).checked=true;render()};
$('bPause').onclick=()=>{paused=!paused;render();engineMaybe()};$('bUndo').onclick=undo;$('bFlip').onclick=()=>{flipped=!flipped;render()};
document.querySelectorAll('input[name=turn]').forEach(r=>r.onchange=()=>turn=r.value);
$('pw').onchange=$('pb').onchange=engineMaybe;
for(const [s,v] of [['sw','vw'],['sb','vb'],['st','vt']])$(s).oninput=()=>$(v).textContent=$(s).value;
$('bImport').onclick=()=>$('file').click();$('file').onchange=e=>{if(e.target.files[0])doImport(e.target.files[0]);e.target.value=''};
document.addEventListener('paste',e=>{const f=[...(e.clipboardData?.files||[])][0];if(f&&mode=='setup')doImport(f)});
load(START);render();
window.addEventListener('engine',e=>{const p=$('eng');p.textContent=e.detail.text;p.dataset.state=e.detail.state});
warmup();
