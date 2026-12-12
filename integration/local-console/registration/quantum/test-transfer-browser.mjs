import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createInterface} from 'node:readline';
import {fileURLToPath} from 'node:url';
import {ContractFactory,getBytes,keccak256,parseEther} from 'ethers';
import {ml_dsa65} from '@noble/post-quantum/ml-dsa.js';

export async function testTransferBrowser({registry,intended,artifact,domain}) {
  const {provider,funder,relayer,receiver,token}=intended;
  const seed=randomBytes(32), keys=ml_dsa65.keygen(seed);
  const wallet=await new ContractFactory(artifact.abi,artifact.evm.bytecode.object,funder).deploy(keys.publicKey,domain);
  await wallet.waitForDeployment();
  const amount=parseEther('1'), recipient=funder.address;
  await (await token.connect(receiver).transfer(wallet.target,amount)).wait();
  const validAfter=(await provider.getBlock('latest')).timestamp;
  const deadline=validAfter+600;
  const digest=await wallet.transferDigest(recipient,amount,validAfter,deadline);
  const path=name=>fileURLToPath(new URL(name,import.meta.url));
  const probe=JSON.parse(readFileSync(new URL('../../../../experiments/account-authority/authority-build.json',import.meta.url))).contracts.CawAccountCustodyProbe;
  const vault=await new ContractFactory(probe.abi,probe.bytecode,funder).deploy(registry.registry,keccak256(await provider.getCode(registry.registry)));
  await vault.waitForDeployment();
  const server=spawn(process.execPath,[path('../wallet-server.mjs'),provider._getConnection().url,registry.registry,'0'],{env:{...process.env,CAW_RUNTIME_ACTIONS:JSON.stringify({...registry,vault:vault.target})},stdio:['ignore','pipe','inherit']});
  const stopped=once(server,'exit');
  try {
    let url;
    for await(const line of createInterface({input:server.stdout}))if(line.startsWith('Registration portal: ')){url=line.slice(21);break;}
    assert.ok(url);
    const proc=spawn('python3',[path('./test-transfer-browser.py')],{stdio:['pipe','pipe','inherit']});
    const finished=once(proc,'close');
    proc.stdin.end(JSON.stringify({url,custody:wallet.target,recipient,validAfter,deadline,domain:await wallet.deploymentDomain(),digest,seed:seed.toString('hex')}));
    let output='';
    for await(const chunk of proc.stdout)output+=chunk;
    assert.equal((await finished)[0],0);
    const signed=JSON.parse(output);
    assert.equal(signed.digest,digest);
    assert.ok(ml_dsa65.verify(getBytes(signed.signature),getBytes(digest),keys.publicKey));
    const before=await token.balanceOf(recipient);
    const tx=await wallet.connect(relayer).transfer(signed.recipient,signed.amount,signed.validAfter,signed.deadline,signed.publicKey,signed.signature);
    const receipt=await tx.wait();
    assert.equal(receipt.status,1);
    assert.equal(await token.balanceOf(recipient),before+amount);
    assert.equal(await wallet.nonce(),1n);
    console.log(JSON.stringify({browserSigned:digest,receipt:receipt.hash,paidCAW:1}));
  }finally{server.kill('SIGTERM');await stopped;}
}
