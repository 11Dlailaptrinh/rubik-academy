/* Tra theo tên thẻ hiển thị. Không dùng id dữ liệu làm số thứ tự F2L. */
(function(root){
  const C=root.Cube;
  const triggers=[
    ['Sexy Move',"R U R' U'"],
    ['Inverse Sexy Move',"U R U' R'"],
    ['Left Sexy Move',"L' U' L U"],
    ['Sledgehammer',"R' F R F'"],
    ['Hedge Slammer',"F R' F' R"],
    ['Sune · OLL 27',"R U R' U R U2 R'",27],
    ['Anti-Sune · OLL 26',"R U2 R' U' R U' R'",26],
    ['PLL H',"M2 U M2 U2 M2 U M2",'H']
  ];
  function canonical(alg){
    const out=[];
    for(const m of C.parseAlg(alg)){
      const token=m.base+(m.q===2?'2':m.q===-1?"'":'');
      if(m.q!==2 && out.at(-1)===token)out[out.length-1]=m.base+'2';
      else out.push(token);
    }
    return out.join(' ');
  }
  function create(sets,roux){
    const exact=new Map(),oll=new Map(),pll=new Map(),pairs=new Map();
    const fixed=new Map();
    function add(alg,label,item){
      if(!alg)return;
      const key=canonical(alg);
      if(!exact.has(key))exact.set(key,{label,item});
      if(/[xyz]/.test(key)&&!fixed.has(key)){
        const turns=root.CaseTrainer.plan(key).flatMap(s=>s.turns);
        const alias=canonical(turns.join(' '));
        if(alias&&!fixed.has(alias))fixed.set(alias,{label,item});
      }
    }
    for(const [label,alg,id] of triggers){
      const item=typeof id==='number'?sets.oll.find(it=>it.num===id):id?sets.pll.find(it=>it.name===id):null;
      add(alg,label,item);
    }
    const pair=s=>s.home[0]===1&&s.home[2]===1&&s.home[1]<=0;
    function pairKey(state){
      const s=C.clone(state.filter(pair));
      const keys=[];
      for(let i=0;i<4;i++){
        keys.push(s.map(t=>t.c+t.p.join(',')+':'+t.n.join(',')).sort().join('|'));
        C.applyAlg(s,'U');
      }
      return keys.sort()[0];
    }
    for(const it of sets.f2l)pairs.set(pairKey(it.state),it);
    for(const it of sets.oll)oll.set(C.ollKey(it.state),it);
    for(const it of sets.pll)pll.set(C.pllKey(it.state),it);
    const library=['f2l','oll','pll','coll','zbll','wv'].flatMap(k=>sets[k]);
    for(const it of library)add(it.alg,it.title,it);
    for(const it of library){
      add(it.play,it.title,it);
      for(const alg of it.alts||[])add(alg,it.title,it);
      for(const v of it.variants||[])add(v.play,it.title,it);
    }
    for(const k of ['cmll','lse','fb','sb'])for(const it of roux[k]){
      if(C.tokens(it.alg).length>=3)add(it.alg,'Roux · '+it.title,it);
    }
    for(const [key,match] of fixed)if(!exact.has(key))exact.set(key,match);
    return function identify(alg){
      const key=canonical(alg);
      if(exact.has(key))return exact.get(key);
      const tokens=C.tokens(key);
      if(tokens.length<3||tokens.length>60)return null;
      for(const [label,seq] of triggers){
        const n=tokens.length/C.tokens(seq).length;
        if(Number.isInteger(n)&&n>=2&&Array(n).fill(seq).join(' ')===key)return {label:label+' × '+n};
      }
      // Đối chiếu trạng thái tạo bởi công thức đảo để nhận ra cách giải khác.
      const s=C.caseState(key);
      let item;
      if(C.isF2LIntact(s)){
        const oriented=s.every(t=>t.c!=='U'||t.n[1]===1);
        item=oriented?pll.get(C.pllKey(s)):oll.get(C.ollKey(s));
      }else if(s.every(t=>t.home[1]>0||pair(t)||(C.eq(t.home,t.p)&&C.eq(t.n,C.FACES[t.c])))){
        item=pairs.get(pairKey(s));
      }
      return item?{label:item.title,item,equivalent:true}:null;
    };
  }
  root.ComboMatcher={create};
})(window);
