/* FieldLab · 本地预测与回放。索引 i 为当前测量点，模型输出对齐到 i + 20。 */
(() => {
  'use strict';
  const $=id=>document.getElementById(id), all=s=>Array.from(document.querySelectorAll(s));
  const db=globalThis.DEMOS.map(o=>({...o,sim:true})), C={a:'#c56a12',p:'#345bd3',y:'#13574c'};
  const mode={y:true,a:true,p:true};
  const digits=new Intl.NumberFormat('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
  const num=x=>Number.isFinite(x)?digits.format(x):'—';
  const seconds=x=>Number(x).toFixed(2)+' s';
  const signed=x=>(x>0?'+':x<0?'−':'')+num(Math.abs(x));
  const measure=o=>o.f.length-1;
  const stamp=(d,i)=>d.t?d.t[i]:i/20+(d.start||0);
  let bundle=null, busyWorker=null;
  // 仅允许项目固定版本的本地包。先校验实际文件的全部字节，再解析。
  const expected='01811aa536eed8ccb49696622de91c94e69ef3b1e3073c93875c460b51af6c3d';
  async function loadPack(file){
    if(file.size>2000000||!crypto.subtle)throw Error('请使用 HTTPS 页面并选择有效的私有预测包。');
    const buffer=await file.arrayBuffer();
    const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',buffer));
    const id=Array.from(hash,n=>n.toString(16).padStart(2,'0')).join('');
    if(id!==expected)throw Error('文件与此版本不匹配。请使用未改动的 M1101 私有预测包，或不选文件进行基线分析。');
    return JSON.parse(new TextDecoder().decode(buffer));
  }
  function cancelWorker(){if(busyWorker)busyWorker.cancel()}
  function predictLocal(pack,segs){
    return new Promise((resolve,reject)=>{
      const url=URL.createObjectURL(new Blob([pack.worker],{type:'text/javascript'}));
      let worker;
      try{worker=new Worker(url)}finally{URL.revokeObjectURL(url)}
      function finish(){worker.terminate();busyWorker=null}
      const cancel=()=>{finish();reject(Error('预测已取消'))};
      busyWorker={cancel};
      worker.onerror=()=>{finish();reject(Error('浏览器无法运行此私有包，请用本机版打开。'))};
      worker.onmessage=({data})=>{
        if(data.pct!=null){$('error').textContent='本地预测 '+data.pct+'%';return}
        finish();
        if(!data.output||data.output.length!==segs.length){reject(Error('无法完成预测，请核对输入数据。'));return}
        segs.forEach((s,i)=>s.p=data.output[i]);resolve();
      };
      worker.postMessage({params:pack.params,batches:segs.map(s=>s.f)});
    });
  }
  let source,index,multi=false,difference=false,anim=null,playStart=0,from=0,plotData,delay,displaySet=[],importID=0;
  function toast(s){clearTimeout(delay);$('toast').textContent=s;$('toast').hidden=false;delay=setTimeout(()=>$('toast').hidden=true,3700)}
  function save(text,name){
    const u=URL.createObjectURL(new Blob(['\ufeff',text],{type:'text/csv;charset=utf-8'}));
    const e=document.createElement('a');e.href=u;e.download=name;document.body.append(e);e.click();e.remove();setTimeout(()=>URL.revokeObjectURL(u),30000);
  }
  function route(){
    const key=['journey','results'].includes(location.hash.slice(1))?location.hash.slice(1):'play';
    if(key!=='play')pause();
    for(const a of all('#nav a')){
      const on=a.hash==='#'+key;
      a.classList.toggle('on',on);
      if(on)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');
      $(a.hash.slice(1)).hidden=!on;
    }
    if(key==='play'&&source)render();
    window.scrollTo(0,0);
  }
  const art=Array.from({length:24},(_,i)=>{
    const o=i*12;
    return '<path d="M '+(o-64)+' 240 C '+(o+26)+' 171 '+(o-13)+' 62 '+(o+123)+' 69 S '+(o+275)+' -90 '+(610+o)+' 50" fill="none" stroke="#9bd7a0" stroke-width=".85"/>';
  });
  $('contours').innerHTML=art.join('');
  // 简明轴刻度。每条路径都以真实采样点为顶点。
  const path=(pts,x,y)=>pts.map(([i,v],n)=>(n?'L':'M')+x(i).toFixed(2)+','+y(v).toFixed(2)).join('');
  const line=(p,c,w,extra='')=>'<path d="'+p+'" fill="none" stroke="'+c+'" stroke-width="'+w+'" stroke-linecap="round" stroke-linejoin="round" '+extra+'/>';
  const dot=(x,y,c,r)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'" stroke="white" stroke-width="2"/>';
  const label=(x,y,str,c,anch='middle',size=12)=>'<text x="'+x+'" y="'+y+'" text-anchor="'+anch+'" font-size="'+size+'" fill="'+c+'">'+str+'</text>';
  function draw(){
    const el=$('chart'),W=el.clientWidth,H=el.clientHeight;
    if(!W||!H)return;
    const compact=W<590,pad=compact?42:54,edge=W-(compact?16:28),upper=29,bottom=H-30,d=source;
    const cur=index,tgt=cur+20,start=multi?Math.max(119,tgt-199):cur-99;
    const left=multi?Math.min(start,tgt-40):start;
    const x=i=>pad+(edge-pad)*(i-left)/(tgt-left);
    const data={a:[],p:[],y:[]};
    const held=d.f[cur],estimate=d.p[cur-99];
    if(multi){
      for(let j=start;j<=tgt;j++){
        if(difference){data.p.push([j,d.p[j-119]-d.f[j-20]]);continue}
        if(j<d.f.length)data.y.push([j,d.f[j]]);
        data.p.push([j,d.p[j-119]]);data.a.push([j,d.f[j-20]]);
      }
    }else{
      for(let j=cur-99;j<=Math.min(tgt,measure(d));j++)data.y.push([j,d.f[j]]);
      data.p.push([cur,held],[tgt,estimate]);data.a.push([cur,held],[tgt,held]);
    }
    const allValues=Object.values(data).flat().map(v=>v[1]);
    const high=Math.max(...allValues,difference?0:-Infinity),low=Math.min(...allValues,difference?0:Infinity);
    const span=Math.max(high-low,Math.max(150,.05*high));
    const raw=span/(compact?3:4),power=10**Math.floor(Math.log10(raw));
    const step=[1,1.5,2,2.5,3,4,5,6,8,10].find(z=>z*power>=raw)*power||power*10;
    const min=Math.max((low<0||difference)?-Infinity:0,Math.floor((low-.07*span)/step)*step),max=Math.max(min+step,Math.ceil((high+.07*span)/step)*step);
    const y=v=>bottom-(bottom-upper)*(v-min)/(max-min);
    const X=x(cur),end=x(tgt),grey='#647e73';
    const g=['<defs><linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#3ea582" stop-opacity=".22"/><stop offset="100%" stop-color="#3ea582" stop-opacity=".018"/></linearGradient></defs>'];
    if(!multi)g.push('<rect x="'+X+'" y="'+upper+'" width="'+(end-X)+'" height="'+(bottom-upper)+'" fill="#f0f4ff" rx="3"/>');
    for(let j=0;j<=Math.round((max-min)/step);j++){
      const v=min+j*step;
      g.push(line('M'+pad+' '+y(v)+' H'+edge,'#dfe9e4',1,j?'stroke-dasharray="3 4"':''),label(pad-9,y(v)+4,v.toLocaleString('en-US'),grey,'end',compact?10:11.5));
    }
    let ticks=compact?3:6;
    if(multi)ticks=compact?3:5;
    for(let k=0;k<=ticks;k++){
      const i=left+Math.round((tgt-left)*k/ticks);
      if(multi&&i<start)continue;
      const t=stamp(d,cur)+(i-cur)/20;
      g.push(label(x(i),H-6,t.toFixed(2).replace(/\.00$/,'')+'s',grey,k===ticks?'end':k===0?'start':'middle',compact?10.5:12));
    }
    if(!multi){
      g.push(line('M'+X+' '+upper+' V'+bottom,'#76a099',1.1,'stroke-dasharray="4 4"'));
      g.push(label(X-7,17,compact?'当前':('当前 '+seconds(stamp(d,cur))),C.y,'end',compact?11:12));
      g.push(label(end,17,compact?'+1s':'1 秒后',C.p,'end',compact?11:12));
      if(mode.y){
        const prev=data.y.slice(0,100),pv=path(prev,x,y);
        g.push('<path d="'+pv+' L'+X+' '+bottom+' H'+pad+' Z" fill="url(#fade)"/>',line(pv,C.y,2.5));
        g.push(line(path(data.y.slice(99),x,y),C.y,1.9,'opacity=".65" stroke-dasharray="3 4"'));
        if(tgt<d.f.length)g.push(dot(end,y(d.f[tgt]),C.y,4.6));
      }
      if(mode.a)g.push(line(path(data.a,x,y),C.a,2.3,'stroke-dasharray="5 5"'),dot(end,y(held),C.a,5.6));
      if(mode.p&&!source.baseline)g.push(line(path(data.p,x,y),C.p,2.45),dot(end,y(estimate),C.p,4.6));
      g.push(dot(X,y(held),C.y,5.2));
    }else{
      if(difference)g.push(line('M'+pad+' '+y(0)+' H'+edge,C.a,1.6,'stroke-dasharray="4 4"'));
      for(const key of ['y','p','a'])if((difference||mode[key])&&!(source.baseline&&key==='p')&&data[key].length){
        const pts=data[key],last=pts[pts.length-1];
        g.push(line(path(pts,x,y),C[key],key==='a'?1.9:2.25,key==='a'?'stroke-dasharray="4 4"':''),
          dot(x(last[0]),y(last[1]),C[key],4));
      }
      g.push(label(pad,17,difference?'M1101 − 方法 A':'按目标时刻对齐',grey,'start',11.7));
    }
    el.setAttribute('viewBox','0 0 '+W+' '+H);
    el.innerHTML=g.join('')+'<line id="marker" x1="0" x2="0" y1="'+upper+'" y2="'+bottom+'" stroke="#436859" stroke-dasharray="2 3" visibility="hidden"/>';
    plotData={left,start,tgt,edge,pad,x,cur,W};
  }
  function hideHint(){
    $('hint').hidden=true;
    if($('marker'))$('marker').setAttribute('visibility','hidden');
  }
  function point(ev){
    if(!plotData||anim!==null)return;
    const {left,start,tgt,edge,pad,x,cur,W}=plotData,rect=$('chart').getBoundingClientRect(),px=ev.clientX-rect.left;
    if(px<pad-5||px>edge+5){hideHint();return}
    const j=Math.max(start,Math.min(tgt,Math.round((px-pad)/(edge-pad)*(tgt-left)+left)));
    const h=$('hint');
    let txt=seconds(stamp(source,cur)+(j-cur)/20);
    if(difference)txt+='\n修正量   '+signed(source.p[j-119]-source.f[j-20])+' N';
    if(!difference&&mode.y&&j<source.f.length)txt+='\n'+(source.sim?'模拟值':'实测值')+'   '+num(source.f[j])+' N';
    if(!difference&&(multi||j===tgt)){
      if(mode.a)txt+='\n方法 A   '+num(source.f[j-20])+' N';
      if(mode.p&&!source.baseline)txt+='\nM1101   '+num(source.p[j-119])+' N';
    }
    h.textContent=txt;h.hidden=false;h.style.top='4px';
    h.style.left=Math.max(0,Math.min(W-h.offsetWidth,px>W*.56?x(j)-h.offsetWidth-8:x(j)+8))+'px';
    const m=$('marker');m.setAttribute('x1',x(j));m.setAttribute('x2',x(j));m.setAttribute('visibility','visible');
  }
  function render(){
    const v=source.f[index],p=source.p[index-99],t=source.f[index+20],time=stamp(source,index);
    $('estimate').textContent=num(p);$('nowVal').textContent=num(v);$('futureVal').textContent=num(t);
    $('change').textContent=source.baseline?'沿用当前实测值':'较当前 '+signed(p-v)+' N';
    $('targetLabel').textContent='1 秒后'+(source.sim?'模拟值':'实测');
    $('legendY').textContent=source.sim?'模拟阻力':'实测阻力';
    $('clock').textContent=seconds(time);$('duration').textContent=seconds(stamp(source,measure(source)));
    const end=measure(source);
    $('seek').value=index;$('seek').style.setProperty('--pct',100*(index-99)/Math.max(1,end-99)+'%');
    $('prev').disabled=index===99;$('nextBtn').disabled=index===end;
    $('plotNote').textContent=difference?'橙色零线表示沿用当前值。蓝线在零线上方表示调高预测，在下方表示调低预测。修正量不等于误差降幅。':multi?'横轴为预测目标时刻。点击图例可隐藏重叠曲线。':'浅蓝区域为未来 1 秒。两条预测线只连接起点和终点，未预测中间过程。';
    if(source.baseline)$('plotNote').textContent='当前为基线分析。方法 A 用当前实测值预测 1 秒后的阻力。';
    if(t===undefined)$('plotNote').textContent+=' 当前预测还没有对应的后续观测。';
    hideHint();draw();
  }
  function metrics(){
    const n=Math.max(0,source.f.length-119);
    $('count').textContent=n.toLocaleString('en-US')+' 个可评分窗口';
    $('warning').textContent=source.sim?'这里只对合成序列评分，不能据此估计实际田间表现。':'评分只用目标时刻已有实测值的窗口。相邻窗口重叠。';
    if(n===0){$('metrics').textContent='已有预测值，连续满 120 个点后才能与未来实测核对。';return}
    let a=0,p=0;
    for(let i=0;i<n;i++){const y=source.f[i+119];a+=Math.abs(y-source.f[i+99]);p+=Math.abs(y-source.p[i])}
    const vals=[['方法 A · MAE',num(a/n),'N'],['M1101 · MAE',num(p/n),'N'],['平均少错',signed((a-p)/n),'N'],['相对降幅',a?signed(100*(a-p)/a):'—',a?'%':'']];
    if(source.baseline)vals.splice(1,3,['可评分点数',n.toLocaleString('en-US'),''],['预测步长','1','s'],['采样率','20','Hz']);
    $('metrics').innerHTML=vals.map(([s,v,u],i)=>'<div><span>'+s+'</span><b class="'+(i<2||source.baseline?'':(a>=p?'pos':'neg'))+'">'+v+' <small>'+u+'</small></b></div>').join('');
  }
  function pause(){if(anim!==null)cancelAnimationFrame(anim);anim=null;$('playIcon').setAttribute('d','M7 4 20 12 7 20Z');$('toggle').setAttribute('aria-label','开始回放')}
  function tick(t){
    const val=Math.min(measure(source),from+Math.floor((t-playStart)*Number($('rate').value)/50));
    if(val!==index){index=val;render()}
    if(index===measure(source)){pause();return}
    anim=requestAnimationFrame(tick);
  }
  function play(){
    if(index===measure(source)){index=99;render()}
    from=index;playStart=performance.now();$('playIcon').setAttribute('d','M5 5h5v14H5ZM14 5h5v14h-5Z');$('toggle').setAttribute('aria-label','暂停回放');anim=requestAnimationFrame(tick);
  }
  function jump(n){pause();index=Math.min(measure(source),Math.max(99,n));render()}
  function selectSource(){
    pause();const group=db[Number($('source').value)];
    displaySet=group.segs||[group];
    $('seg').replaceChildren(...displaySet.map((v,i)=>new Option('第 '+(v.id??1)+' 段',i)));
    $('segLabel').hidden=displaySet.length<2;
    selectSegment();
  }
  function selectSegment(){
    pause();source=displaySet[Number($('seg').value)];
    index=source.first??Math.min(199,measure(source));$('seek').max=measure(source);
    $('seek').disabled=$('toggle').disabled=source.f.length===100;
    $('sourceFlag').textContent=source.sim?'合成示例':source.baseline?'本地 CSV · 基线':'本地 CSV · 私有包';
    const basic=!!source.baseline;
    $('modelName').textContent=basic?'方法 A':'M1101';
    $('nowLabel').textContent=basic?'当前阻力':'当前阻力 · 方法 A';
    const pBtn=document.querySelector('[data-series=p]');
    pBtn.hidden=basic;$('diff').hidden=basic;
    for(const btn of all('[data-series]')){mode[btn.dataset.series]=true;btn.setAttribute('aria-pressed',true)}
    if(source.f.length<120||basic)setMode(false);
    $('diff').disabled=$('multi').disabled=source.f.length<120;
    metrics();render();
  }
  function setMode(val,delta=false){
    multi=val;difference=delta;
    $('multi').setAttribute('aria-pressed',val&&!delta);$('single').setAttribute('aria-pressed',!val);
    $('diff').setAttribute('aria-pressed',delta);$('legends').hidden=delta;$('deltaKey').hidden=!delta;
    $('axisTitle').textContent=delta?'修正量 (N)':'牵引阻力 (N)';
    render();
  }
  $('diff').onclick=()=>setMode(true,true);
  $('source').replaceChildren(...db.map((o,i)=>new Option(o.label,i)));
  $('source').onchange=selectSource;$('seg').onchange=selectSegment;
  $('seek').oninput=()=>jump(Number($('seek').value));
  $('toggle').onclick=()=>anim===null?play():pause();$('prev').onclick=()=>jump(index-1);$('nextBtn').onclick=()=>jump(index+1);
  $('rate').onchange=()=>{if(anim!==null){from=index;playStart=performance.now()}};
  $('single').onclick=()=>setMode(false);$('multi').onclick=()=>setMode(true);
  $('chart').onpointermove=point;$('chart').onpointerleave=hideHint;$('chart').onpointerdown=point;
  new ResizeObserver(()=>{if(source&&!$('play').hidden)draw()}).observe($('plot'));
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
  for(const el of all('[data-series]'))el.onclick=()=>{
    const k=el.dataset.series;
    if(mode[k]&&Object.keys(mode).filter(j=>mode[j]&&(!source.baseline||j!=='p')).length===1){toast('至少保留一条曲线');return}
    mode[k]=!mode[k];el.setAttribute('aria-pressed',mode[k]);hideHint();draw();
  };
  const exportRows=()=>{
    const s=source,lines=['window_start_s,current_s,target_s,A_N,M1101_N,observed_N,A_abs_error_N,M1101_abs_error_N,source'];
    for(let j=99;j<s.f.length;j++){
      const a=s.f[j],p=s.p[j-99],y=s.f[j+20],at=stamp(s,j);
      lines.push([stamp(s,j-99).toFixed(6),at.toFixed(6),(at+1).toFixed(6),a,s.baseline?'':p.toFixed(8),y??'',y==null?'':Math.abs(a-y).toFixed(8),y==null||s.baseline?'':Math.abs(p-y).toFixed(8),s.sim?'synthetic':s.baseline?'baseline':'local'].join(','));
    }
    return lines.join('\r\n');
  };
  $('export').onclick=()=>{save(exportRows(),(source.baseline?'A-':'M1101-')+(source.sim?'demo':'segment-'+(source.id??1))+'.csv');toast('已生成当前段预测表')};
  function openDialog(type){
    pause();importID++;cancelWorker();
    const help=type==='help';$('helpBox').hidden=!help;$('importBox').hidden=help;
    $('dlgTitle').textContent=help?'模型与数据说明':'导入本地文件';
    $('weightBox').hidden=!!bundle;
    $('packDetails').open=false;
    $('weightText').textContent='仅供持有私有预测包的用户使用。访客可直接使用方法 A，示例已包含 M1101 的预测。';
    $('importStatus').textContent=bundle?'已在本页载入私有包，当前可运行 M1101。刷新会清除本页数据。':'只选 CSV 可用方法 A 做基线分析。数据在浏览器内处理，无需上传。';
    $('where').textContent='示例信号由程序合成，M1101 的预测已提前计算。新 CSV 默认采用方法 A。私有预测包仅在当前页面有效。';
    $('file').value='';$('params').value='';$('error').textContent='';$('fileLabel').textContent='选择 CSV 文件';$('go').disabled=false;
    $('modal').showModal();
  }
  $('import').onclick=()=>openDialog('files');$('about').onclick=()=>openDialog('help');$('dismiss').onclick=()=>$('modal').close();
  $('modal').onclose=()=>{if(!$('modal').open){importID++;cancelWorker()}};
  $('file').onchange=()=>{$('fileLabel').textContent=$('file').files[0]?.name||'选择 CSV 文件'};
  $('params').onchange=()=>{$('weightText').textContent=$('params').files[0]?.name||'可选私有预测包'};
  $('sampleDownload').onclick=()=>save('time_s,force_N\r\n'+DEMOS[0].f.map((v,j)=>[(j/20).toFixed(2),v].join(',')).join('\r\n'),'example.csv');
  $('go').onclick=async()=>{
    const job=++importID;
    const file=$('file').files[0];let pack=bundle;
    $('go').disabled=true;
    try{
      if(!file)throw Error('请先选择一个 CSV 文件。');
      if(file.size>64*1024*1024)throw Error('浏览器单次读取上限为 64 MiB，请按连续作业段拆分后导入。');
      $('error').textContent='正在读取文件…';
      const segs=ForceCSV.parse(await file.text());
      const isExample=segs.length===1&&DEMOS.find(o=>o.f.length===segs[0].f.length&&o.f.every((v,j)=>v===segs[0].f[j]));
      const selected=$('params').files[0];
      if(!pack&&selected)pack=await loadPack(selected);
      if(job!==importID)return;
      if(isExample){
        segs[0].p=isExample.p;segs[0].sim=true;
      }else if(pack){
        $('error').textContent='正在本地预测…';
        await predictLocal(pack,segs);
      }else{
        for(const seg of segs){seg.baseline=true;seg.p=seg.f.slice(99)}
      }
      if(job!==importID)return;
      bundle=pack;
      if(db.at(-1).segs){db.pop();$('source').remove($('source').length-1)}
      db.push({label:file.name,segs});
      $('source').add(new Option(file.name,db.length-1,true,true));
      selectSource();$('modal').close();toast('已载入 '+segs.length+' 个有效连续段');
    }catch(e){if(job===importID)$('error').textContent=e.message}
    finally{if(job===importID)$('go').disabled=false}
  };
  for(const [i,d] of DEMOS.entries()){
    const n=d.f.length-119;
    let a=0,p=0;
    for(let j=0;j<n;j++){a+=Math.abs(d.f[j+99]-d.f[j+119]);p+=Math.abs(d.p[j]-d.f[j+119])}
    const el=document.createElement('article');el.className='panel exampleRow';
    el.innerHTML='<h2>'+d.label+'</h2><div><span>方法 A · MAE</span><strong>'+num(a/n)+' N</strong></div><div><span>M1101 · MAE</span><strong>'+num(p/n)+' N</strong></div><div><span>平均少错</span><strong class="'+(p<=a?'pos':'neg')+'">'+signed((a-p)/n)+' N</strong></div><button class="button">回放这段</button>';
    el.querySelector('button').onclick=()=>{$('source').value=i;selectSource();setMode(true);location.hash='play'};
    $('examples').append(el);
  }
  window.addEventListener('hashchange',route);
  selectSource();route();
})();
