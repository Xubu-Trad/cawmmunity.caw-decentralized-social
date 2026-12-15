// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

// A deliberately non-delivering test double. Only the negative-control
// cases use it. It reports failure *after* seeing the exact payment.
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
contract Declined {
    IERC20 public immutable token;
    address private immutable seller;
    address private immutable purchaser;
    uint256 private immutable original;
    uint256 private immutable price;
    address public delegate;
    bool private sent;
    bool private immutable changed;

    constructor(IERC20 currency,address from,address buyer,uint256 cost,bool reportChange) {
        token=currency;
        seller=from;
        purchaser=buyer;
        price=cost;
        original=currency.balanceOf(from);
        changed=reportChange;
    }
    function registry() external view returns (address) {return address(this);}
    function choose(address test) external {
        require(msg.sender==seller && delegate==address(0));
        delegate=test;
    }
    function authority(uint256) external view returns(address,uint256) {
        return sent?(purchaser,uint256(2)):(seller,uint256(1));
    }
    function getApproved(uint256) external view returns(address){return delegate;}
    function credit(uint256) external view returns(uint256){return sent?21:20;}
    function stake(uint256) external pure returns(uint256){return 5;}
    function safeTransferFrom(address from,address to,uint256) external {
        require(msg.sender==delegate && from==seller && to==purchaser);
        require(token.balanceOf(seller)==original+price,"PAYMENT_NOT_VISIBLE");
        require(changed,"DECLINED_AFTER_PAYMENT");
        sent=true;
    }
}
