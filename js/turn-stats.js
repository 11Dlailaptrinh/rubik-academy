/* Tốc độ xoay. ts là thời điểm nhận trên máy, cubeMs là đồng hồ GAN 32 bit. */
(function(root){
  function elapsed(a,b){
    const host=Math.max(0,b.ts-a.ts);
    if(Number.isFinite(a.cubeMs)&&Number.isFinite(b.cubeMs)){
      const device=(b.cubeMs-a.cubeMs)>>>0;
      if(device>0 && Math.abs(device-host)<=Math.max(2000,host*.08))return device;
    }
    return host;
  }
  // Hai lần 90° liên tiếp cùng chiều tính một nước kép, kể cả khi dừng giữa hai lần.
  function turns(records,merge=true){
    if(!merge)return records;
    const out=[];
    for(const rec of records){
      const prev=out.at(-1);
      if(prev && prev.move===rec.move && !rec.move.endsWith('2'))
        out[out.length-1]={...rec,move:rec.move[0]+'2'};
      else out.push(rec);
    }
    return out;
  }
  function rate(n,ms,fromFirst=true){
    const intervals=n-(fromFirst?1:0);
    return intervals>0 && ms>0 ? intervals*1000/ms : 0;
  }
  // Nhịp trong hai giây gần nhất. Không tính khoảng nghỉ giữa hai đợt xoay.
  function live(list,now){
    const end=list.at(-1);
    if(!end||list.length<2)return 0;
    const idle=Math.max(0,now-end.ts);
    if(idle>=2000)return 0;
    let i=list.length-1;
    while(i>0 && elapsed(list[i-1],end)<=2000 && elapsed(list[i-1],list[i])<2000)i--;
    const span=elapsed(list[i],end);
    if(span<50)return 0;
    const averageGap=span/(list.length-i-1);
    return rate(list.length-i,span)*Math.min(1,averageGap/Math.max(1,idle));
  }
  // Rebuild from the solved endpoint. BLE records share a mutable state object.
  function analyze(records,total,start,firstTurn){
    if(!records.length||!records.at(-1).solved||!Number.isFinite(total)||total<0)return null;
    const C=typeof module!=='undefined'?require('./cube'):root.Cube;
    const moves=turns(records),state=C.solved(),n=moves.length;
    const cross=state.filter(s=>s.home[1]===-1&&Math.abs(s.home[0])+Math.abs(s.home[2])===1);
    const top=state.filter(s=>s.c==='U');
    const slots=['FR','FL','BR','BL'].map(name=>{
      const x=C.FACES[name[1]][0],z=C.FACES[name[0]][2];
      const stickers=state.filter(({home:[a,b,c]})=>a===x&&b<=0&&c===z);
      return {name,stickers};
    });
    const correct=s=>C.eq(s.n,C.FACES[s.c])&&C.eq(s.p,s.home);
    const levels=[],masks=[];
    for(let i=n;i>=0;i--){
      masks[i]=slots.reduce((mask,slot,j)=>slot.stickers.every(correct)?mask|(1<<j):mask,0);
      levels[i]=!cross.every(correct)?0:masks[i]!==15?1:!top.every(s=>C.eq(s.n,C.FACES.U))?2:3;
      if(i)C.applyAlg(state,C.invertToken(moves[i-1].move));
    }
    const times=[0];
    for(const [i,r] of moves.entries()){
      const time=firstTurn?elapsed(records[0],r):r.ts-start;
      times.push(i===n-1?total:Math.max(times[i],Math.min(total,Math.round(time))));
    }
    const segment=(a,b)=>({ms:times[b]-times[a],count:b-a});
    let index=0;
    const phases=[1,2,3,4].map(level=>{
      const prev=index;
      while(index<n&&levels[index]<level)index++;
      return segment(prev,index);
    });
    const begin=phases[0].count,end=begin+phases[1].count;
    // Ignore temporary displacement during an insertion. At cross-restored
    // checkpoints, a slot must stay solved through the end of F2L.
    const finished=slots.map(({name},j)=>{
      let at=begin;
      for(let i=begin;i<end;i++){
        if(levels[i]&&!(masks[i]&(1<<j)))at=i+1;
      }
      while(at<end&&!levels[at])at++;
      return {name,at};
    }).sort((a,b)=>a.at-b.at);
    let previous=begin;
    const pairs=finished.map(({name,at})=>{
      const pair={slot:name,...segment(previous,at)};
      previous=at;
      return pair;
    });
    return {splits:phases,pairs};
  }
  function splits(...args){return analyze(...args)?.splits??null;}
  const api={analyze,splits,elapsed,turns,rate,live};
  if(typeof module!=='undefined')module.exports=api;else root.TurnStats=api;
})(typeof window!=='undefined'?window:globalThis);

