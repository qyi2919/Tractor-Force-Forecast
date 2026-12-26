// Run after csv.js
(() => {
  'use strict';
  const parse=globalThis.ForceCSV.parse;
  let tests=0;
  function assert(ok,label) { if (!ok) throw new Error(label); tests++; }
  function rejects(source,label) {
    let caught=false;
    try { parse(source); }
    catch (e) { caught=e instanceof Error && e.message.length>0 && /^[\x20-\x7E]+$/.test(e.message); }
    assert(caught,label);
  }
  const rows=(build,n=100)=>Array.from({length:n},(_,i)=>build(i)).join('\r\n');
  const str=rows(i=>i);
  const plain=parse(str+'\r\n');
  assert(plain.length===1 && plain[0].t[99]===4.95 && plain[0].f[0]===0,'plain column');
  const source='\ufeff"TimeStamp","Traction Resistance (N)","Yaw Angle","Comment"\r\n'+rows(i=>'"'+(i/20)+'","'+(500+i)+'","'+(i%2?359:1)+'","x,""note""\r\ny"');
  const part=parse(source);
  assert(part.length===1 && part[0].f[99]===599 && part[0].t[99]===4.95,'BOM, CRLF, quotes, yaw wrap');
  assert(parse('\u7275\u5f15\u963b\u529b\uff08N\uff09,\u65f6\u95f4\uff08\u79d2\uff09,\u822a\u5411\u89d2\uff08\xb0\uff09\n'+rows(i=>i+','+(i/20)+','+(i<50?10:55)))[0].f[99]===99,'Chinese names, 45-degree threshold');
  const yaw=parse('\u7275\u5f15\u963b\u529b_N,\u65f6\u95f4_s,\u504f\u822a\u89d2_deg\n'+rows(i=>i+','+(i/20)+','+(i<100?10:56),200));
  assert(yaw.length===2 && yaw[1].id===2 && yaw[1].t[0]===5,'yaw break');
  const gaps=parse('time_s,force_N\n'+rows(i=>(i/20+(i>=5?1:0)+(i>=105?1:0))+','+i,205));
  assert(gaps.length===2 && gaps[0].id===2 && gaps[1].id===3 && gaps[1].f[0]===105,'gap indexing');
  const sub=parse('TimeStamp,Traction Resistance (N),\u6bb5\u53f7\n'+rows(i=>[i/20,i,i<100?1:2].join(','),201));
  assert(sub.length===2 && sub[1].f.length===101,'continuous timestamps, segment column');
  assert(parse('time_s,force_N,predicted_force_N\n'+rows(i=>[i/20,0,9000].join(',')))[0].f[99]===0,'only measured');
  for (const name of ['Draft Force (N)', 'draft_force_N', 'Measured Draft Force (N)', 'actual_draft_force_N']) {
    const data=parse('time_s,'+name+'\n'+rows(i=>[i/20,50+i].join(',')));
    assert(data.length===1 && data[0].f[99]===149,'measured draft force header '+name);
  }
  rejects('time_s,Predicted Draft Force (N)\n'+rows(i=>[i/20,5].join(',')), 'predicted draft force');
  rejects('time_s,Draft Force (kN)\n'+rows(i=>[i/20,5].join(',')), 'wrong draft force units');
  rejects('time_s,draft_force_N,force_N\n'+rows(i=>[i/20,3,4].join(',')), 'duplicate force headers');
  for (const bad of ['','\ufeff',rows(i=>i,99),'1\n\n'+str,'-1\n'+str,'1.02e500\n'+str,'NaN\n'+str,'0x7\n'+str,'time_s,M1101\u9884\u6d4b_N\n'+rows(i=>[i/20,4].join(',')),'time_s,Left Traction Resistance (N)\n'+rows(i=>[i/20,4].join(',')),'time_s,force_kN\n'+rows(i=>[i/20,4].join(',')),'time_s,force_N,\u5b9e\u6d4b_N\n'+rows(i=>[i/20,3,4].join(',')),'time_s,force_N\n'+rows(i=>[i/10,3].join(',')),'time_s,force_N\n'+rows(i=>[i/20,i===30?'':3].join(',')),'force_N\n'+str+'\n"', 'force_N\n'+str+'\n"1"x','force_N\n'+str+'\n1,2']) rejects(bad,'bad data');
  const output='ForceCSV OK, '+tests+' checks.';
  if (typeof print==='function' && typeof window==='undefined') print(output);
  else console.log(output);
})();
