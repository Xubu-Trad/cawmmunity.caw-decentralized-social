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
    mapping(uint256 => uint256) private liquid;
    mapping(uint256 => uint256) public stake;
    // Lifetime receipts belong to the name. They are already included in liquid
    // credit until spent, withdrawn or staked, never an additional claim.
    mapping(uint256 => uint256) public directEarned;
    mapping(uint256 => uint256) private realized;
    uint256 public totalCredit;
    uint256 public totalStake;
    uint256[] private members;
    mapping(uint256 => uint256) private slot;

    // Level zero holds the active names. Each higher node covers a pair of
    // subtrees. Pending rewards belong to the leaves even before a write
    // materializes them. The root grows only at powers of two.
    struct Node {
        uint128 weight;
        uint128 pending;
        uint128 carry;
    }
    mapping(uint256 => mapping(uint256 => Node)) private tree;
    uint256 private height;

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
    event PoolReward(uint256 amount, uint256 eligibleWeight);

    constructor(CawUsernameRegistration selected) {
        require(block.chainid == 1337 || block.chainid == 11155111, "TEST_ONLY");
        registry = selected;
        token = selected.paymentToken();
        require(address(token).codehash == selected.CAW_RUNTIME(), "TOKEN");
    }

    function memberCount() external view returns (uint256) { return members.length; }
    function memberAt(uint256 index) external view returns (uint256) { return members[index]; }

    function credit(uint256 account) external view returns (uint256) {
        return liquid[account] + _pending(account);
    }

    function stakingEarned(uint256 account) external view returns (uint256) {
        return realized[account] + _pending(account);
    }

    function execute(Action calldata a) external nonReentrant {
        _execute(a, new uint256[](0));
    }

    // Exact, unique ownership witness for multi-name wallets. ERC-721 balance
    // plus strictly ordered IDs prevents leaving a second paying name eligible.
    function executeWithNames(Action calldata a, uint256[] calldata owned) external nonReentrant {
        require(a.op >= Op.Publish && owned.length == registry.balanceOf(msg.sender), "OWNED_COUNT");
        for (uint256 i; i < owned.length; ++i) {
            require(i == 0 || owned[i - 1] < owned[i], "OWNED_ORDER");
            require(registry.ownerOf(owned[i]) == msg.sender, "OWNED_NAME");
        }
        _execute(a, owned);
    }

    function _execute(Action calldata a, uint256[] memory owned) private {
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
            liquid[a.account] += a.amount;
            totalCredit += a.amount;
            // Keep each pending amount and weight within 128 bits. Even the
            // full supply of the local CAW token fits within this bound.
            require(totalCredit + totalStake <= type(uint128).max, "CAPACITY");
        } else if (a.op == Op.Unstake) {
            stake[a.account] -= a.amount;
            totalStake -= a.amount;
            uint256 index = slot[a.account];
            _setWeight(index, stake[a.account]);
            if (stake[a.account] == 0) {
                uint256 last = members.length - 1;
                if (index != last) {
                    uint256 moved = members[last];
                    _setWeight(last, 0);
                    members[index] = moved;
                    slot[moved] = index;
                    _setWeight(index, stake[moved]);
                }
                members.pop();
                delete slot[a.account];
            }
            liquid[a.account] += a.amount;
            totalCredit += a.amount;
        } else {
            // Insufficient credit reverts before spending even if the owner has wallet funds.
            if (stake[a.account] != 0) _settle(slot[a.account]);
            liquid[a.account] -= a.amount;
            if (a.op == Op.Withdraw) {
                totalCredit -= a.amount;
                uint256 beforeVault = token.balanceOf(address(this));
                uint256 beforeOwner = token.balanceOf(owner);
                require(token.transfer(owner, a.amount), "WITHDRAW");
                require(token.balanceOf(address(this)) + a.amount == beforeVault &&
                    token.balanceOf(owner) == beforeOwner + a.amount, "OUT_DELTA");
            } else if (a.op == Op.Stake) {
                if (stake[a.account] == 0) {
                    if (members.length == (uint256(1) << height)) {
                        ++height;
                        tree[height][0].weight = uint128(totalStake);
                    }
                    slot[a.account] = members.length;
                    members.push(a.account);
                }
                totalCredit -= a.amount;
                stake[a.account] += a.amount;
                totalStake += a.amount;
                _setWeight(slot[a.account], stake[a.account]);
            } else {
                _social(a, owner, owned);
            }
        }
        (address finalOwner, uint256 finalEpoch) = registry.authority(a.account);
        require(finalOwner == owner && finalEpoch == epoch, "CHANGED");
        require(token.balanceOf(address(this)) >= totalCredit + totalStake, "BACKING");
        emit Applied(a.account, epoch, a.op, a.amount, a.target, a.targetEpoch);
    }

    function _social(Action calldata a, address owner, uint256[] memory owned) private {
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
            liquid[target] += direct;
            directEarned[target] += direct;
            emit Paid(target, direct, false);
        }
        _distribute(a.account, owner, a.amount - direct, owned);
    }

    // Project the same integer split as _settle without writing either child.
    function _pending(uint256 account) private view returns (uint256 value) {
        if (stake[account] == 0) return 0;
        uint256 index = slot[account];
        for (uint256 level = height; level > 0; --level) {
            Node storage parent = tree[level][index >> level];
            value += parent.pending;
            if (value == 0) continue;
            uint256 child = index >> (level - 1);
            uint256 leftWeight = tree[level - 1][child & ~uint256(1)].weight;
            uint256 left = (value * leftWeight + parent.carry) / parent.weight;
            value = child % 2 == 0 ? left : value - left;
        }
        value += tree[0][index].pending;
    }

    // Push only along the changed path. Keep each branch's division remainder
    // while weights are stable, so withdrawal timing cannot change rounding.
    function _settle(uint256 index) private {
        for (uint256 level = height; level > 0; --level) {
            uint256 branch = index >> level;
            Node storage parent = tree[level][branch];
            uint256 amount = parent.pending;
            if (amount == 0) continue;
            Node storage left = tree[level - 1][branch * 2];
            uint256 scaled = amount * left.weight + parent.carry;
            uint128 share = uint128(scaled / parent.weight);
            parent.carry = uint128(scaled % parent.weight);
            parent.pending = 0;
            if (share != 0) left.pending += share;
            if (share != amount) tree[level - 1][branch * 2 + 1].pending += uint128(amount - share);
        }
        Node storage leaf = tree[0][index];
        if (leaf.pending == 0) return;
        uint256 account = members[index];
        liquid[account] += leaf.pending;
        realized[account] += leaf.pending;
        leaf.pending = 0;
    }

    function _setWeight(uint256 index, uint256 weight) private {
        _settle(index);
        uint256 previous = tree[0][index].weight;
        for (uint256 level; level <= height; ++level) {
            Node storage node = tree[level][index >> level];
            node.weight = uint128(uint256(node.weight) - previous + weight);
            node.carry = 0;
        }
    }

    function _distribute(uint256 payer, address owner, uint256 amount, uint256[] memory owned) private {
        if (owned.length == 0) {
            uint256 count = registry.balanceOf(owner);
            owned = new uint256[](count);
            owned[0] = payer;
            // Older contract wallets lack an ownership witness. Only this
            // multi-name compatibility path needs to discover other stakes.
            uint256 found = 1;
            for (uint256 i; found < count && i < members.length; ++i) {
                uint256 account = members[i];
                if (account != payer && registry.ownerOf(account) == owner) owned[found++] = account;
            }
            _allocate(owned, found, amount);
        } else {
            _allocate(owned, owned.length, amount);
        }
    }

    function _allocate(uint256[] memory owned, uint256 count, uint256 amount) private {
        for (uint256 i; i < count; ++i) {
            if (stake[owned[i]] != 0) _setWeight(slot[owned[i]], 0);
        }
        Node storage root = tree[height][0];
        require(root.weight > 0, "NO_ELIGIBLE_STAKE");
        root.pending += uint128(amount);
        emit PoolReward(amount, root.weight);
        for (uint256 i; i < count; ++i) {
            if (stake[owned[i]] != 0) _setWeight(slot[owned[i]], stake[owned[i]]);
        }
        assert(root.weight == totalStake);
    }
}
