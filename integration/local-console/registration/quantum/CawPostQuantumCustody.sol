// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {MLDSA} from "mldsa-solidity/src/MLDSA.sol";
import {ML_DSA_65} from "mldsa-solidity/src/IMLDSAVerifier.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

/// Disposable-chain research fixture. Isolates CAW spend authorization from the gas payer.
contract CawPostQuantumCustody {
    IERC20 public constant CAW = IERC20(0xf3b9569F82B18aEf890De263B84189bd33EBe452);
    bytes32 public immutable keyHash;
    bytes32 public immutable deploymentDomain;
    uint256 public nonce;
    bytes32 private constant TRANSFER = keccak256(
        "CommunityCawTransferV4(bytes32 deploymentDomain,uint256 chainId,address custody,address token,uint256 nonce,address recipient,uint256 amount,uint256 validAfter,uint256 deadline)"
    );

    error WrongFixture();
    error InvalidAuthorization();
    error TransferFailed();
    error AuthorizationExpired();

    constructor(bytes memory publicKey, bytes32 domain) {
        if (domain == bytes32(0)) revert WrongFixture();
        deploymentDomain = domain;
        if (block.chainid != 1337 || publicKey.length != 1952 ||
            address(CAW).codehash != 0x6ee560d3e6b1f881a8711e0be0b30a0e8e0cf8b915ce8f75ea05002126c94256)
            revert WrongFixture();
        keyHash = keccak256(publicKey);
    }

    function transferDigest(address recipient, uint256 amount, uint256 validAfter, uint256 deadline) public view returns (bytes32) {
        return keccak256(abi.encode(TRANSFER, deploymentDomain, block.chainid, address(this), address(CAW), nonce, recipient, amount, validAfter, deadline));
    }

    uint256 public constant MAX_AUTHORIZATION_LIFETIME = 1 days;
    error InvalidAuthorizationWindow();
    error AuthorizationNotYetValid();

    function _checkWindow(uint256 validAfter, uint256 deadline) internal view {
        if (deadline < validAfter || deadline - validAfter > MAX_AUTHORIZATION_LIFETIME)
            revert InvalidAuthorizationWindow();
        if (block.timestamp < validAfter) revert AuthorizationNotYetValid();
        if (block.timestamp > deadline) revert AuthorizationExpired();
    }

    function _authorize(bytes32 digest, bytes calldata publicKey, bytes calldata signature) internal {
        if (keccak256(publicKey) != keyHash ||
            !MLDSA.verify(ML_DSA_65, publicKey, abi.encodePacked(digest), signature))
            revert InvalidAuthorization();
        ++nonce;
    }

    function transfer(address recipient, uint256 amount, uint256 validAfter, uint256 deadline, bytes calldata publicKey, bytes calldata signature) external {
        _checkWindow(validAfter, deadline);
        _authorize(transferDigest(recipient, amount, validAfter, deadline), publicKey, signature);
        if (!CAW.transfer(recipient, amount)) revert TransferFailed();
    }
}
