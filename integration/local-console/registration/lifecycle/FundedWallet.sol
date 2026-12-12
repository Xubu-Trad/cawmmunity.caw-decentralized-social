// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {IERC721Receiver} from "@openzeppelin/contracts/token/ERC721/IERC721Receiver.sol";
import {CawPostQuantumCustody} from "registration/quantum/CawPostQuantumCustody.sol";
import {CawUsernameRegistration} from "registration/CawUsernameRegistration.sol";
import {FundedNames} from "./FundedNames.sol";

/// Disposable ML-DSA-65 wallet for a single immutable funded-name ledger.
contract FundedWallet is CawPostQuantumCustody, IERC721Receiver {
    FundedNames public immutable ledger;
    CawUsernameRegistration public immutable registry;
    bytes32 private constant OPERATION = keccak256(
        "FundedNameTrialV1(bytes32 domain,uint256 chainId,address wallet,address registry,address ledger,address token,uint256 nonce,bytes32 operationHash,uint256 validAfter,uint256 deadline)"
    );

    constructor(bytes memory key, bytes32 domain, FundedNames selected)
        CawPostQuantumCustody(key, domain, address(selected.token()))
    {
        ledger = selected;
        registry = selected.registry();
        if (address(registry.paymentToken()) != address(CAW)) revert WrongFixture();
    }

    function _permit(bytes32 operationHash, uint256 start, uint256 end,
        bytes calldata key, bytes calldata signature) private
    {
        _checkWindow(start, end);
        bytes32 digest = keccak256(abi.encode(OPERATION, deploymentDomain, block.chainid,
            address(this), registry, ledger, CAW, nonce, operationHash, start, end));
        _authorize(digest, key, signature);
    }

    function register(string calldata name, uint256 fee, uint256 start, uint256 end,
        bytes calldata key, bytes calldata signature) external
    {
        _permit(keccak256(abi.encode(this.register.selector, name, fee)), start, end, key, signature);
        if (registry.quote(name) != fee || !CAW.approve(address(registry), fee)) revert TransferFailed();
        registry.register(name);
        if (CAW.allowance(address(this), address(registry)) != 0) revert TransferFailed();
    }

    function execute(FundedNames.Action calldata action, uint256 start, uint256 end,
        bytes calldata key, bytes calldata signature) external
    {
        _permit(keccak256(abi.encode(this.execute.selector, action)), start, end, key, signature);
        if (action.op == FundedNames.Op.Deposit &&
            !CAW.approve(address(ledger), action.amount)) revert TransferFailed();
        ledger.execute(action);
        if (CAW.allowance(address(this), address(ledger)) != 0) revert TransferFailed();
    }

    function move(uint256 account, uint256 epoch, address recipient, uint256 start, uint256 end,
        bytes calldata key, bytes calldata signature) external
    {
        _permit(keccak256(abi.encode(this.move.selector, account, epoch, recipient)), start, end, key, signature);
        (address owner, uint256 currentEpoch) = registry.authority(account);
        require(owner == address(this) && epoch == currentEpoch, "OWNER_EPOCH");
        registry.safeTransferFrom(address(this), recipient, account);
    }

    function onERC721Received(address, address, uint256, bytes calldata) external view returns (bytes4) {
        if (msg.sender != address(registry)) revert WrongFixture();
        return IERC721Receiver.onERC721Received.selector;
    }
}
