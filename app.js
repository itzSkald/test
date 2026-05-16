const saveKey = "riftbound-idle-mmo-save-v1";
const now = () => Date.now();

const upgrades = [
  {
    id: "scouts",
    name: "Rift Scouts",
    baseCost: 25,
    baseRate: 0.7,
    description: "Auto-gathers gold every second.",
  },
  {
    id: "miners",
    name: "Echo Miners",
    baseCost: 120,
    baseRate: 3.4,
    description: "Cracks shards into gold and rare echoes.",
  },
  {
    id: "raiders",
    name: "AFK Raiders",
    baseCost: 650,
    baseRate: 16,
    description: "Clears dungeons while players sleep.",
  },
  {
    id: "citadel",
    name: "Guild Citadel",
    baseCost: 4200,
    baseRate: 90,
    description: "Turns guild hype into permanent power.",
  },
  {
    id: "harvesters",
    name: "Void Harvesters",
    baseCost: 18500,
    baseRate: 380,
    description: "Fractures rifts and extracts dimensional shards.",
  },
  {
    id: "temporal",
    name: "Temporal Anchors",
    baseCost: 72000,
    baseRate: 1420,
    description: "Bends time to accelerate all expedition cycles.",
  },
  {
    id: "nexus",
    name: "Nexus Architects",
    baseCost: 280000,
    baseRate: 5200,
    description: "Constructs the heart of your realm. Ultimate power.",
  },
];

const rankTitles = [
  [0, "Rift Initiate"],
  [75, "Shard Runner"],
  [320, "Dungeon Caller"],
  [1200, "Guild Captain"],
  [5200, "Realm Breaker"],
  [18000, "Mythic Founder"],
];

const defaultState = {
  gold: 40,
  echoes: 0,
  totalGold: 40,
  bossDamage: 0,
  bossStartedAt: now(),
  lastSeen: now(),
  boostUntil: 0,
  starterClaimed: false,
  skinOwned: false,
  guildRallies: 0,
  upgrades: {
    scouts: 0,
    miners: 0,
    raiders: 0,
    citadel: 0,
    harvesters: 0,
    temporal: 0,
    nexus: 0,
  },
};

let state = loadState();
let toastTimer;
let guildMarkupCache = "";

const els = {
  gold: document.querySelector("#goldValue"),
  echoes: document.querySelector("#echoValue"),
  power: document.querySelector("#powerValue"),
  tapGain: document.querySelector("#tapGain"),
  boostLabel: document.querySelector("#boostLabel"),
  rankTitle: document.querySelector("#rankTitle"),
  playerLine: document.querySelector("#playerLine"),
  worldStatus: document.querySelector("#worldStatus"),
  bossTimer: document.querySelector("#bossTimer"),
  bossBar: document.querySelector("#bossBar"),
  bossLine: document.querySelector("#bossLine"),
  upgradeList: document.querySelector("#upgradeList"),
  guildFeed: document.querySelector("#guildFeed"),
  toast: document.querySelector("#toast"),
};

function loadState() {
  const raw = localStorage.getItem(saveKey);
  if (!raw) return { ...defaultState };

  try {
    const parsed = JSON.parse(raw);
    return {
      ...defaultState,
      ...parsed,
      upgrades: { ...defaultState.upgrades, ...(parsed.upgrades || {}) },
    };
  } catch {
    return { ...defaultState };
  }
}

function saveState() {
  state.lastSeen = now();
  localStorage.setItem(saveKey, JSON.stringify(state));
}

function formatNumber(value) {
  if (value < 1000) return Math.floor(value).toString();
  if (value < 1000000) return `${(value / 1000).toFixed(value < 10000 ? 1 : 0)}K`;
  return `${(value / 1000000).toFixed(1)}M`;
}

function formatRate(value) {
  if (value < 10 && value % 1 !== 0) return value.toFixed(1);
  return formatNumber(value);
}

