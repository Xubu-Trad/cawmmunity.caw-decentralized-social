import {ml_dsa65} from '@noble/post-quantum/ml-dsa.js';
import {AbiCoder, MaxUint256, ZeroAddress, ZeroHash, formatEther, getAddress, getBytes,
  hexlify, id, isHexString, keccak256, parseEther} from 'ethers';

const $ = key => document.getElementById(key);
const form = $('form'), sign = $('sign'), seed = $('seed'), result = $('result');
const type = id('CommunityCawTransferV4(bytes32 deploymentDomain,uint256 chainId,address custody,address token,uint256 nonce,address recipient,uint256 amount,uint256 validAfter,uint256 deadline)');
const tokenAddress = '0xf3b9569F82B18aEf890De263B84189bd33EBe452';
const caw = amount => formatEther(amount) + ' CAW';
const utc = seconds => new Date(Number(seconds)*1000).toISOString().replace('T',' ').replace('.000Z',' UTC');
let reviewed, revision = 0;

function reset() {
  revision++;
  reviewed = undefined;
  sign.disabled = true;
  seed.disabled = false;
  $('terms').hidden = $('signing').hidden = $('signed').hidden = true;
  $('empty').hidden = false;
  result.value = seed.value = '';
  $('status').textContent = $('copy-status').textContent = $('window').textContent = '';
  for (const field of form.querySelectorAll('[aria-invalid]')) field.removeAttribute('aria-invalid');
}
form.addEventListener('input', reset);
form.addEventListener('reset', reset);
$('again').onclick = () => {
  form.reset();
  $('custody').focus();
};

async function nodeData(url) {
  let data;
  try {
    const response = await fetch(url, {cache:'no-store'});
    if (!response.ok) throw Error();
    data = await response.json();
  } catch {
    throw Error('Could not read this deployment. Check the local node and custody address, then try again.');
  }
  if (data?.chainId !== 1337 || !Number.isSafeInteger(data.blockTime) || data.blockTime < 0)
    throw Error('A valid block time from disposable chain 1337 is required.');
  return data;
}
for (const button of form.querySelectorAll('[data-seconds]')) {
  button.onclick = async () => {
    reset();
    const active = revision;
    $('window').textContent = 'Checking the latest block…';
    try {
      const {blockTime} = await nodeData('/quantum-clock');
      if (revision !== active) return;
      const end = blockTime + Number(button.dataset.seconds);
      $('validAfter').value = String(blockTime);
      $('deadline').value = String(end);
      $('window').textContent = utc(blockTime) + ' to ' + utc(end);
    } catch (error) {
      if (revision === active) $('window').textContent = error.message;
    }
  };
}

function invalid(field,message) {
  $(field).setAttribute('aria-invalid','true');
  $(field).focus();
  throw Error(message);
}
function address(field) {
  try {
    const value = getAddress($(field).value.trim());
    if (value !== ZeroAddress) return value;
  } catch {}
  invalid(field,'Enter a valid nonzero ' + (field==='custody'?'custody':'recipient') + ' address.');
}

async function readTerms() {
  const custody = address('custody'), recipient = address('recipient');
  const value = $('amount').value.trim();
  if (!/^(?:[0-9]{1,78}(?:\.[0-9]{0,18})?|\.[0-9]{1,18})$/.test(value))
    invalid('amount','Enter a CAW amount with up to 18 decimal places.');
  const amount = parseEther(value);
  if (amount <= 0n || amount > MaxUint256) invalid('amount','Enter a positive amount within the token limit.');
  const validAfter = $('validAfter').value, deadline = $('deadline').value;
  for (const field of ['validAfter','deadline'])
    if (!/^\d{1,11}$/.test($(field).value)) invalid(field,'Choose a duration or enter both times in Unix seconds.');
  if (BigInt(deadline) < BigInt(validAfter) || BigInt(deadline) - BigInt(validAfter) > 86400n)
    invalid('deadline','Choose a validity window of at most 24 hours. Expiry cannot precede the start.');

  const query = new URLSearchParams({custody,recipient,amount:String(amount),validAfter,deadline});
  const {domain,token,nonce,chainId,keyHash,digest,blockTime,balance} = await nodeData('/quantum-quote?' + query);
  const uint = n => typeof n === 'string' && /^\d{1,78}$/.test(n) && BigInt(n) <= MaxUint256;
  if (!uint(nonce) || !uint(balance) || token !== tokenAddress || domain === ZeroHash ||
      ![domain,keyHash,digest].every(x=>isHexString(x,32)))
    throw Error('The local node returned incomplete or unexpected transfer terms.');
  if (BigInt(deadline) <= BigInt(blockTime)) throw Error('This expiry has passed. Choose a new duration and review again.');
  if (amount > BigInt(balance)) throw Error('Insufficient test CAW. The available balance is ' + caw(balance) + '.');
  const encoded = AbiCoder.defaultAbiCoder().encode(
    ['bytes32','bytes32','uint256','address','address','uint256','address','uint256','uint256','uint256'],
    [type,domain,chainId,custody,token,nonce,recipient,amount,validAfter,deadline]);
  if (keccak256(encoded) !== digest) throw Error('Displayed fields disagree with the contract digest.');
  return {balance,blockTime,terms:{chainId,custody,domain,token,recipient,amount:String(amount),nonce,validAfter,deadline,keyHash,digest}};
}

