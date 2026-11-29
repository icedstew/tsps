// Run after `yarn build`: node --test tests/league-shattered-tasks.test.cjs
// Leagues III - Shattered Relics' task catalog (docs/leagues.md, Tasks): six tiers with the Wiki's
// points, the tier dropdown and row icons its client had, and awards that pay Sage's Renown.
const assert = require("node:assert/strict");
const path = require("node:path");
const { test, before } = require("node:test");

const { Server } = require("../dist/Server");
Server.installProductionPathResolver();

const { CachePipeline } = require("../dist/game/cache/CachePipeline");
const { CacheDefinitions } = require("../dist/game/cache/CacheDefinitions");
const { CacheIndexDat2 } = require("../dist/game/cache/codec/rs/cache/CacheIndex");
const { IndexType } = require("../dist/game/cache/codec/rs/cache/IndexType");
const { PluginManager } = require("../dist/plugins/PluginManager");
const { Player } = require("../dist/game/entity/impl/player/Player");
const { GameConstants } = require("../dist/game/GameConstants");
const { Skill } = require("../dist/game/model/Skill");
const { SkillManager } = require("../dist/game/content/skill/SkillManager");

const catalog = require("../plugins/modes/data/league-tasks.json");
const list = require("../plugins/modes/data/league-task-list.json");

const III = catalog.leagues["3"];
const TIERS = ["Beginner", "Easy", "Medium", "Hard", "Elite", "Master"];
/** The Wiki's points by tier (Shattered_Relics_League/Tasks). */
const POINTS = [5, 5, 25, 50, 125, 250];
/** Sage's Renown by tier (the same page). */
const RENOWN = [1, 1, 2, 3, 4, 5];
const uid = (group, child) => (group << 16) | child;

const hooks = {};
const custom = {};
let api;
let worldLeague = 3;

before(async () => {
  await CachePipeline.initialize(path.resolve(__dirname, ".."));
  const core = PluginManager.getCoreApi();
  GameConstants.setWorldProfile("league");
  const lists = {};
  const on = (name) => (handler) => {
    (lists[name] ??= []).push(handler);
    hooks[name] = (event) => {
      let result;
      for (const attached of lists[name]) {
        const answer = attached(event);
        if (answer !== undefined) result = answer;
      }
      return result;
    };
  };
  api = new Proxy({
    core,
    persistAttribute() {},
    getSkillManager: () => SkillManager,
    getPluginConfig: (key, fallback) => (key === "league:type" ? worldLeague : fallback),
    setWorldProfile: (profile) => GameConstants.setWorldProfile(profile),
    registerCommand: (name, handler) => (hooks[`command:${name}`] = handler),
    onInterfaceActionButton: (ids, handler) => {
      for (const id of [].concat(ids)) on(`button:${id}`)(handler);
    },
    onCustomEvent: (name, handler) => (custom[name] = (custom[name] ?? []).concat(handler)),
    emitCustomEvent: (name, payload) => {
      for (const handler of custom[name] ?? []) handler(payload);
    },
  }, { get: (target, key) => (key in target ? target[key] : on(String(key))) });
  custom["quest:is-complete"] = [(request) => { request.complete = false; }];
  require("../plugins/modes/Base.LeagueMode").register(api);
  require("../plugins/modes/Points.LeagueMode").register(api);
  require("../plugins/modes/Tasks.LeagueMode").register(api);
  require("../plugins/modes/AreaUnlocks.LeagueMode").register(api);
});

function character(name) {
  const player = new Player(null);
  player.setUsername(name);
  player.setProfile("league");
  const sent = { messages: [], varbits: new Map(), varps: new Map(), content: [], flags: [] };
  const sender = new Proxy({}, {
    get: (target, key) => {
      switch (key) {
        case "sendVarbit": return (id, value) => (sent.varbits.set(id, value), sender);
        case "sendConfig": return (id, value) => (sent.varps.set(id, value), sender);
        case "sendContentData": return (source, datasets) => (sent.content.push(datasets), sender);
        case "sendInterfaceFlagsRange": return (...args) => (sent.flags.push(args), sender);
        default: return () => sender;
      }
    },
  });
  player.getPacketSender = () => sender;
  player.sendMessage = (text) => sent.messages.push(text);
  hooks.onPlayerLogin({ player, username: name, isNewAccount: true, profile: "league" });
  return Object.assign(player, { sent });
}

