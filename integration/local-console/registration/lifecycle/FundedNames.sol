// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {CawUsernameRegistration} from "registration/CawUsernameRegistration.sol";
import {LocalText} from "LocalText.sol";

/// Local funded account for the Anvil portal and isolated test-token trial.
/// Only new publications made here belong to this ledger.
contract FundedNames is ReentrancyGuard, LocalText {
    CawUsernameRegistration public immutable registry;
    IERC20 public immutable token;
    mapping(uint256 => uint256) public credit;
    mapping(uint256 => uint256) public stake;
    // Lifetime receipts belong to the name. They are already included in liquid
    // credit until spent, withdrawn or staked, never an additional claim.
    mapping(uint256 => uint256) public directEarned;
    mapping(uint256 => uint256) public stakingEarned;
    uint256 public totalCredit;
    uint256 public totalStake;
    uint256[] private members;

    enum Op { Deposit, Withdraw, Stake, Unstake, Publish, Like, ReCAW, Follow }
    struct Action {
        Op op;
        uint256 account;
        uint256 epoch;
        uint256 amount;
        bytes32 target;
        uint256 targetEpoch;
        string body;
    }
    struct Author {
        uint256 account;
        address writer;
        uint256 epoch;
    }
    uint256 public sequence;
    mapping(bytes32 => Author) public authors;
    mapping(uint256 => mapping(bytes32 => bool)) public liked;
    mapping(uint256 => mapping(bytes32 => bool)) public reposted;
    mapping(uint256 => mapping(uint256 => bool)) public following;
    event Publish(bytes32 indexed post, uint256 indexed account, address indexed writer, uint256 epoch, string body);
    event Applied(uint256 indexed account, uint256 epoch, Op op, uint256 amount, bytes32 target, uint256 targetEpoch);
    event Paid(uint256 indexed recipient, uint256 amount, bool staking);

    constructor(CawUsernameRegistration selected) {
        require(block.chainid == 1337 || block.chainid == 11155111, "TEST_ONLY");
        registry = selected;
        token = selected.paymentToken();
        require(address(token).codehash == selected.CAW_RUNTIME(), "TOKEN");
    }

    function memberCount() external view returns (uint256) { return members.length; }
    function memberAt(uint256 index) external view returns (uint256) { return members[index]; }

    function execute(Action calldata a) external nonReentrant {
        (address owner, uint256 epoch) = registry.authority(a.account);
        require(owner == msg.sender && epoch == a.epoch, "OWNER_EPOCH");
        require(a.amount > 0, "AMOUNT");
        if (a.op != Op.Publish) require(bytes(a.body).length == 0, "BODY");
        if (a.op <= Op.Publish) require(a.target == 0 && a.targetEpoch == 0, "TARGET");

        if (a.op == Op.Deposit) {
            uint256 beforeVault = token.balanceOf(address(this));
            uint256 beforeOwner = token.balanceOf(owner);
            require(token.transferFrom(owner, address(this), a.amount), "DEPOSIT");
            require(token.balanceOf(address(this)) == beforeVault + a.amount &&
                token.balanceOf(owner) + a.amount == beforeOwner, "IN_DELTA");
            credit[a.account] += a.amount;
            totalCredit += a.amount;
        } else if (a.op == Op.Unstake) {
            stake[a.account] -= a.amount;
            totalStake -= a.amount;
            if (stake[a.account] == 0) {
                for (uint256 i; i < members.length; ++i) {
                    if (members[i] == a.account) {
                        members[i] = members[members.length - 1];
                        members.pop();
                        break;
                    }
                }
            }
            credit[a.account] += a.amount;
            totalCredit += a.amount;
        } else {
            // Insufficient credit reverts before spending even if the owner has wallet funds.
            credit[a.account] -= a.amount;
            if (a.op == Op.Withdraw) {
                totalCredit -= a.amount;
                uint256 beforeVault = token.balanceOf(address(this));
                uint256 beforeOwner = token.balanceOf(owner);
                require(token.transfer(owner, a.amount), "WITHDRAW");
                require(token.balanceOf(address(this)) + a.amount == beforeVault &&
                    token.balanceOf(owner) == beforeOwner + a.amount, "OUT_DELTA");
            } else if (a.op == Op.Stake) {
                if (stake[a.account] == 0) {
                    require(members.length < 32, "POOL_FULL");
                    members.push(a.account);
                }
                totalCredit -= a.amount;
                stake[a.account] += a.amount;
                totalStake += a.amount;
                require(totalStake <= type(uint128).max, "WEIGHT");
            } else {
                _social(a, owner);
            }
        }
        (address finalOwner, uint256 finalEpoch) = registry.authority(a.account);
        require(finalOwner == owner && finalEpoch == epoch, "CHANGED");
        require(token.balanceOf(address(this)) >= totalCredit + totalStake, "BACKING");
        emit Applied(a.account, epoch, a.op, a.amount, a.target, a.targetEpoch);
    }

    function _social(Action calldata a, address owner) private {
        uint256 direct;
        if (a.op == Op.Publish) {
            require(a.amount == 5000 ether, "POST_FEE");
            _validateUtf8Text(bytes(a.body));
            bytes32 post = keccak256(abi.encode(block.chainid, address(this), ++sequence,
                a.account, a.epoch, keccak256(bytes(a.body))));
            authors[post] = Author(a.account, owner, a.epoch);
            emit Publish(post, a.account, owner, a.epoch, a.body);
        } else {
            uint256 target;
            if (a.op == Op.Follow) {
                target = uint256(a.target);
                require(a.amount == 30000 ether && !following[a.account][target], "FOLLOW");
                following[a.account][target] = true;
                direct = 24000 ether;
            } else {
                Author storage author = authors[a.target];
                require(author.writer != address(0), "UNKNOWN_POST");
                target = author.account;
                if (a.op == Op.Like) {
                    require(a.amount == 2000 ether && !liked[a.account][a.target], "LIKE");
                    liked[a.account][a.target] = true;
                    direct = 1600 ether;
                } else {
                    require(a.amount == 4000 ether && !reposted[a.account][a.target], "RECAW");
                    reposted[a.account][a.target] = true;
                    direct = 2000 ether;
                }
            }
            (address recipient, uint256 epoch) = registry.authority(target);
            require(recipient != owner && epoch == a.targetEpoch, "TARGET_OWNER_EPOCH");
            credit[target] += direct;
            directEarned[target] += direct;
            emit Paid(target, direct, false);
        }
        _distribute(owner, a.amount - direct);
    }

    // Retain the bounded research pool and exclude all names currently held by the payer.
    function _distribute(address owner, uint256 amount) private {
        uint256 eligible;
        uint256[] memory ids = members;
        for (uint256 i; i < ids.length; ++i) {
            if (registry.ownerOf(ids[i]) != owner) eligible += stake[ids[i]];
        }
        require(eligible > 0, "NO_ELIGIBLE_STAKE");
        uint256 cumulative;
        uint256 paid;
        for (uint256 i; i < ids.length; ++i) {
            uint256 account = ids[i];
            if (registry.ownerOf(account) == owner) continue;
            cumulative += stake[account];
            uint256 next = amount * cumulative / eligible;
            credit[account] += next - paid;
            stakingEarned[account] += next - paid;
            emit Paid(account, next - paid, true);
            paid = next;
        }
        assert(paid == amount);
    }
}
