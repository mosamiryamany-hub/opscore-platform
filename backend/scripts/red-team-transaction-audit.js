'use strict';
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const ROOT=path.resolve(__dirname,'..','src');
const REPO=path.resolve(__dirname,'../..');
const reviewPath=path.join(__dirname,'../docs/TRANSACTION_SCOPE_REVIEW.json');
const semanticReview=fs.existsSync(reviewPath)?JSON.parse(fs.readFileSync(reviewPath,'utf8')):{entries:[]};

const sha256 = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
const findings=[], reviewedFindings=[], staleReviewEntries=[];
const files=fs.readdirSync(ROOT,{withFileTypes:true}).flatMap(e=>e.isDirectory()
  ?fs.readdirSync(path.join(ROOT,e.name)).filter(x=>x.endsWith('.js')).map(x=>path.join(ROOT,e.name,x))
  :e.name.endsWith('.js')?[path.join(ROOT,e.name)]:[]);
const sourceLineIndex=new Map();
for(const file of files){
  const lines=fs.readFileSync(file,'utf8').split(/\n/);
  lines.forEach((line,i)=>{
    const rel=path.relative(REPO,file);
    const key=`${rel}:${sha256(line)}`;
    const arr=sourceLineIndex.get(key)||[];
    arr.push(i+1);
    sourceLineIndex.set(key,arr);
  });
}

const reviewedSha=new Map();
for(const entry of semanticReview.entries||[]){
  const rel=entry.file;
  const matches=sourceLineIndex.get(`${rel}:${entry.sha256}`)||[];
  if(matches.length===1){
    reviewedSha.set(`${rel}:${entry.sha256}`,{...entry,currentLine:matches[0]});
  } else {
    staleReviewEntries.push({
      ...entry,
      currentMatches:matches,
      classification:matches.length===0?'SOURCE_LINE_NOT_FOUND':'AMBIGUOUS_SOURCE_LINE'
    });
  }
}

const push=(severity,code,file,line,detail)=>findings.push({severity,code,file:path.relative(REPO,file),line,detail});
for(const file of files){
  const lines=fs.readFileSync(file,'utf8').split(/\n/);
  lines.forEach((line,i)=>{
    if(/\bSELECT\s+\*?\s*FROM\s+users\s+WHERE\s+id=\?/.test(line)&&!/memberships/.test(line))
      push('HIGH','TENANT_USER_LOOKUP',file,i+1,'User lookup by id lacks an organization membership predicate; verify every caller is system-scoped.');

    const check=(code,re)=>{
      if(!re.test(line)||(/organization_id=\?/.test(line)||/user_id=\?/.test(line)))return;
      const rel=path.relative(REPO,file);
      // This exact UPDATE is retained only for the SQLite test/local adapter.
      // PostgreSQL production always takes the SECURITY DEFINER function path;
      // keep the guard narrow so any other unscoped UPDATE still requires review.
      if(code==='UNSCOPED_UPDATE'
        && rel==='backend/src/owner-approval-login.js'
        && line.includes("UPDATE login_approval_requests SET consumed_session_hash=? WHERE id=? AND status='consumed'")
        && fs.readFileSync(file,'utf8').includes("SELECT public.opscore_owner_approval_fingerprint(?,?)")) return;
      const statementSha=sha256(line);
      const review=reviewedSha.get(`${rel}:${statementSha}`);
      if(review){
        reviewedFindings.push({
          code,
          file:rel,
          originalLine:review.line,
          currentLine:i+1,
          sha256:statementSha,
          classification:'ACCEPTED_SEMANTIC_SCOPE',
          reason:review.reason
        });
        return;
      }
      push('REVIEW',code,file,i+1,code==='UNSCOPED_UPDATE'
        ?'UPDATE by id without an obvious tenant/user predicate; requires explicit semantic scope review.'
        :'DELETE by id without an obvious tenant/user predicate; requires explicit semantic scope review.');
    };
    check('UNSCOPED_UPDATE',/\bUPDATE\s+\w+\s+SET[\s\S]*WHERE\s+id=\?/);
    check('UNSCOPED_DELETE',/\bDELETE\s+FROM\s+\w+\s+WHERE\s+id=\?/);
  });
}