const dataset = (player, key) => player.sent.content.flat().filter((entry) => entry.key === key).at(-1)?.rows;
const enumOf = (player, id) => dataset(player, "enumOverrides").find((row) => row.enumId === id);
const ask = (name, payload) => { api.emitCustomEvent(name, payload); return payload; };

test("the catalog: each tier pays the Wiki's points, and most tasks have a trigger", () => {
  assert.deepEqual(III.tiers, TIERS);
  assert.equal(III.tasks.length, 1260);
  for (const task of III.tasks) assert.equal(task.points, POINTS[task.tier - 1], task.id);
  // A floor, so a generator change that loses triggers fails here.
  assert.ok(III.tasks.filter((task) => task.trigger).length >= 755);
});

test("login sends the list, six tiers' points, and the 2022 tier dropdown and icons", () => {
  const player = character("sr-login");
  assert.equal(enumOf(player, 5950).entries.length, 1260);
  assert.deepEqual(enumOf(player, 2671).entries, POINTS.map((points, index) => [index + 1, points]));
  assert.deepEqual(enumOf(player, 2676), { enumId: 2676, valueType: "s", defaultValue: "null", entries: [[-1, "Tier"], [0, "All"], ...TIERS.map((name, index) => [index + 1, name])] });
  const icons = enumOf(player, 2674).entries;
  assert.deepEqual(icons.map(([tier]) => tier), [1, 2, 3, 4, 5, 6]);
  const sprites = CacheIndexDat2.fromStore(IndexType.DAT2.sprites, CachePipeline.getStore());
  for (const [, sprite] of icons) assert.ok(sprites.getFileSmart(sprite)?.data.length > 0, `sprite ${sprite} is still in this cache`);
  // Easy to Master keep the icons this cache gives them.
  assert.deepEqual(icons.slice(1).map(([, sprite]) => sprite), [...CacheDefinitions.getEnumValues(2674).values()]);
  const rows = dataset(player, "dbRowOverrides");
  assert.equal(rows.length, 1260);
  assert.equal(rows[0].rowId, 330000);
});

test("a five-tier league keeps the cache's tier dropdown and icons", () => {
  worldLeague = 4;
  const player = character("trl-login");
  worldLeague = 3;
  assert.equal(enumOf(player, 2676), undefined);
  assert.equal(enumOf(player, 2674), undefined);
});

test("the side panel's Tasks button (league:open-tasks) opens the list with rows to the task count", () => {
  const player = character("sr-open");
  const payloads = player.sent.content.length;
  api.emitCustomEvent("league:open-tasks", { player });
  assert.equal(player.sent.content.length, payloads + 1, "the list's rows are sent again");
  const { group, rows } = list.interface;
  assert.ok(player.sent.flags.some(([id, from, to]) => id === uid(group, rows) && from === 0 && to === III.tasks.length));
});

test("every tier fits the client: the filter varbit and the dropdown's click slots", () => {
  const varbit = CacheDefinitions.getVarbit(list.filters.tier.varbit);
  assert.ok((1 << (varbit.endBit - varbit.startBit + 1)) > TIERS.length, "league_task_filter_tier holds 0-6");
  // Slot 1 is "All", so Master is slot 7.
  assert.ok(list.filters.tier.slots[1] >= TIERS.length + 1);
});

