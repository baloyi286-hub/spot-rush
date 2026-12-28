import {useEffect,useMemo,useRef,useState} from 'react';
import {Capacitor,registerPlugin} from '@capacitor/core';
const localTV = registerPlugin<{start:()=>Promise<{ip:string,port:number,wsPort:number,url:string}>}>('SpotRushLocal');
import {QRCodeSVG} from 'qrcode.react';
import {RefreshCw,Play,Trophy,Settings2,Users,Target,ArrowLeft,Smartphone,Gamepad2,ChevronUp,ChevronDown,ChevronLeft,ChevronRight,Check} from 'lucide-react';
import {Category,makeBoard} from './board';

type Mode='classic'|'rush';
type Difficulty='easy'|'medium'|'hard'|'extreme';
type Player={name:string,connected:boolean}|null;
type Room={code:string,players:[Player,Player],phase:string,turn:number,scores:[number,number],fills:[number,number],cursor:number,winner:number|null};
const counts={easy:40,medium:80,hard:150,extreme:240};
const endpoint=(import.meta.env.VITE_WS_URL as string|undefined)||((location.protocol==='https:'?'wss://':'ws://')+location.host+'/ws');
const send=(ws:WebSocket|null,data:object)=>{if(ws?.readyState===WebSocket.OPEN)ws.send(JSON.stringify(data));};

