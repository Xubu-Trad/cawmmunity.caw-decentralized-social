// English and Japanese use the same decimal mark and digit groups here.
// Read-only rendering. Never substitute this string for the raw payment.
export function amount(raw){
  if(typeof raw!=='bigint' || raw<0n || raw>=(1n<<256n))throw Error('Expected unsigned amount');
  const digits=raw.toString().padStart(19,'0');
  const whole=digits.slice(0,-18).replace(/\B(?=(?:\d{3})+(?!\d))/g,',');
  const part=digits.slice(-18).replace(/0+$/,'');
  return part?whole+'.'+part:whole;
}
