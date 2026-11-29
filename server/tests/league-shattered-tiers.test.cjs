// Run after `yarn build`: node --test tests/league-shattered-tiers.test.cjs
// Shattered Relics' tiers (docs/leagues.md "Shattered Relics"; Wiki Shattered_Relics_League#Tiers):
// a tier is a fragment slot reached by points, and it sets the XP rate, the passives, the boosted
// drops' rate and gives a fragment once.
const assert = require("node:assert/strict");
const path = require("node:path");
const { test, before } = require("node:test");

const { Server } = require("../dist/Server");
Server.installProductionPathResolver();

const { CachePipeline } = require("../dist/game/cache/CachePipeline");
const { PluginManager } = require("../dist/plugins/PluginManager");
const { Player } = require("../dist/game/entity/impl/player/Player");
const { GameConstants } = require("../dist/game/GameConstants");

/** Wiki Shattered_Relics_League#Tiers: the points of tiers 1-7. */
const THRESHOLDS = [0, 10, 300, 1500, 3000, 7500, 15000];

const hooks = {};
const custom = {};
const drains = [];
let api;
let worldLeague = 3;
let Common, Passives, BoostedDrops, Fragments, Tiers;

before(async () => {
  await CachePipeline.initialize(path.resolve(__dirname, ".."));
  const core = PluginManager.getCoreApi();
  GameConstants.setWorldProfile("league");
  const lists = {};
  const on = (name) => (handler) => {
    (lists[name] ??= []).push(handler);
    hooks[name] = (event) => {
      for (const attached of lists[name]) attached(event);
    };
  };
  api = new Proxy({
    core,
    persistAttribute() {},
    getSkillManager: () => require("../dist/game/content/skill/SkillManager").SkillManager,
    getPluginConfig: (key, fallback) => (key === "league:type" ? worldLeague : fallback),
    setWorldProfile: (profile) => GameConstants.setWorldProfile(profile),
    registerRunEnergyDrainModifier: (modifier) => drains.push(modifier),
    onCustomEvent: (name, handler) => (custom[name] = (custom[name] ?? []).concat(handler)),
    emitCustomEvent: (name, payload) => {
      for (const handler of custom[name] ?? []) handler(payload);
    },
  }, { get: (target, key) => (key in target ? target[key] : on(String(key))) });
  custom["quest:is-complete"] = [(request) => { request.complete = false; }];
  require("../plugins/modes/Base.LeagueMode").register(api);
  require("../plugins/modes/Points.LeagueMode").register(api);
  require("../plugins/modes/Relics.LeagueMode").register(api);
  Common = require("../plugins/modes/league/Common.LeagueMode");
  Passives = require("../plugins/modes/league/Passives.LeagueMode");
  BoostedDrops = require("../plugins/modes/league/BoostedDrops.LeagueMode");
  Fragments = require("../plugins/modes/league/Fragments.LeagueMode");
  Tiers = require("../plugins/modes/league/ShatteredTiers.LeagueMode");
});

function character(name) {
  const player = new Player(null);
  player.setUsername(name);
  player.setProfile("league");
  const messages = [];
  const sender = new Proxy({}, { get: () => () => sender });
  player.getPacketSender = () => sender;
  player.sendMessage = (text) => messages.push(text);
  hooks.onPlayerLogin({ player, username: name, isNewAccount: true, profile: "league" });
  return Object.assign(player, { messages });
}

let award = 0;
/** Awards League Points up to `total`. */
function reach(player, total) {
  const query = { player, points: 0, tasks: 0 };
  api.emitCustomEvent("league:points", query);
  if (total > query.points) api.emitCustomEvent("league:award-task", { player, id: `test-${award++}`, points: total - query.points, name: "Test" });
}

const given = (player) => player.messages.filter((text) => text.startsWith("You've received a new fragment: "));
const dropRate = (player, source, item) => {
  const rule = BoostedDrops.rule(player, source);
  return rule && rule.pattern.test(item) ? rule.multiplier : 1;
};

