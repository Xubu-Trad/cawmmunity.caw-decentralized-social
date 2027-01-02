// Test helper only. A missing compiler, a failed build or another process
// error does not exercise the checkpoint reader's refusal path.
const consensus='Incomplete Sepolia committee chain';
const execution='INCOMPLETE. Check execution parent, history paths and headers.';

function rejected(p,message){
  return p?.status===1&&p.signal===null&&!p.error&&
    Buffer.isBuffer(p.stdout)&&p.stdout.length===0&&Buffer.isBuffer(p.stderr)&&
    p.stderr.equals(Buffer.from(message+'\nexit status 1\n'));
}
export const refusedByCommittee=p=>rejected(p,consensus);
export const refusedByExecution=p=>rejected(p,execution);
export const refusedByReader=p=>refusedByCommittee(p)||refusedByExecution(p);
export const refusedByRoster=p=>rejected(p,'INCOMPLETE. Check retained committee evidence.');
export const refusedByNative=p=>rejected(p,'INCOMPLETE. No header comparison.');
