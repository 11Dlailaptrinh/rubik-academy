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
  // Hai lần 90° cùng chiều, gần nhau mới được ghép. R R' là hai lần xoay.
  function turns(records,merge=true){
    if(!merge)return records;
    const out=[];
    for(const rec of records){
      const prev=out.at(-1);
      if(prev && prev.move===rec.move && !rec.move.endsWith('2') && elapsed(prev,rec)<=250)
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
  function splits(records,total,start,firstTurn){
    if(!records.length||!records.at(-1).solved||!Number.isFinite(total)||total<0)return null;
    const C=typeof module!=='undefined'?require('./cube'):root.Cube;
    const moves=turns(records),state=C.solved(),n=moves.length;
    const cross=state.filter(s=>s.home[1]===-1&&Math.abs(s.home[0])+Math.abs(s.home[2])===1);
    const layers=state.filter(s=>s.home[1]<=0),top=state.filter(s=>s.c==='U');
    const correct=s=>C.eq(s.n,C.FACES[s.c]);
    const levels=[];
    for(let i=n;i>=0;i--){
      levels[i]=!cross.every(correct)?0:!layers.every(correct)?1:!top.every(correct)?2:3;
      if(i)C.applyAlg(state,C.invertToken(moves[i-1].move));
    }
    let index=0,elapsedMs=0;
    return [1,2,3,4].map(level=>{
      const prev=index,from=elapsedMs;
      while(index<n&&levels[index]<level)index++;
      if(index===n)elapsedMs=total;
      else if(index){
        const time=firstTurn?elapsed(records[0],moves[index-1]):moves[index-1].ts-start;
        elapsedMs=Math.max(from,Math.min(total,Math.round(time)));
      }
      return {ms:elapsedMs-from,count:index-prev};
    });
  }
  const api={splits,elapsed,turns,rate,live};
  if(typeof module!=='undefined')module.exports=api;else root.TurnStats=api;
})(typeof window!=='undefined'?window:globalThis);