function getMultiplier() {
  return state.boostUntil > now() ? 4 : 1;
}

function getPower() {
  const ownedPower = upgrades.reduce((sum, item) => {
    return sum + state.upgrades[item.id] * item.baseRate;
  }, 1);
  return ownedPower * getMultiplier() * (state.skinOwned ? 1.12 : 1);
}

function getTapGold() {
  return Math.max(1, Math.floor(1 + getPower() * 0.18));
}

function getCost(upgrade) {
  return Math.floor(upgrade.baseCost * Math.pow(1.22, state.upgrades[upgrade.id]));
}

function getRank() {
  return rankTitles.reduce((current, rank) => (state.totalGold >= rank[0] ? rank[1] : current), rankTitles[0][1]);
}

function claimOfflineLoot(showEmpty = true) {
  const elapsedSeconds = Math.max(0, Math.floor((now() - state.lastSeen) / 1000));
  const cappedSeconds = Math.min(elapsedSeconds, 60 * 60 * 8);
  const idleRate = getPower() * 0.42;
  const payout = Math.floor(cappedSeconds * idleRate);

  if (payout > 0) {
    state.gold += payout;
    state.totalGold += payout;
    state.echoes += Math.floor(payout / 900);
    showToast(`Offline raid complete: +${formatNumber(payout)} gold`);
  } else if (showEmpty) {
    showToast("Your party is already here. Send them back into the rift.");
  }

  state.lastSeen = now();
  saveState();
  render();
}

function strikeRift() {
  const gained = getTapGold();
  const damage = Math.ceil(gained * 0.65 + getPower());
  state.gold += gained;
  state.totalGold += gained;
  state.bossDamage += damage;

  if (Math.random() > 0.86) {
    state.echoes += 1;
    showToast("Rare echo dropped. That is the kind of sparkle we like.");
  }

  if (state.bossDamage >= getBossMax()) {
    defeatBoss();
  }

  saveState();
  render();
}

function defeatBoss() {
  const reward = Math.floor(80 + getPower() * 8);
  state.gold += reward;
  state.totalGold += reward;
  state.echoes += 6;
  state.bossDamage = 0;
  state.bossStartedAt = now();
  showToast(`Void Titan shattered: +${formatNumber(reward)} gold, +6 echoes`);
}

function buyUpgrade(id) {
  const upgrade = upgrades.find((item) => item.id === id);
  const cost = getCost(upgrade);
  if (state.gold < cost) {
    showToast(`Need ${formatNumber(cost - state.gold)} more gold.`);
    return;
  }

  state.gold -= cost;
  state.upgrades[id] += 1;
  state.bossDamage += Math.floor(upgrade.baseRate * 12);
  showToast(`${upgrade.name} recruited. Your realm is louder now.`);
  saveState();
  render();
}

function activateBoost() {
  if (state.boostUntil > now()) {
    showToast("Hype Surge is already live.");
    return;
  }

  const cost = 12;
  if (state.echoes < cost) {
    showToast(`Need ${cost - state.echoes} more echoes for Hype Surge.`);
    return;
  }

  state.echoes -= cost;
  state.boostUntil = now() + 45 * 1000;
  showToast("Hype Surge activated: 4x gains for 45 seconds.");
  saveState();
  render();
}

function rallyGuild() {
  const reward = 25 + state.guildRallies * 10 + Math.floor(getPower() * 3);
  state.guildRallies += 1;
  state.gold += reward;
  state.totalGold += reward;
  state.bossDamage += reward;
  showToast(`Guild rallied: +${formatNumber(reward)} gold and boss damage.`);
  saveState();
  render();
}

function claimStarterPack() {
  if (state.starterClaimed) {
    showToast("Founder's Cache already claimed.");
    return;
  }

  state.starterClaimed = true;
  state.gold += 500;
  state.echoes += 25;
  state.totalGold += 500;
  showToast("Founder's Cache claimed: +500 gold, +25 echoes.");
  saveState();
  render();
}