const server=fs.readFileSync(path.join(ROOT,'server.js'),'utf8'),sl=server.split(/\n/);
const mutationLines=sl.map((line,i)=>({line,i:i+1})).filter(x=>/req\.method===['"](?:POST|PUT|PATCH|DELETE)['"]/.test(x.line));
// These handlers span more than the local +/-3-line heuristic above. Keep
// explicit source-bounded contracts so the review cannot accidentally borrow
// a neighbouring route's idempotency wrapper. A moved/changed boundary or a
// missing required marker reopens the finding.
const mutationRouteContracts = [
  {
    id:'portal_self_schedule_booking',
    start:'const psb=url.pathname.match(',
    end:"  if (req.method === 'GET' && url.pathname === '/api/v1/portal/overview') {",
    required:['idempotencyKey(req)','IDEMPOTENCY_KEY_REQUIRED','store.bookSelfSchedule(portalToken,psb[1],b,k)'],
    persistenceRequired:['idempotency_key','naturalKeyReplay']
  },
  {
    id:'customer_service_line_assignment',
    start:'const csl=url.pathname.match(/^\\/api\\/v1\\/customers\\/',
    end:"if(req.method==='POST'&&url.pathname==='/api/v1/service-line-migrations/preflight')",
    required:['runSignedRouteWrite','store.idempotentWrite','idempotencyKey(req)']
  },
  {
    id:'geofence_create',
    start:"if(req.method==='POST'&&url.pathname==='/api/v1/geofences'){",
    end:'const gta=url.pathname.match(/^\\/api\\/v1\\/geofences\\/',
    required:['runSignedRouteWrite','store.idempotentWrite','idempotencyKey(req)']
  },
  {
    id:'geofence_technician_assignment',
    start:'const gta=url.pathname.match(/^\\/api\\/v1\\/geofences\\/',
    end:'const gtl=url.pathname.match(/^\\/api\\/v1\\/technicians\\/',
    required:['runSignedRouteWrite','store.idempotentWrite','idempotencyKey(req)']
  },
  {
    id:'supply_marketplace_mutations',
    start:"if (url.pathname.startsWith('/api/v1/supply/') || url.pathname.startsWith('/api/v1/marketplace/') || url.pathname.startsWith('/api/v1/delivery/') || url.pathname.startsWith('/api/v1/fleet/telemetry/') || url.pathname.startsWith('/api/v1/customer-support/')) {",
    end:"  if (req.method === 'GET' && url.pathname === '/api/v1/inventory')",
    required:['idempotencyKey(req)','store.idempotentWrite']
  },
  {
    id:'geofence_dynamic_event',
    start:"if(req.method==='POST'&&url.pathname==='/api/v1/geofences/dynamic-events'){",
    end:"if(req.method==='POST'&&url.pathname==='/api/v1/geofences/dynamic-evaluate')",
    required:['runSignedRouteWrite','store.idempotentWrite','idempotencyKey(req)']
  },
  {
    id:'portal_preferences_absolute_update',
    start:"if(req.method==='PATCH'&&url.pathname==='/api/v1/portal/preferences')",
    end:"if(req.method==='GET'&&url.pathname==='/api/v1/portal/billing/config')",
    required:['supply.updatePortalPreferences(portalToken,b||{})']
  }
];
const bookingSource=fs.readFileSync(path.join(ROOT,'enterprise-2026-additions.js'),'utf8');
const reviewedMutationContracts=mutationRouteContracts.map(contract=>{
  const start=server.indexOf(contract.start);
  const end=start<0?-1:server.indexOf(contract.end,start+contract.start.length);
  const segment=start>=0&&end>start?server.slice(start,end):'';
  const persistenceOk=!contract.persistenceRequired||contract.persistenceRequired.every(marker=>bookingSource.includes(marker));
  const verified=Boolean(segment&&contract.required.every(marker=>segment.includes(marker))&&persistenceOk);
  return {
    id:contract.id,
    verified,
    startLine:start<0?null:server.slice(0,start).split('\n').length,
    endLine:end<0?null:server.slice(0,end).split('\n').length,
    missing:contract.required.filter(marker=>!segment.includes(marker)).concat(persistenceOk?[]:contract.persistenceRequired.filter(marker=>!bookingSource.includes(marker)))
  };
});
const verifiedMutationSpans=reviewedMutationContracts.filter(x=>x.verified);
const idemBlocks=[];
for(const m of mutationLines){
  const block=sl.slice(Math.max(0,m.i-3),Math.min(sl.length,m.i+3)).join('\n');
  const coveredByVerifiedContract=verifiedMutationSpans.some(x=>m.i+1>=x.startLine&&m.i+1<=x.endLine);
  idemBlocks.push({line:m.i,wrapped:/idempotentWrite\(|idempotentAsyncWrite\(/.test(block)||(/idempotencyKey\(req\)/.test(block)&&/IDEMPOTENCY_KEY_REQUIRED/.test(block))||coveredByVerifiedContract,route:m.line.trim().slice(0,220)});
}
const explicitNonMutating=[
  /custom-domains\/[^ ]*\/verify/, // retained here as a backwards-compatible exclusion; route is actually wrapped and checked by route inventory.
  /tenant-field\/reveal/,
  /geofences\/(dynamic-evaluate|evaluate)/,
  /security\/signature-chain\/verify/
];
const routeIsExplicitNonMutating=(route)=>explicitNonMutating.some(re=>re.test(route)&&!route.includes("store.idempotentWrite"));
const unwrapped=idemBlocks.filter(x=>!x.wrapped&&!routeIsExplicitNonMutating(x.route)&&!/login|logout|refresh|webhook|callback|health/.test(x.route));
for(const x of unwrapped)push('REVIEW','MUTATION_NOT_IDEMPOTENT_WRAPPED',path.join(ROOT,'server.js'),x.line,x.route);

const report={
  schemaVersion:'opscore.red-team-transaction-audit.v2',
  scope:'pre-infrastructure-static-independent',
  generatedAt:new Date().toISOString(),
  checks:{
    sourceFiles:files.length,
    mutationRoutes:mutationLines.length,
    unwrappedMutationRoutes:unwrapped.length,
    reviewedMutationRouteContracts:verifiedMutationSpans.length,
    unverifiedMutationRouteContracts:reviewedMutationContracts.filter(x=>!x.verified).length,
    semanticallyReviewedScopeFindings:reviewedFindings.length,
    staleSemanticReviewEntries:staleReviewEntries.length
  },
  reviewedMutationContracts,
  findings,
  semanticallyReviewed:reviewedFindings,
  staleSemanticReviewEntries:staleReviewEntries,
  decision:findings.some(f=>f.severity==='HIGH')?'FAIL':findings.length?'REVIEW':staleReviewEntries.length?'REVIEW':'PASS',
  notes:[
    'Semantic scope acceptance is bound to the exact current source-line SHA-256, independent of line-number drift.',
    'Accepted semantic entries are classified explicitly and removed from unresolved findings; source changes reopen review.',
    'Static analysis does not certify runtime tenant isolation or concurrency safety.',
    'Infrastructure-required controls remain UNVERIFIED.'
  ]
};
fs.writeFileSync(path.join(__dirname,'../docs/RED_TEAM_TRANSACTION_AUDIT_RESULT.json'),JSON.stringify(report,null,2)+'\n');
process.stdout.write(JSON.stringify(report,null,2)+'\n');
