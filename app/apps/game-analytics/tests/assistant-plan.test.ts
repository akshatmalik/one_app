import assert from 'node:assert/strict';
import test from 'node:test';
import { reviewPlan } from '../lib/assistant-plan';
import { getWeekRecapData, parseLocalDate } from '../lib/calculations';
import type { Game, PurchaseQueueEntry } from '../lib/types';
const today = '2026-12-22';
const base = {createdAt:today,updatedAt:today,userId:'test'};
const a: Game = {...base,id:'a',name:'First',price:10,hours:1,rating:0,status:'In Progress',queuePosition:1};
const b: Game = {...a,id:'b',name:'Second',queuePosition:2};
const p: PurchaseQueueEntry = {...base,id:'x',gameName:'Night',isDayOneBuy:true,msrpEstimate:60,addedAt:today,priority:1,purchased:false};
const parse = (actions: unknown[], games=[a,b])=>reviewPlan(JSON.stringify({actions}),games,[p],today);

test('chat previews reorder, wait for discount, monthly budget and a saved sale without changing inputs',()=>{
  const result = parse([
    {kind:'queue',names:['Second']},
    {kind:'purchase',name:'Night',decision:'discount',discount:40,gameId:'bad'},
    {kind:'budget',period:'2027-02',amount:100},
    {kind:'sale',name:'Spring',start:'2027-03-02',end:'2027-03-20'},
  ]);
  assert.equal(result.questions.length,0);
  assert.deepEqual(result.proposals[0].change,{kind:'queue',ids:['b','a']});
  const item = result.proposals[1].change;
  assert.ok(item.kind==='purchase');
  assert.equal(item.fields.targetPrice,36);
  assert.equal(item.entryId,p.id);
  assert.equal(item.gameId,undefined);
  assert.equal(item.fields.isDayOneBuy,false);
  assert.equal(result.proposals.length,4);
  assert.equal(p.targetPrice,undefined);
  assert.equal(a.queuePosition,1);
});

test('ambiguous titles, unsupported tools and invalid fields cannot be applied',()=>{
  const result = parse([{kind:'game',name:'First',rating:8},{kind:'deleteGame',name:'Second'},
    {kind:'queue',names:['missing']},{kind:'sale',name:'Bad',start:'2027-02-30',end:'2027-03-10'},
    {kind:'purchase',name:'Night',decision:'discount',discount:200},{kind:'budget',period:'2027-13',amount:20},
    {kind:'pace',hours:0},{kind:'purchase',name:'Second',decision:'now'}],[a,b,{...a,id:'copy'}]);
  assert.equal(result.proposals.length,0);
  assert.equal(result.questions.length,8);
  assert.throws(()=>reviewPlan('not JSON',[],[],today));
});

test('chat defers rather than deletes a purchase and only allows specific game fields',()=>{
  const result=parse([{kind:'purchase',name:'Night',decision:'reconsider'}, {kind:'game',name:'Second',status:'Completed',price:123,id:'a'}]);
  const item = result.proposals[0].change;
  assert.ok(item.kind==='purchase');
  assert.equal(item.fields.intent,'deferred');
  assert.deepEqual(result.proposals[1].change,{kind:'game',id:'b',fields:{status:'Completed',endDate:today}});
});

test('Monday-based recap excludes last Sunday and compares equivalent weekdays',()=>{
  const games = [{...a,playLogs:['2026-12-14','2026-12-16','2026-12-20','2026-12-21',today].map(date=>({id:date,date,hours:1}))}];
  const recap=getWeekRecapData(games,parseLocalDate(today));
  assert.equal(recap.thisWeek.totalHours,2);
  assert.equal(recap.lastWeek.totalHours,1);
  assert.equal(recap.thisMonth.totalHours,5);
});

test('a dated offer updates only the observed price, expiry and daily history', () => {
  const old = { date: '2026-12-20', price: 45 };
  const entry = { ...p, targetPrice: 20, currentPrice: 35, priceHistory: [old, {date: today, price: 35}] };
  const offer = { kind: 'offer', name: 'night', currentPrice: 24.99, endsOn: '2026-12-31', intent: 'deferred' };
  const { proposals } = reviewPlan(JSON.stringify({ actions: [offer] }), [], [entry], today);
  assert.match(proposals[0].title, /35\.00 → \$24\.99 · ends 2026-12-31/);
  assert.deepEqual(proposals[0].change, {
    kind: 'purchase', name: 'Night', entryId: 'x',
    fields: { currentPrice: 24.99, offerEndsOn: offer.endsOn, priceHistory: [old, {date:today, price:24.99}] },
  });
  assert.equal(entry.priceHistory[1].price,35);
});

test('offers require an existing purchase plan, precise price and nonexpired date', () => {
  const offer = {kind:'offer',name:'Night',currentPrice:30,endsOn:today};
  for (const patch of [{name:'Unknown'}, {endsOn:'2026-12-21'}, {endsOn:'2027-02-29'}, {currentPrice:-1}, {currentPrice:1.234}, {currentPrice:null}]) {
    const result = parse([{...offer,...patch}]);
    assert.equal(result.proposals.length,0);
    assert.equal(result.questions.length,1);
  }
  assert.equal(parse([{...offer,currentPrice:0}]).proposals.length,1);
});

test('earliest play date only changes the queued game’s scheduling field', () => {
  const request = (playNotBefore: string) => parse([{kind:'game',name:a.name,playNotBefore}]);
  for (const date of ['2027-01-01', '']) {
    assert.deepEqual(request(date).proposals[0].change, {kind:'game',id:a.id,fields:{playNotBefore:date}});
  }
  for (const date of ['2026-12-21', '2027-02-30']) {
    assert.equal(request(date).questions.length, 1);
  }
});

test('Up Next removal resolves a single queued title without touching Library', () => {
  const action = {kind:'unqueue',name:' first ',id:'b',status:'Abandoned'};
  assert.deepEqual(parse([action]).proposals[0].change, {kind:'unqueue', id:'a'});
  assert.equal(parse([action], [{...a,queuePosition:undefined}]).proposals.length, 0);
  assert.equal(parse([action], [a,{...a,id:'other'}]).proposals.length, 0);
  const mixed = parse([action, {kind:'queue',names:['Second']}, {kind:'pace',hours:5}]);
  assert.deepEqual(mixed.proposals.map(item => item.change.kind), ['pace']);
  assert.equal(mixed.questions.length, 1);
});

test('actual completion dates support corrections and reject impossible or conflicting changes', () => {
  const action = {kind:'game',name:a.name,finishedOn:'2026-12-19'};
  const completed: Game = {...a,status:'Completed',startDate:'2026-12-15',endDate:today};
  assert.deepEqual(parse([action],[completed]).proposals[0].change,
    {kind:'game',id:a.id,fields:{status:'Completed',endDate:'2026-12-19'}});
  assert.equal(parse([action]).proposals.length, 1);
  for (const patch of [{status:'Abandoned'}, {finishedOn:'2026-12-14'}, {finishedOn:'2026-12-23'}, {finishedOn:'2026-02-30'}]) {
    assert.equal(parse([{...action,...patch}],[completed]).proposals.length, 0);
  }
  assert.equal(parse([action], [{...a,status:'Wishlist'}]).proposals.length, 0);
});