function buySkin() {
  if (state.skinOwned) {
    showToast("Neon Banner already equipped.");
    return;
  }

  if (state.echoes < 250) {
    showToast(`Need ${250 - state.echoes} more echoes for Neon Banner.`);
    return;
  }

  state.echoes -= 250;
  state.skinOwned = true;
  showToast("Neon Banner equipped: permanent +12% power.");
  saveState();
  render();
}

function getBossMax() {
  return 1600 + Math.floor(state.totalGold * 0.18);
}

function updateBossTimer() {
  const cycle = 180;
  const elapsed = Math.floor((now() - state.bossStartedAt) / 1000);
  const remaining = Math.max(0, cycle - elapsed);
  if (remaining <= 0) {
    const decayReward = Math.floor(state.bossDamage / 26);
    state.gold += decayReward;
    state.totalGold += decayReward;
    state.echoes += Math.floor(state.bossDamage / getBossMax() * 3);
    state.bossDamage = 0;
    state.bossStartedAt = now();
    showToast(`Boss escaped, but your guild salvaged ${formatNumber(decayReward)} gold.`);
    saveState();
  }

  const safeRemaining = Math.max(0, cycle - Math.floor((now() - state.bossStartedAt) / 1000));
  const minutes = Math.floor(safeRemaining / 60).toString().padStart(2, "0");
  const seconds = (safeRemaining % 60).toString().padStart(2, "0");
  els.bossTimer.textContent = `${minutes}:${seconds}`;
}

function tick() {
  const perTick = getPower() / 10;
  state.gold += perTick;
  state.totalGold += perTick;
  state.bossDamage += perTick * 0.35;
  if (Math.random() > 0.985) state.echoes += 1;
  updateBossTimer();
  saveState();
  render();
}

function render() {
  const power = getPower();
  els.gold.textContent = formatNumber(state.gold);
  els.echoes.textContent = formatNumber(state.echoes);
  els.power.textContent = formatNumber(power);
  els.tapGain.textContent = `+${formatNumber(getTapGold())} gold`;
  els.rankTitle.textContent = getRank();
  els.playerLine.textContent = `${formatNumber(power)} power/sec potential. ${formatNumber(state.totalGold)} lifetime gold looted.`;

  const boostLeft = Math.max(0, Math.ceil((state.boostUntil - now()) / 1000));
  els.boostLabel.textContent = boostLeft > 0 ? `${boostLeft}s` : "12 echoes";
  els.worldStatus.textContent = boostLeft > 0 ? "Hype Surge live" : "World boss wakes soon";

  const bossPercent = Math.min(100, (state.bossDamage / getBossMax()) * 100);
  els.bossBar.style.width = `${bossPercent}%`;
  els.bossLine.textContent = `${formatNumber(state.bossDamage)} / ${formatNumber(getBossMax())} damage. Rank #${Math.max(1, 99 - Math.floor(state.totalGold / 260))} in the prototype realm.`;

  renderUpgrades();
  renderGuildFeed();
}

function renderUpgrades() {
  if (!els.upgradeList.children.length) {
    els.upgradeList.innerHTML = upgrades
      .map((upgrade) => `
        <article class="upgrade-card">
          <div>
            <div class="upgrade-title">${upgrade.name} <span class="upgrade-meta" data-level="${upgrade.id}">Lv. 0</span></div>
            <span class="upgrade-meta">${upgrade.description} +${formatRate(upgrade.baseRate)} power each.</span>
          </div>
          <button class="upgrade-button" type="button" data-upgrade="${upgrade.id}">0</button>
        </article>
      `)
      .join("");
  }

  upgrades.forEach((upgrade) => {
    const owned = state.upgrades[upgrade.id];
    const cost = getCost(upgrade);
    const level = els.upgradeList.querySelector(`[data-level="${upgrade.id}"]`);
    const button = els.upgradeList.querySelector(`[data-upgrade="${upgrade.id}"]`);
    level.textContent = `Lv. ${owned}`;
    button.textContent = formatNumber(cost);
    button.disabled = state.gold < cost;
  });
}

