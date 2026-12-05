const { chromium, devices } = require('playwright');
const B='http://127.0.0.1:4321';
const pages={home:'/',city:'/northwest-houston-real-estate/cypress-tx-real-estate/',article:'/blog/how-real-estate-agents-price-homes/',contact:'/contact-us/'};
const med=a=>[...a].sort((x,y)=>x-y)[Math.floor(a.length/2)];
(async()=>{
 const b=await chromium.launch();
 const out={};
 for(const [k,u] of Object.entries(pages)){
  const runs=[];
  for(let i=0;i<3;i++){
   const ctx=await b.newContext({viewport:{width:412,height:823},deviceScaleFactor:2.625,isMobile:true,hasTouch:true,userAgent:'Mozilla/5.0 (Linux; Android 11; moto g power (2022)) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36'});
   const p=await ctx.newPage(); const c=await ctx.newCDPSession(p);
   await c.send('Network.enable'); await c.send('Network.emulateNetworkConditions',{offline:false,latency:150,downloadThroughput:1.6*1024*1024/8,uploadThroughput:750*1024/8});
   await c.send('Emulation.setCPUThrottlingRate',{rate:4});
   let bytes=0; const big=[]; c.on('Network.loadingFinished',e=>{bytes+=e.encodedDataLength; big.push(e)}); const urls={}; c.on('Network.responseReceived',e=>urls[e.requestId]=e.response.url);
   await p.addInitScript(()=>{window.__m={lcp:null,cls:0,lt:0,ltN:0};new PerformanceObserver(l=>{for(const e of l.getEntries()){window.__m.lcp={t:e.startTime,url:e.url,tag:e.element?.tagName,size:e.size,id:e.element?.id||'',cls:e.element?.className?.toString?.().slice(0,60)}}}).observe({type:'largest-contentful-paint',buffered:true});
    new PerformanceObserver(l=>{for(const e of l.getEntries()) if(!e.hadRecentInput) window.__m.cls+=e.value}).observe({type:'layout-shift',buffered:true});
    new PerformanceObserver(l=>{for(const e of l.getEntries()){window.__m.lt+=e.duration;window.__m.ltN++}}).observe({type:'longtask',buffered:true});});
   await p.goto(B+u,{waitUntil:'load'}); await p.waitForTimeout(2500);
   const m=await p.evaluate(()=>{const imgs=[...document.images];return {...window.__m,imgs:imgs.length,noDim:imgs.filter(i=>!i.getAttribute('width')||!i.getAttribute('height')).length,lazy:imgs.filter(i=>i.loading==='lazy').length,srcset:imgs.filter(i=>i.srcset).length,nav:(()=>{const n=performance.getEntriesByType('navigation')[0];return {fcp:performance.getEntriesByName('first-contentful-paint')[0]?.startTime,dcl:n.domContentLoadedEventEnd,load:n.loadEventEnd}})()}});
   const largest=Object.entries(urls).map(([id,url])=>[url,(big.find(e=>e.requestId===id)||{}).encodedDataLength||0]).sort((a,b)=>b[1]-a[1]).slice(0,3).map(([u,s])=>u.replace(B,'')+' '+Math.round(s/1024)+'KiB');
   runs.push({...m,bytesKiB:Math.round(bytes/1024),largest}); await ctx.close();
  }
  out[k]={lcpMs:runs.map(r=>Math.round(r.lcp.t)),lcpMedian:Math.round(med(runs.map(r=>r.lcp.t))),lcpEl:runs[0].lcp,cls:runs.map(r=>+r.cls.toFixed(4)),fcp:runs.map(r=>Math.round(r.nav.fcp)),load:runs.map(r=>Math.round(r.nav.load)),longTaskMs:runs.map(r=>Math.round(r.lt)),longTasks:runs.map(r=>r.ltN),bytesKiB:runs.map(r=>r.bytesKiB),imgs:runs[0].imgs,imgsNoWidthHeight:runs[0].noDim,lazy:runs[0].lazy,srcset:runs[0].srcset,largest:runs[0].largest};
 }
 console.log(JSON.stringify(out,null,1)); await b.close();
})();
