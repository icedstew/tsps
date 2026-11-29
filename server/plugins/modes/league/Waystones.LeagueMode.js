/**
 * Shattered Relics' waystones (https://oldschool.runescape.wiki/w/Waystone_(Shattered_Relics_League);
 * data/league-shattered.json `waystones`): a stone in each of twelve places, off until the
 * character Activates it, then free to Teleport from to any other it has activated. Each stone is
 * two locs, so each character is shown its own: loc registered to its owner, which the server
 * sends again on every scene it comes back to, and removed at logout.
 */
const Common = require("./Common.LeagueMode");
const { data, isShattered } = require("./Shattered.LeagueMode");

/** The names of the stones this character has activated. */
const ACTIVATED_ATTRIBUTE = "league:waystones";
const PAGE_SIZE = 5;
/** Player -> stone name -> its loc as the player sees it. */
const shown = new WeakMap();

const config = () => data.waystones;
/** Where a stone's teleport lands, and the quest it needs: the portable waystone's own list. */
const destination = (name) => data.sageEffects.waystone.places.find((place) => place.name === name);

function activated(player) {
  const value = player.getAttribute(ACTIVATED_ATTRIBUTE);
  return Array.isArray(value) ? value : [];
}

function show(player, stone) {
  const { GameObject, Location, ObjectManager } = Common.core;
  const [x, y] = stone.tile;
  const id = activated(player).includes(stone.name) ? stone.teleport : stone.activate;
  const object = new GameObject(id, new Location(x, y, 0), config().locType, 0, null).setOwner(player);
  // The same tile, shape and owner: this replaces the stone's other loc.
  ObjectManager.register(object, true);
  shown.get(player).set(stone.name, object);
}

function login({ player }) {
  if (!isShattered(player)) return;
  shown.set(player, new Map());
  for (const stone of config().places) show(player, stone);
}

function logout({ player }) {
  const stones = shown.get(player);
  if (!stones) return;
  for (const object of stones.values()) Common.core.ObjectManager.deregister(object, false);
  shown.delete(player);
}

function activate(player, stone) {
  if (activated(player).includes(stone.name)) return;
  player.setAttribute(ACTIVATED_ATTRIBUTE, [...activated(player), stone.name]);
  show(player, stone);
  player.sendMessage(config().messages.activated);
}

function travel(player, name) {
  const [x, y, z] = destination(name).tile;
  const { TeleportHandler, TeleportType, Location } = Common.core;
  const target = new Location(x, y, z);
  const { wildernessLevel } = data.sageEffects.waystone;
  if (!TeleportHandler.checkReqs(player, target, wildernessLevel)) return;
  TeleportHandler.confirm(player, target, () => TeleportHandler.teleport(player, target, TeleportType.NORMAL, false), wildernessLevel);
}

/** The other stones the character activated, in pages when there are more than a menu holds. */
function menu(player, here, from = 0) {
  const names = config().places.map((stone) => stone.name).filter((name) => name !== here && activated(player).includes(name));
  if (!names.length) {
    player.sendMessage(config().messages.none);
    return;
  }
  const paged = names.length > PAGE_SIZE;
  const room = paged ? PAGE_SIZE - 1 : PAGE_SIZE;
  const options = names.slice(from, from + room).flatMap((name) => [name, () => travel(player, name)]);
  if (paged) options.push(data.messages.waystoneMore, () => menu(player, here, from + room < names.length ? from + room : 0));
  Common.api.sendMultiChatboxPrompt(player, data.messages.waystoneChoose, ...options);
}

function stoneOf(objectId) {
  return config().places.find((stone) => stone.activate === objectId || stone.teleport === objectId);
}

/** Activate or Teleport on a stone's loc. */
function click({ player, object, objectId }) {
  const id = Number(objectId ?? object?.getId?.());
  const stone = stoneOf(id);
  if (!stone || !isShattered(player)) return false;
  if (!activated(player).includes(stone.name)) activate(player, stone);
  else menu(player, stone.name);
  return true;
}

module.exports = function attach(api) {
  api.persistAttribute(ACTIVATED_ATTRIBUTE, []);
  api.onCustomEvent("league:login", login);
  api.onPlayerLogout(logout);
  for (const stone of config().places) api.onObjectInteraction(`${stone.name} Waystone`, { Activate: click, Teleport: click });
};

module.exports._test = { activated, activate, menu, travel, click, shown, ACTIVATED_ATTRIBUTE };
