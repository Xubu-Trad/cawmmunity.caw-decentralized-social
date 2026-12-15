// A reviewer index of the compiled call surfaces. It is intentionally much
// narrower than a claim about the effects of arbitrary deployed bytecode.
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {eth} from './roots.mjs';

const action='(uint8,uint256,uint256,uint256,bytes32,uint256,string)';
const token='TestCaw.address',registry='CawUsernameRegistration.address';
const ledger='FundedNames.address';
const signed='uint256,uint256,bytes,bytes';
const policy={
  TestCaw:{
    bindings:{},inputs:[],deps:[],
    writes:{
      'approve(address,uint256)':'token holder sets allowance',
      'claim()':'caller, once per address, finite reserve',
      'transfer(address,uint256)':'token holder',
      'transferFrom(address,address,uint256)':'approved spender within allowance'
    }
  },
  CawUsernameRegistration:{
    bindings:{paymentToken:token},inputs:[token],deps:['TestCaw'],
    writes:{
      'approve(address,uint256)':'owner or approved operator',
      'register(string)':'caller pays exact quote for unused name',
      'safeTransferFrom(address,address,uint256)':'owner, approved address or operator',
      'safeTransferFrom(address,address,uint256,bytes)':'owner, approved address or operator',
      'setApprovalForAll(address,bool)':'holder grants or revokes operator rights',
      'transferFrom(address,address,uint256)':'owner, approved address or operator'
    }
  },
  FundedNames:{
    bindings:{registry,token},inputs:[registry],deps:['CawUsernameRegistration','TestCaw'],
    writes:{
      ['execute('+action+')']:'current owner at specified epoch',
      ['executeWithNames('+action+',uint256[])']:'same, social action with all owned IDs'
    }
  },
  FundedWallet:{
    bindings:{ledger,registry,CAW:token,keyHash:'keccak256(key)',deploymentDomain:'domain'},
    inputs:['fresh ML-DSA-65 public key (1952 bytes)','fresh nonzero deployment domain',ledger],
    deps:['FundedNames','CawUsernameRegistration','TestCaw'],
    writes:{
      ['execute('+action+','+signed+')']:'signed ledger operation',
      ['move(uint256,uint256,address,'+signed+')']:'signed transfer of name and account',
      ['register(string,uint256,'+signed+')']:'signed registration and exact price',
      ['transfer(address,uint256,'+signed+')']:'signed wallet token transfer, separate from NFT'
    }
  }
};

export function rights({contracts}=JSON.parse(readFileSync(new URL('../review/contracts.json',import.meta.url)))){
  assert.deepEqual(Object.keys(contracts).sort(),Object.keys(policy).sort());
  const surface={};
  for(const [name,rules] of Object.entries(policy)){
    const c=contracts[name];
    assert.equal(c.address,null);
    assert.equal(c.deployedRuntimeKeccak256,null);
    assert.deepEqual(c.dependsOn,rules.deps);
    assert.deepEqual(Object.fromEntries(Object.entries(c.immutables).map(([k,v])=>[k,v.source])),rules.bindings);
    assert.deepEqual(c.constructor.inputs.map(x=>x.source),rules.inputs);
    const constructor=c.abi.filter(x=>x.type==='constructor');
    assert.equal(constructor.length,1);
    assert.equal(constructor[0].stateMutability,'nonpayable');
    assert.deepEqual(constructor[0].inputs.map(x=>[x.type,x.name]),c.constructor.inputs.map(x=>[x.type,x.name]));
    const writes=[];
    for(const item of c.abi){
      if(['event','error','constructor'].includes(item.type))continue;
      assert.equal(item.type,'function','unexpected entry kind in '+name);
      if(['pure','view'].includes(item.stateMutability))continue;
      assert.equal(item.stateMutability,'nonpayable');
      const signature=eth.FunctionFragment.from(item).format('sighash');
      assert.ok(Object.hasOwn(rules.writes,signature),'unclassified call '+signature);
      writes.push({signature,selector:eth.id(signature).slice(0,10),expectedAuthority:rules.writes[signature]});
    }
    assert.deepEqual(writes.map(x=>x.signature).sort(),Object.keys(rules.writes).sort());
    surface[name]={bindings:rules.bindings,writes};
  }
  return {surface,scope:'TEMPLATE_INTERFACE_ONLY',runtimeChecked:false,independentReview:false};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)
  console.log(JSON.stringify(rights(),null,2));
