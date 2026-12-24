'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..');
const html=fs.readFileSync(path.join(root,'web/control-plane.html'),'utf8');
const vercel=JSON.parse(fs.readFileSync(path.join(root,'..','vercel.json'),'utf8'));
function inlineScripts(source){
  const out=[];
  const lower=source.toLowerCase();
  let cursor=0;
  while(cursor<source.length){
    const start=lower.indexOf('<script',cursor);
    if(start===-1) break;
    let nameEnd=start+7;
    const boundary=lower[nameEnd];
    if(boundary && boundary!=='>' && boundary!=='/' && !/\s/.test(boundary)){cursor=nameEnd;continue;}
    const openEnd=source.indexOf('>',nameEnd);
    if(openEnd===-1) break;
    const attrs=source.slice(nameEnd,openEnd);
    let i=0,hasSrc=false;
    while(i<attrs.length){
      while(i<attrs.length && /\s|\//.test(attrs[i])) i++;
      const attrStart=i;
      while(i<attrs.length && !/[\s=/>]/.test(attrs[i])) i++;
      if(i===attrStart){i++;continue;}
      const attrName=attrs.slice(attrStart,i).toLowerCase();
      while(i<attrs.length && /\s/.test(attrs[i])) i++;
      if(attrs[i]==='='){
        i++;
        while(i<attrs.length && /\s/.test(attrs[i])) i++;
        const quote=attrs[i]==='"' || attrs[i]==="'" ? attrs[i++] : null;
        if(quote){while(i<attrs.length && attrs[i]!==quote)i++;if(i<attrs.length)i++;}
        else {while(i<attrs.length && !/[\s>]/.test(attrs[i]))i++;}
      }
      if(attrName==='src') hasSrc=true;
    }
    const closeStart=lower.indexOf('</script',openEnd+1);
    if(closeStart===-1) break;
    const closeNameEnd=closeStart+8;
    const closeBoundary=lower[closeNameEnd];
    if(closeBoundary && closeBoundary!=='>' && !/\s/.test(closeBoundary)){cursor=openEnd+1;continue;}
    const closeEnd=source.indexOf('>',closeNameEnd);
    if(closeEnd===-1) break;
    const body=source.slice(openEnd+1,closeStart);
    if(!hasSrc && body.trim()) out.push(body.slice(0,60));
    cursor=closeEnd+1;
  }
  return out;
}
test('control-plane.html ships no inline script body (CSP script-src self would block it)',()=>{
  assert.deepEqual(inlineScripts(html),[],'inline <script> body is blocked by CSP script-src \'self\' and silently disables the feature it implements');
});
test('email OTP login runs from a same-origin external script',()=>{
  assert.match(html,/<script\s+src="\/otp-login\.js"\s+defer><\/script>/);
  const js=fs.readFileSync(path.join(root,'web/otp-login.js'),'utf8');
  for(const needle of ['/api/v1/auth/otp/config','/api/v1/auth/otp/request','/api/v1/auth/otp/verify','otpLogin','otpRequestBtn','otpVerifyBtn']) assert.ok(js.includes(needle),needle);
});
test('CSP for the control-plane route forbids inline scripts, so the page must stay external-only',()=>{
  const flat=JSON.stringify(vercel);
  assert.match(flat,/script-src 'self'/);
  assert.doesNotMatch(flat,/script-src[^;]*'unsafe-inline'/,'script execution must remain external-only; inline allowance is not an acceptable CSP workaround');
});
