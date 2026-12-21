/* Các trường hợp Roux được tạo từ phép xoay trên mô hình 3×3. */
(function(root) {
  function build(C, coll) {
    const sets = {fb:[],sb:[],cmll:[],lse:[]};
    const names = {U:'vàng',D:'trắng',L:'đỏ',R:'cam',F:'xanh lá',B:'xanh dương'};
    const faces = v => ['UD','RL','FB'].map((pair,i) => {
      const n = v[[1,0,2][i]];
      return n ? pair[n>0?0:1] : '';
    }).join('');
    const at = (s,p,c) => s.find(t=>C.eq(t.home,p)&&t.c===c);
    const where = t => faces(t.p)+' ('+names[t.c]+' hướng '+faces(t.n)+')';
    function add(k,id,title,group,alg,desc,state=C.caseState(alg)) {
      const item={key:'roux-'+id,kind:'basic',title,alg,play:alg,desc,state,group,tags:['Roux',group],view3d:true,gc:'#27c586'};
      sets[k].push(item);
      return item;
    }
    // Đối xứng qua mặt phẳng giữa hai khối.
    const mirror = alg => C.tokens(alg).map(m=>m[0]==='M'?m:C.invertToken(m.replace('R','L'))).join(' ');
    for(const k of ['fb','sb']){
      const left=k==='fb', side=left?'L':'R', x=left?-1:1, label=k.toUpperCase();
      const orient=a=>left?mirror(a):a;
      const base=[x,-1,0];
      for(const [i,a] of ['R2','R',"R'","U R2","M' U R2","M U R2"].entries()){
        const alg=orient(a), state=C.caseState(alg);
        add(k,k+'-base'+i,label+' · Cạnh '+faces(base)+' · '+(i+1),'1 · Cạnh đáy',alg,
          'Tìm cạnh trắng–'+names[side]+' ở '+where(at(state,base,'D'))+'. Đưa cạnh về '+faces(base)+', trắng xuống D. Chưa cần giữ hai cặp ở bên này.',state);
      }
      for(const [i,a] of ["R' U R","R' U' R","R' U2 R","R' U R U R' U' R","R' U' R M U R' U R","R' U R M' U2 R' U' R"].entries()){
        const alg=orient(a), state=C.caseState(alg);
        add(k,k+'-back'+i,label+' · Cặp sau '+(i+1),'2 · Cặp sau',alg,
          'Góc trắng–'+names[side]+'–xanh dương ở '+where(at(state,[x,-1,-1],'D'))+'. Cạnh cùng cặp ở '+where(at(state,[x,0,-1],side))+'. Theo dõi cặp khi mở mặt '+side+' rồi trả cạnh đáy về chỗ cũ.',state);
      }
      const corner=[x,-1,1],edge=[x,0,1];
      // Các cụm xoay này giữ nguyên cạnh đáy, cặp sau và khối đối diện.
      const triggers=["R U R'","R U' R'","R U2 R'"];
      const bridges=['U',"U'",'U2','M',"M'",'M2',"M U","M' U'","M2 U2","U M","U' M'","U2 M2"];
      const candidates=[...triggers];
      for(const a of triggers)for(const b of triggers)for(const m of ['',...bridges])candidates.push([a,m,b].filter(Boolean).join(' '));
      const seen=new Set();
      for(const a of candidates.sort((a,b)=>a.length-b.length)){
        const alg=orient(a),state=C.caseState(alg),c=at(state,corner,'D'),e=at(state,edge,side);
        const loc=e.p[1]===-1?'Cạnh ở dưới':e.p[1]===0?'Cạnh trong rãnh':c.p[1]===-1?'Góc trong rãnh':'Cả hai ở trên';
        const sig=[faces(c.p),faces(c.n),faces(e.p),faces(e.n)].join('-');
        if(seen.has(sig)||C.eq(c.p,corner)&&c.n[1]===-1&&C.eq(e.p,edge)&&e.n[0]===x)continue;
        seen.add(sig);
        const tip=e.p[1]===-1?'Dùng M để đưa cạnh từ đáy lên. Quan sát xem nó đi qua mặt trước hay sau.':c.p[1]===-1?'Mở rãnh để lấy góc ra trước khi ghép lại.':'Quan sát ô trắng của góc và ô '+names[side]+' của cạnh trước khi chèn.';
        add(k,k+'-'+sig,label+' · Cặp trước '+seen.size,'3 · '+loc,alg,
          'Góc ở '+where(c)+'. Cạnh '+names[side]+'–xanh lá ở '+where(e)+'. '+tip+' Kết thúc khi hai hàng dưới mặt '+side+' đồng màu và hai ô phía trước đều xanh lá.',state);
      }
    }
    const corners=[[ -1,1,1],[1,1,1],[1,1,-1],[-1,1,-1]];
    const shapeNames={O:'O',S:'Sune',AS:'Anti-Sune',L:'L',T:'T',U:'U',H:'H',Pi:'Pi'};
    const cmll=[
      {shape:'O',set:1,alg:"R U R' U' R' F R2 U' R' U' R U R' F'"},
      {shape:'O',set:2,alg:"F R U' R' U' R U R' F' R U R' U' R' F R F'"},
      ...coll.filter(d=>d.coll)
    ];
    for(const d of cmll){
      const state=C.caseState(d.alg),group=shapeNames[d.shape];
      const yellow=corners.map(p=>faces(state.find(s=>C.eq(s.p,p)&&s.c==='U').n));
      const pairs=['F','R','B','L'].map((f,i)=>{
        const colors=[corners[i],corners[(i+1)%4]].map(p=>state.find(s=>C.eq(s.p,p)&&C.eq(s.n,C.FACES[f])).c);
        return f+' '+colors.map(c=>names[c]).join(' / ');
      });
      const it=add('cmll','cmll-'+d.shape+d.set,'CMLL · '+group+' '+d.set,group,d.alg,
        'Đọc từ trước trái → trước phải → sau phải → sau trái. Ô vàng lần lượt hướng '+yellow.join(' → ')+'. Hai ô góc trên mỗi mặt, từ trái sang phải khi nhìn thẳng mặt đó: '+pairs.join(' · ')+'. Bỏ qua cạnh. Sau khi chạy, căn U nếu cần để các góc khớp hai khối.',state);
      it.hint=yellow.join(' · ');
    }
    const slots=[...C.EDGE_SLOTS,[0,-1,1],[0,-1,-1]];
    const bad=s=>slots.filter(p=>s.some(t=>C.eq(t.p,p)&&'UD'.includes(t.c)&&!t.n[1])).map(faces);
    const lr=s=>[faces(at(s,[-1,1,0],'L').p),faces(at(s,[1,1,0],'R').p)];
    const auf=s=>faces(at(s,corners[0],'U').p);
    const centers=s=>s.find(t=>C.eq(t.p,[0,1,0])).c;
    // Tìm ngược từ đích. Chỉ giữ đại diện ngắn nhất cho từng dấu hiệu.
    function compact(alg){
      const out=[];
      for(const token of C.tokens(alg)){
        const last=out[out.length-1];
        if(!last||last[0]!==token[0]){out.push(token);continue;}
        const power=t=>t.endsWith('2')?2:t.endsWith("'")?3:1;
        const n=(power(out.pop())+power(token))%4;
        if(n)out.push(token[0]+['','','2',"'"][n]);
      }
      return out.join(' ');
    }
    function walk(moves,key,visit){
      const queue=[{state:C.solved(),alg:''}], seen=new Set([key(queue[0].state)]);
      for(const prev of queue)for(const m of moves){
        const state=C.applyAlg(C.clone(prev.state),m), id=key(state);
        if(seen.has(id))continue;
        seen.add(id);
        const alg=compact(C.invertAlg(m)+' '+prev.alg);
        queue.push({state,alg});
        visit(state,alg,id);
      }
    }
    walk(['U',"U'",'U2','M',"M'",'M2'],s=>bad(s).join('-'),(s,a,id)=>{
      const b=bad(s);
      add('lse','eo-'+id,'EO · '+b.join(' '),'4a · '+b.length+' cạnh sai',a,
        'Các cạnh sai là '+b.join(', ')+'. Ô trắng hoặc vàng của chúng đang nhìn ngang. U chỉ di chuyển vị trí sai. M hoặc M′ đổi hướng bốn cạnh giữa. Dừng khi cả sáu ô trắng/vàng đều hướng lên hoặc xuống, bất kể màu tâm.',s);
    });
    walk(['U',"U'",'U2','M2',"M U2 M'","M' U2 M"],s=>[auf(s),...lr(s)].join('-'),(s,a,id)=>{
      if(auf(s)!=='ULF')return;
      const [l,r]=lr(s);
      add('lse','lr-'+id,'UL ở '+l+' · UR ở '+r,'4b · Hai cạnh bên',a,
        'Căn góc trước. Tìm vàng–đỏ ở '+l+' và vàng–cam ở '+r+'. M2 đổi cặp trên với cặp dưới. Khi hai cạnh không đối nhau, dùng M U2 M′ hoặc M′ U2 M để tách cặp rồi căn U. Kiểm tra UL, UR khớp hai góc kề bên.',s);
    });
    const order=s=>[0,2,4,5].map(i=>faces(s.find(t=>C.eq(t.p,slots[i])).home));
    walk(['M',"M'",'M2','U2'],s=>[auf(s),centers(s),...order(s)].join('-'),(s,a,id)=>{
      if(auf(s)!=='ULF'||bad(s).length)return;
      add('lse','end-'+id,'Tâm '+names[centers(s)]+' · '+order(s).join(' '),'4c · Bốn cạnh cuối',a,
        'Đọc các vị trí UF, UB, DF, DB. Các cạnh ở đó cần về '+order(s).join(', ')+' tương ứng. Tâm trên đang '+names[centers(s)]+'. U2 tạm đổi hai bên, vì vậy phải trả lại cả góc và cạnh bên khi kết thúc.',s);
    });
    for(const k of ['fb','sb'])for(const it of sets[k]){
      it.yaw=(k==='fb'?1:-1)*(it.group.startsWith('2')?142:38);
      if(!it.group.startsWith('1'))it.slot=(it.group.startsWith('2')?'B':'F')+(k==='fb'?'L':'R');
    }
    const walkthrough=[
      ['FB · Khối trái',"L2 U L U' L' U2 L' U' L",'L2 đặt cạnh đáy. Sau U, dùng L U′ L′ cho cặp sau. Căn U2 rồi chèn cặp trước. Kiểm tra sáu ô đỏ ở hai hàng dưới.'],
      ['SB · Khối phải',"R2 U' R' U R U R U' R'",'Làm tương tự bên phải. Dừng sau R2 để tìm cạnh cam–xanh dương. Theo dõi khối trái trong lúc chèn hai cặp.'],
      ['CMLL · Sune',"R U R' U R U2 R'",'Chỉ một góc có vàng trên U. Theo dõi bốn góc, bỏ qua màu cạnh. Cuối bước, hai góc trên mỗi bên khớp với khối bên dưới.'],
      ['4a · Định hướng',"M U M' U'",'Bốn cạnh sai là UL, UB, UR và DB. Sau chuỗi này, kiểm tra lại cả UF, UB, UL, UR, DF và DB.'],
      ['4b · Cạnh bên',"M2 U M2 U'",'Tìm vàng–đỏ ở UB và vàng–cam ở UF. M2 đưa chúng xuống đáy. Xoay U để dọn chỗ rồi M2 và U′ để căn lại hai bên.'],
      ['4c · Hoàn tất',"U2 M U2 M'",'Tâm vàng đang ở trên. Hai lần U2 đưa các góc trở lại, M rồi M′ xen giữa sẽ sắp xếp các cạnh. Kiểm tra cả sáu mặt.']
    ];
    sets.demo=walkthrough.map(([title,alg,desc],i)=>{
      const setup=C.invertAlg(walkthrough.slice(i).map(d=>d[1]).join(' '));
      return {key:'roux-demo-'+i,kind:'basic',title,alg,play:alg,setup,desc,state:C.applyAlg(C.solved(),setup),group:'Giải mẫu',tags:['Roux','Bước '+(i+1)+'/6'],view3d:true,gc:'#27c586'};
    });
    return sets;
  }
  if(typeof module!=='undefined'&&module.exports)module.exports=build;
  else root.RouxCases=build;
})(typeof window!=='undefined'?window:globalThis);