function facts(container,values) {
  const list = $(container);
  list.replaceChildren();
  for (const [name,value] of Object.entries(values)) {
    const dt = document.createElement('dt'), dd = document.createElement('dd');
    dt.textContent = name + ': ';
    dd.textContent = value;
    list.append(dt,dd);
  }
}
form.addEventListener('submit', async event => {
  event.preventDefault();
  reset();
  const active = revision;
  $('status').textContent = 'Checking transfer details…';
  try {
    const quote = await readTerms();
    if (active !== revision) return;
    const {terms:t,balance,blockTime} = quote;
    const after = t.recipient === t.custody ? BigInt(balance) : BigInt(balance) - BigInt(t.amount);
    facts('summary',{
      Amount:caw(t.amount), Recipient:t.recipient, Custody:t.custody,
      Available:caw(balance), 'Balance after transfer':caw(after),
      'Valid from':utc(t.validAfter)+' ('+t.validAfter+')',
      Expiry:utc(t.deadline)+' ('+t.deadline+')'
    });
    facts('identity',{'Deployment domain':t.domain,Chain:t.chainId,Nonce:t.nonce});
    facts('technical',{Token:t.token,'Key hash':t.keyHash,'Signing digest':t.digest,'Block time':utc(blockTime)});
    reviewed = quote;
    $('terms').hidden = $('signing').hidden = sign.disabled = false;
    $('empty').hidden = true;
    $('status').textContent = BigInt(t.validAfter) > BigInt(blockTime)
      ? 'Scheduled transfer. Relaying is possible only after the start time is reached.'
      : 'Transfer details verified. Review the recipient and timing before signing.';
    $('review-title').focus();
  } catch (error) {
    if (active === revision) $('status').textContent = error.message;
  }
});
$('review').disabled = false;

sign.addEventListener('click', async () => {
  const snapshot = reviewed, active = revision;
  if (!snapshot || sign.disabled) return;
  const file = seed.files[0];
  if (file?.size !== 32) {
    $('status').textContent = 'Select the 32-byte seed for this disposable custody wallet.';
    seed.focus();
    return;
  }
  sign.disabled = seed.disabled = true;
  $('status').textContent = 'Rechecking terms before signing…';
  let bytes, keys;
  try {
    const checked = await readTerms();
    if (active !== revision) return;
    const t = snapshot.terms;
    if (checked.terms.digest !== t.digest || checked.terms.keyHash !== t.keyHash ||
        checked.balance !== snapshot.balance) throw Error('Transfer terms changed. Review again.');
    bytes = new Uint8Array(await file.arrayBuffer());
    if (active !== revision) return;
    keys = ml_dsa65.keygen(bytes);
    if (keccak256(keys.publicKey) !== t.keyHash) throw Error('Selected key does not control this custody wallet.');
    const message = getBytes(t.digest);
    const signature = ml_dsa65.sign(message,keys.secretKey);
    if (!ml_dsa65.verify(signature,message,keys.publicKey)) throw Error('Signature verification failed.');
    result.value = JSON.stringify({...t,publicKey:hexlify(keys.publicKey),signature:hexlify(signature)});
    reviewed = undefined;
    $('signing').hidden = true;
    $('signed').hidden = false;
    $('status').textContent = 'Signature verified locally. The transfer still needs to be relayed.';
    $('copy').focus();
  } catch (error) {
    if (active === revision) {
      reset();
      $('status').textContent = error.message;
    }
  } finally {
    bytes?.fill(0);
    keys?.secretKey.fill(0);
    if (active === revision) {
      seed.value = '';
      seed.disabled = false;
    }
  }
});
$('copy').onclick = async () => {
  const active = revision;
  if (!result.value) return;
  try {
    await navigator.clipboard.writeText(result.value);
    if (active === revision) $('copy-status').textContent = 'Signed transfer copied.';
  } catch {
    if (active !== revision) return;
    result.focus();
    result.select();
    $('copy-status').textContent = 'Copy the selected transfer manually.';
  }
};
