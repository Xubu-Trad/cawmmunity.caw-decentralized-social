// Read-only. The beacon root must be obtained out of band. The imported file
// supplies evidence only. Neither a URL, the provider nor the file can set trust.
import {verifyFinality} from '../../observer/finality.mjs';
import {parseBoundedJson} from '../../../../public/bounded-json.mjs';
import {isHash,requireOk as check} from '../adapter/wallet.mjs';
const limit=524288;
export async function checkSeal(root,file,now){
  check(isHash(root) && file && file.size>0 && file.size<=limit,'Missing root or invalid size');
  const bytes=await file.arrayBuffer();
  check(bytes.byteLength===file.size,'Truncated record');
  const data=parseBoundedJson(new TextDecoder('utf-8',{fatal:true}).decode(bytes),limit);
  const keys=Object.keys(data).sort().join();
  check(keys==='bootstrap,execution,update'||keys==='bootstrap,execution,transitions,update','Unexpected fields');
  const tip=verifyFinality(root,data,now);
  const expires=Math.min(1655733600+12*tip.finalizedSlot+3600,tip.executionTime+7200);
  check(tip.committeeSignatureVerified && tip.lightClientFinalityRelativeToRoot &&
    tip.chainId===11155111 && !tip.initialTrustEstablished && !tip.deploymentEnabled &&
    now>=tip.executionTime && now<=expires,'Checkpoint outside the supported window');
  return {hash:tip.executionHash,stateRoot:tip.stateRoot,number:tip.executionBlock,
    slot:tip.finalizedSlot,count:tip.participants,root,expires};
}

export function sealUI(view,reset){
  const {make}=view;
  const box=make('details',null,'seal');
  const root=make('input',null,'beacon');
  root.maxLength=66;root.autocomplete='off';root.spellcheck=false;root.autocapitalize='none';root.placeholder='0x…';
  const file=make('input',null,'witness');
  file.type='file';file.accept='.json,application/json';
  const label=make('label','checkpoint');label.htmlFor=root.id;
  const choose=make('label','witness');choose.htmlFor=file.id;
  const note=make('p','sealHint');
  const original=document.getElementById('trusted');
  const button=document.getElementById('checkProof');
  const mode=make('input',null,'signedHead');mode.type='checkbox';
  const caption=make('label','requireSeal');caption.htmlFor=mode.id;
  const row=make('div');row.className='sig-mode';row.append(mode,caption);
  const entry=make('div');entry.append(note,label,root,choose,file);entry.hidden=true;
  box.append(make('summary','strong'),row,entry);
  button.before(box);
  const choice=()=>{
    reset();
    original.value='';original.disabled=mode.checked;
    original.parentElement.hidden=mode.checked;
    entry.hidden=!mode.checked;box.open=true;
    if(!mode.checked){root.value='';file.value='';}
  };
  mode.onchange=choice;root.oninput=file.onchange=reset;
  return {
    clear(){file.value='';root.value='';},
    async read(now){
      if(!mode.checked)return null;
      const r=root.value.trim().toLowerCase(),f=file.files[0];
      const result=await checkSeal(r,f,now);
      check(mode.checked && file.files[0]===f && root.value.trim().toLowerCase()===r,'Selection changed');
      return result;
    }
  };
}
