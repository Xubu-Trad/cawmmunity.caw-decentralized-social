// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

// Disposable Anvil experiment. Separate from the four reviewed runtimes.
// No custody, governor, fee recipient, upgrade path, matching server or oracle.
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

interface IName {
    function authority(uint256 id) external view returns (address, uint256);
    function getApproved(uint256 id) external view returns (address);
    function safeTransferFrom(address from, address to, uint256 id) external;
}
interface IAmounts {
    function registry() external view returns (IName);
    function token() external view returns (IERC20);
    function credit(uint256 id) external view returns (uint256);
    function stake(uint256 id) external view returns (uint256);
    function directEarned(uint256 id) external view returns (uint256);
    function stakingEarned(uint256 id) external view returns (uint256);
}

contract LocalConsent is EIP712, ReentrancyGuard {
    IAmounts public immutable ledger;
    IName public immutable names;
    IERC20 public immutable token;

    // The zero price is an accepted gift. There is no implicit price
    // or allowance based on the review-time balance of a name.
    struct Terms {
        address ledger;
        address registry;
        address currency;
        address sender;
        address recipient;
        uint256 id;
        uint256 epoch;
        uint256 price;
        uint256 creditMin;
        uint256 creditMax;
        uint256 stakeMin;
        uint256 stakeMax;
        uint256 totalMin;
        uint256 totalMax;
        bytes32 history;
        uint256 start;
        uint256 end;
        bytes32 salt;
    }
    bytes32 private constant TYPEHASH = keccak256(
        "Terms(address ledger,address registry,address currency,address sender,address recipient,uint256 id,uint256 epoch,uint256 price,uint256 creditMin,uint256 creditMax,uint256 stakeMin,uint256 stakeMax,uint256 totalMin,uint256 totalMax,bytes32 history,uint256 start,uint256 end,bytes32 salt)"
    );
    mapping(bytes32 => bool) public closed;
    event Cancelled(bytes32 indexed digest, address indexed by);
    event Settled(bytes32 indexed digest, uint256 indexed id, uint256 credit, uint256 principal, uint256 price);

    constructor(IAmounts account) EIP712("CAW isolated settlement", "1") {
        // The pinned TestCaw requires the Sepolia number, even in simulation.
        // Never install on actual Sepolia. Require our exact Anvil genesis.
        require(block.chainid==11155111 && block.number>0 && block.number<=256 &&
            blockhash(0)==0x881bae04f97f2cf9581d7718c2ac6bf326ec5d5d779a0075a377e76aa0cbcc92, "LOCAL_ONLY");
        ledger=account;
        names=account.registry();
        token=account.token();
    }
    function digest(Terms calldata t) public view returns (bytes32) {
        return _hashTypedDataV4(keccak256(abi.encode(TYPEHASH,t)));
    }
    function cancel(Terms calldata t) external nonReentrant {
        require(msg.sender==t.sender || msg.sender==t.recipient,"PARTY");
        bytes32 key=digest(t);
        require(!closed[key],"CLOSED");
        closed[key]=true;
        emit Cancelled(key,msg.sender);
    }
    function _within(uint256 value, uint256 low, uint256 high) private pure returns (bool) {
        return value>=low && value<=high;
    }
    function _read(Terms calldata t) private view returns (uint256 c, uint256 s) {
        c=ledger.credit(t.id); // includes unsettled rewards
        s=ledger.stake(t.id);
        require(_within(c,t.creditMin,t.creditMax),"CREDIT");
        require(_within(s,t.stakeMin,t.stakeMax),"STAKE");
        require(_within(c+s,t.totalMin,t.totalMax),"TOTAL");
        if (t.history!=bytes32(0)) {
            bytes32 earned=keccak256(abi.encode(ledger.directEarned(t.id),ledger.stakingEarned(t.id)));
            require(earned==t.history,"HISTORY");
        }
    }
    function _owner(uint256 id,address expected,uint256 epoch) private view {
        (address who,uint256 current)=names.authority(id);
        require(who==expected && epoch==current,"OWNER_EPOCH");
    }

    // Both EOAs sign the identical, chain- and contract-specific terms. An
    // arbitrary submitter may pay gas. ERC-721 approval alone cannot settle.
    function settle(Terms calldata t, bytes calldata offer, bytes calldata acceptance) external nonReentrant {
        bytes32 key=digest(t);
        require(!closed[key],"CLOSED");
        require(t.ledger==address(ledger) && t.registry==address(names) && t.currency==address(token),"SCOPE");
        require(t.sender!=t.recipient && t.sender.code.length==0 && t.recipient.code.length==0,"EOA_ONLY");
        require(t.end>=t.start && t.end-t.start<=600 && _within(block.timestamp,t.start,t.end),"WINDOW");
        require(ECDSA.recover(key,offer)==t.sender && ECDSA.recover(key,acceptance)==t.recipient,"CONSENT");
        _owner(t.id,t.sender,t.epoch);
        require(names.getApproved(t.id)==address(this),"NAME_APPROVAL");
        (uint256 credit,uint256 principal)=_read(t);
        closed[key]=true;
        if (t.price!=0) {
            uint256 seller=token.balanceOf(t.sender);
            uint256 buyer=token.balanceOf(t.recipient);
            require(token.transferFrom(t.recipient,t.sender,t.price),"PRICE");
            require(token.balanceOf(t.sender)==seller+t.price && token.balanceOf(t.recipient)==buyer-t.price,"PAYMENT");
        }
        names.safeTransferFrom(t.sender,t.recipient,t.id);
        _owner(t.id,t.recipient,t.epoch+1);
        (uint256 delivered,uint256 locked)=_read(t);
        require(credit==delivered && principal==locked,"DELIVERY");
        emit Settled(key,t.id,credit,principal,t.price);
    }
}
