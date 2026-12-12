// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/// Sepolia test asset only. No real CAW, redemption rights or privileged issuer.
contract TestCaw is ERC20 {
    uint256 public constant CLAIM_AMOUNT = 2_000_000_000_000 ether;
    uint256 public constant CLAIM_LIMIT = 10_000;
    uint256 public claims;
    mapping(address => bool) public claimed;

    error AlreadyClaimed();
    error ClaimsExhausted();

    constructor() ERC20("Sepolia Test CAW", "tCAW") {
        require(block.chainid == 11155111, "TEST_CHAIN_ONLY");
        _mint(address(this), CLAIM_AMOUNT * CLAIM_LIMIT);
    }

    /// One grant per caller, including contracts. Returning tokens cannot reopen grants.
    function claim() external {
        if (claimed[msg.sender]) revert AlreadyClaimed();
        if (claims == CLAIM_LIMIT) revert ClaimsExhausted();
        claimed[msg.sender] = true;
        claims++;
        _transfer(address(this), msg.sender, CLAIM_AMOUNT);
    }
}
