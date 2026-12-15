// Только fake WebAuthn/fetch; нет сети, ключей или живой аппаратной подписи.
const fs=require('fs'),vm=require('vm'),assert=require('assert');
const source=fs.readFileSync(process.argv[2],'utf8');
const script=[...source.matchAll(/<script(?: [^>]*)?>([\s\S]*?)<\/script>/g)].map(x=>x[1]).find(x=>x.includes('const AUTO_SEND'));
assert(script,'inline approval script');
const b64=v=>Buffer.from(v).toString('base64url');
async function run(type){
  const elements={};const element=id=>elements[id]??=( {innerHTML:'',textContent:'',onclick:null} );
  const own=Uint8Array.from([1,2,3]);
  const request={action:{type,subject:'root/imac','scope.node':'imac','scope.phase':'source-only','params.descriptor_sha256':'a'.repeat(64)},
    nonce:b64([5]),expires:Math.floor(Date.now()/1000)+120,challenge:b64(own),allow:[b64([6])]};
  const sent=[];
  const sandbox={console,TextDecoder,Uint8Array,Date,crypto:{},location:{hash:'#req='+b64(JSON.stringify(request)),hostname:'2829455-beep.github.io',origin:'https://2829455-beep.github.io'},
    document:{getElementById:element},FaceId:{b64u:b64,unb64u:x=>Uint8Array.from(Buffer.from(x,'base64url')),challenge:async()=>own},
    navigator:{credentials:{get:async()=>({rawId:Uint8Array.of(7),response:{clientDataJSON:Uint8Array.of(8),authenticatorData:Uint8Array.of(9),signature:Uint8Array.of(10)}})},
      clipboard:{writeText:()=>{throw Error('clipboard must never be used')}}},
    fetch:async(url,opts)=>{sent.push({url,opts});return {ok:true,json:async()=>({ok:true,answer:'передано'})}}};
  vm.runInNewContext(script,sandbox);
  for(let i=0;i<5;i++)await Promise.resolve();
  assert.equal(typeof element('go').onclick,'function');await element('go').onclick();
  return {sent,text:element('res').innerHTML,fields:element('view').innerHTML};
}
(async()=>{
  for(const type of ['root_actions_enroll','root_bundle_install']){
    const out=await run(type);assert.equal(out.sent.length,1,type+' must auto-POST');
    assert.equal(out.sent[0].url,'https://mcp.applen1.ru/face-id/block');
    const block=JSON.parse(out.sent[0].opts.body);assert.deepEqual(Object.keys(block).sort(),['authenticator_data','client_data_json','credential_id','signature']);
    assert(!out.text.includes('Итог придёт в Telegram'),'root page must not claim final execution/Telegram');
    assert(out.text.includes('локальном'),'root page must explain local verifier result');
    assert(out.fields.includes('Отпечаток установочного пакета'),'human root labels missing');
  }
  const unknown=await run('unknown_root_operation');assert.equal(unknown.sent.length,0,'unknown type must not auto-send');
  console.log('PASS: two exact root action types auto-send; unknown manual; no clipboard/network/hardware');
})().catch(e=>{console.error(e.message);process.exit(1)});