function renderGuildFeed() {
  const rank = Math.max(1, 99 - Math.floor(state.totalGold / 260));
  const lines = [
    ["R", `Realm board updated: you are rank #${rank}.`],
    ["G", `Guild rally streak: ${state.guildRallies}.`],
    ["B", `Void Titan pressure: ${Math.floor((state.bossDamage / getBossMax()) * 100)}%.`],
    ["S", state.skinOwned ? "Neon Banner active. Everyone can see the flex." : "Cosmetic banner locked in the shop."],
  ];

  const markup = lines
    .map(([badge, text]) => `
      <div class="feed-item">
        <span class="feed-badge">${badge}</span>
        <span>${text}</span>
      </div>
    `)
    .join("");

  if (markup !== guildMarkupCache) {
    els.guildFeed.innerHTML = markup;
    guildMarkupCache = markup;
  }
}

function showToast(message) {
  clearTimeout(toastTimer);
  els.toast.textContent = message;
  els.toast.classList.add("show");
  toastTimer = setTimeout(() => els.toast.classList.remove("show"), 2600);
}

function setActiveTab(tabName) {
  document.querySelectorAll(".tab").forEach((tab) => {
    tab.classList.toggle("active", tab.dataset.tab === tabName);
  });
  document.querySelectorAll(".panel").forEach((panel) => {
    panel.classList.toggle("active", panel.id === `${tabName}Panel`);
  });
}

function bootCanvas() {
  const canvas = document.querySelector("#riftCanvas");
  const ctx = canvas.getContext("2d");
  const particles = Array.from({ length: 76 }, () => ({
    x: Math.random(),
    y: Math.random(),
    size: 1 + Math.random() * 2.5,
    speed: 0.0008 + Math.random() * 0.0017,
    hue: Math.random() > 0.5 ? "87, 230, 183" : "95, 215, 255",
  }));

  function resize() {
    canvas.width = Math.floor(window.innerWidth * devicePixelRatio);
    canvas.height = Math.floor(window.innerHeight * devicePixelRatio);
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    particles.forEach((particle) => {
      particle.y += particle.speed;
      if (particle.y > 1.05) {
        particle.y = -0.05;
        particle.x = Math.random();
      }

      ctx.beginPath();
      ctx.fillStyle = `rgba(${particle.hue}, 0.42)`;
      ctx.arc(
        particle.x * canvas.width,
        particle.y * canvas.height,
        particle.size * devicePixelRatio,
        0,
        Math.PI * 2
      );
      ctx.fill();
    });
    requestAnimationFrame(draw);
  }

  window.addEventListener("resize", resize);
  resize();
  draw();
}

document.querySelector("#tapButton").addEventListener("click", strikeRift);
document.querySelector("#boostButton").addEventListener("click", activateBoost);
document.querySelector("#claimOfflineButton").addEventListener("click", () => claimOfflineLoot(true));
document.querySelector("#guildButton").addEventListener("click", rallyGuild);
document.querySelector("#starterPackButton").addEventListener("click", claimStarterPack);
document.querySelector("#skinButton").addEventListener("click", buySkin);

document.querySelector(".tabs").addEventListener("click", (event) => {
  const tab = event.target.closest(".tab");
  if (tab) setActiveTab(tab.dataset.tab);
});

document.querySelector("#upgradeList").addEventListener("click", (event) => {
  const button = event.target.closest("[data-upgrade]");
  if (button) buyUpgrade(button.dataset.upgrade);
});

window.addEventListener("beforeunload", saveState);

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}

claimOfflineLoot(false);
bootCanvas();
render();
setInterval(tick, 1000);
