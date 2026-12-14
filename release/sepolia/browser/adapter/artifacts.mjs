// Emit the four local artifacts only after reproducing the existing release pins.
import {writeFileSync} from 'node:fs';
import {compileFunded} from '../../../../integration/local-console/registration/lifecycle/compile.mjs';
import {roles,verifyFundedArtifacts} from '../../funded-build.mjs';

if(process.argv.length!==4)throw Error('Usage: node artifacts.mjs VERIFIER_DIR NEW_ARTIFACT_FILE');
const all=compileFunded(process.argv[2]);
const compiled=Object.fromEntries(roles.map(role=>[role,all[role]]));
verifyFundedArtifacts(compiled);
writeFileSync(process.argv[3],JSON.stringify(compiled)+'\n',{flag:'wx'});
console.log('Four funded artifacts match the preparation record. Local rehearsal only.');
