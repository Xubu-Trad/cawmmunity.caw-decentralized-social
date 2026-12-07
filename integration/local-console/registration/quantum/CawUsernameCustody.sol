// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {CawPostQuantumCustody} from "./CawPostQuantumCustody.sol";
import {CawUsernameRegistration} from "../CawUsernameRegistration.sol";
import {PaidLikes} from "../PaidLikes.sol";
import {StakedNamePosts} from "../StakedNamePosts.sol";
import {IERC721Receiver} from "@openzeppelin/contracts/token/ERC721/IERC721Receiver.sol";

/// Disposable candidate. Both ownership operations share the CAW transfer nonce.
contract CawUsernameCustody is CawPostQuantumCustody, IERC721Receiver {
    CawUsernameRegistration public immutable registry;
    StakedNamePosts public immutable posts;
    PaidLikes public immutable likes;
    uint256 private constant LIKE_FEE = 2000 ether;
    bytes32 private constant LIKE = keccak256(
        "CommunityCawLikeV1(uint256 chainId,address custody,address registry,uint256 nonce,address likes,uint256 tokenId,uint256 epoch,bytes32 post,uint256 fee)"
    );
    bytes32 private constant POST = keccak256(
        "CommunityCawPostV1(uint256 chainId,address custody,address registry,uint256 nonce,address posts,uint256 tokenId,uint256 epoch,bytes32 bodyHash,uint256 fee)"
    );
    bytes32 private constant REGISTER = keccak256(
        "CommunityCawRegisterV1(uint256 chainId,address custody,address registry,uint256 nonce,bytes32 nameHash,uint256 fee)"
    );
    bytes32 private constant MOVE = keccak256(
        "CommunityCawMoveNameV1(uint256 chainId,address custody,address registry,uint256 nonce,uint256 tokenId,uint256 epoch,address recipient)"
    );

    constructor(bytes memory publicKey, CawUsernameRegistration selected, StakedNamePosts publication, PaidLikes reactions) CawPostQuantumCustody(publicKey) {
        if (address(selected.paymentToken()) != address(CAW)) revert WrongFixture();
        if (address(publication.registry()) != address(selected) || address(publication.token()) != address(CAW))
            revert WrongFixture();
        registry = selected;
        if (address(reactions.pool()) != address(publication)) revert WrongFixture();
        posts = publication;
        likes = reactions;
    }

    function register(string calldata name, uint256 fee, bytes calldata key, bytes calldata sig) external {
        bytes32 digest = keccak256(abi.encode(REGISTER,block.chainid,address(this),registry,nonce,keccak256(bytes(name)),fee));
        _authorize(digest,key,sig);
        if (registry.quote(name) != fee || !CAW.approve(address(registry),fee)) revert TransferFailed();
        registry.register(name);
        if (CAW.allowance(address(this),address(registry)) != 0) revert TransferFailed();
    }

    function transferUsername(uint256 tokenId, address recipient, bytes calldata key, bytes calldata sig) external {
        (address owner,uint256 epoch) = registry.authority(tokenId);
        if (owner != address(this)) revert InvalidAuthorization();
        bytes32 digest = keccak256(abi.encode(MOVE,block.chainid,address(this),registry,nonce,tokenId,epoch,recipient));
        _authorize(digest,key,sig);
        registry.safeTransferFrom(address(this),recipient,tokenId);
    }

    function publish(string calldata name, string calldata body, bytes calldata key, bytes calldata sig) external {
        uint256 tokenId = uint256(keccak256(bytes(name)));
        (address owner,uint256 epoch) = registry.authority(tokenId);
        if (owner != address(this)) revert InvalidAuthorization();
        uint256 fee = posts.FEE();
        bytes32 digest = keccak256(abi.encode(POST,block.chainid,address(this),registry,nonce,posts,
            tokenId,epoch,keccak256(bytes(body)),fee));
        _authorize(digest,key,sig);
        if (!CAW.approve(address(posts),fee)) revert TransferFailed();
        posts.publish(name,body);
        if (CAW.allowance(address(this),address(posts)) != 0) revert TransferFailed();
    }

    function like(string calldata name, bytes32 post, address[] calldata members, PaidLikes.Proof calldata proof,
        bytes calldata key, bytes calldata signature) external {
        uint256 tokenId = uint256(keccak256(bytes(name)));
        (address owner,uint256 epoch) = registry.authority(tokenId);
        if (owner != address(this)) revert InvalidAuthorization();
        bytes32 digest = keccak256(abi.encode(LIKE,block.chainid,address(this),registry,nonce,likes,
            tokenId,epoch,post,LIKE_FEE));
        _authorize(digest,key,signature);
        if (!CAW.approve(address(likes),LIKE_FEE)) revert TransferFailed();
        likes.like(name,post,members,proof);
        if (CAW.allowance(address(this),address(likes)) != 0) revert TransferFailed();
    }

    function onERC721Received(address,address,uint256,bytes calldata) external view returns (bytes4) {
        if (msg.sender != address(registry)) revert WrongFixture();
        return IERC721Receiver.onERC721Received.selector;
    }
}
