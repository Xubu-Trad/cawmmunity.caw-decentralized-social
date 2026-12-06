// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {CawPostQuantumCustody} from "./CawPostQuantumCustody.sol";
import {CawUsernameRegistration} from "../CawUsernameRegistration.sol";
import {IERC721Receiver} from "@openzeppelin/contracts/token/ERC721/IERC721Receiver.sol";

/// Disposable candidate. Both ownership operations share the CAW transfer nonce.
contract CawUsernameCustody is CawPostQuantumCustody, IERC721Receiver {
    CawUsernameRegistration public immutable registry;
    bytes32 private constant REGISTER = keccak256(
        "CommunityCawRegisterV1(uint256 chainId,address custody,address registry,uint256 nonce,bytes32 nameHash,uint256 fee)"
    );
    bytes32 private constant MOVE = keccak256(
        "CommunityCawMoveNameV1(uint256 chainId,address custody,address registry,uint256 nonce,uint256 tokenId,uint256 epoch,address recipient)"
    );

    constructor(bytes memory publicKey, CawUsernameRegistration selected) CawPostQuantumCustody(publicKey) {
        if (address(selected.paymentToken()) != address(CAW)) revert WrongFixture();
        registry = selected;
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

    function onERC721Received(address,address,uint256,bytes calldata) external view returns (bytes4) {
        if (msg.sender != address(registry)) revert WrongFixture();
        return IERC721Receiver.onERC721Received.selector;
    }
}
