// Run after csv.js
(() => {
  'use strict';
  const parse=globalThis.ForceCSV.parse;
  let tests=0;
  function assert(ok,label) { if (!ok) throw new Error(label); tests++; }
  function rejects(source,label) {
    let caught=false;
    try { parse(source); }
    catch (e) { caught=e instanceof Error && e.message.length>0; }
    assert(caught,label);
  }
  const rows=(build,n=100)=>Array.from({length:n},(_,i)=>build(i)).join('\r\n');
  const str=rows(i=>i);
  const plain=parse(str+'\r\n');
  assert(plain.length===1 && plain[0].t[99]===4.95 && plain[0].f[0]===0,'plain column');
  const source='\ufeff"TimeStamp","Traction Resistance (N)","Yaw Angle","Comment"\r\n'+rows(i=>'"'+(i/20)+'","'+(500+i)+'","'+(i%2?359:1)+'","x,""note""\r\ny"');
  const part=parse(source);
  assert(part.length===1 && part[0].f[99]===599 && part[0].t[99]===4.95,'BOM, CRLF, quotes, yaw wrap');
  assert(parse('牵引阻力（N）,时间（秒）,航向角（°）\n'+rows(i=>i+','+(i/20)+','+(i<50?10:55)))[0].f[99]===99,'Chinese names, 45-degree threshold');
  const yaw=parse('牵引阻力_N,时间_s,偏航角_deg\n'+rows(i=>i+','+(i/20)+','+(i<100?10:56),200));
  assert(yaw.length===2 && yaw[1].id===2 && yaw[1].t[0]===5,'yaw break');
  const gaps=parse('time_s,force_N\n'+rows(i=>(i/20+(i>=5?1:0)+(i>=105?1:0))+','+i,205));
  assert(gaps.length===2 && gaps[0].id===2 && gaps[1].id===3 && gaps[1].f[0]===105,'gap indexing');
  const sub=parse('TimeStamp,Traction Resistance (N),段号\n'+rows(i=>[i/20,i,i<100?1:2].join(','),201));
  assert(sub.length===2 && sub[1].f.length===101,'continuous timestamps, segment column');
  assert(parse('time_s,force_N,predicted_force_N\n'+rows(i=>[i/20,0,9000].join(',')))[0].f[99]===0,'only measured');
  for (const bad of ['','\ufeff',rows(i=>i,99),'1\n\n'+str,'-1\n'+str,'1.02e500\n'+str,'NaN\n'+str,'0x7\n'+str,'time_s,M1101预测_N\n'+rows(i=>[i/20,4].join(',')),'time_s,Left Traction Resistance (N)\n'+rows(i=>[i/20,4].join(',')),'time_s,force_kN\n'+rows(i=>[i/20,4].join(',')),'time_s,force_N,实测_N\n'+rows(i=>[i/20,3,4].join(',')),'time_s,force_N\n'+rows(i=>[i/10,3].join(',')),'time_s,force_N\n'+rows(i=>[i/20,i===30?'':3].join(',')),'force_N\n'+str+'\n"', 'force_N\n'+str+'\n"1"x','force_N\n'+str+'\n1,2']) rejects(bad,'bad data');
  const output='ForceCSV OK, '+tests+' checks.';
  if (typeof print==='function' && typeof window==='undefined') print(output);
  else console.log(output);
})();
