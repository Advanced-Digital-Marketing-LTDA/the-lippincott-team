const { chromium } = require('playwright');
const B='http://127.0.0.1:4321';
const R={home:'/',about:'/about/',blog:'/blog/how-real-estate-agents-price-homes/',city:'/northwest-houston-real-estate/cypress-tx-real-estate/',reviews:'/reviews/',contact:'/contact-us/'};
(async()=>{
 const b=await chromium.launch(); const ctx=await b.newContext({viewport:{width:1280,height:900}});
 const errs=[]; const p=await ctx.newPage();
 p.on('pageerror',e=>errs.push('pageerror '+e.message));
 p.on('console',m=>{if(m.type()==='error'&&!/jscloud|ERR_|Failed to load resource/.test(m.text()))errs.push('console '+m.text())});
 const snap=async()=>p.evaluate(()=>({path:location.pathname,title:document.title,canon:document.querySelector('link[rel=canonical]')?.href.replace(location.origin,''),h1:[...document.querySelectorAll('h1')].map(h=>h.textContent.trim()).join('|').slice(0,60),h1n:document.querySelectorAll('h1').length,ld:document.querySelectorAll('script[type="application/ld+json"]').length,ldTypes:[...document.querySelectorAll('script[type="application/ld+json"]')].map(s=>{try{const j=JSON.parse(s.textContent);return j['@type']}catch(e){return 'PARSE-ERR'}}).join(','),inlinks:document.querySelectorAll('script[src*="inlinks"]').length,dupSrc:(()=>{const s=[...document.querySelectorAll('script[src]')].map(x=>x.src);return s.length-new Set(s).size})(),imgs:document.images.length}));
 const out=[];
 // direct loads
 for(const [k,u] of Object.entries(R)){await p.goto(B+u,{waitUntil:'load'});out.push(['direct '+k,await snap()]);}
 // client nav: click internal links
 const go=async(from,toPath)=>{await p.goto(B+from,{waitUntil:'load'}); await p.evaluate(()=>{window.__marker=Math.random()}); const m0=await p.evaluate(()=>window.__marker);
   const ok=await p.evaluate(async(t)=>{const a=[...document.querySelectorAll('a[href]')].find(a=>new URL(a.href).pathname===t); if(!a) return false; a.click(); return true;},toPath);
   if(!ok) return {missingLink:toPath}; await p.waitForFunction(t=>location.pathname===t,toPath,{timeout:8000}).catch(()=>{}); await p.waitForTimeout(400);
   const m1=await p.evaluate(()=>window.__marker); return {fullReload:m0!==m1,...(await snap())}};
 const seq=[['/','/about/'],['/about/','/'],['/','/reviews/'],['/','/contact-us/'],['/','/northwest-houston-real-estate/'],['/blog/','/blog/how-real-estate-agents-price-homes/']];
 for(const [f,t] of seq) out.push([`nav ${f} -> ${t}`,await go(f,t)]);
 // city page reachable from region page
 out.push(['nav /northwest-houston-real-estate/ -> city',await go('/northwest-houston-real-estate/',R.city)]);
 // repeated swap + history
 await p.goto(B+'/',{waitUntil:'load'}); const trail=[];
 const clickTo=async(t)=>{await p.evaluate(t=>{const a=[...document.querySelectorAll('a[href]')].find(a=>new URL(a.href).pathname===t); a&&a.click()},t); await p.waitForFunction(t=>location.pathname===t,t,{timeout:8000}).catch(()=>{}); await p.waitForTimeout(300); trail.push(['swap '+t,await snap()])};
 for(let i=0;i<3;i++){await clickTo('/about/'); await clickTo('/'); }
 await clickTo('/reviews/'); await clickTo('/'); await clickTo('/contact-us/');
 for(let i=0;i<3;i++){await p.goBack(); await p.waitForTimeout(400); trail.push(['back',await snap()]);}
 for(let i=0;i<2;i++){await p.goForward(); await p.waitForTimeout(400); trail.push(['forward',await snap()]);}
 out.push(...trail);
 console.log(JSON.stringify({results:out,errs},null,0).replace(/\],\["/g,'],\n["'));
 await b.close();
})();