test("a level task awards 5 points, a beginner message and 1 renown", () => {
  const player = character("sr-level");
  const before = ask("league:renown", { player, renown: 0 }).renown;
  const skills = player.getSkillManager();
  skills.setExperiences(Skill.ATTACK, SkillManager.getExperienceForLevel(5), false);
  skills.setMaxLevels(Skill.ATTACK, 5, false);
  hooks.onPlayerLevelUp({ player, skill: Skill.ATTACK, oldLevel: 1, newLevel: 5 });
  assert.ok(Object.keys(player.getAttribute("league:tasks")).includes("achieve-your-first-level-5"));
  const tasks = Object.keys(player.getAttribute("league:tasks"));
  const earned = tasks.map((id) => III.tasks.find((task) => task.id === id));
  assert.equal(ask("league:points", { player, points: 0, tasks: 0 }).points, earned.reduce((sum, task) => sum + task.points, 0));
  assert.equal(ask("league:renown", { player, renown: 0 }).renown - before, earned.reduce((sum, task) => sum + RENOWN[task.tier - 1], 0));
  assert.ok(player.sent.messages.some((text) => text.startsWith("Congratulations, you've completed a beginner task: ")), player.sent.messages.join("\n"));
});

test("each tier's award pays that tier's renown", () => {
  const player = character("sr-renown");
  for (const [index, renown] of RENOWN.entries()) {
    const task = III.tasks.find((each) => each.tier === index + 1 && !player.getAttribute("league:tasks")?.[each.id]);
    const before = ask("league:renown", { player, renown: 0 }).renown;
    assert.equal(ask("league:complete-task", { player, id: task.id }).completed, true, task.id);
    assert.equal(ask("league:renown", { player, renown: 0 }).renown - before, renown, TIERS[index]);
  }
});

const npc = (name) => ({ getCurrentDefinition: () => ({ getName: () => name }), getMaxHitpoints: () => 10 });
const kill = (player, name, x, y) => hooks.onNpcDeath({ killer: player, npc: npc(name), npcId: 0, location: { x, y, z: 0 } });
const done = (player, id) => Object.hasOwn(player.getAttribute("league:tasks") ?? {}, id);
/** The id of the task with this description (each used here is on one task). */
const taskId = (description) => III.tasks.find((task) => task.description === description).id;

test("a task naming a region counts only there, though this league locks no areas", () => {
  const player = character("sr-region");
  kill(player, "Green dragon", 3222, 3218); // Lumbridge
  assert.equal(done(player, "defeat-a-green-dragon-in-the-wilderness"), false);
  kill(player, "Green dragon", 3140, 3700);
  assert.equal(done(player, "defeat-a-green-dragon-in-the-wilderness"), true);
});

test("asking only what locks a tile still answers open for this league", () => {
  const query = { x: 3140, y: 3700, league: 3, area: undefined };
  api.emitCustomEvent("league:area-at", query);
  assert.equal(query.area, null);
});

test("every region-bound trigger names a region of the map table", () => {
  const areas = require("../plugins/modes/data/league-areas.json").areas;
  const ids = new Set(Object.keys(areas).map(Number));
  const bound = III.tasks.filter((task) => task.trigger?.area !== undefined);
  assert.ok(bound.length > 50, String(bound.length));
  for (const task of bound) assert.ok(ids.has(task.trigger.area), `${task.id}: ${task.trigger.area}`);
});

test("the hand-mapped Shattered Relics triggers name its own tasks, and any region is one of the map table's", () => {
  const overlay = require("../plugins/modes/data/league-task-triggers.json")["3"];
  const ids = new Set(III.tasks.map((task) => task.id));
  for (const [id, trigger] of Object.entries(overlay)) {
    assert.ok(ids.has(id), id);
    if (trigger.area !== undefined) assert.ok(Object.hasOwn(require("../plugins/modes/data/league-areas.json").areas, trigger.area), `${id}: ${trigger.area}`);
  }
  assert.equal(overlay["steal-10-artefacts"].count, 10);
});

const mastersFile = require("../plugins/skills/data/slayer-masters.json").masters;
const overlayIII = require("../plugins/modes/data/league-task-triggers.json")["3"];

test("coverage floor: at least 1,088 of the 1,260 tasks have a trigger", () => {
  const mapped = III.tasks.filter((task) => task.trigger || overlayIII[task.id]);
  assert.ok(mapped.length >= 1088, String(mapped.length));
});

