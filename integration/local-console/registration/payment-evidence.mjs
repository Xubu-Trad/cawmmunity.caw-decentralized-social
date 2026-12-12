const {Interface,ZeroAddress,formatEther,getAddress,parseEther} =
  await import(import.meta.url.startsWith('file:') ? 'ethers' : '/ethers.mjs');

const token = new Interface([
  'event Transfer(address indexed from,address indexed to,uint256 amount)',
  'event Approval(address indexed owner,address indexed spender,uint256 amount)'
]);
const action = new Interface([
  'event Published(uint256 indexed tokenId,address indexed payer,string name,string body,uint256 fee)',
  'event PoolSettled(uint256 eligible,uint256 recipients)',
  'event StakerPaid(address indexed staker,uint256 weight,uint256 amount)',
  'event Credit(address indexed staker,uint256 weight,uint256 amount)',
  'event Liked(bytes32 indexed post,address indexed payer,address indexed recipient,string name,uint256 eligible)',
  'event ReCAWed(bytes32 indexed post,address indexed payer,address indexed recipient,string name,uint256 eligible)',
  'event Followed(string name,string target,address indexed payer,address indexed recipient,uint256 eligible)',
  'event Deposited(uint256 indexed accountId,address indexed owner,uint256 amount,uint256 credit,uint256 epoch)',
  'event Withdrawn(uint256 indexed accountId,address indexed owner,uint256 amount,uint256 credit,uint256 epoch)'
]);
// Expected final event, total cost and direct recipient share in this local runtime.
const prices = {
  post:['Published','5000','0'], like:['Liked','2000','1600'],
  recaw:['ReCAWed','4000','2000'], follow:['Followed','30000','24000']
};

function check(ok) {
  if (!ok) throw Error('CAW receipt does not match the reviewed payment.');
}

// The caller checks the transaction, receipt status and deployment independently.
// These checks cover the event evidence, not token storage or chain finality.
export function verifyPayment(logs,tokenAddress,{kind,sender,target,amount,approval=false,recipient}) {
  sender=getAddress(sender);
  target=getAddress(target);
  const asset=getAddress(tokenAddress);
  check(sender!==target && sender!==ZeroAddress && target!==ZeroAddress && asset!==ZeroAddress);
  check(typeof amount==='string' && /^[1-9]\d*$/.test(amount) && typeof approval==='boolean');
  const value=BigInt(amount), label=formatEther(value).replace(/\.0$/,'')+' CAW';
  const social=Object.hasOwn(prices,kind);
  check(social ? value===parseEther(prices[kind][1]) : ['register','deposit','withdraw'].includes(kind));
  function events(address,abi) {
    return logs.filter(log=>getAddress(log.address)===address).map(log=>{
      const e=abi.parseLog(log);
      check(!log.removed && e);
      return e;
    });
  }
  const entries=events(asset,token);
  if (approval) {
    const e=entries[0];
    check(kind!=='withdraw' && entries.length===1 && e.name==='Approval' &&
      e.args.owner===sender && e.args.spender===target && e.args.amount===value);
    return label+' approval verified';
  }

  // transferFrom can also emit the new allowance. Only Transfer moves CAW.
  const transfers=entries.filter(e=>e.name==='Transfer');
  function movement(from,to,quantity) {
    const t=transfers.shift()?.args;
    check(t && from!==to && to!==ZeroAddress && t.from===from && t.to===to && t.amount===quantity);
  }
  if (kind==='register') {
    movement(sender,target,value);
  } else {
    const payouts=events(target,action), final=payouts.pop();
    if (!social) {
      const out=kind==='withdraw';
      check(!payouts.length && final?.name===(out?'Withdrawn':'Deposited') &&
        final.args.owner===sender && final.args.amount===value);
      if (out) movement(target,sender,value);
      else movement(sender,target,value);
    } else {
      const [name,,share]=prices[kind], direct=parseEther(share), post=kind==='post';
      check(final?.name===name && final.args.payer===sender);
      let eligible=final.args.eligible;
      if (post) {
        const pool=payouts.pop();
        check(final.args.fee===value && pool?.name==='PoolSettled' && pool.args.recipients===BigInt(payouts.length));
        eligible=pool.args.eligible;
        movement(sender,target,value);
      } else {
        check(final.args.recipient===getAddress(recipient));
        movement(sender,final.args.recipient,direct);
      }
      check(eligible>0n && payouts.length<=32);
      const seen=new Set();
      let weight=0n, paid=0n;
      for (const e of payouts) {
        const c=e.args;
        check(e.name===(post?'StakerPaid':'Credit') && c.staker!==sender &&
          c.staker!==ZeroAddress && !seen.has(c.staker) && c.weight>0n);
        seen.add(c.staker);
        weight+=c.weight;
        const next=(value-direct)*weight/eligible;
        check(c.amount===next-paid);
        if (c.amount) movement(post?target:sender,c.staker,c.amount);
        paid=next;
      }
      check(weight===eligible && paid===value-direct);
    }
  }
  check(!transfers.length);
  return label+(kind==='withdraw'?' received':' paid')+' · verified';
}
