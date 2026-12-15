'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {createRequire}=require('node:module'),{chromium}=require('playwright-core');
const appRequire=createRequire(path.join(process.cwd(),'package.json'));
const {PDFDocument}=appRequire('pdf-lib');
const origin='http://127.0.0.1:3098',id='c'.repeat(32),token=id+'.'+'p'.repeat(43);
const out=path.join(process.env.RUNNER_TEMP,'pre-arrival-preview');fs.mkdirSync(out,{recursive:true});
const checks=[],errors=[];
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME,headless:false});
  try {
    for(const width of [390,1440]){
      const context=await browser.newContext({viewport:{width,height:width===390?844:1000},serviceWorkers:'block'});
      await context.route('**/*',route=>{
        const req=route.request(),url=new URL(req.url());
        if(url.origin!==origin){errors.push('External browser resource');return route.abort();}
        if(req.method()==='POST'){
          assert.equal(url.pathname,'/api/pre-arrival');assert(['unlock','load','pdf','close'].includes(req.postDataJSON().action));
        }else assert(['GET','HEAD'].includes(req.method()));
        return route.continue();
      });
      const page=await context.newPage();page.setDefaultTimeout(15000);page.on('pageerror',error=>errors.push(error.message));
      const capture=async label=>{await page.evaluate(()=>document.fonts.ready);assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),'Horizontal overflow '+label);await page.screenshot({path:path.join(out,label+'-'+width+'.png'),animations:'disabled'});checks.push({width,label,path:new URL(page.url()).pathname});};
      const response=await page.goto(origin+'/pre-arrival');assert.equal(response.status(),200);assert.equal(response.headers()['x-ais-release'],process.env.RELEASE);
      assert.match(response.headers()['x-robots-tag'],/noindex/);assert.match(response.headers()['cache-control'],/no-store/);assert.equal(response.headers()['referrer-policy'],'no-referrer');
      await page.getByText(/Open the full invitation link/).waitFor();await capture('private-empty');
      await page.goto(origin+'/pre-arrival#'+id);await page.getByLabel('Access code').fill('12345678');await page.getByRole('button',{name:/Open site check/}).click();
      await page.getByRole('heading',{name:'Trailer and site',exact:true}).waitFor();await capture('unlocked-site');
      await page.getByRole('button',{name:/Continue/}).click();await page.getByRole('heading',{name:'Ground and level',exact:true}).waitFor();
      await page.getByRole('heading',{name:'All four corners recorded',exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:/Edit Point [1-4] /}).count(),8);await capture('four-corner-summary');
      await page.getByRole('button',{name:/Edit Point 1 .* Left to right/}).click();
      await page.locator('[data-corner="front-left"][data-axis="across"]').first().waitFor();assert.equal(await page.getByRole('table').count(),1);await capture('corner-reading');
      const invalid=await context.request.post(origin+'/api/pre-arrival',{headers:{'x-ais-check':'1'},data:{action:'pdf',id:'0'.repeat(32),token:'invalid'}});assert.equal(invalid.status(),404);
      const pdfResponse=await context.request.post(origin+'/api/pre-arrival',{headers:{'x-ais-check':'1'},data:{action:'pdf',id,token}});assert.equal(pdfResponse.status(),200);assert.match(pdfResponse.headers()['content-type'],/application\/pdf/);assert.match(pdfResponse.headers()['cache-control'],/no-store/);
      const bytes=await pdfResponse.body(),pdf=await PDFDocument.load(bytes);assert(pdf.getPageCount()>=6);assert.equal(pdf.getAuthor(),'Advanced Imaging Services');
      if(width===390)fs.writeFileSync(path.join(out,'synthetic-approved-report.pdf'),bytes);
      await page.goto(origin+'/pre-arrival/report#'+token);await page.getByRole('link',{name:/Open approved PDF/}).waitFor();await capture('approved-pdf');
      assert.equal(await page.locator('iframe[src*="google"],script[src*="googletagmanager"],script[src*="hubspot"]').count(),0);
      await context.close();
    }
    assert.deepEqual(errors,[]);
    const fixture=JSON.parse(fs.readFileSync(path.join(process.env.RUNNER_TEMP,'pre-arrival-fixture-report.json')));
    assert(fixture.localOnly&&fixture.externalFetchesBlocked&&fixture.persistence==='none');assert(fixture.counts.pdf>=4&&fixture.counts.unlock>=2);
    const report={release:process.env.RELEASE,localOnly:true,externalRequestsBlocked:true,syntheticAuthentication:true,syntheticBackend:true,noProductionData:true,privateHeaders:true,pdf:true,checks,errors};
    fs.writeFileSync(path.join(process.env.RUNNER_TEMP,'pre-arrival-browser-report.json'),JSON.stringify(report,null,2));
    console.log(JSON.stringify({preArrivalBrowserChecks:checks.length,pdf:true,localOnly:true,errors:0}));
  }finally{await browser.close();}
})().catch(error=>{console.error(error.stack);process.exitCode=1;});
