// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/// Disposable registration rehearsal only. No real CAW or redemption rights.
contract TestCaw is ERC20 {
    constructor(address tester) ERC20("Test CAW", "tCAW") {
        require(block.chainid == 11155111, "TEST_CHAIN_ONLY");
        _mint(tester, 2_000_000 ether);
    }
}
