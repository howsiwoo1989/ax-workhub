import { chromium, expect } from '@playwright/test'
import { performance } from 'node:perf_hooks'
import { writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

const baseURL = 'http://127.0.0.1:3010'
const output = { date: new Date().toISOString(), node: process.version, baseURL, environment: 'Windows / local production / fixed Mock / no CPU or network throttling', api: {}, pages: {}, failures: [], snapshot: {} }
const percentile = (values, p) => [...values].sort((a,b) => a-b)[Math.ceil(values.length*p)-1]
function summarize(values) { return { samples: values.map(v=>Number(v.toFixed(2))), min: Math.min(...values), median: percentile(values,.5), p95: percentile(values,.95), max: Math.max(...values) } }
const browser = await chromium.launch()
try {
  output.browser = browser.version()
  // 연결을 한 번 준비한 뒤 서버가 실행 중인 상태의 API 응답을 측정합니다.
  for (const path of ['/api/projects','/api/issues','/api/dashboard']) {
    assert.equal((await fetch(baseURL+path)).status,200)
    const samples=[]
    for(let i=0;i<20;i++) {
      const start=performance.now()
      const response=await fetch(baseURL+path)
      await response.json()
      assert.equal(response.status,200)
      samples.push(performance.now()-start)
    }
    output.api[path]=summarize(samples)
  }
  const waitForReady=async page=>{
    await expect(page.getByTestId('total-count')).toHaveText('6')
    await expect(page.getByTestId('issue-row')).toHaveCount(6)
    if(page.url().endsWith('/dashboard')) await page.waitForFunction(()=>{
      const c=document.querySelector('canvas');if(!c)return false
      const pixels=c.getContext('2d').getImageData(0,0,c.width,c.height).data
      return pixels.some((v,i)=>i%4===3&&v>0)
    })
  }
  for(const path of ['/dashboard','/projects']) {
    const samples=[], requests=[]
    for(let i=0;i<10;i++) {
      const page=await browser.newPage({viewport:{width:1440,height:1000}})
      const start=performance.now()
      await page.goto(baseURL+path)
      await waitForReady(page)
      samples.push(performance.now()-start)
      const entries=await page.evaluate(()=>performance.getEntriesByType('resource').filter(r=>r.name.includes('/api/')).map(r=>({name:new URL(r.name).pathname,startTime:r.startTime,duration:r.duration})))
      requests.push(entries)
      await page.close()
    }
    output.pages[path]={...summarize(samples), clientApiRequests:requests, note:'Fresh browser context for each run; server remains warm. API calls during SSR are not browser resource entries.'}
  }
  for(const api of ['/api/projects','/api/issues','/api/dashboard']) {
    for(const mode of ['delayed','http500']) {
      const page=await browser.newPage({viewport:{width:1440,height:1000}})
      await page.goto(baseURL+'/projects')
      await waitForReady(page)
      const observed=[]
      page.on('response', r=>{if(r.url().includes('/api/'))observed.push({path:new URL(r.url()).pathname,status:r.status()})})
      await page.route(`**${api}*`,async route=>{
        if(mode==='delayed'){await new Promise(resolve=>setTimeout(resolve,800));await route.continue()}
        else await route.fulfill({status:500,contentType:'application/json',body:JSON.stringify({message:'UAT injected failure'})})
      })
      const start=performance.now()
      await page.getByRole('button',{name:'새로고침',exact:true}).click()
      await expect(page.getByRole('status')).toContainText('불러오는 중')
      await expect(page.getByTestId('issue-row')).toHaveCount(0)
      if(mode==='delayed') await expect(page.getByRole('button',{name:'새로고침 중',exact:true})).toBeDisabled()
      let result
      if(mode==='http500'){
        await expect(page.getByRole('alert')).toBeVisible()
        result={alert:await page.getByRole('alert').innerText(),rows:await page.getByTestId('issue-row').count()}
      }else{await waitForReady(page);result={rows:await page.getByTestId('issue-row').count()}}
      const elapsed=performance.now()-start
      await page.unroute(`**${api}*`)
      if(mode==='http500'){
        await page.getByRole('button',{name:'다시 시도',exact:true}).click()
        await waitForReady(page)
        result.recovered=true
      }
      output.failures.push({page:'/projects',api,mode,injectedDelayMs:mode==='delayed'?800:0,observedMs:elapsed,result,responses:observed})
      await page.close()
    }
  }
  for(const key of ['', 'HUB', 'WEB', 'LAB']) {
    const suffix=key?`?projectKey=${key}`:''
    const issues=await(await fetch(baseURL+'/api/issues'+suffix)).json()
    const dashboard=await(await fetch(baseURL+'/api/dashboard'+suffix)).json()
    assert.equal(issues.issues.length,dashboard.counts.total)
    for(const status of ['todo','in_progress','done','unknown'])assert.equal(issues.issues.filter(i=>i.status===status).length,dashboard.counts[status])
    output.snapshot[key||'ALL']={counts:dashboard.counts,issueKeys:issues.issues.map(i=>i.key),dataAsOf:issues.dataAsOf}
  }
  output.result='PASS'
} catch(error) { output.result='FAIL';output.error=String(error);throw error }
finally {
  await browser.close()
  await writeFile('docs/evidence/uat-results.json',JSON.stringify(output,null,2)+'\n')
  console.log(JSON.stringify({result:output.result,api:Object.fromEntries(Object.entries(output.api).map(([k,v])=>[k,{median:v.median,p95:v.p95}])),pages:Object.fromEntries(Object.entries(output.pages).map(([k,v])=>[k,{median:v.median,p95:v.p95}])),failures:output.failures.map(v=>({api:v.api,mode:v.mode,elapsed:v.observedMs,result:v.result}))},null,2))
}
