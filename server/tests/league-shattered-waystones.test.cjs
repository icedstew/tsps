// Run after `yarn build`: node --test tests/league-shattered-waystones.test.cjs
// Shattered Relics' waystones (docs/leagues.md "Shattered Relics"; Wiki
// Waystone_(Shattered_Relics_League)): the cache's own locs on the Wiki's tiles, off until a
// character activates one, each character seeing its own, and travel between activated ones.
const assert = require("node:assert/strict");
const path = require("node:path");
const { test, before, beforeEach } = require("node:test");

const { Server } = require("../dist/Server");
Server.installProductionPathResolver();

const { CachePipeline } = require("../dist/game/cache/CachePipeline");
const { CacheDefinitions } = require("../dist/game/cache/CacheDefinitions");
const { PluginManager } = require("../dist/plugins/PluginManager");
const { Player } = require("../dist/game/entity/impl/player/Player");
const { GameConstants } = require("../dist/game/GameConstants");

const shattered = require("../plugins/modes/data/league-shattered.json");
const { places } = shattered.waystones;
const landings = shattered.sageEffects.waystone.places;

let core;
let Waystones;
let worldLeague = 3;
const hooks = {};
const custom = {};
const menus = [];
const teleports = [];

before(async () => {
  await CachePipeline.initialize(path.resolve(__dirname, ".."));
  core = PluginManager.getCoreApi();
  core.RegionManager.init();
  GameConstants.setWorldProfile("league");
  const lists = {};
  const on = (name) => (handler, actions) => {
    if (typeof handler !== "function") {
      hooks[`object:${handler}`] = actions;
      return;
    }
    (lists[name] ??= []).push(handler);
    hooks[name] = (event) => {
      for (const attached of lists[name]) attached(event);
    };
  };
  const api = new Proxy({
    // The real teleport takes ticks; this records where it was sent.
    core: { ...core, TeleportHandler: {
      checkReqs: () => true,
      confirm: (player, to, go) => go(),
      teleport: (player, to) => teleports.push([to.getX(), to.getY(), to.getZ()]),
    } },
    persistAttribute() {},
    getPluginConfig: (key, fallback) => (key === "league:type" ? worldLeague : fallback),
    setWorldProfile: (profile) => GameConstants.setWorldProfile(profile),
    getSkillManager: () => require("../dist/game/content/skill/SkillManager").SkillManager,
    sendMultiChatboxPrompt: (player, title, ...flat) => {
      const entries = [];
      for (let index = 0; index < flat.length; index += 2) entries.push([flat[index], flat[index + 1]]);
      menus.push(entries);
    },
    onCustomEvent: (name, handler) => (custom[name] = (custom[name] ?? []).concat(handler)),
    emitCustomEvent: (name, payload) => {
      for (const handler of custom[name] ?? []) handler(payload);
    },
  }, { get: (target, key) => (key in target ? target[key] : on(String(key))) });
  require("../plugins/modes/Base.LeagueMode").register(api);
  require("../plugins/modes/Points.LeagueMode").register(api);
  Waystones = require("../plugins/modes/league/Waystones.LeagueMode")._test;
});

beforeEach(() => {
  menus.length = 0;
  teleports.length = 0;
});

function character(name) {
  const player = new Player(null);
  player.setUsername(name);
  player.setProfile("league");
  const messages = [];
  const sender = new Proxy({}, { get: () => () => sender });
  player.getPacketSender = () => sender;
  player.sendMessage = (text) => messages.push(text);
  hooks.onPlayerLogin({ player, username: name, isNewAccount: false, profile: "league" });
  return Object.assign(player, { messages });
}

const seen = (player, name) => Waystones.shown.get(player)?.get(name)?.getId();
const stone = (name) => places.find((each) => each.name === name);
const use = (player, name) => hooks[`object:${name} Waystone`][Waystones.activated(player).includes(name) ? "Teleport" : "Activate"]({ player, objectId: seen(player, name) });

test("each stone's two locs are this cache's, off with Activate and on with Teleport", () => {
  assert.equal(places.length, 12);
  for (const { name, activate, teleport } of places) {
    for (const [id, option] of [[activate, "Activate"], [teleport, "Teleport"]]) {
      const loc = CacheDefinitions.getObject(id);
      assert.equal(loc.name, `${name} Waystone`, String(id));
      assert.ok(loc.actions.includes(option), `${id}: ${option}`);
    }
  }
});

test("every landing tile is open ground beside its stone", () => {
  assert.deepEqual(landings.map((each) => each.name).sort(), places.map((each) => each.name).sort());
  for (const { name, tile: [x, y, z] } of landings) {
    const [sx, sy] = stone(name).tile;
    assert.equal(Math.abs(x - sx) + Math.abs(y - sy), 1, `${name}: beside`);
    assert.equal(core.RegionManager.blocked(new core.Location(x, y, z), null), false, `${name}: open`);
  }
});

test("a character sees every stone off, and Activate turns on only its own", () => {
  const first = character("way-first");
  const second = character("way-second");
  for (const { name, activate } of places) assert.equal(seen(first, name), activate, name);
  use(first, "Catherby");
  assert.equal(seen(first, "Catherby"), stone("Catherby").teleport);
  assert.equal(seen(first, "Varrock"), stone("Varrock").activate);
  assert.equal(seen(second, "Catherby"), stone("Catherby").activate, "another character's stays off");
  assert.deepEqual(first.messages.slice(-1), ["You activate the waystone."]);
  assert.equal(menus.length, 0, "activating opens no menu");
});

test("Teleport lists only the other activated stones and lands beside the picked one", () => {
  const player = character("way-travel");
  use(player, "Catherby");
  use(player, "Catherby");
  assert.equal(menus.length, 0);
  assert.equal(player.messages.at(-1), "You have not activated any other waystones.");
  use(player, "Varrock");
  use(player, "Catherby");
  assert.deepEqual(menus.at(-1).map(([label]) => label), ["Varrock"]);
  menus.at(-1)[0][1]();
  assert.deepEqual(teleports, [landings.find((each) => each.name === "Varrock").tile]);
});

test("more stones than a menu holds come in pages that reach every one", () => {
  const player = character("way-pages");
  for (const { name } of places) Waystones.activate(player, stone(name));
  Waystones.menu(player, "Catherby");
  const listed = new Set();
  for (let page = 0; page < 4; page++) {
    const entries = menus.at(-1);
    assert.ok(entries.length <= 5);
    for (const [label] of entries.slice(0, -1)) listed.add(label);
    entries.at(-1)[1]();
  }
  assert.equal(listed.size, 11);
  assert.ok(!listed.has("Catherby"));
});

test("activations are kept: the stone is on again at the next login, and logout removes the character's locs", () => {
  const player = character("way-relog");
  use(player, "Lumbridge");
  const kept = player.getAttribute(Waystones.ACTIVATED_ATTRIBUTE);
  hooks.onPlayerLogout({ player });
  assert.equal(Waystones.shown.get(player), undefined);
  hooks.onPlayerLogin({ player, username: "way-relog", isNewAccount: false, profile: "league" });
  assert.deepEqual(player.getAttribute(Waystones.ACTIVATED_ATTRIBUTE), kept);
  assert.equal(seen(player, "Lumbridge"), stone("Lumbridge").teleport);
});

test("another league's character sees no stones", () => {
  worldLeague = 4;
  const player = character("way-trl");
  worldLeague = 3;
  assert.equal(Waystones.shown.get(player), undefined);
});
