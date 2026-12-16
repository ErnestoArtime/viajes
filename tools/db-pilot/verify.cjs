'use strict';
// Runs only inside a previously provisioned, explicitly named LOCAL scratch database.
// All names, accounts, dates, requests and quote values here are synthetic.
const {Client} = require('pg');
const assert = require('node:assert/strict');
const {randomUUID} = require('node:crypto');
const db = 'viajes_pilot_synthetic';
const port = Number(process.env.VIAJES_TEST_PGPORT || 55473);
const make = () => new Client({host:'127.0.0.1',port,user:'postgres',database:db,
  application_name:'viajes-synthetic-pilot',statement_timeout:10000,connectionTimeoutMillis:3000});
async function actor(id, fn, role='authenticated') {
  const c=make(); await c.connect();
  try {
    await c.query('begin');
    await c.query(role==='anon'?'set local role anon':'set local role authenticated');
    await c.query("select set_config('request.jwt.claim.sub',$1,true), set_config('request.jwt.claims',$2,true)",[id || '',JSON.stringify({sub:id,role})]);
    const result=await fn(c); await c.query('commit'); return result;
  } catch(error) { await c.query('rollback'); throw error; }
  finally { await c.end(); }
}
async function main() {
  const admin=make(); await admin.connect();
  try {
    assert.equal((await admin.query("select obj_description('public'::regnamespace,'pg_namespace') as marker")).rows[0].marker,'VIAJES_DISPOSABLE_TEST_ONLY');
    const [a,b,op,op2,t1,t2,x,l]=Array.from({length:8},randomUUID);
    await admin.query("insert into public.tenants(id,name,slug,contact_email) values($1,'Agencia A',$2,'a@example.invalid'),($3,'Agencia B',$4,'b@example.invalid')",[a,'qa-a-'+a,b,'qa-b-'+b]);
    for(const id of [op,op2,t1,t2,x])
      await admin.query("insert into auth.users(id,email,raw_user_meta_data) values($1,$2,'{}')",[id,id+'@example.invalid']);
    assert.equal((await admin.query('select count(*)::int as n from public.profiles where id=any($1::uuid[])',[[op,op2,t1,t2,x]])).rows[0].n,5);
    await admin.query("update public.profiles set tenant_id=case when id=$1 then $3::uuid else $4::uuid end, role='operator' where id in($1,$2)",[op,op2,a,b]);
    await admin.query("insert into public.listings(id,tenant_id,slug,name,category,published,max_guests,stock) values($1,$2,$3,'Estancia sintética','hotel',true,2,1)",[l,a,'test-'+l]);
    const rpc = (id,q,args) => actor(id,c=>c.query(q,args).then(r=>r.rows));
    const avail=() => actor(null,c=>c.query('select * from public.search_availability($1,current_date+30,current_date+32,1,1)',[a]).then(r=>r.rows.map(x=>x.search_availability)),'anon');
    assert.ok((await avail()).includes(l));

    // Real inventory RPC, the same one used by Gestionar disponibilidad in the portal.
    const [{start_on, end_on}] = (await admin.query(
      'select (current_date+30)::text as start_on, (current_date+32)::text as end_on')).rows;
    const blockArgs = [l, start_on, end_on, 'Cierre sintético ' + l];
    const setBlock = (id, p, blockId = null, remove = false) => rpc(id,
      'select public.set_availability_block($1,$2,$3,$4,$5,$6)', [...p, blockId, remove]);
    const blocks = (id) => rpc(id,
      'select id from public.availability_blocks where listing_id=$1 and reason=$2',
      [l, blockArgs[3]]);
    await assert.rejects(setBlock(op2, blockArgs), (error) => !['42883','42P01','42703'].includes(error.code));
    assert.ok((await avail()).includes(l), 'A rejected foreign block must not affect inventory');
    await setBlock(op, blockArgs);
    const [{id: blockId}] = await blocks(op);
    assert.ok(blockId, 'The operator must be able to recover the saved block');
    assert.deepEqual(await blocks(op2), [], 'Another agency must not see the block');
    assert.ok(!(await avail()).includes(l), 'A blocked stay must disappear from public availability');
    await assert.rejects(setBlock(op2, blockArgs, blockId, true),
      (error) => !['42883','42P01','42703'].includes(error.code));
    assert.ok(!(await avail()).includes(l), 'Another agency must not be able to reopen blocked dates');
    await setBlock(op, blockArgs, blockId, true);
    assert.deepEqual(await blocks(op), [], 'The operator must be able to remove the block');
    assert.ok((await avail()).includes(l), 'Removing the block must reopen dates');
    const key=randomUUID();
    const req = async (user,k) => (await rpc(user,"select * from public.create_quote_request(current_date+30,current_date+32,1,0,1,'Persona Prueba','test@example.invalid',null,null,$1,$2::jsonb)",[k,JSON.stringify([{listing_id:l,quantity:1}])]))[0];
    const [r1,retry] = await Promise.all([req(t1,key),req(t1,key)]);
    assert.equal(r1.id,retry.id); assert.equal(r1.reference,retry.reference);
    const r2=await req(t2,randomUUID()), overdue=await req(x,randomUUID());
    const transition=(id,r,s)=>rpc(id,"select public.transition_quote_request($1,$2,null)",[r.id,s]);
    for(const r of [r1,r2,overdue]){
      await transition(op,r,'reviewing');
      await rpc(op,"select public.create_priced_quote($1,120,'USD',now()+interval '1 day','Condiciones de prueba',0,0)",[r.id]);
    }
    await admin.query("update public.quotes set expires_at=now()-interval '1 minute' where quote_request_id=$1",[overdue.id]);
    await assert.rejects(transition(x,overdue,'accepted'),/quote_expired_or_missing/);
    for(const [u,r] of [[t1,r1],[t2,r2]]) await transition(u,r,'accepted');
    const outcomes=await Promise.allSettled([transition(op,r1,'confirmed'),transition(op,r2,'confirmed')]);
    assert.equal(outcomes.filter(x=>x.status==='fulfilled').length,1);
    assert.match(outcomes.find(x=>x.status==='rejected').reason.message,/insufficient_availability/);
    const won=outcomes[0].status==='fulfilled'?r1:r2, traveler=won===r1?t1:t2;
    const lookup=(id)=>rpc(id,'select reference,status,agency_name from public.quote_requests where id=$1',[won.id]);
    assert.equal((await lookup(op2)).length,0);
    assert.equal((await lookup(traveler))[0].status,'confirmed');
    assert.equal((await lookup(traveler))[0].agency_name,'Agencia A');
    const voucher=await rpc(traveler,"select q.amount,q.currency,i.listing_name,s.status from public.reservations s join public.quotes q using(quote_request_id) join public.quote_request_items i using(quote_request_id) where s.quote_request_id=$1",[won.id]);
    assert.deepEqual(voucher,[{amount:'120.00',currency:'USD',listing_name:'Estancia sintética',status:'confirmed'}]);
    await assert.rejects(transition(op,won,'completed'),/stay_not_finished/);
    assert.ok(!(await avail()).includes(l));
    // Move the fictional stay into the past to test the allowed checkout transition.
    await admin.query("update public.quote_requests set check_in=current_date-4,check_out=current_date-2 where id=$1",[won.id]);
    await transition(op,won,'completed');
    assert.equal((await lookup(traveler))[0].status,'completed');
    console.log('PASS: signup profile, available inventory, block/reopen, duplicate submit, quote, expiration, accept, parallel last-room confirmation, agency isolation, voucher data, completion date and final status.');
  } finally {await admin.end();}
}
main().catch(e=>{ console.error(e.message); process.exitCode=1; });
