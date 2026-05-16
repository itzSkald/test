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
  [80000, "Void Ascendant"],
  [280000, "Nexus Champion"],
];

const cosmetics = [
  {
    id: "neon-banner",
    name: "Neon Banner",
    cost: 250,
    currency: "echoes",
    boost: 1.12,
    description: "Cosmetic prestige for guild flex.",
  },
  {
    id: "phantom-cloak",
    name: "Phantom Cloak",
    cost: 500,
    currency: "echoes",
    boost: 1.25,
    description: "Increases power by 25%. Unlocks at 100K gold.",
  },
  {
    id: "void-crown",
    name: "Void Crown",
    cost: 1000,
    currency: "echoes",
    boost: 1.35,
    description: "Ultimate cosmetic. +35% power. Prestige 5+ required.",
  },
  {
    id: "ascendant-aura",
    name: "Ascendant Aura",
    cost: 50,
    currency: "echoes",
    boost: 1.08,
    description: "Passive aura effect. +8% power.",
  },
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
  prestigeLevel: 0,
  prestigeMultiplier: 1,
  skinsOwned: ["neon-banner"],
  currentSkin: "neon-banner",
  questsCompleted: 0,
  dailyQuestProgress: { lastReset: now(), completed: {} },
  synergyBoosts: {},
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

// Initialize synergies on load
calculateSynergies();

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

function calculateSynergies() {
  // Recalculate all synergies based on current upgrades
  const synergies = {};
  const ownedIds = upgrades.filter(u => state.upgrades[u.id] > 0).map(u => u.id);
  
  // Check all possible pairs
  for (let i = 0; i < ownedIds.length; i++) {
    for (let j = i + 1; j < ownedIds.length; j++) {
      const id1 = ownedIds[i];
      const id2 = ownedIds[j];
      const synergyKey = `${id1}-${id2}`;
      const bonus = getExpeditionSynergy(id1, id2);
      if (bonus > 0) {
        synergies[synergyKey] = bonus;
      }
    }
  }
  
  state.synergyBoosts = synergies;
  return Object.values(synergies).length;
}

function getPower() {
  const ownedPower = upgrades.reduce((sum, item) => {
    return sum + state.upgrades[item.id] * item.baseRate;
  }, 1);
  const prestigeBoost = 1 + (state.prestigeLevel * 0.15);
  const skinBoost = state.skinOwned ? 1.12 : 1;
  const synergyValue = Object.values(state.synergyBoosts).reduce((sum, val) => sum + val, 0);
  const synergyBoost = 1 + (synergyValue * 0.12);
  return ownedPower * getMultiplier() * skinBoost * prestigeBoost * synergyBoost;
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

  // Track quest progress
  if (!state.dailyQuestProgress.taps) state.dailyQuestProgress.taps = 0;
  state.dailyQuestProgress.taps += 1;
  checkQuestProgress();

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
  
  // Track quest progress
  if (!state.dailyQuestProgress.bossesDefeated) state.dailyQuestProgress.bossesDefeated = 0;
  state.dailyQuestProgress.bossesDefeated += 1;
  checkQuestProgress();
  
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
  
  // Track quest progress
  if (!state.dailyQuestProgress.upgradesBought) state.dailyQuestProgress.upgradesBought = 0;
  state.dailyQuestProgress.upgradesBought += 1;
  checkQuestProgress();
  
  // Recalculate synergies
  const synergyCount = calculateSynergies();
  if (synergyCount > 0) {
    showToast(`${upgrade.name} recruited! Synergy unlocked: +${synergyCount} active.`);
  } else {
    showToast(`${upgrade.name} recruited. Your realm is louder now.`);
  }
  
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
  
  // Track quest progress
  if (!state.dailyQuestProgress.rallied) state.dailyQuestProgress.rallied = false;
  state.dailyQuestProgress.rallied = true;
  checkQuestProgress();
  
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

function prestige() {
  const prestigeEarned = Math.max(1, Math.floor(Math.sqrt(state.totalGold / 1000)));
  if (prestigeEarned === 0) {
    showToast("You need 1,000,000 gold to prestige.");
    return;
  }

  state.prestigeLevel += prestigeEarned;
  state.prestigeMultiplier = 1 + (state.prestigeLevel * 0.15);
  
  // Reset progression but keep prestige level and skins
  state.gold = 40;
  state.echoes = 0;
  state.bossDamage = 0;
  state.bossStartedAt = now();
  state.boostUntil = 0;
  state.guildRallies = 0;
  state.synergyBoosts = {}; // Reset synergies
  state.dailyQuestProgress = { lastReset: now(), completed: {} }; // Reset quests
  state.upgrades = {
    scouts: 0,
    miners: 0,
    raiders: 0,
    citadel: 0,
    harvesters: 0,
    temporal: 0,
    nexus: 0,
  };

  showToast(`Prestige! +${prestigeEarned} prestige levels. Multiplier: ${(state.prestigeMultiplier * 100).toFixed(0)}%.`);
  saveState();
  render();
}

function completeQuest(questId) {
  if (state.dailyQuestProgress.completed[questId]) {
    showToast("Quest already completed today.");
    return;
  }

  const quests = getDailyQuests();
  const quest = quests.find(q => q.id === questId);
  if (!quest) return;

  state.gold += quest.reward;
  state.totalGold += quest.reward;
  state.questsCompleted += 1;
  state.dailyQuestProgress.completed[questId] = true;

  showToast(`Quest complete: ${quest.name} +${formatNumber(quest.reward)} gold`);
  saveState();
  render();
}

function getDailyQuests() {
  // Reset quests at midnight UTC
  const now = new Date();
  const lastReset = new Date(state.dailyQuestProgress.lastReset);
  if (now.toDateString() !== lastReset.toDateString()) {
    state.dailyQuestProgress = { lastReset: Date.now(), completed: {} };
  }

  return [
    { id: "tap10", name: "Strike 10 times", reward: Math.floor(getPower() * 20), icon: "⚔️" },
    { id: "boss1", name: "Defeat 1 boss", reward: Math.floor(getPower() * 50), icon: "💀" },
    { id: "upgrade3", name: "Buy 3 upgrades", reward: Math.floor(getPower() * 30), icon: "📈" },
    { id: "rally", name: "Rally guild once", reward: Math.floor(getPower() * 25), icon: "🏰" },
  ];
}

function checkQuestProgress() {
  // Auto-check quests that are ready
  const taps = state.dailyQuestProgress.taps || 0;
  const bossesDefeated = state.dailyQuestProgress.bossesDefeated || 0;
  const upgradesBought = state.dailyQuestProgress.upgradesBought || 0;
  const rallied = state.dailyQuestProgress.rallied || false;

  // Auto mark as ready if conditions met
  if (taps >= 10 && !state.dailyQuestProgress.completed["tap10"]) {
    // Will be claimed when player clicks
  }
  if (bossesDefeated >= 1 && !state.dailyQuestProgress.completed["boss1"]) {
    // Will be claimed when player clicks
  }
  if (upgradesBought >= 3 && !state.dailyQuestProgress.completed["upgrade3"]) {
    // Will be claimed when player clicks
  }
  if (rallied && !state.dailyQuestProgress.completed["rally"]) {
    // Will be claimed when player clicks
  }
}

function getExpeditionSynergy(upgrade1Id, upgrade2Id) {
  const pairs = {
    "scouts-miners": 0.1,
    "miners-raiders": 0.15,
    "raiders-citadel": 0.12,
    "citadel-harvesters": 0.18,
    "harvesters-temporal": 0.2,
    "temporal-nexus": 0.25,
  };
  const key = `${upgrade1Id}-${upgrade2Id}`;
  return pairs[key] || pairs[`${upgrade2Id}-${upgrade1Id}`] || 0;
}

function buyCosmeticSkin(skinId) {
  const cosmetic = cosmetics.find(c => c.id === skinId);
  if (!cosmetic) return;

  if (state.skinsOwned.includes(skinId)) {
    showToast(`${cosmetic.name} already owned.`);
    return;
  }

  if (state.echoes < cosmetic.cost) {
    showToast(`Need ${cosmetic.cost - state.echoes} more echoes for ${cosmetic.name}.`);
    return;
  }

  state.echoes -= cosmetic.cost;
  state.skinsOwned.push(skinId);
  state.currentSkin = skinId;
  state.skinOwned = true; // Keep legacy support
  
  showToast(`${cosmetic.name} equipped: +${Math.floor((cosmetic.boost - 1) * 100)}% power.`);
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

  renderSynergies();
  renderUpgrades();
  renderGuildFeed();
  renderQuests();
  renderCosmetics();
}

function renderSynergies() {
  const synergiesSection = document.querySelector("#synergiesSection");
  const synergiesGrid = document.querySelector("#synergiesGrid");
  
  const synergyEntries = Object.entries(state.synergyBoosts);
  
  if (synergyEntries.length === 0) {
    synergiesSection.style.display = "none";
    return;
  }
  
  synergiesSection.style.display = "block";
  
  const markup = synergyEntries.map(([key, bonus]) => {
    const [id1, id2] = key.split("-");
    const name1 = upgrades.find(u => u.id === id1)?.name || id1;
    const name2 = upgrades.find(u => u.id === id2)?.name || id2;
    const bonusPercent = Math.floor(bonus * 100);
    
    return `
      <div class="synergy-card">
        <div>
          <p class="synergy-names">${name1} + ${name2}</p>
          <strong>+${bonusPercent}% power</strong>
        </div>
      </div>
    `;
  }).join("");
  
  synergiesGrid.innerHTML = markup;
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
    ["P", `Prestige level: ${state.prestigeLevel}. Multiplier: ${(state.prestigeMultiplier * 100).toFixed(0)}%.`],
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

function renderQuests() {
  const taps = state.dailyQuestProgress.taps || 0;
  const bossesDefeated = state.dailyQuestProgress.bossesDefeated || 0;
  const upgradesBought = state.dailyQuestProgress.upgradesBought || 0;
  const rallied = state.dailyQuestProgress.rallied || false;

  const quests = [
    { id: "tap10", name: `Strike 10 times (${Math.min(taps, 10)}/10)`, reward: Math.floor(getPower() * 20), icon: "⚔️", ready: taps >= 10 },
    { id: "boss1", name: `Defeat 1 boss (${Math.min(bossesDefeated, 1)}/1)`, reward: Math.floor(getPower() * 50), icon: "💀", ready: bossesDefeated >= 1 },
    { id: "upgrade3", name: `Buy 3 upgrades (${Math.min(upgradesBought, 3)}/3)`, reward: Math.floor(getPower() * 30), icon: "📈", ready: upgradesBought >= 3 },
    { id: "rally", name: `Rally guild once (${rallied ? 1 : 0}/1)`, reward: Math.floor(getPower() * 25), icon: "🏰", ready: rallied },
  ];

  const questsContainer = document.querySelector("#questsList");
  
  const markup = quests.map(quest => {
    const isCompleted = state.dailyQuestProgress.completed[quest.id];
    const readyClass = !isCompleted && quest.ready ? 'ready' : '';
    return `
      <div class="quest-card ${isCompleted ? 'completed' : ''} ${readyClass}">
        <div>
          <span class="quest-icon">${quest.icon}</span>
          <div>
            <p>${quest.name}</p>
            <strong>+${formatNumber(quest.reward)} gold</strong>
          </div>
        </div>
        <button class="quest-button" data-quest="${quest.id}" type="button" ${isCompleted ? 'disabled' : ''}>
          ${isCompleted ? '✓ Done' : quest.ready ? '✨ Claim' : 'In Progress'}
        </button>
      </div>
    `;
  }).join("");
  
  questsContainer.innerHTML = markup;
  
  // Update prestige info
  document.querySelector("#prestigeLevel").textContent = state.prestigeLevel;
  document.querySelector("#prestigeMult").textContent = `${(state.prestigeMultiplier * 100).toFixed(0)}%`;
}

function renderCosmetics() {
  const cosmeticsGrid = document.querySelector("#cosmeticsGrid");
  
  const markup = cosmetics.map(cosmetic => {
    const owned = state.skinsOwned.includes(cosmetic.id);
    const canAfford = state.echoes >= cosmetic.cost || owned;
    
    return `
      <button class="shop-item cosmetic-item ${owned ? 'owned' : ''}" data-cosmetic="${cosmetic.id}" type="button" ${owned ? 'disabled' : ''}>
        <span>${cosmetic.name}</span>
        <strong>${owned ? 'Owned' : cosmetic.cost + ' echoes'}</strong>
        <small>${cosmetic.description}</small>
      </button>
    `;
  }).join("");
  
  cosmeticsGrid.innerHTML = markup;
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

document.addEventListener("click", (event) => {
  const questButton = event.target.closest("[data-quest]");
  if (questButton) completeQuest(questButton.dataset.quest);
  
  const cosmeticButton = event.target.closest("[data-cosmetic]");
  if (cosmeticButton) buyCosmeticSkin(cosmeticButton.dataset.cosmetic);
});

document.querySelector("#prestigeButton").addEventListener("click", prestige);

window.addEventListener("beforeunload", saveState);

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}

claimOfflineLoot(false);
bootCanvas();
render();
setInterval(tick, 1000);
