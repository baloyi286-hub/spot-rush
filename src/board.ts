export type Category = 'numbers' | 'flags' | 'objects';
export type Item = { id: number; label: string; x: number; y: number; w: number; h: number; rotation: number };
export const content: Record<Category,string[]> = {
  numbers: Array.from({length:999},(_,i)=>String(i+1)),
  flags: ['🇿🇦','🇳🇦','🇿🇼','🇿🇲','🇧🇼','🇲🇿','🇱🇸','🇸🇿','🇰🇪','🇳🇬','🇬🇭','🇪🇬','🇲🇦','🇸🇳','🇺🇸','🇨🇦','🇧🇷','🇦🇷','🇬🇧','🇫🇷','🇩🇪','🇮🇹','🇪🇸','🇵🇹','🇯🇵','🇰🇷','🇨🇳','🇮🇳','🇦🇺','🇳🇿','🇹🇷','🇬🇷','🇸🇪','🇳🇴','🇩🇰','🇫🇮','🇨🇭','🇧🇪','🇳🇱','🇵🇱','🇺🇦','🇲🇽','🇨🇱','🇺🇾','🇵🇪','🇨🇴','🇨🇲','🇹🇳','🇩🇿','🇸🇦'],
  objects: ['🚗','🚕','🚙','🚌','🚲','🏍️','🚀','✈️','🚁','🚂','🚢','⛵','🚜','🏠','🏰','🗼','⌚','📱','💻','🎮','🎧','📷','📺','💡','🔑','🔒','🔨','🪓','🧲','🪜','🪑','🛏️','🛋️','🚪','🧸','🎈','🎁','🎲','🎸','🎺','🥁','⚽','🏀','🎾','🏆','🍕','🍔','🍎','🍓','🌻','🌵','🐶','🐱','🦁','🐘','🦋','🐢','🐬','🦄','⭐','🌈','☂️','🔥','💎','👑']
};
function shuffle<T>(arr:T[]):T[]{const a=[...arr];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
export function makeBoard(category:Category,count:number):Item[]{
 const source=content[category];const chosen=category==='numbers'?shuffle(source).slice(0,count):Array.from({length:count},(_,i)=>shuffle(source)[i%source.length]);
 const cols=Math.ceil(Math.sqrt(count*1.85)), rows=Math.ceil(count/cols);const cellW=100/cols,cellH=100/rows;
 const items:Item[]=[];
 // Jittered spatial cells provide random positions with guaranteed non-overlap.
 const cells=shuffle(Array.from({length:cols*rows},(_,i)=>i));
 for(let i=0;i<count;i++){
  const cell=cells[i],cx=cell%cols,cy=Math.floor(cell/cols);
  const w=cellW*.66,h=cellH*.64;
  const x=cx*cellW+(cellW-w)/2+(Math.random()-.5)*cellW*.20;
  const y=cy*cellH+(cellH-h)/2+(Math.random()-.5)*cellH*.20;
  items.push({id:i,label:chosen[i],x,y,w,h,rotation:(Math.random()-.5)*18});
 }
 return items;
}
