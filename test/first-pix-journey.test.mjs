import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const component=readFileSync(new URL('../src/NexaFirstPixJourney.jsx',import.meta.url),'utf8');
const app=readFileSync(new URL('../src/App.jsx',import.meta.url),'utf8');

test('Pix guidance is rendered only after the Nexa KYC is approved',()=>{
  assert.match(component,/kycStatus\|\|''\)\.toLowerCase\(\)!=='approved'/);
  assert.match(component,/!accessToken\) return null/);
  assert.match(app,/kycStatus=\{user\?\.kycStatus\}/);
  assert.match(app,/NexaFirstPixJourney/);
});
test('telemetry is user-authenticated, optional, and has no payment authority',()=>{
  assert.match(component,/CLIENT_STAGES = new Set\(\['guide_opened','pix_method_selected'\]\)/);
  assert.match(component,/apiBaseUrl\+'\/deposit-journey\/event'/);
  assert.match(component,/Authorization:'Bearer '\+accessToken/);
  assert.match(component,/eventId:crypto\.randomUUID\(\)/);
  assert.doesNotMatch(component,/woovi-pix|createPixCharge|amountBrl|pix_paid|usdc_delivered/);
  assert.match(component,/Nunca|não gera uma cobrança Pix/);
});
test('no deposit or purchase is implied from merely opening the guide',()=>{
  assert.match(component,/O primeiro depósito é opcional/);
  assert.match(component,/não houve débito/);
  assert.match(component,/Nenhuma compra|nenhuma compra/);
  assert.match(component,/void reportJourneyStage/);
  assert.match(component,/catch \{ \/\* Never block/);
});


test('first Pix CTA requires authenticated read-only backend readiness',()=>{
  assert.match(component,/\/fiat-deposit\/wallet-first\/entry-readiness/);
  assert.match(component,/cache:'no-store'/);
  assert.match(component,/result\?\.success!==true/);
  assert.match(component,/readiness\.ready \? \(/);
  assert.match(component,/href="\/wallet-v148\.html\?tab=deposit"/);
  assert.doesNotMatch(component,/woovi\/create-charge|wallet-first\/deliver|pix-paid|amountBrl/);
});

test('unknown readiness cannot promote Pix or create a charge',()=>{
  assert.match(component,/setReadiness\(null\)/);
  assert.match(component,/setCheckError\('A disponibilidade do Pix não pôde ser confirmada/);
  assert.match(component,/Não foi possível verificar a disponibilidade agora/);
  assert.match(component,/const supportLink=readiness && NEXT_STEP_LINK/);
});

test('customer can continue activation without triggering a financial action',()=>{
  assert.match(component,/link_privy_wallet: '\/ativar-carteira\.html'/);
  assert.match(component,/verify_wallet_ownership: '\/ativar-carteira\.html'/);
  assert.match(component,/Nenhuma cobrança foi criada/);
  assert.match(component,/depósito é opcional/);
});

test('educational portal guide never claims to be an actual deposit screen',()=>{
  assert.match(component,/stage:'guide_opened'/);
  assert.doesNotMatch(component,/stage:'deposit_screen_opened'/);
});
