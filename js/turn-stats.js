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
  const api={elapsed,turns,rate,live};
  if(typeof module!=='undefined')module.exports=api;else root.TurnStats=api;
})(typeof window!=='undefined'?window:globalThis);

