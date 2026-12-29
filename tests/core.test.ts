import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {ingest} from '../src/ingest.ts'
import {extract,passages} from '../src/extract.ts'
import {retrieve,verify} from '../src/verify.ts'
import {evaluate} from '../src/eval.ts'
export const file=(name:string,text:string)=>ingest({name,data:Buffer.from(text).toString('base64')})
for(const [report,evidence,count,verdict] of [['performance.txt','latency.csv',1,'CONTRADICTED'],['citation.txt','census.csv',1,'INSUFFICIENT EVIDENCE'],['states.md','census.csv',50,'SUPPORTED']] as const){
 test(report,async()=>{
 const load=(name:string)=>file(name,readFileSync('fixtures/'+name,'utf8'))
 const project={report:await load(report),sources:[await load(evidence)],model:false}
 const claims=extract(project.report),ps=passages(project.sources)
 assert.equal(claims.length,count)
 for(const c of claims){
 const f=evaluate(verify('1',c,retrieve(c,ps)),project)
 assert.equal(f.verdict,verdict,JSON.stringify(f).slice(0,1000))
 if(report==='performance.txt')assert.equal(f.correction,'Response latency decreased by 20%.')
 }
 })
}
test('draft and independent replay', async()=>{
 const {render}=await import('../src/export.ts')
 const {check}=await import('../scripts/check.ts')
 const report=await file('r.txt','Freight rose by 10%.')
 const sources=[await file('data.csv','metric,before,after\nFreight,80,100')]
 const claims=extract(report), finding=verify('id',claims[0],retrieve(claims[0],passages(sources)))
 const a={report,sources,claims,findings:[finding],status:'complete',total:1,done:1,model:false,trace:[],events:[],title:'Freight',stage:'Complete',attempts:1,created:'today',workflow:'w',id:'a'}
 assert.equal(await render(a,'md'),report.pages[0])
 finding.decision='approved'
 const data=JSON.parse(String(await render(a,'json')))
 assert.equal(data.draft,'Freight rose by 25%.')
 assert.equal(check(data).calculations,1)
 data.findings[0].calculation.result='10'
 assert.throws(()=>check(data))
})
test('year-like parcel counts remain claims',async()=>{
 const st=extract(await file('a.txt','Depot2 received 1929 parcels. Depot11 received 2044 parcels.'))
 assert.deepEqual(st.map(c=>c.values[0].n),['1929','2044'])
})
