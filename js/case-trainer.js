/* Luyện theo thẻ. Giữ nguyên cách cầm, quy đổi ký hiệu theo hướng các tâm. */
(function(root){
  const C=typeof module!=='undefined'?require('./cube'):root.Cube;
  const outer={M:"L' R",E:"D' U",S:"F' B",r:'L',l:'R',u:'D',d:'U',f:'B',b:'F',x:'',y:'',z:''};
  function plan(alg,initial=C.solved()){
    const centers=C.clone(initial.filter(s=>s.p.filter(Boolean).length===1));
    return C.parseAlg(alg).map(m=>{
      const turns=C.tokens(outer[m.base]??m.base).map(t=>{
        const face=centers.find(s=>C.eq(s.n,C.FACES[t[0]])).c;
        const q=m.q*C.parseMove(t).q;
        return face+(Math.abs(q)===2?'2':q<0?"'":'');
      });
      C.applyMove(centers,m);
      return {name:m.name,turns};
    });
  }
  function tracker(steps){
    let index=0, pending=[], fixes=[], sliceBurst=[];
    function advance(){
      sliceBurst=[];
      while(index<steps.length&&!steps[index].turns.length)index++;
      pending=(steps[index]?.turns||[]).map(token=>({token,half:''}));
    }
    advance();
    function quarter(t){
      if(index===steps.length)return;
      if(fixes.length){
        if(t===fixes.at(-1))fixes.pop();
        else fixes.push(C.invertToken(t));
        return;
      }
      const i=pending.findIndex(p=>p.token[0]===t[0]);
      const p=pending[i];
      if(!p||(!p.token.endsWith('2')&&p.token!==t)){
        fixes.push(C.invertToken(t));
        return;
      }
      if(p.token.endsWith('2')&&p.half!==t){
        p.half=p.half?'':t;
        return;
      }
      pending.splice(i,1);
      if(!pending.length){index++;advance();}
    }
    return {
      get index(){return index;},get done(){return index===steps.length;},
      get next(){return pending.map(p=>p.half||p.token).join(' ');},
      get fix(){return fixes.slice().reverse().join(' ');},
      feed(t,ts){
        if(!/^[URFDLBxyz](2|')?$/.test(t))return;
        const step=steps[index];
        if(Number.isFinite(ts)&&step&&/^[MES]2$/.test(step.name)&&!fixes.length&&!t.endsWith('2')&&step.turns.some(m=>m[0]===t[0])){
          sliceBurst.push({t,ts});
          if(sliceBurst.length>4)sliceBurst.shift();
          if(sliceBurst.length===4&&ts-sliceBurst[0].ts<=320){
            const [a,b]=step.turns.map(m=>sliceBurst.filter(r=>r.t[0]===m[0]));
            if(a.length===2&&b.length===2&&a.every((r,i)=>r.t.slice(1)!==b[i].t.slice(1)&&Math.abs(r.ts-b[i].ts)<=100)){
              index++;advance();return;
            }
          }
        }else sliceBurst=[];
        if(t.endsWith('2')){
          const face=t[0],p=pending.find(p=>p.token[0]===face);
          const dir=fixes.at(-1)||p?.half||(p?.token.endsWith("'")?p.token:face);
          const q=dir[0]===face?dir:face;
          quarter(q);quarter(q);
        }else quarter(t);
      }
    };
  }
  function mount(box,it,player,sheet){
    const sc=root.SmartCube,st=sc.status;
    const main=plan(it.play,it.state);
    const setup=plan(it.setup??C.invertAlg(it.play));
    let run=null,preparing=false,armed=false,started=null,reps=0,best=null,previous='',errors=0;
    box.innerHTML='<div class="ctrls"><button class="btn sm pri" data-tr="start"></button><button class="btn sm" data-tr="gan">GAN i4</button><button class="btn sm" data-tr="setup">Tạo tình huống</button><button class="btn sm" data-tr="stop">Dừng luyện</button></div><div class="case-status" role="status"></div><small></small>';
    const get=id=>box.querySelector('[data-tr="'+id+'"]');
    const label=box.querySelector('.case-status'),info=box.querySelector('small');
    const tokens=[...sheet.querySelectorAll('#algbox .mv')];
    const setupAvailable=setup.some(s=>s.turns.length);
    const canTrack=main.length>0;
    const pose=root.MotionNotation.create();
    let hasGyro=false;
    player.onPose=matrix=>{
      const mv=pose.pose(matrix);
      hasGyro=true;
      if(mv&&run&&!run.done&&/^[xyz]/.test(run.fix||run.next))
        accept(mv,{ts:performance.now()});
    };
    function draw(){
      const active=run&&!run.done;
      get('start').textContent=st.connecting?'Đang kết nối…':!st.connected?'📡 Kết nối Smart Cube':active||run?.done?'↻ Luyện lại':'📡 Luyện công thức';
      get('start').disabled=get('gan').disabled=st.connecting||!canTrack;
      get('gan').hidden=st.connected||!canTrack;
      get('setup').hidden=!st.connected||!setupAvailable||!canTrack;
      get('stop').hidden=!active;
      box.classList.toggle('case-error',!!run?.fix);
      tokens.forEach((t,i)=>t.classList.toggle('case-next',!!active&&!preparing&&i===run.index));
      if(!canTrack)label.textContent='Xoay cả khối không tạo tín hiệu xoay mặt. Dùng mô phỏng để xem.';
      else if(!st.connected)label.textContent=st.error||'Kết nối để kiểm tra từng nước xoay trên khối 3×3.';
      else if(!run)label.textContent=st.name+' · Đã kết nối';
      else if(run.done)label.textContent='✓ Hoàn thành '+reps+' lần · '+previous;
      else if(run.fix)label.textContent='Sai nước. Hoàn tác theo thứ tự: '+run.fix;
      else{
        const steps=preparing?setup:main;
        label.textContent=(preparing?'Tạo từ khối đã giải':'Luyện')+' · '+(run.index+1)+'/'+steps.length+' · '+steps[run.index].name+' → Xoay '+run.next;
      }
      info.textContent=st.syncWarning || (run?.done?'Nhanh nhất '+best.toFixed(2)+' giây · '+errors+' lần sai lượt vừa rồi':
        'Giữ vàng trên, xanh lá trước. Xoay theo chữ sau mũi tên. Lát giữa và nước rộng được đổi sang mặt ngoài. '+(hasGyro?'Con quay kiểm tra x y z.':'Chưa nhận con quay, bỏ qua x y z trong công thức có xoay mặt.'));
    }
    function start(isSetup){
      preparing=isSetup;
      const steps=preparing?setup:main;
      const trackRotations=hasGyro||!steps.some(s=>s.turns.length);
      run=tracker(steps.map(s=>trackRotations&&!s.turns.length?{...s,turns:[s.name]}:s));
      errors=0;started=null;
      player.seek(preparing?0:run.index);
      draw();
    }
    function stop(){
      if(player.anim?.guided)player.seek(player.followTarget);
      armed=false;run=null;draw();
    }
    function connect(ganOnly){
      armed=true;
      sc.connect({ganOnly});
    }
    get('start').onclick=()=>st.connected?start(false):connect(false);
    get('gan').onclick=()=>connect(true);
    get('setup').onclick=()=>start(true);
    get('stop').onclick=stop;
    function manual(e){
      if(run&&e.target.closest('[data-a],.fr,#algbox .mv'))stop();
    }
    sheet.addEventListener('click',manual,true);
    const off=sc.on((type,data)=>{
      if(type==='status'||type==='reset'){
        if(st.connected&&armed){armed=false;start(false);}
        else if(!st.connected&&!st.connecting||type==='reset'&&run)stop();
        else draw();
        return;
      }
      if(type!=='move'||!run||run.done||!st.connected)return;
      const mv=st.orient==='cfop'?data.move:sc.remapMove(data.raw,'cfop');
      accept(mv,data);
    });
    function accept(mv,data){
      if(started===null)started=data;
      const wasFix=run.fix;
      run.feed(mv,data.ts);
      if(!wasFix&&run.fix)errors++;
      if(preparing&&run.done){start(false);return;}
      if(!preparing&&player.index!==run.index)player.followStep(run.index);
      if(run.done){
        const time=root.TurnStats.elapsed(started,data)/1000;
        previous=time.toFixed(2)+' giây';
        best=best===null?time:Math.min(best,time);
        reps++;
      }
      draw();
    }
    draw();
    return {stop,destroy(){player.onPose=null;off();sheet.removeEventListener('click',manual,true);}};
  }
  const api={plan,tracker,mount};
  if(typeof module!=='undefined')module.exports=api;else root.CaseTrainer=api;
})(typeof window==='undefined'?globalThis:window);
