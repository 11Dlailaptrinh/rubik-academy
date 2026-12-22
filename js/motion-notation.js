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
  function create(local=false){
    let frame=identity;
    return {
      reset(){frame=identity;},
      rotate(m){frame=multiply(m,frame);return frame;},
      project(t){return project(frame,t);},
      pose(mat){
        for(const [token,m] of rotations){
          const next=local?multiply(frame,m):multiply(m,frame);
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
  // Khi hai nửa đến sát nhau, GAN có thể gửi hai cặp R/L nhưng chỉ một
  // mốc con quay. Xét cả cụm trước khi tách từng nước 90°.
  const sliceWindow=320;
  function doubleSlice(records,start){
    const span=records[start].ts;
    const faces=[],gyro=[];
    for(let i=start;i<Math.min(start+6,records.length);i++){
      const r=records[i];
      if(r.manual||r.ts-span>sliceWindow)return;
      if(rotation(r.move))gyro.push(r.move);
      else {
        faces.push(r);
        if(r.move.endsWith('2'))faces.push(r);
      }
      if(faces.length>4||gyro.length>2)return;
      if(faces.length!==4)continue;
      const pairs=['RL','UD','FB'];
      const axis=pairs.findIndex(p=>p.includes(faces[0].move[0]));
      if(axis<0||gyro.some(m=>m[0]!==axes[axis]))return;
      if(gyro.length===2&&(gyro[0]!==gyro[1]||gyro[0].endsWith('2')))return;
      const next=records[i+1];
      if(gyro.length<2&&!gyro[0]?.endsWith('2')&&next&&!next.manual&&next.move[0]===axes[axis]&&next.ts-span<=sliceWindow)continue;
      const [a,b]=[...pairs[axis]].map(face=>faces.filter(f=>f.move[0]===face));
      if(a.length!==2||b.length!==2)return;
      // Without gyro require two close, consistent pairs on opposite faces.
      if(!gyro.length&&(r.ts-span>240||a[0].move!==a[1].move||b[0].move!==b[1].move))return;
      for(let j=0;j<2;j++){
        const x=a[j],y=b[j];
        const dt=Number.isFinite(x.cubeMs)&&Number.isFinite(y.cubeMs)
          ?Math.abs((x.cubeMs-y.cubeMs)|0):Math.abs(x.ts-y.ts);
        if(dt>(gyro.length?100:45))return;
        if(!x.move.endsWith('2')&&!y.move.endsWith('2')&&x.move.slice(1)===y.move.slice(1))return;
      }
      return {end:i,move:'MES'[axis]+'2',ts:r.ts};
    }
  }
  function infer(records){
    const used=new Set(),replace=new Map();
    for(let i=0;i<records.length;i++){
      const match=doubleSlice(records,i);
      if(!match)continue;
      for(;i<match.end;i++)used.add(i);
      replace.set(i,{move:match.move,ts:match.ts});
    }
    records.forEach(({move,ts},i)=>{
      if(used.has(i)||replace.has(i)||!rotation(move)||records[i].manual)return;
      const axis=axes.indexOf(move[0]),q=C.parseMove(move).q;
      const plus='RUF'[axis],minus='LDB'[axis];
      const expected=[plus+suffix(-q),minus+suffix(q)];
      const found=[];
      for(const dir of [-1,1]){
        for(let j=i+dir;records[j];j+=dir){
          const r=records[j];
          if(r.manual||Math.abs(r.ts-ts)>180||used.has(j)||replace.has(j))break;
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
  // A pose alone never creates a turn. Match one companion face in cube coordinates.
  function wideDetector(){
    const pose=create(true);
    let hints=[],faces=[];
    function match(face,hint){
      if(face.wide||Math.abs(face.ts-hint.ts)>130)return false;
      const decoded=infer([face,hint]);
      if(decoded.length!==1||!/^([rludfb])['2]?$/.test(decoded[0].move))return false;
      face.wide=decoded[0].move;
      return true;
    }
    return {
      clear(){hints=[];faces=[];},
      reset(){pose.reset();hints=[];faces=[];},
      face(rec){
        if(rec.manual||!/^[URFDLB]/.test(rec.move))return;
        hints=hints.filter(h=>rec.ts-h.ts<=130);
        const i=hints.findIndex(h=>match(rec,h));
        if(i>=0)hints.splice(i,1);
        else faces=[rec,...faces.filter(f=>rec.ts-f.ts<=130)];
      },
      sample(mat,ts){
        const move=pose.pose(mat);
        if(!move)return false;
        const hint={move,ts};
        faces=faces.filter(f=>ts-f.ts<=130);
        if(faces.some(f=>match(f,hint)))return true;
        hints=[hint,...hints.filter(h=>ts-h.ts<=130)];
        return false;
      }
    };
  }
  // Fixed centers. Only simultaneous opposite faces can indicate a slice.
  function fixed(records){
    const faces=records.filter(r=>!rotation(r.move)),out=[];
    for(let i=0;i<faces.length;i++){
      const a=faces[i],b=faces[i+1];
      const pair=doubleSlice(faces,i);
      if(pair){out.push({...faces[pair.end],move:pair.move,ts:pair.ts,first:faces[i]});i=pair.end;continue;}
      if(b&&!a.manual&&!b.manual&&b.ts-a.ts<=180){
        const dt=Number.isFinite(a.cubeMs)&&Number.isFinite(b.cubeMs)
          ?Math.abs((b.cubeMs-a.cubeMs)|0):b.ts-a.ts;
        if(dt<=45){
          const k=['RL','UD','BF'].findIndex(p=>p===a.move[0]+b.move[0]||p===b.move[0]+a.move[0]);
          if(k>=0){
            const first='RUB'[k]===a.move[0]?a:b;
            const second=first===a?b:a;
            const q=C.parseMove(first.move).q,v=C.parseMove(second.move).q;
            if(q===-v||q===2&&v===2){
              out.push({...b,move:'MES'[k]+suffix(q),first:a});i++;continue;
            }
          }
        }
      }
      out.push(a.wide?{...a,move:a.wide}:a);
    }
    return out;
  }
  const api={wideDetector,fixed,sliceWindow,create,infer,rotation,matrix,multiply};
  if(typeof module!=='undefined')module.exports=api;else root.MotionNotation=api;
})(typeof window==='undefined'?globalThis:window);
