const assert = require("node:assert/strict");
async function reverts(p, name) {
  try { await p; } catch (e) {
    const msg = String(e.message || e) + JSON.stringify(e.data || "");
    if (name && !msg.includes(name)) throw new Error("expected revert " + name + ", got: " + msg);
    return;
  }
  throw new Error("expected revert" + (name ? " " + name : ""));
}
const { ethers, network } = require("hardhat");

const DAY = 86400;
async function nextDay(n = 1) {
  const b = await ethers.provider.getBlock("latest");
  const start = Math.floor(b.timestamp / DAY) * DAY;
  await network.provider.send("evm_setNextBlockTimestamp", [start + n * DAY + 60]);
  await network.provider.send("evm_mine");
}

describe("QMSStreak", function () {
  let c, owner, a, b;
  beforeEach(async () => {
    [owner, a, b] = await ethers.getSigners();
    c = await (await ethers.getContractFactory("QMSStreak")).deploy(owner.address);
    await nextDay(1);
  });

  it("sets owner from constructor and rejects zero address", async () => {
    assert.equal(await c.owner(), owner.address);
    const F = await ethers.getContractFactory("QMSStreak");
    await reverts(F.deploy(ethers.ZeroAddress), "ZeroAddress");
  });

  it("allows only one check-in per UTC day", async () => {
    await c.connect(a).checkIn();
    await reverts(c.connect(a).checkIn(), "AlreadyCheckedInToday");
    const [s, live, today] = await c.getStats(a.address);
    assert.equal(s.currentStreak, 1n);
    assert.equal(live, 1n);
    assert.equal(today, true);
    assert.equal(await c.totalUsers(), 1n);
  });

  it("grows the streak on consecutive days", async () => {
    for (let i = 0; i < 3; i++) { await c.connect(a).checkIn(); await nextDay(1); }
    const [s] = await c.getStats(a.address);
    assert.equal(s.currentStreak, 3n);
    assert.equal(s.longestStreak, 3n);
    assert.equal(s.totalCheckIns, 3n);
  });

  it("resets the streak after a missed day but keeps longest", async () => {
    for (let i = 0; i < 4; i++) { await c.connect(a).checkIn(); await nextDay(1); }
    await nextDay(1); // skip a whole day
    assert.equal(await c.liveStreak(a.address), 0n);
    await c.connect(a).checkIn();
    const [s, live] = await c.getStats(a.address);
    assert.equal(s.currentStreak, 1n);
    assert.equal(live, 1n);
    assert.equal(s.longestStreak, 4n);
    assert.equal(s.totalCheckIns, 5n);
  });

  it("live streak survives through the next day until it is missed", async () => {
    await c.connect(a).checkIn();
    await nextDay(1);
    assert.equal(await c.liveStreak(a.address), 1n); // can still extend today
    assert.equal(await c.checkedInToday(a.address), false);
  });

  it("emits 7-day badge once", async () => {
    for (let i = 0; i < 6; i++) { await c.connect(a).checkIn(); await nextDay(1); }
    const rc = await (await c.connect(a).checkIn()).wait();
    const ev = rc.logs.map((l) => c.interface.parseLog(l)).filter((x) => x && x.name === "BadgeEarned");
    assert.equal(ev.length, 1);
    assert.equal(ev[0].args.user, a.address);
    assert.equal(ev[0].args.milestone, 7n);
    const [s] = await c.getStats(a.address);
    assert.equal(s.badge7, true);
    assert.equal(s.badge30, false);
  });

  it("paginates users and global counters", async () => {
    await c.connect(a).checkIn();
    await c.connect(b).checkIn();
    await nextDay(1);
    await c.connect(a).checkIn();
    assert.equal(await c.totalUsers(), 2n);
    assert.equal(await c.totalCheckIns(), 3n);
    const [users, stats, live] = await c.getUsers(0, 20);
    assert.deepEqual([...users], [a.address, b.address]);
    assert.equal(stats[0].currentStreak, 2n);
    assert.equal(live[1], 1n);
    const [u2] = await c.getUsers(1, 20);
    assert.deepEqual([...u2], [b.address]);
    const [u3] = await c.getUsers(5, 20);
    assert.equal(u3.length, 0);
  });

  it("only owner can transfer ownership; holds no funds", async () => {
    await reverts(c.connect(a).transferOwnership(a.address), "NotOwner");
    await c.transferOwnership(b.address);
    assert.equal(await c.owner(), b.address);
    await reverts(a.sendTransaction({ to: await c.getAddress(), value: 1n }));
  });
});
