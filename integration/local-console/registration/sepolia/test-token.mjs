// Compiler policy shared by local Sepolia-ID rehearsals. No public address is attested.
export const testTokenSettings = Object.freeze({
  evmVersion: 'cancun',
  optimizer: Object.freeze({enabled: true, runs: 200}),
  viaIR: false,
  metadata: Object.freeze({bytecodeHash: 'none'})
});
export const testTokenRuntimeHash = '0x00509ca7bafaa5dd4b946522dd8c4c6f341eb73306120262525e0c225263c37f';
export const testTokenCreationHash = '0x29c8dc67f3d57c6c97060b0552358c460987d4a7fa75ff11f4b98b46ffd4ce4c';