test("a tier is a fragment slot: it opens at the Wiki's points and sets the XP rate", () => {
  const player = character("tier-xp");
  const rates = [5, 5, 8, 8, 12, 12, 16];
  for (const [index, points] of THRESHOLDS.entries()) {
    reach(player, points);
    assert.equal(Fragments.openSlots(player), index + 1, `${points} points`);
    assert.equal(Common.highestTier(player), index, `${points} points`);
    assert.equal(Common.xpMultiplier(player), rates[index], `${points} points`);
  }
});

test("one point short of a threshold is still the tier below", () => {
  const player = character("tier-short");
  reach(player, 299);
  assert.equal(Common.highestTier(player), 1);
  assert.equal(Common.xpMultiplier(player), 5);
});

test("run energy stops draining and clues stack from tier 2", () => {
  const player = character("tier-passives");
  const drained = () => drains.reduce((amount, modify) => modify(player, amount), 10);
  const boxes = () => { const query = { player, unlocked: false, capacity: 1 }; api.emitCustomEvent("treasure-trails:scroll-boxes", query); return query.unlocked; };
  assert.equal(drained(), 10);
  assert.equal(boxes(), false);
  reach(player, 10);
  assert.equal(drained(), 0);
  assert.equal(boxes(), true);
});

test("boosted drops: 2x from tier 4, 3x from tier 6, only on this league's own list", () => {
  const player = character("tier-drops");
  reach(player, 300);
  assert.equal(dropRate(player, "Abyssal demon", "Abyssal whip"), 1);
  reach(player, 1500);
  assert.equal(dropRate(player, "Abyssal demon", "Abyssal whip"), 2);
  reach(player, 7500);
  assert.equal(dropRate(player, "Abyssal demon", "Abyssal whip"), 3);
  assert.equal(dropRate(player, "Vyrewatch Sentinel", "Blood shard"), 3);
  // Rows of Leagues IV-VI, and their Global rollers, are not this league's.
  assert.equal(BoostedDrops.patternsFor(3, "treasure-trails-casket").length, 0);
  assert.ok(BoostedDrops.patternsFor(4, "treasure-trails-casket").length > 0);
  assert.ok(BoostedDrops.patternsFor(3, "superior-slayer-monster").some((pattern) => pattern.test("Imbued heart")));
  assert.equal(BoostedDrops.patternsFor(3, "Araxxor").length, 0, "Araxxor came after the league");
});

test("each tier gives its fragment once: Smooth Criminal, then a random one of the tier's kind", () => {
  const player = character("tier-fragments");
  assert.equal(given(player).length, 0, "tier 1's fragment is the class choice's");
  reach(player, 10);
  assert.deepEqual(given(player), ["You've received a new fragment: Smooth Criminal."]);
  reach(player, 15000);
  assert.equal(given(player).length, 6, given(player).join("\n"));
  assert.equal(player.getAttribute(Tiers._test.REWARDED_ATTRIBUTE), 7);
  api.emitCustomEvent("league:login", { player, league: 3 });
  reach(player, 20000);
  assert.equal(given(player).length, 6, "never twice");
});

test("every tier's reward has fragments to pick from, of its own kind", () => {
  const { items } = require("../plugins/modes/data/league-shattered.json").fragmentDrops;
  const { rewards } = require("../plugins/modes/data/league-shattered.json").tierFragments;
  for (const [tier, reward] of Object.entries(rewards)) {
    const ids = Tiers._test.candidates(reward);
    assert.ok(ids.length > 0, `tier ${tier}`);
    for (const id of ids) {
      const fragment = Fragments.definition(id);
      if (reward.combatTier) assert.deepEqual([fragment.item, fragment.tier], [items.combat, reward.combatTier], fragment.name);
      if (reward.category) assert.equal(fragment.item, items[reward.category], fragment.name);
    }
  }
});

test("a reward skips owned fragments while an unowned one is left", () => {
  const player = character("tier-unowned");
  const all = Tiers._test.candidates({ combatTier: 1 });
  for (const id of all.slice(1)) api.emitCustomEvent("league:grant-fragment", { player, id });
  assert.equal(Tiers._test.pick(player, { combatTier: 1 }, () => 0.99), all[0]);
});

