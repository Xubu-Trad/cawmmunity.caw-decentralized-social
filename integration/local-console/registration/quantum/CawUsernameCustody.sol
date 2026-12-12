// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {CawPostQuantumCustody} from "./CawPostQuantumCustody.sol";
import {CawUsernameRegistration} from "../CawUsernameRegistration.sol";
import {PaidReCAWs} from "../PaidReCAWs.sol";
import {PaidFollows} from "../PaidFollows.sol";
import {PaidLikes} from "../PaidLikes.sol";
import {StakedNamePosts} from "../StakedNamePosts.sol";
import {IERC721Receiver} from "@openzeppelin/contracts/token/ERC721/IERC721Receiver.sol";

/// Disposable candidate. All username and social actions share the CAW transfer nonce and deployment domain.
contract CawUsernameCustody is CawPostQuantumCustody, IERC721Receiver {
    CawUsernameRegistration public immutable registry;
    StakedNamePosts public immutable posts;
    PaidLikes public immutable likes;
    PaidFollows public immutable follows;
    uint256 private constant FOLLOW_FEE = 30000 ether;
    bytes32 private constant FOLLOW = keccak256("CommunityCawFollowV4(bytes32 deploymentDomain,uint256 chainId,address custody,address registry,uint256 nonce,address follows,uint256 tokenId,uint256 epoch,uint256 targetId,address reviewedOwner,uint256 targetEpoch,uint256 fee,uint256 validAfter,uint256 deadline)");
    PaidReCAWs public immutable recaws;
    uint256 private constant RECAW_FEE = 4000 ether;
    bytes32 private constant RECAW = keccak256(
        "CommunityCawReCAWV4(bytes32 deploymentDomain,uint256 chainId,address custody,address registry,uint256 nonce,address recaws,uint256 tokenId,uint256 epoch,bytes32 post,uint256 fee,uint256 validAfter,uint256 deadline)"
    );
    uint256 private constant LIKE_FEE = 2000 ether;
    bytes32 private constant LIKE = keccak256(
        "CommunityCawLikeV4(bytes32 deploymentDomain,uint256 chainId,address custody,address registry,uint256 nonce,address likes,uint256 tokenId,uint256 epoch,bytes32 post,uint256 fee,uint256 validAfter,uint256 deadline)"
    );
    bytes32 private constant POST = keccak256(
        "CommunityCawPostV4(bytes32 deploymentDomain,uint256 chainId,address custody,address registry,uint256 nonce,address posts,uint256 tokenId,uint256 epoch,bytes32 bodyHash,uint256 fee,uint256 validAfter,uint256 deadline)"
    );
    bytes32 private constant REGISTER = keccak256(
        "CommunityCawRegisterV4(bytes32 deploymentDomain,uint256 chainId,address custody,address registry,uint256 nonce,bytes32 nameHash,uint256 fee,uint256 validAfter,uint256 deadline)"
    );
    bytes32 private constant MOVE = keccak256(
        "CommunityCawMoveNameV4(bytes32 deploymentDomain,uint256 chainId,address custody,address registry,uint256 nonce,uint256 tokenId,uint256 epoch,address recipient,uint256 validAfter,uint256 deadline)"
    );

    constructor(bytes memory publicKey, bytes32 domain, CawUsernameRegistration selected, StakedNamePosts publication, PaidLikes reactions, PaidReCAWs reposts, PaidFollows following) CawPostQuantumCustody(publicKey,domain) {
        if (address(selected.paymentToken()) != address(CAW)) revert WrongFixture();
        if (address(publication.registry()) != address(selected) || address(publication.token()) != address(CAW))
            revert WrongFixture();
        registry = selected;
        if (address(reactions.pool()) != address(publication)) revert WrongFixture();
        posts = publication;
        likes = reactions;
        if (address(reposts.source()) != address(reactions)) revert WrongFixture();
        recaws = reposts;
        if (address(following.pool()) != address(publication)) revert WrongFixture();
        follows = following;
    }

    function register(string calldata name, uint256 fee, uint256 validAfter, uint256 deadline, bytes calldata key, bytes calldata sig) external {
        _checkWindow(validAfter, deadline);
        bytes32 digest = keccak256(abi.encode(REGISTER,deploymentDomain,block.chainid,address(this),registry,nonce,keccak256(bytes(name)),fee,validAfter,deadline));
        _authorize(digest,key,sig);
        if (registry.quote(name) != fee || !CAW.approve(address(registry),fee)) revert TransferFailed();
        registry.register(name);
        if (CAW.allowance(address(this),address(registry)) != 0) revert TransferFailed();
    }

    function transferUsername(uint256 tokenId, address recipient, uint256 validAfter, uint256 deadline, bytes calldata key, bytes calldata sig) external {
        _checkWindow(validAfter, deadline);
        (address owner,uint256 epoch) = registry.authority(tokenId);
        if (owner != address(this)) revert InvalidAuthorization();
        bytes32 digest = keccak256(abi.encode(MOVE,deploymentDomain,block.chainid,address(this),registry,nonce,tokenId,epoch,recipient,validAfter,deadline));
        _authorize(digest,key,sig);
        registry.safeTransferFrom(address(this),recipient,tokenId);
    }

    function publish(string calldata name, string calldata body, uint256 validAfter, uint256 deadline, bytes calldata key, bytes calldata sig) external {
        _checkWindow(validAfter, deadline);
        uint256 tokenId = uint256(keccak256(bytes(name)));
        (address owner,uint256 epoch) = registry.authority(tokenId);
        if (owner != address(this)) revert InvalidAuthorization();
        uint256 fee = posts.FEE();
        bytes32 digest = keccak256(abi.encode(POST,deploymentDomain,block.chainid,address(this),registry,nonce,posts,
            tokenId,epoch,keccak256(bytes(body)),fee,validAfter,deadline));
        _authorize(digest,key,sig);
        if (!CAW.approve(address(posts),fee)) revert TransferFailed();
        posts.publish(name,body);
        if (CAW.allowance(address(this),address(posts)) != 0) revert TransferFailed();
    }

    function like(string calldata name, bytes32 post, address[] calldata members, PaidLikes.Proof calldata proof,
        uint256 validAfter, uint256 deadline, bytes calldata key, bytes calldata signature) external {
        _approveReaction(LIKE,address(likes),LIKE_FEE,name,post,validAfter,deadline,key,signature);
        likes.like(name,post,members,proof);
        if (CAW.allowance(address(this),address(likes)) != 0) revert TransferFailed();
    }

    function recaw(string calldata name, bytes32 post, address[] calldata members, PaidLikes.Proof calldata proof,
        uint256 validAfter, uint256 deadline, bytes calldata key, bytes calldata signature) external {
        _approveReaction(RECAW,address(recaws),RECAW_FEE,name,post,validAfter,deadline,key,signature);
        recaws.recaw(name,post,members,proof);
        if (CAW.allowance(address(this),address(recaws)) != 0) revert TransferFailed();
    }

    function follow(string calldata name, string calldata target, address reviewedOwner,
        address[] calldata members, uint256 validAfter, uint256 deadline, bytes calldata key, bytes calldata signature) external {
        _checkWindow(validAfter, deadline);
        bytes32 digest = followDigest(name,target,reviewedOwner,validAfter,deadline);
        _authorize(digest,key,signature);
        if (!CAW.approve(address(follows),FOLLOW_FEE)) revert TransferFailed();
        follows.follow(name,target,reviewedOwner,members);
        if (CAW.allowance(address(this),address(follows)) != 0) revert TransferFailed();
    }

    function followDigest(string memory name, string memory target, address reviewedOwner, uint256 validAfter, uint256 deadline) public view returns (bytes32) {
        uint256 tokenId = uint256(keccak256(bytes(name)));
        uint256 targetId = uint256(keccak256(bytes(target)));
        (address owner,uint256 epoch) = registry.authority(tokenId);
        (address recipient,uint256 targetEpoch) = registry.authority(targetId);
        if (owner != address(this) || recipient != reviewedOwner) revert InvalidAuthorization();
        return keccak256(abi.encode(FOLLOW,deploymentDomain,block.chainid,address(this),registry,nonce,
            follows,tokenId,epoch,targetId,recipient,targetEpoch,FOLLOW_FEE,validAfter,deadline));
    }

    function _approveReaction(bytes32 action,address spender,uint256 fee,string calldata name,bytes32 post,
        uint256 validAfter, uint256 deadline,bytes calldata key,bytes calldata signature) private {
        _checkWindow(validAfter, deadline);
        uint256 tokenId = uint256(keccak256(bytes(name)));
        (address owner,uint256 epoch) = registry.authority(tokenId);
        if (owner != address(this)) revert InvalidAuthorization();
        bytes32 digest = keccak256(abi.encode(action,deploymentDomain,block.chainid,address(this),registry,nonce,spender,
            tokenId,epoch,post,fee,validAfter,deadline));
        _authorize(digest,key,signature);
        if (!CAW.approve(spender,fee)) revert TransferFailed();
    }

    function onERC721Received(address,address,uint256,bytes calldata) external view returns (bytes4) {
        if (msg.sender != address(registry)) revert WrongFixture();
        return IERC721Receiver.onERC721Received.selector;
    }
}
