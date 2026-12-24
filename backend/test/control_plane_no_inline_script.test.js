'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..');
const html=fs.readFileSync(path.join(root,'web/control-plane.html'),'utf8');
const vercel=JSON.parse(fs.readFileSync(path.join(root,'..','vercel.json'),'utf8'));
function inlineScripts(h){const out=[];for(const m of h.matchAll(/<script([^>]*)>([\\s\\S]*?)<\\/script>/gi)){if(!/\\bsrc=/i.test(m[1])&&m[2].trim())out.push(m[2].slice(0,60));}return out;}
test('control-plane.html ships no inline script body (CSP script-src self would block it)',()=>{
  assert.deepEqual(inlineScripts(html),[],'inline <script> body is blocked by CSP script-src \'self\' and silently disables the feature it implements');
});
test('email OTP login runs from a same-origin external script',()=>{
  assert.match(html,/<script\\s+src="\\/otp-login\\.js"\\s+defer><\\/script>/);
  const js=fs.readFileSync(path.join(root,'web/otp-login.js'),'utf8');
  for(const needle of ['/api/v1/auth/otp/config','/api/v1/auth/otp/request','/api/v1/auth/otp/verify','otpLogin','otpRequestBtn','otpVerifyBtn']) assert.ok(js.includes(needle),needle);
});
test('CSP for the control-plane route forbids inline scripts, so the page must stay external-only',()=>{
  const flat=JSON.stringify(vercel);
  assert.match(flat,/script-src 'self'/);
  assert.doesNotMatch(flat,/script-src[^;]*'unsafe-inline'/,'script execution must remain external-only; inline allowance is not an acceptable CSP workaround');
});