test("another league's characters get none of it", () => {
  worldLeague = 4;
  const player = character("tier-trl");
  worldLeague = 3;
  reach(player, 15000);
  assert.equal(given(player).length, 0);
  assert.equal(Passives.passive(player, "scrollBoxes"), null, "no relic chosen");
});

test("Rune Escape keeps the Ourania Altar's low runes out by level: mind, then body, then the elemental four", () => {
  const player = character("rune-escape");
  const { FRAGMENTS_ATTRIBUTE, SLOTS_ATTRIBUTE } = Fragments._test;
  const { ItemIdentifiers } = PluginManager.getCoreApi();
  const excluded = () => { const query = { player, excluded: [] }; api.emitCustomEvent("runecrafting:ourania-runes", query); return query.excluded; };
  assert.deepEqual(excluded(), [], "not equipped");
  const expected = [["MIND_RUNE"], ["MIND_RUNE", "BODY_RUNE"], ["MIND_RUNE", "BODY_RUNE", "AIR_RUNE", "WATER_RUNE", "EARTH_RUNE", "FIRE_RUNE"]];
  // Script 5789's level XP: 1, 2,000 and 8,000.
  for (const [index, xp] of [1, 2000, 8000].entries()) {
    player.setAttribute(FRAGMENTS_ATTRIBUTE, { 48: xp });
    player.setAttribute(SLOTS_ATTRIBUTE, [48]);
    assert.deepEqual(excluded(), expected[index].map((name) => ItemIdentifiers[name]), `level ${index + 1}`);
  }
});

test("the Ourania roll never makes an excluded rune, and is unchanged without exclusions", () => {
  const Runecrafting = require("../plugins/skills/Runecrafting.plugin.js")._test;
  Runecrafting.initialize(api);
  const runes = Runecrafting.ouraniaRunes();
  const excluded = runes.slice(0, 3).map((rune) => rune.runeId);
  const weights = Runecrafting.ouraniaWeights(99);
  assert.equal(Runecrafting.ouraniaOdds(weights, []).weights, weights);
  const odds = Runecrafting.ouraniaOdds(weights, excluded);
  const made = new Set();
  for (let roll = 0; roll < odds.rolls; roll++) made.add(Runecrafting.rollOuraniaRune(odds, () => roll / odds.rolls).runeId);
  for (const id of excluded) assert.ok(!made.has(id), `rune ${id}`);
  const possible = runes.filter((rune, index) => weights[index] > 0 && !excluded.includes(rune.runeId));
  assert.equal(made.size, possible.length, "every other rune still comes up");
});

test("a new character starts by the Sage in Catherby, and Home Teleport goes there", () => {
  const player = character("home-new");
  const home = () => { const query = { player, destination: null }; api.emitCustomEvent("home-teleport:destination", query); return query.destination; };
  assert.deepEqual([player.getLocation().getX(), player.getLocation().getY()], [2775, 3433]);
  assert.deepEqual([home().getX(), home().getY(), home().getZ()], [2775, 3433, 0]);
});

test("a league without a home of its own keeps the world's spawn and the spellbooks' homes", () => {
  worldLeague = 4;
  const player = character("home-trl");
  worldLeague = 3;
  const query = { player, destination: null };
  api.emitCustomEvent("home-teleport:destination", query);
  assert.equal(query.destination, null);
  assert.notEqual(player.getLocation().getY(), 3433);
});

test("from tier 6 a Slayer master offers every task, with his own kill count; below it none", () => {
  const player = character("tier-slayer");
  const offer = () => { const query = { player, choices: 0, amount: null, boss: false }; api.emitCustomEvent("slayer:task-offer", query); return query; };
  reach(player, 3000);
  assert.equal(offer().choices, 0, "tier 5");
  reach(player, 7500);
  assert.deepEqual([offer().choices, offer().amount, offer().boss], [Number.POSITIVE_INFINITY, "rolled", true]);
});
