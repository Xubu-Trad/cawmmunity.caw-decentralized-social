// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

interface IPool {
    function registry() external view returns(address);
    function token() external view returns(address);
    function totalStake() external view returns(uint256);
    function stakeOf(address) external view returns(uint256);
}
interface IRegistry { function lookup(string calldata name) external view returns(uint256,address); }
interface IToken { function transferFrom(address,address,uint256) external returns(bool); }

contract PaidLikes {
    IPool public immutable pool;
    mapping(bytes32 => address) public authorOf;
    mapping(bytes32 => mapping(bytes32 => bool)) public liked;
    event Liked(bytes32 indexed post,address indexed payer,address indexed author,string name,uint256 eligible);
    event Credit(address indexed staker,uint256 weight,uint256 amount);
    constructor(address posts) { require(block.chainid==11155111, "TEST_CHAIN_ONLY"); pool=IPool(posts); }

    // Only inspect canonical RLP after its root has matched a native block hash.
    function item(bytes calldata b,uint i) private pure returns(uint start,uint end) {
        uint tag=uint8(b[i]);
        if(tag<128)return (i,i+1);
        uint base=tag<192?128:192;
        uint n=tag-base;
        if(n<=55)return (i+1,i+1+n);
        uint width=n-55;
        uint len;
        for(uint j=0;j<width;j++)len=len*256+uint8(b[i+1+j]);
        start=i+1+width; end=start+len;
        require(end<=b.length);
    }
    function prefix(uint len,uint base) private pure returns(bytes memory) {
        if(len<56)return abi.encodePacked(uint8(base+len));
        require(len<=65535);
        if(len<256)return abi.encodePacked(uint8(base+56),uint8(len));
        return abi.encodePacked(uint8(base+57),uint16(len));
    }
    // RLP(index) is the trie key in BOTH trees. No address-style hashing.
    function indexKey(uint index) private pure returns(bytes memory){
        require(index<=65535,"INDEX");
        if(index==0)return hex"80";
        if(index<128)return abi.encodePacked(uint8(index));
        if(index<256)return abi.encodePacked(hex"81",uint8(index));
        return abi.encodePacked(hex"82",uint16(index));
    }
    function nibble(bytes memory key,uint i) private pure returns(uint8){
        uint8 pair=uint8(key[i/2]);
        return (i&1)==0 ? pair>>4 : pair&15;
    }
    // Recreate the terminal node, including its remaining hex-prefix path.
    // A one-byte path begins with 0x2 or 0x3 and needs no RLP string prefix.
    function leaf(bytes calldata raw,bytes memory key,uint consumed) private pure returns(bytes32){
        uint first=(consumed+1)/2;
        bytes memory path=new bytes(1+key.length-first);
        path[0]=(consumed&1)==0 ? bytes1(0x20) : bytes1(0x30|nibble(key,consumed));
        for(uint i=first;i<key.length;i++)path[i-first+1]=key[i];
        if(path.length>1)path=bytes.concat(prefix(path.length,128),path);
        bytes memory payload=bytes.concat(path,prefix(raw.length,128),raw);
        return keccak256(bytes.concat(prefix(payload.length,192),payload));
    }
    // Parse only authenticated nodes. Canonical execution transactions and
    // receipts each exceed 32 bytes, so the selected child is always hashed.
    function descend(bytes calldata node,bytes memory key,uint cursor) private pure returns(bytes32,uint){
        (uint pos,uint end)=item(node,0);
        (uint pathStart,uint next)=item(node,pos);
        (uint start,uint stop)=item(node,next);
        if(stop==end){
            // Two entries: an extension (flag 0/1), never a terminal leaf.
            uint flag=uint8(node[pathStart])>>4;
            require(flag<=1 && (flag==1 || node[pathStart]==0),"EXTENSION");
            bytes memory path=node[pathStart:next];
            uint skip=2-flag;
            require(path.length*2>skip,"EMPTY_PATH");
            for(uint i=skip;i<path.length*2;i++){
                require(cursor<key.length*2 && nibble(path,i)==nibble(key,cursor),"PATH");
                cursor++;
            }
        }else{
            // Branch. RLP(index) keys are prefix-free, with no branch value.
            uint digit=nibble(key,cursor++);
            for(uint i=0;i<digit;i++)(,pos)=item(node,pos);
            (start,stop)=item(node,pos);
        }
        require(stop-start==32,"CHILD");
        return (bytes32(node[start:stop]),cursor);
    }
    function verifyPath(bytes32 root,bytes memory key,bytes[] calldata nodes,bytes calldata raw) private pure {
        require(nodes.length>0 && nodes.length<=key.length*2,"PROOF_SIZE");
        uint cursor;
        for(uint i=0;i<nodes.length;i++){
            require(cursor<key.length*2 && keccak256(nodes[i])==root,"NODE");
            (root,cursor)=descend(nodes[i],key,cursor);
        }
        require(leaf(raw,key,cursor)==root,"LEAF");
    }
    function roots(uint height,bytes calldata header) private view returns(bytes32 txRoot,bytes32 receiptRoot){
        bytes32 anchor=blockhash(height);
        require(anchor!=0 && keccak256(header)==anchor,"HEADER");
        (uint pos,)=item(header,0);
        for(uint i=0;i<4;i++) (,pos)=item(header,pos);
        (uint start,uint end)=item(header,pos);
        txRoot=bytes32(header[start:end]);
        (start,end)=item(header,end);
        receiptRoot=bytes32(header[start:end]);
    }
    struct Proof {uint height;bytes header;bytes txBytes;bytes receipt;}
    struct MultiProof {
        uint height;bytes header;bytes txBytes;bytes receipt;
        uint index;bytes[] txProof;bytes[] receiptProof;
    }
    function remember(Proof calldata p) public returns(bytes32){
        (bytes32 txRoot,bytes32 receiptRoot)=roots(p.height,p.header);
        require(leaf(p.txBytes,hex"80",0)==txRoot,"TX_ROOT");
        require(leaf(p.receipt,hex"80",0)==receiptRoot,"RECEIPT_ROOT");
        return record(p.txBytes,p.receipt);
    }
    // Permissionless recognition. The existing like and reCAW entry points
    // both reuse authorOf after this call. No stake or token moves here.
    function rememberMulti(MultiProof calldata p) external returns(bytes32){
        (bytes32 txRoot,bytes32 receiptRoot)=roots(p.height,p.header);
        bytes memory key=indexKey(p.index);
        verifyPath(txRoot,key,p.txProof,p.txBytes);
        verifyPath(receiptRoot,key,p.receiptProof,p.receipt);
        return record(p.txBytes,p.receipt);
    }
    function publishedBy(bytes calldata b,uint pos) private view returns(address author){
        (pos,)=item(b,pos);
        uint start;
        (start,pos)=item(b,pos);
        if(address(bytes20(b[start:pos]))!=address(pool))return address(0);
        uint end;
        (pos,end)=item(b,pos);
        if(pos==end)return address(0);
        (start,pos)=item(b,pos);
        if(bytes32(b[start:pos])!=keccak256("Published(uint256,address,string,string,uint256)"))
            return address(0);
        (,pos)=item(b,pos); // indexed username token ID
        (start,pos)=item(b,pos);
        require(pos==end && pos-start==32,"POST_EVENT");
        author=address(uint160(uint256(bytes32(b[start:pos]))));
        require(author!=address(0),"POST_AUTHOR");
    }
    function record(bytes calldata txBytes,bytes calldata b) private returns(bytes32 hash){
        (uint pos,)=item(b,uint8(b[0])<128?1:0);
        require(b[pos]==0x01,"REVERTED");
        for(uint i=0;i<3;i++) (,pos)=item(b,pos);
        uint end;
        (pos,end)=item(b,pos);
        require(pos<end,"NO_LOGS");
        // A transaction hash denotes exactly one post, even with a relayer.
        address author;
        while(pos<end){
            address found=publishedBy(b,pos);
            if(found!=address(0)){
                require(author==address(0),"AMBIGUOUS_POST");
                author=found;
            }
            (,pos)=item(b,pos);
        }
        require(author!=address(0),"NO_POST");
        hash=keccak256(txBytes);
        authorOf[hash]=author;
    }
    function like(string calldata name,bytes32 post,address[] calldata members,Proof calldata proof) external {
        (,address owner)=IRegistry(pool.registry()).lookup(name);
        require(owner==msg.sender,"NFT_OWNER");
        if(authorOf[post]==address(0))require(remember(proof)==post,"TARGET");
        address author=authorOf[post];
        bytes32 identity=keccak256(bytes(name));
        require(author!=msg.sender && !liked[post][identity],"SELF_OR_REPEAT");
        liked[post][identity]=true;
        uint eligible=pool.totalStake()-pool.stakeOf(msg.sender);
        require(eligible>0 && members.length<=32,"NO_POOL");
        IToken token=IToken(pool.token());
        require(token.transferFrom(msg.sender,author,1600 ether));
        uint cumulative; uint paid; address previous;
        for(uint i=0;i<members.length;i++){
            address staker=members[i];
            require(staker>previous && staker!=msg.sender,"MEMBERS");
            previous=staker;
            uint weight=pool.stakeOf(staker);
            require(weight!=0);
            cumulative+=weight;
            uint next=400 ether*cumulative/eligible;
            uint share=next-paid;
            if(share!=0)require(token.transferFrom(msg.sender,staker,share));
            emit Credit(staker,weight,share); paid=next;
        }
        require(cumulative==eligible && paid==400 ether,"INCOMPLETE_POOL");
        emit Liked(post,msg.sender,author,name,eligible);
    }
}
