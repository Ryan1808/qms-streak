// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

/// @title QMS Streak
/// @notice Daily on-chain check-in with streaks, badges and a public leaderboard.
///         No fees, no payments, no token custody: checkIn() only records activity.
contract QMSStreak {
    struct Stats {
        uint32 currentStreak; // streak as of the last check-in
        uint32 longestStreak;
        uint32 totalCheckIns;
        uint32 lastDay;       // UTC day index (block.timestamp / 1 days) of last check-in
        uint32 firstDay;
        bool badge7;          // reached a 7-day streak at least once
        bool badge30;         // reached a 30-day streak at least once
    }

    address public owner;
    uint256 public totalCheckIns;
    address[] private _users;
    mapping(address => Stats) private _stats;

    event CheckedIn(address indexed user, uint256 indexed day, uint256 streak);
    event BadgeEarned(address indexed user, uint256 milestone, uint256 day);
    event OwnershipTransferred(address indexed previousOwner, address indexed newOwner);

    error AlreadyCheckedInToday();
    error NotOwner();
    error ZeroAddress();

    constructor(address owner_) {
        if (owner_ == address(0)) revert ZeroAddress();
        owner = owner_;
        emit OwnershipTransferred(address(0), owner_);
    }

    /// @notice Current UTC day index.
    function currentDay() public view returns (uint256) {
        return block.timestamp / 1 days;
    }

    /// @notice Check in once per UTC day. Missing a day resets the streak to 1.
    function checkIn() external {
        uint32 today = uint32(block.timestamp / 1 days);
        Stats storage s = _stats[msg.sender];

        if (s.totalCheckIns == 0) {
            _users.push(msg.sender);
            s.firstDay = today;
            s.currentStreak = 1;
        } else {
            if (s.lastDay >= today) revert AlreadyCheckedInToday();
            s.currentStreak = (s.lastDay + 1 == today) ? s.currentStreak + 1 : 1;
        }

        s.lastDay = today;
        s.totalCheckIns += 1;
        totalCheckIns += 1;
        if (s.currentStreak > s.longestStreak) s.longestStreak = s.currentStreak;

        emit CheckedIn(msg.sender, today, s.currentStreak);

        if (s.currentStreak == 7 && !s.badge7) {
            s.badge7 = true;
            emit BadgeEarned(msg.sender, 7, today);
        }
        if (s.currentStreak == 30 && !s.badge30) {
            s.badge30 = true;
            emit BadgeEarned(msg.sender, 30, today);
        }
    }

    /// @notice Streak that is still alive right now (0 if the user missed yesterday and today).
    function liveStreak(address user) public view returns (uint256) {
        Stats storage s = _stats[user];
        if (s.totalCheckIns == 0) return 0;
        uint256 today = block.timestamp / 1 days;
        return (uint256(s.lastDay) + 1 >= today) ? s.currentStreak : 0;
    }

    function checkedInToday(address user) public view returns (bool) {
        Stats storage s = _stats[user];
        return s.totalCheckIns > 0 && s.lastDay == block.timestamp / 1 days;
    }

    function getStats(address user)
        external
        view
        returns (Stats memory stats, uint256 live, bool doneToday)
    {
        return (_stats[user], liveStreak(user), checkedInToday(user));
    }

    function totalUsers() external view returns (uint256) {
        return _users.length;
    }

    /// @notice Paginated user list for leaderboards.
    function getUsers(uint256 offset, uint256 limit)
        external
        view
        returns (address[] memory users, Stats[] memory stats, uint256[] memory live)
    {
        uint256 n = _users.length;
        if (offset >= n) return (new address[](0), new Stats[](0), new uint256[](0));
        uint256 end = offset + limit > n ? n : offset + limit;
        uint256 len = end - offset;
        users = new address[](len);
        stats = new Stats[](len);
        live = new uint256[](len);
        for (uint256 i = 0; i < len; i++) {
            address u = _users[offset + i];
            users[i] = u;
            stats[i] = _stats[u];
            live[i] = liveStreak(u);
        }
    }

    function transferOwnership(address newOwner) external {
        if (msg.sender != owner) revert NotOwner();
        if (newOwner == address(0)) revert ZeroAddress();
        emit OwnershipTransferred(owner, newOwner);
        owner = newOwner;
    }
}
