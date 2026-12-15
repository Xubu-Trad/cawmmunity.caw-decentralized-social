// Pure display arithmetic. Accept only one unambiguous, ungrouped decimal.
export function parseAmount(raw,lang) {
  if (typeof raw !== 'string'||raw.length>100)throw Error('Invalid amount');
  const decimal=new Intl.NumberFormat(lang).formatToParts(1.1).find(p=>p.type==='decimal').value;
  const localized=raw.trim().replace(/[۰-۹]/gu,d=>d.charCodeAt(0)-0x6f0)
    .replace(/[٠-٩]/gu,d=>d.charCodeAt(0)-0x660);
  if(decimal!=='.' && localized.includes('.'))throw Error('Use the local decimal mark');
  const full=localized.replace(decimal,'.');
  if(!/^[0-9]{1,78}(?:\.[0-9]{1,18})?$/.test(full))throw Error('Invalid precision');
  const [units,rest='']=full.split('.');
  const amount=BigInt(units+rest.padEnd(18,'0'));
  if(amount>=(1n<<256n))throw Error('Amount out of range');
  return amount;
}
export function displayAmount(n,lang,groups=true){
  if(typeof n!=='bigint'||n<0n||n>=(1n<<256n))throw Error('Expected unsigned quantity');
  const format=new Intl.NumberFormat(lang,{useGrouping:groups});
  const dec=format.formatToParts(1.1).find(p=>p.type==='decimal').value;
  const digits=String(n).padStart(19,'0');
  const part=digits.slice(-18).replace(/0+$/,'');
  const fraction=[...part].map(d=>format.format(BigInt(d))).join('');
  return format.format(BigInt(digits.slice(0,-18)))+(fraction?dec+fraction:'');
}
