// Disposable comparison only. Four Anvil addresses become three browser
// wallets via an extra transfer of the second name. Compare the focal
// name's five snapshots, not sender identities or full event sequences.
export function lesson(unit){
  const value=n=>String(BigInt(n)*unit);
  return [
    ['register','A','lark',0,null],
    ['register','C','fern',0,null],
    ['deposit','A','lark',1,value(50000)],
    ['deposit','C','fern',1,value(50000)],
    ['stake','A','lark',1,value(100)],
    ['stake','C','fern',1,value(200)],
    ['publish','A','lark',1,'☾  #1'],
    ['publish','C','fern',1,'✦  #2'],
    ['like','C','fern',1,[1,1]],
    ['transfer','A','lark',1,'B'],
    ['deposit','B','lark',2,value(2500)],
    ['publish','B','lark',2,'☾  #3'],
    ['withdraw','B','lark',2,value(7500)],
    ['recaw','C','fern',1,[1,2]],
    ['transfer','C','fern',1,'A'],
    ['transfer','B','lark',2,'C'],
    ['follow','A','fern',2,['lark',3]]
  ];
}