// Find the nearest item in the requested visual direction, not array order.
// Prefer close alignment with the current row/column, then physical distance.
function adjacentIndex(board:ReturnType<typeof makeBoard>, current:number, direction:'up'|'down'|'left'|'right'){
 const from=board[current];if(!from)return current;
 const cx=from.x+from.w/2,cy=from.y+from.h/2;
 const horizontal=direction==='left'||direction==='right';
 const sign=direction==='right'||direction==='down'?1:-1;
 let best=current,score=Infinity;
 board.forEach((item,i)=>{
  if(i===current)return;
  const dx=item.x+item.w/2-cx,dy=item.y+item.h/2-cy;
  const forward=(horizontal?dx:dy)*sign;
  if(forward<=0.001)return;
  const cross=Math.abs(horizontal?dy:dx);
  const distance=Math.hypot(dx,dy);
  const candidate=forward+cross*2.8+distance*.12;
  if(candidate<score){score=candidate;best=i;}
 });
 return best;
}
// Each tube represents 100 taps (one third of the 300-tap goal).
function TubeSet({total,compact=false}:{total:number,compact?:boolean}){
 return <div className={compact?'tubes hud-tubes':'tubes'}>{[0,1,2].map(index=>{
  const value=Math.max(0,Math.min(100,total-index*100));
  return <div className="tube-wrap" key={index}><div className="tube" role="progressbar" aria-label={'Tube '+(index+1)} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value}><div className="liquid" style={{height:value+'%'}}/></div>{!compact&&<small>TUBE {index+1}</small>}</div>;
 })}</div>;
}
function PhoneController(){
 // The TV itself identifies the active match; no room code is needed.
 const [name,setName]=useState('');const [slot,setSlot]=useState(-1);const [room,setRoom]=useState<Room|null>(null);const [error,setError]=useState('');const [connected,setConnected]=useState(false);
 const socket=useRef<WebSocket|null>(null);
 const connect=()=>{
  setError('');
  socket.current?.close();
  // The phone is already on the TV-hosted HTTP page. Always connect to that
  // exact host/port, never to a configured public or cloud WebSocket endpoint.
  const localPort=(window as Window & {__SPOT_RUSH_WS_PORT__?:number}).__SPOT_RUSH_WS_PORT__;const ws=new WebSocket('ws://'+location.hostname+':'+(localPort||location.port)+'/');
  socket.current=ws;
  ws.onopen=()=>{setConnected(true);send(ws,{type:'join',name:name.trim()});};
  ws.onmessage=e=>{const msg=JSON.parse(e.data);if(msg.type==='joined')setSlot(msg.slot);if(msg.type==='state')setRoom(msg);if(msg.type==='error')setError(msg.message);};
  ws.onerror=()=>setError('Cannot connect to the TV. Check that both devices are on the same Wi-Fi.');
  ws.onclose=()=>setConnected(false);
 };
 useEffect(()=>()=>socket.current?.close(),[]);
 const searching=room?.turn===slot,playing=room?.phase==='playing',winner=room?.winner;
 return <div className="phone"><div className="phone-logo">SPOT <span>RUSH!</span></div>{slot<0?<div className="phone-card"><h2>JOIN THE GAME</h2><p>Connect directly to the TV game</p><input maxLength={18} placeholder="Your player name" value={name} onChange={e=>setName(e.target.value)}/><button className="start" disabled={!name.trim()} onClick={connect}>JOIN GAME</button>{error&&<p className="error">{error}</p>}</div>:<><div className="phone-status">PLAYER {slot+1} · {room?.players[slot]?.name||name} {connected?'●':'○'}</div>{!playing&&winner===null?<div className="phone-card"><h2>YOU'RE CONNECTED!</h2><p>Waiting for the TV to start the match.</p><p>{room?.players.filter(Boolean).length||1} / 2 players connected</p></div>:winner!==null&&winner!==undefined?<div className="phone-card"><Trophy size={64}/><h2>{winner===slot?'YOU WIN!':'GAME OVER'}</h2><p>Wait for the next match on the TV.</p></div>:searching?<div className="phone-card controls"><h2>🔎 FIND THE NUMBER!</h2><p>Use the arrows to move the highlight on the TV, then SELECT.</p><div className="dpad"><button className="up" onClick={()=>send(socket.current,{type:'move',direction:'up'})}><ChevronUp/></button><button className="left" onClick={()=>send(socket.current,{type:'move',direction:'left'})}><ChevronLeft/></button><button className="right" onClick={()=>send(socket.current,{type:'move',direction:'right'})}><ChevronRight/></button><button className="down" onClick={()=>send(socket.current,{type:'move',direction:'down'})}><ChevronDown/></button></div><button className="select-btn" onClick={()=>send(socket.current,{type:'select'})}><Check/> SELECT</button></div>:<div className="phone-card filler"><h2>⚡ FILL THE TUBES!</h2><p>Tap as fast as you can before the other player finds the number!</p><TubeSet total={room?.fills[slot]||0}/><button className="fill-btn" onClick={()=>send(socket.current,{type:'fill'})}>FILL!</button><p className="fill-count">{room?.fills[slot]||0} / 300</p></div>}</>}</div>;
}
export default function App(){
 const [view,setView]=useState<'choose'|'pair'|'setup'|'game'>('choose');
 const [controller,setController]=useState<'remote'|'phone'>('remote');
 const [category,setCategory]=useState<Category>('numbers');const [difficulty,setDifficulty]=useState<Difficulty>('medium');const [mode,setMode]=useState<Mode>('classic');
 const [round,setRound]=useState(0);const [scores,setScores]=useState<[number,number]>([0,0]);const [names,setNames]=useState<[string,string]>(['PLAYER 1','PLAYER 2']);const [active,setActive]=useState(0);const [found,setFound]=useState<number[]>([]);
 const [room,setRoom]=useState<Room|null>(null);const [error,setError]=useState('');const [selected,setSelected]=useState(0);
 const [localUrl,setLocalUrl]=useState('');
 const ws=useRef<WebSocket|null>(null);const state=useRef({view,controller,active,selected,found:[] as number[],targetId:-1,board:[] as ReturnType<typeof makeBoard>});
 const board=useMemo(()=>makeBoard(category,counts[difficulty]),[category,difficulty,round]);
 const target=useMemo(()=>board.find(i=>!found.includes(i.id))??board[0],[board,found]);
 state.current={view,controller,active,selected,found,targetId:target?.id??-1,board};
 const sendTV=(data:object)=>send(ws.current,data);
 function selectItem(id:number,player=active){
  const s=state.current;if(s.view!=='game'||s.found.includes(id))return;
  if(id===s.targetId){
   const next=[...s.found,id];setFound(next);
   if(s.controller==='phone'){sendTV({type:'correct',index:s.selected});const nextTarget=s.board.find(i=>!next.includes(i.id));if(nextTarget)sendTV({type:'target',target:nextTarget.id});}
   else{setScores(old=>old.map((v,i)=>i===player?v+1:v) as [number,number]);setActive(v=>1-v);}
  }else if(s.controller==='remote'){setScores(old=>old.map((v,i)=>i===player?Math.max(0,v-1):v) as [number,number]);}
 }
 async function createRoom(){
  setError('');setController('phone');setView('pair');ws.current?.close();
  let socketUrl=endpoint;
  if(Capacitor.isNativePlatform()){
    try { const host=await localTV.start();setLocalUrl(host.url);socketUrl='ws://127.0.0.1:'+host.wsPort+'/'; }
    catch(e){setError(String(e));return;}
  } else {setLocalUrl((import.meta.env.VITE_PUBLIC_URL as string|undefined)||location.origin);}
  const sock=new WebSocket(socketUrl);ws.current=sock;
  sock.onopen=()=>send(sock,{type:'create'});
  sock.onmessage=e=>{const m=JSON.parse(e.data);
   if(m.type==='state'){setRoom(m);setNames([m.players[0]?.name||'PLAYER 1',m.players[1]?.name||'PLAYER 2']);if(m.phase==='finished')setView('game');}
   if(m.type==='move'){const s=state.current;const next=adjacentIndex(s.board,s.selected,m.direction);state.current.selected=next;setSelected(next);sendTV({type:'cursor',index:next});}
   if(m.type==='select'){const s=state.current;selectItem(s.board[m.index]?.id??-1,m.slot);}
   if(m.type==='error')setError(m.message);
  };
  sock.onerror=()=>setError('Cannot connect to the multiplayer server. Set VITE_WS_URL to your deployed WebSocket endpoint.');
  sock.onclose=()=>setError('Disconnected from multiplayer server.');
 }
 function start(){setRound(v=>v+1);setFound([]);setScores([0,0]);setActive(0);setSelected(0);setView('game');if(controller==='phone')sendTV({type:'start',boardSize:counts[difficulty],target:0});}
 function newBoard(){setRound(v=>v+1);setFound([]);setSelected(0);if(controller==='phone')sendTV({type:'target',target:0});else{setScores([0,0]);setActive(0);}}
 useEffect(()=>{if(controller==='phone'&&view==='game'&&room?.phase==='playing'){sendTV({type:'target',target:target?.id??0});}},[round,view,controller]); // Initial target after board generation.
 useEffect(()=>{const handler=(e:KeyboardEvent)=>{if(state.current.view!=='game')return;const k=e.key;const directions:{[key:string]:'up'|'down'|'left'|'right'}={ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right'};if(k in directions){e.preventDefault();setSelected(v=>{const next=adjacentIndex(state.current.board,v,directions[k]);state.current.selected=next;if(state.current.controller==='phone')sendTV({type:'cursor',index:next});return next;});}else if(k==='Enter'||k===' '){e.preventDefault();if(state.current.controller==='phone')sendTV({type:'cursor',index:state.current.selected});selectItem(state.current.board[state.current.selected]?.id??-1);}};window.addEventListener('keydown',handler);return()=>window.removeEventListener('keydown',handler);},[]);
 useEffect(()=>()=>ws.current?.close(),[]);
 if(new URLSearchParams(location.search).has('controller')||new URLSearchParams(location.search).has('room'))return <PhoneController/>;
 const paired=room?.players.every(p=>p?.connected)??false;
 const gameNames: [string,string]=controller==='phone'?[room?.players[0]?.name||names[0],room?.players[1]?.name||names[1]]:names;
 const gameScores=controller==='phone'?room?.scores||scores:scores;
 const turn=controller==='phone'?room?.turn??0:active;
 return <div className="app"><div className="blobs"><i/><i/><i/></div>{view!=='game'&&<header><div className="logo">SPOT<span>RUSH!</span><small>THE ULTIMATE 2-PLAYER SHOWDOWN</small></div><span className="pill"><Users size={18}/> 2 PLAYERS ONLY</span></header>}
 {view==='choose'?<main className="menu choose"><div className="hero"><span className="eyebrow">⚡ READY, SET, SPOT!</span><h1>HOW WILL YOU <em>PLAY?</em></h1><p>Choose how both players will control the game.</p></div><div className="mode-cards"><button onClick={()=>{setController('remote');setView('setup');}}><Gamepad2 size={64}/><h2>TV REMOTE</h2><p>Pass the TV remote between players to find numbers.</p><strong>PLAY WITH REMOTE</strong></button><button onClick={createRoom}><Smartphone size={64}/><h2>PHONE CONTROLLERS</h2><p>Two phones. Search versus fill. Race to fill three tubes!</p><strong>PAIR TWO PHONES</strong></button></div></main>:
 view==='pair'?<main className="pair-screen"><h1>CONNECT YOUR PHONES</h1><p>Scan this QR code on both phones and enter your names.</p>{room?.code?<><div className="qr"><QRCodeSVG value={(localUrl||location.origin)+'/?controller=1'} size={220}/></div><div className="pair-players">{[0,1].map(i=><div className={room.players[i]?.connected?'joined':''} key={i}>{room.players[i]?.connected?'✓':'○'} {room.players[i]?.name||'WAITING FOR PLAYER '+(i+1)}</div>)}</div><button className="start" disabled={!paired} onClick={()=>setView('setup')}>{paired?'CONTINUE TO GAME SETUP':'WAITING FOR BOTH PLAYERS...'}</button></>:<p>Connecting to game server...</p>}{error&&<p className="error">{error}</p>}<button className="back-link" onClick={()=>{ws.current?.close();setView('choose');}}>← BACK</button></main>:
 view==='setup'?<main className="menu"><div className="hero"><span className="eyebrow">⚡ READY, SET, SPOT!</span><h1>FIND IT <em>FIRST!</em></h1><p>{controller==='phone'?'Search fast or fill your three tubes first!':'Two players. One chaotic board. Who has the sharpest eyes?'}</p></div><section className="setup"><h2><Settings2/> GAME SETUP</h2><div className="setup-grid"><label>PLAYER ONE<input maxLength={18} disabled={controller==='phone'} value={gameNames[0]} onChange={e=>setNames(n=>[e.target.value,n[1]])}/></label><label>PLAYER TWO<input maxLength={18} disabled={controller==='phone'} value={gameNames[1]} onChange={e=>setNames(n=>[n[0],e.target.value])}/></label><label>FIND THESE<select value={category} onChange={e=>setCategory(e.target.value as Category)}><option value="numbers">🔢 Numbers</option><option value="flags">🌍 Country flags</option><option value="objects">🎯 Random objects</option></select></label><label>DIFFICULTY<select value={difficulty} onChange={e=>setDifficulty(e.target.value as Difficulty)}><option value="easy">Easy · 40 items</option><option value="medium">Medium · 80 items</option><option value="hard">Hard · 150 items</option><option value="extreme">Extreme · 240 items</option></select></label></div>{controller==='remote'&&<div className="mode"><button className={mode==='classic'?'chosen':''} onClick={()=>setMode('classic')}>🎯 CLASSIC · ALTERNATING TURNS</button><button className={mode==='rush'?'chosen':''} onClick={()=>setMode('rush')}>⚡ RUSH · SHARED BOARD</button></div>}<button className="start" onClick={start}><Play fill="currentColor"/> LET'S PLAY!</button><button className="back-link" onClick={()=>setView(controller==='phone'?'pair':'choose')}>← BACK</button></section></main>:
 <main className="game"><div className="hud"><div className={'player p1 '+(turn===0?'active':'')}><span>{gameNames[0]}</span>{controller==='phone'?<TubeSet total={room?.fills[0]||0} compact/>:<strong>{gameScores[0]}</strong>}</div><div className="target"><span><Target size={16}/> FIND THIS!</span><strong>{target?.label}</strong><small>{found.length} / {board.length} FOUND</small></div><div className={'player p2 '+(turn===1?'active':'')}><span>{gameNames[1]}</span>{controller==='phone'?<TubeSet total={room?.fills[1]||0} compact/>:<strong>{gameScores[1]}</strong>}</div></div><div className="board" aria-label="Randomly scattered search board">{board.map((item,i)=><button key={item.id} title={item.label} className={'board-item '+(found.includes(item.id)?'found':'')+' '+(selected===i?'cursor-selected':'')} onClick={()=>selectItem(item.id)} style={{left:item.x+'%',top:item.y+'%',width:item.w+'%',height:item.h+'%',transform:'rotate('+item.rotation+'deg)',fontSize:category==='numbers'?'clamp(9px, 1.4vw, 25px)':'clamp(13px, 1.8vw, 32px)'}}>{item.label}</button>)}</div><div className="bottom"><button onClick={()=>setView('setup')}><ArrowLeft size={17}/> SETTINGS</button><span>{controller==='phone'?gameNames[turn]+' SEARCHES · '+gameNames[1-turn]+' FILLS': 'CURRENT TURN: '+gameNames[turn]}</span><button onClick={newBoard}><RefreshCw size={17}/> NEW BOARD</button></div>{room?.phase==='finished'&&controller==='phone'&&<div className="victory"><Trophy size={64}/><h1>{gameNames[room.winner??0]} WINS!</h1><button className="start" onClick={()=>{sendTV({type:'restart'});setView('setup');}}>REMATCH!</button></div>}</main>}
 {view!=='game'&&<footer>SPOT RUSH ✦ TWO PLAYERS. BIG ENERGY.</footer>}</div>;
}
