import {pathToFileURL} from 'node:url';
import {assemble} from './coverage.mjs';

export function render(r){
  const git='https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/'+r.report+'/';
  const refs=row=>row.evidence.map(f=>'['+f.id+'](#file-'+f.id.toLowerCase()+')').join(' · ');
  const out=['# Evidence for the #82 review','',
    '**PREPARATION · 7 requirements open · 14 choices open · 0/12 public exercises accepted**','',
    'Report \x60'+r.report+'\x60 builds on source \x60'+r.source+'\x60. The package SHA-256 is \x60'+r.stage.packageSha256+'\x60. Each section below uses those same bytes. The [review record](checked-peer.json) identifies the two public comments and the ZIP. All monetary examples concern the local test token.','',
    'The independent results are limited to the work described. No accepted evidence digest, reviewer keys or authenticated approval policy were supplied. No wallet, deployment, spending or signing is enabled.','',
    '## Seven requirements',''];
  for(const v of r.coverage){
    out.push('### '+v.id+' · '+v.status,'',v.independent,'',v.open,'',
      '**Next test**','',v.next,'','**Reviewers needed**','',v.reviewers,'',refs(v),'');
  }
  out.push('## Fourteen decisions','',
    'These are examination notes on the [existing trial](../pilot/RULES.md). M refers to the [pinned manifesto](../..'+'/../sources/primary/manifesto-pinned.md). The recommendations are proposals for review. Each choice remains open and applies only to this trial.','');
  for(const v of r.choices){
    out.push('### '+v.primary+' · '+v.disposition,'',v.current,'',v.alternative,'',
      '**Money and control**','',v.economics+' '+v.authority,'','**Open question**','',v.objection,'',
      '**Proposed next step**','',v.recommendation,'',refs(v),'');
  }
  out.push('## Exact evidence','',
    'Links use the frozen report commit. The last two results come from locally regenerated JSON with a final newline. The register also checks each file against the Git tree.','');
  for(const [k,x] of Object.entries(r.artifacts)){
    out.push('#### File '+k,'',x.path?'['+x.path+']('+git+x.path+')':'\x60'+x.recompute+'\x60','',
      '\x60'+x.sha256+'\x60','');
  }
  return out.join('\n');
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)process.stdout.write(render(assemble()));
