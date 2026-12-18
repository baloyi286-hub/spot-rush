import http from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';
import { randomBytes } from 'node:crypto';

const PORT = Number(process.env.PORT || 3001);
const rooms = new Map();
const send = (ws, data) => { if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(data)); };
const broadcast = room => { const state = { type:'state', code:room.code, players:room.players.map(p=>p?{name:p.name,connected:p.ws?.readyState===WebSocket.OPEN}:null), phase:room.phase, turn:room.turn, scores:room.scores, fills:room.fills, target:room.target, winner:room.winner, cursor:room.cursor }; send(room.tv,state);room.players.forEach(p=>send(p?.ws,state)); };
const newRoom = () => ({code:randomBytes(3).toString('hex').toUpperCase(),tv:null,players:[null,null],phase:'lobby',turn:0,scores:[0,0],fills:[0,0],target:null,winner:null,cursor:0,boardSize:80});
const role = room => ({searcher:room.turn, filler:1-room.turn});
const safeName = value => String(value||'PLAYER').trim().slice(0,18)||'PLAYER';
const server = http.createServer((req,res)=>{
  res.setHeader('Access-Control-Allow-Origin','*');
  if(req.url==='/health'){res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify({ok:true,rooms:rooms.size}));return;}
  res.writeHead(200,{'Content-Type':'text/plain'});res.end('Spot Rush realtime room server');
});
const wss = new WebSocketServer({server});
wss.on('connection',ws=>{
  let room=null,slot=-1,isTV=false;
  ws.on('message',raw=>{
    let msg;try{msg=JSON.parse(String(raw));}catch{return;}
    if(msg.type==='create'){
      if(room)return;
      room=newRoom();room.tv=ws;isTV=true;rooms.set(room.code,room);
      send(ws,{type:'created',code:room.code});broadcast(room);return;
    }
    if(msg.type==='join'){
      const candidate=rooms.get(String(msg.code||'').toUpperCase());
      if(!candidate){send(ws,{type:'error',message:'Room not found. Scan the QR code again.'});return;}
      const index=candidate.players.findIndex(p=>p===null || p.ws?.readyState!==WebSocket.OPEN);
      if(index<0){send(ws,{type:'error',message:'This room already has two players.'});return;}
      room=candidate;slot=index;candidate.players[index]={name:safeName(msg.name),ws};
      send(ws,{type:'joined',slot:index});broadcast(room);return;
    }
    if(!room)return;
    if(isTV){
      if(msg.type==='start' && room.players.every(p=>p?.ws?.readyState===WebSocket.OPEN)){
        room.phase='playing';room.turn=0;room.scores=[0,0];room.fills=[0,0];room.winner=null;room.cursor=0;room.boardSize=Math.max(1,Math.min(300,Number(msg.boardSize)||80));room.target=Number(msg.target);broadcast(room);
      }
      if(msg.type==='target' && room.phase==='playing'){room.target=Number(msg.target);room.cursor=0;broadcast(room);}
      if(msg.type==='cursor' && room.phase==='playing'){room.cursor=Math.max(0,Math.min(room.boardSize-1,Number(msg.index)||0));}\n      if(msg.type==='correct' && room.phase==='playing' && Number(msg.index)===room.cursor){room.scores[room.turn]++;room.turn=1-room.turn;room.cursor=0;broadcast(room);}
      if(msg.type==='restart'){room.phase='lobby';room.fills=[0,0];room.scores=[0,0];room.winner=null;broadcast(room);}
      return;
    }
    if(room.phase!=='playing'||slot<0)return;
    const {searcher,filler}=role(room);
    if(msg.type==='move' && slot===searcher){
      const step=Number(msg.step);if(![-1,1,-10,10].includes(step))return;
      room.cursor=Math.max(0,Math.min(room.boardSize-1,room.cursor+step));
      send(room.tv,{type:'move',slot,index:room.cursor});send(ws,{type:'cursor',index:room.cursor});
      return;
    }
    if(msg.type==='select' && slot===searcher){
      send(room.tv,{type:'select',slot,index:room.cursor});return;
    }
    if(msg.type==='found' && slot===searcher){
      // The TV validates the selected board item; this event only records a verified selection.
      return;
    }
    if(msg.type==='fill' && slot===filler){
      const now=Date.now();if(now-(room.lastFillAt?.[slot]||0)<45)return;
      room.lastFillAt??=[0,0];room.lastFillAt[slot]=now;
      room.fills[slot]=Math.min(300,room.fills[slot]+1);
      if(room.fills[slot]>=300){room.winner=slot;room.phase='finished';}
      broadcast(room);
    }
  });
  ws.on('close',()=>{
    if(!room)return;
    if(isTV){rooms.delete(room.code);room.players.forEach(p=>send(p?.ws,{type:'error',message:'TV disconnected. Return to the pairing screen.'}));}
    else if(room.players[slot]?.ws===ws){room.players[slot].ws=null;broadcast(room);}
  });
});
server.listen(PORT,'0.0.0.0',()=>console.log('Spot Rush room server listening on '+PORT));
