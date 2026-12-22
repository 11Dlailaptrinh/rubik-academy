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
  // Use one clock for a solve. Delayed history packets may lack device times.
  function timeline(records){
    const first=records[0];
    const host=records.map(r=>Math.max(0,Math.round(r.ts-first.ts)));
    const fallback=()=>({ms:host,clock:'host',estimated:host.some((t,i)=>i&&t-host[i-1]<5)});
    if(records.length<2||!Number.isFinite(first.cubeMs)||!Number.isFinite(records.at(-1).cubeMs))return fallback();
    const ms=[0];
    let last=0,estimated=false;
    for(let i=1;i<records.length;i++){
      const r=records[i];
      if(!Number.isFinite(r.cubeMs))continue;
      const t=(r.cubeMs-first.cubeMs)>>>0;
      if(t<=ms[last]||Math.abs(t-host[i])>Math.max(2000,host[i]*.08))return fallback();
      for(let j=last+1;j<i;j++){
        ms[j]=Math.round(ms[last]+(t-ms[last])*(j-last)/(i-last));
        estimated=true;
      }
      ms[i]=t;
      last=i;
    }
    return {ms,clock:'cube',estimated};
  }
  const doubleMs=500;
  function turns(records,merge=true,clock){
    if(!merge)return records;
    const out=[];
    for(const [i,rec] of records.entries()){
      const prev=out.at(-1);
      if(prev&&prev.move===rec.move&&!rec.move.endsWith('2')&&
        (clock?clock[i]-clock[i-1]:elapsed(prev,rec))<=doubleMs)
        out[out.length-1]={...rec,move:rec.move[0]+'2',first:prev};
      else out.push(rec);
    }
    return out;
  }
  function measure(records,start,firstTurn){
    const {ms,clock,estimated}=timeline(records);
    const offset=firstTurn?0:Math.max(0,Math.round(records[0].ts-start));
    const timed=records.map(({move,solved},i)=>({move,solved,at:ms[i]+offset,ts:ms[i],index:i}));
    const notation=typeof module!=='undefined'?require('./motion-notation'):root.MotionNotation;
    // Keep sensor indexes for replay. A slice can span several face packets.
    const grouped=ms.at(-1)>0&&!estimated?notation.fixed(timed):timed;
    const counted=turns(grouped,true,grouped.map(r=>r.ts));
    return {counted,clock,estimated,span:ms.at(-1),end:timed.at(-1).at};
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
  function analyze(records,total,start,firstTurn,measurement){
    if(!records.length||!records.at(-1).solved||!Number.isFinite(total)||total<0)return null;
    const C=typeof module!=='undefined'?require('./cube'):root.Cube;
    const counted=(measurement||measure(records,start,firstTurn)).counted,state=C.solved();
    const moves=[];
    for(const [i,r] of counted.entries()){
      // A double turn may finish one insertion and start another.
      // Keep the intermediate state without charging the move twice.
      if(r.first&&r.move.endsWith('2')&&/^[URFDLB]/.test(r.move))
        moves.push({...r.first,number:i+1,midpoint:true});
      moves.push({...r,number:i+1});
    }
    const n=moves.length;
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
      if(i){
        const previous=i>1?moves[i-2].index:-1;
        for(let j=moves[i-1].index;j>previous;j--)
          C.applyAlg(state,C.invertToken(records[j].move));
      }
    }
    const times=[0];
    for(const [i,r] of moves.entries()){
      const time=r.at;
      times.push(i===n-1?total:Math.max(times[i],Math.min(total,Math.round(time))));
    }
    const number=i=>i?moves[i-1].number:0;
    const shared=new Map();
    const segment=(a,b)=>{
      const last=moves[b-1];
      if(last?.midpoint)shared.set(last.number-1,last.at);
      return {ms:times[b]-times[a],count:number(b)-number(a)};
    };
    const boundaries=[0];
    let index=0;
    const phases=[1,2,3,4].map(level=>{
      const prev=index;
      while(index<n&&levels[index]<level)index++;
      boundaries.push(index);
      return segment(prev,index);
    });
    const [,begin,end]=boundaries;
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
    return {splits:phases,pairs,...(shared.size?{shared:[...shared]}:{})};
  }
  function splits(...args){return analyze(...args)?.splits??null;}
  const api={measure,timeline,doubleMs,analyze,splits,elapsed,turns,rate,live};
  if(typeof module!=='undefined')module.exports=api;else root.TurnStats=api;
})(typeof window!=='undefined'?window:globalThis);