test("slayer assignment tasks name real masters, and fire for theirs only", () => {
  const names = new Set(Object.values(mastersFile).map((master) => master.names[0]));
  for (const trigger of Object.values(overlayIII)) {
    if (trigger.event !== "slayer:task-assigned" || !trigger.where) continue;
    for (const name of [].concat(trigger.where.masterName)) assert.ok(names.has(name), name);
  }
  const player = character("sr-slayer");
  api.emitCustomEvent("slayer:task-assigned", { player, masterName: "Turael" });
  assert.ok(done(player, "receive-a-slayer-task"));
  assert.equal(done(player, taskId("Receive a Slayer Task from Vannaka in Edgeville Dungeon.")), false);
  api.emitCustomEvent("slayer:task-assigned", { player, masterName: "Vannaka" });
  assert.ok(done(player, taskId("Receive a Slayer Task from Vannaka in Edgeville Dungeon.")));
});

test("Open the Leagues Menu completes when the Leagues tab is opened", () => {
  const player = character("sr-menu");
  const id = taskId("Open the Leagues Menu found within the Journal Panel.");
  assert.equal(done(player, id), false);
  hooks[`button:${uid(629, 34)}`]({ player });
  assert.ok(done(player, id));
});

test("a Combat Achievement count asks for that tier's own achievements; all of a tier needs every one", () => {
  let easy = { done: 4, total: 6 };
  custom["combat-achievements:summary"] = [(query) => { query.completed = 50; query.speed = 0; query.monsters = []; query.tiers = { easy, hard: { done: 0, total: 9 } }; }];
  const player = character("sr-ca");
  const five = taskId("Complete 5 Easy Combat Achievements.");
  const every = taskId("Complete all Easy Combat Achievements.");
  api.emitCustomEvent("combat-achievements:completed", { player });
  assert.equal(done(player, five), false, "4 of the tier, 50 in all");
  assert.equal(done(player, taskId("Complete a Hard Combat Achievement.")), false);
  easy = { done: 5, total: 6 };
  api.emitCustomEvent("combat-achievements:completed", { player });
  assert.equal(done(player, five), true);
  assert.equal(done(player, every), false);
  easy = { done: 6, total: 6 };
  api.emitCustomEvent("combat-achievements:completed", { player });
  assert.equal(done(player, every), true);
  delete custom["combat-achievements:summary"];
});

test("fragment tasks: a set active, then a fragment at the last level", () => {
  const player = character("sr-fragments");
  const Fragments = require("../plugins/modes/league/Fragments.LeagueMode");
  const { FRAGMENTS_ATTRIBUTE, SLOTS_ATTRIBUTE } = Fragments._test;
  const oneSet = taskId("Fully activate 1 Set Effect with your equipped Fragments.");
  const oneMax = taskId("Achieve the maximum level on 1 Fragment.");
  // Two fragments sharing a set, which needs two pieces (Fast Metabolism, set 8).
  const pair = [...Fragments.allDefinitions()].filter(([, fragment]) => fragment.sets.includes(8)).map(([id]) => id).slice(0, 2);
  player.setAttribute(FRAGMENTS_ATTRIBUTE, Object.fromEntries(pair.map((id) => [id, 1])));
  player.setAttribute(SLOTS_ATTRIBUTE, [pair[0]]);
  api.emitCustomEvent("league:fragments-changed", { player });
  assert.equal(done(player, oneSet), false, "one piece");
  player.setAttribute(SLOTS_ATTRIBUTE, pair);
  api.emitCustomEvent("league:fragments-changed", { player });
  assert.equal(done(player, oneSet), true);
  assert.equal(done(player, oneMax), false);
  api.emitCustomEvent("league:grant-fragment", { player, id: pair[0], xp: 8000 });
  assert.equal(done(player, oneMax), true);
  assert.equal(done(player, taskId("Obtain all Fragments, then level them all to their maximum.")), false);
});
