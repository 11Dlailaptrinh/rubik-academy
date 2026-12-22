/* Hệ tọa độ của nhật ký độc lập với trạng thái khối và bộ bấm giờ. */
(function(root){
  const C=typeof module!=='undefined'?require('./cube'):root.Cube;
  const identity=[1,0,0,0,1,0,0,0,1];
  const directions=Object.entries(C.FACES);
  const axes='xyz';
  const suffix=n=>['','',"2","'"][(n+4)%4];
  const rotation=t=>axes.includes(t[0]);
  function matrix(t){
    const m=C.parseMove(t);
    return [0,1,2].flatMap(i=>[C.FACES.R,C.FACES.U,C.FACES.F].map(v=>C.rot90(v,m.k,(m.q+4)%4)[i]));
  }
  function multiply(a,b){
    return identity.map((_,i)=>{
      const j=i-i%3,k=i%3;
      return a[j]*b[k]+a[j+1]*b[k+3]+a[j+2]*b[k+6];
    });
  }
  function project(frame,t){
    const n=C.FACES[t[0]];
    if(!n)return t;
    const v=[0,3,6].map(i=>C.dot(frame.slice(i,i+3),n));
    return directions.find(([,p])=>C.eq(p,v))[0]+t.slice(1);
  }
  const rotations=[...'xyz'].flatMap(a=>['',"'",'2'].map(s=>[a+s,matrix(a+s)]));
  function create(){
    let frame=identity;
    return {
      reset(){frame=identity;},
      rotate(m){frame=multiply(m,frame);return frame;},
      project(t){return project(frame,t);},
      pose(mat){
        for(const [token,m] of rotations){
          const next=multiply(m,frame);
          // trace(R1ᵀ R2) = 1 + 2 cos(angle). Chấp nhận sai số khoảng 28°.
          if(next.reduce((s,x,i)=>s+x*mat[i],0)>2.76){
            frame=next;
            return token;
          }
        }
      }
    };
  }
  // M = x' L' R, E = y' D' U, S = z F' B. Một mặt bù tạo nước rộng.
  function infer(records){
    const used=new Set(),replace=new Map();
    records.forEach(({move,ts},i)=>{
      if(!rotation(move)||records[i].manual)return;
      const axis=axes.indexOf(move[0]),q=C.parseMove(move).q;
      const plus='RUF'[axis],minus='LDB'[axis];
      const expected=[plus+suffix(-q),minus+suffix(q)];
      const found=[];
      for(const dir of [-1,1]){
        for(let j=i+dir;records[j];j+=dir){
          const r=records[j];
          if(r.manual||Math.abs(r.ts-ts)>180||used.has(j))break;
          if(q===2){
            if(![plus,minus].includes(r.move[0])||found.length>=4)break;
          }else if(!expected.includes(r.move)||found.some(k=>records[k].move===r.move))break;
          found.push(j);
        }
      }
      if(!found.length)return;
      const sides=new Set(found.map(k=>records[k].move[0]));
      if(q===2)for(const face of sides){
        const turns=found.filter(k=>records[k].move[0]===face).map(k=>records[k].move);
        if(!(turns.length===1&&turns[0].endsWith('2')||turns.length===2&&turns[0]===turns[1]&&!turns[0].endsWith('2')))return;
      }
      const widePlus=records[found[0]].move[0]===minus;
      const token=sides.size===2?'MES'[axis]+suffix(axis===2?q:-q):
        (widePlus?plus:minus).toLowerCase()+suffix(widePlus?q:-q);
      found.forEach(j=>used.add(j));
      replace.set(i,{move:token,ts:Math.max(ts,...found.map(j=>records[j].ts))});
    });
    return records.flatMap((r,i)=>used.has(i)?[]:[replace.get(i)||r]);
  }
  const api={create,infer,rotation,matrix,multiply};
  if(typeof module!=='undefined')module.exports=api;else root.MotionNotation=api;
})(typeof window==='undefined'?globalThis:window);
