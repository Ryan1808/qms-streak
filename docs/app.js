/* QMS Streak frontend — plain JS + ethers v6 (vendored). */
(() => {
  const CFG = window.QMS_STREAK_CONFIG;
  const ABI = window.QMS_STREAK_ABI;
  const { ethers } = window;
  const $ = (id) => document.getElementById(id);

  const readProvider = new ethers.JsonRpcProvider(CFG.chain.rpcUrl, CFG.chain.chainId, { staticNetwork: true });
  const hasContract = /^0x[0-9a-fA-F]{40}$/.test(CFG.contractAddress || "");
  const readContract = hasContract ? new ethers.Contract(CFG.contractAddress, ABI, readProvider) : null;

  let account = null;
  let onRightChain = false;

  const short = (a) => a.slice(0, 6) + "…" + a.slice(-4);
  const setStatus = (msg, cls = "") => { const s = $("status"); s.textContent = msg; s.className = "status " + cls; };

  // ---------- static links ----------
  $("faucetLink").href = CFG.faucet;
  $("repoLink").href = CFG.repo;
  if (hasContract) $("contractLink").href = `${CFG.chain.explorer}/address/${CFG.contractAddress}`;
  else { $("contractLink").removeAttribute("href"); $("notDeployed").classList.remove("hidden"); }
  $("mmDeepLink").href = "https://metamask.app.link/dapp/" + location.host + location.pathname;

  // ---------- countdown to next UTC day ----------
  function tick() {
    const now = Date.now();
    const next = Math.ceil((now + 1) / 86400000) * 86400000;
    const s = Math.max(0, Math.floor((next - now) / 1000));
    const hh = String(Math.floor(s / 3600)).padStart(2, "0");
    const mm = String(Math.floor((s % 3600) / 60)).padStart(2, "0");
    const ss = String(s % 60).padStart(2, "0");
    $("countdown").textContent = `${hh}:${mm}:${ss}`;
    if (s === 0) setTimeout(refreshAll, 3000);
  }
  setInterval(tick, 1000); tick();

  // ---------- chain helpers ----------
  async function addOrSwitchChain() {
    if (!window.ethereum) { $("noWallet").classList.remove("hidden"); return; }
    try {
      await window.ethereum.request({ method: "wallet_switchEthereumChain", params: [{ chainId: CFG.chain.chainIdHex }] });
    } catch (err) {
      if (err && (err.code === 4902 || err.code === -32603 || /Unrecognized|not been added/i.test(err.message || ""))) {
        await window.ethereum.request({
          method: "wallet_addEthereumChain",
          params: [{
            chainId: CFG.chain.chainIdHex,
            chainName: CFG.chain.chainName,
            nativeCurrency: CFG.chain.currency,
            rpcUrls: [CFG.chain.rpcUrl],
            blockExplorerUrls: [CFG.chain.explorer],
          }],
        });
      } else if (err && err.code === 4001) {
        setStatus("Network switch was cancelled.", "err");
        return;
      } else { throw err; }
    }
    await checkChain();
  }

  async function checkChain() {
    if (!window.ethereum) return;
    const id = await window.ethereum.request({ method: "eth_chainId" });
    onRightChain = parseInt(id, 16) === CFG.chain.chainId;
    $("networkWarn").classList.toggle("hidden", onRightChain || !account);
    updateButton();
  }

  async function connect() {
    if (!window.ethereum) { $("noWallet").classList.remove("hidden"); setStatus("No wallet detected.", "err"); return; }
    try {
      const accs = await window.ethereum.request({ method: "eth_requestAccounts" });
      account = accs[0] ? ethers.getAddress(accs[0]) : null;
      $("connectBtn").textContent = account ? short(account) : "Connect wallet";
      await checkChain();
      if (account && !onRightChain) await addOrSwitchChain();
      await refreshAll();
    } catch (e) {
      setStatus(e.code === 4001 ? "Connection cancelled." : (e.message || "Could not connect."), "err");
    }
  }

  // ---------- check-in ----------
  let doneToday = false;
  function updateButton() {
    const b = $("checkInBtn"), l = $("checkInLabel");
    b.classList.remove("done");
    if (!hasContract) { b.disabled = true; l.textContent = "Coming soon"; return; }
    if (!account) { b.disabled = false; l.textContent = "Connect to check in"; return; }
    if (!onRightChain) { b.disabled = false; l.textContent = "Switch to QMS Testnet"; return; }
    if (doneToday) { b.disabled = true; b.classList.add("done"); l.textContent = "Checked in today ✓"; return; }
    b.disabled = false; l.textContent = "Check in for today";
  }

  async function checkIn() {
    if (!account) return connect();
    if (!onRightChain) return addOrSwitchChain();
    if (!hasContract || doneToday) return;
    const b = $("checkInBtn");
    b.disabled = true;
    try {
      const provider = new ethers.BrowserProvider(window.ethereum);
      const bal = await readProvider.getBalance(account);
      if (bal === 0n) { setStatus("You need a little test QMS for gas — grab some from the faucet first.", "err"); b.disabled = false; return; }
      const signer = await provider.getSigner();
      const c = new ethers.Contract(CFG.contractAddress, ABI, signer);
      setStatus("Confirm the check-in in your wallet…");
      const tx = await c.checkIn();
      setStatus("Submitted. Waiting for the block…");
      const rc = await tx.wait();
      const link = `${CFG.chain.explorer}/tx/${rc.hash}`;
      $("status").innerHTML = `Checked in! <a href="${link}" target="_blank" rel="noopener">View transaction</a>`;
      $("status").className = "status ok";
      await refreshAll();
    } catch (e) {
      const msg = e.code === "ACTION_REJECTED" || e.code === 4001 ? "Check-in cancelled."
        : /AlreadyCheckedInToday/.test(JSON.stringify(e) + (e.message || "")) ? "You already checked in today — come back after 00:00 UTC."
        : (e.shortMessage || e.message || "Check-in failed.");
      setStatus(msg, "err");
      updateButton();
    }
  }

  // ---------- data ----------
  async function refreshMine() {
    if (!readContract || !account) return;
    const [s, live, today] = await readContract.getStats(account);
    doneToday = today;
    const cur = Number(live), longest = Number(s.longestStreak), total = Number(s.totalCheckIns);
    $("myStreak").textContent = cur;
    $("myLongest").textContent = longest;
    $("myTotal").textContent = total;
    $("badge7").classList.toggle("locked", !s.badge7);
    $("badge30").classList.toggle("locked", !s.badge30);
    const target = cur < 7 ? 7 : 30;
    const pct = Math.min(100, Math.round((cur / target) * 100));
    $("progressBar").style.width = pct + "%";
    $("progressText").textContent = cur >= 30 ? "30-day streak reached. Legendary." :
      total === 0 ? "Check in to start your streak." :
      `${target - cur} more day${target - cur === 1 ? "" : "s"} to the ${target}-day badge.`;
    updateButton();
  }

  async function refreshGlobal() {
    if (!readContract) { $("gUsers").textContent = "0"; $("gCheckins").textContent = "0"; $("leaderboard").innerHTML = '<li class="muted">Leaderboard opens after launch.</li>'; return; }
    const [n, t] = await Promise.all([readContract.totalUsers(), readContract.totalCheckIns()]);
    $("gUsers").textContent = Number(n).toLocaleString();
    $("gCheckins").textContent = Number(t).toLocaleString();
    const rows = [];
    const total = Number(n), page = 200;
    for (let off = 0; off < total; off += page) {
      const [users, stats, live] = await readContract.getUsers(off, page);
      users.forEach((u, i) => rows.push({ u, live: Number(live[i]), longest: Number(stats[i].longestStreak), total: Number(stats[i].totalCheckIns) }));
    }
    rows.sort((a, b) => b.live - a.live || b.longest - a.longest || b.total - a.total);
    const top = rows.slice(0, 20);
    const ol = $("leaderboard");
    if (!top.length) { ol.innerHTML = '<li class="muted">No check-ins yet — be the first!</li>'; return; }
    ol.innerHTML = "";
    top.forEach((r, i) => {
      const li = document.createElement("li");
      if (account && r.u.toLowerCase() === account.toLowerCase()) li.className = "me";
      li.innerHTML = `<span class="rank">${i + 1}</span>
        <a class="addr" href="${CFG.chain.explorer}/address/${r.u}" target="_blank" rel="noopener">${short(r.u)}</a>
        <span class="val">${r.live}🔥 <small>best ${r.longest} · ${r.total} total</small></span>`;
      ol.appendChild(li);
    });
  }

  async function refreshAll() {
    try { await Promise.all([refreshMine(), refreshGlobal()]); }
    catch (e) { console.error(e); setStatus("Could not reach QMS Testnet right now. Retrying soon…", "err"); }
  }

  // ---------- wire up ----------
  $("connectBtn").onclick = connect;
  $("checkInBtn").onclick = checkIn;
  $("addChainBtn").onclick = () => addOrSwitchChain().catch((e) => setStatus(e.message, "err"));
  $("addChainBtn2").onclick = () => addOrSwitchChain().catch((e) => setStatus(e.message, "err"));

  if (window.ethereum) {
    window.ethereum.on?.("accountsChanged", (a) => { account = a[0] ? ethers.getAddress(a[0]) : null; $("connectBtn").textContent = account ? short(account) : "Connect wallet"; doneToday = false; checkChain(); refreshAll(); });
    window.ethereum.on?.("chainChanged", () => checkChain());
    window.ethereum.request({ method: "eth_accounts" }).then((a) => {
      if (a[0]) { account = ethers.getAddress(a[0]); $("connectBtn").textContent = short(account); }
      return checkChain();
    }).then(refreshAll).catch(() => refreshAll());
  } else {
    refreshAll();
  }
  updateButton();
  setInterval(refreshAll, 60000);
})();
