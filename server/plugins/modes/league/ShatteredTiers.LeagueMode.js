/**
 * Shattered Relics' tiers (https://oldschool.runescape.wiki/w/Shattered_Relics_League#Tiers): a
 * tier is a fragment slot, reached at the points the cache's enum 4127 gives, not a relic pick. This
 * answers `league:highest-tier`, so the XP rate and the tier passives (leagues.json) follow the
 * points, and hands out the fragment each new tier gives (data/league-shattered.json
 * `tierFragments`), once each: random among those of its kind the character does not own, else
 * one it can still level (a duplicate's XP), else nothing.
 */
const Common = require("./Common.LeagueMode");
const Fragments = require("./Fragments.LeagueMode");
const { data, isShattered } = require("./Shattered.LeagueMode");

/** The highest tier (1-based) whose fragment the character has been given. */
const REWARDED_ATTRIBUTE = "league:tier-fragments";

/** `league:highest-tier` { player, tier }: 0-based, -1 for none. */
function answerHighestTier(query) {
  if (!isShattered(query?.player)) return;
  query.tier = Math.max(query.tier ?? -1, Fragments.openSlots(query.player) - 1);
}

/** The fragment ids a tier's reward is picked from: one by name, a combat tier's, or a category's. */
function candidates(reward) {
  const { items } = data.fragmentDrops;
  return [...Fragments.allDefinitions()].filter(([, fragment]) => {
    if (reward.name) return fragment.name === reward.name;
    if (reward.combatTier) return fragment.item === items.combat && fragment.tier === reward.combatTier;
    return fragment.item === items[reward.category];
  }).map(([id]) => id);
}

function pick(player, reward, random = Math.random) {
  const all = candidates(reward);
  const unowned = all.filter((id) => Fragments.ownedLevel(player, id) === 0);
  const pool = unowned.length ? unowned : all.filter((id) => Fragments.findable(player, id));
  return pool.length ? pool[Math.floor(random() * pool.length)] : null;
}

/** Gives every reached tier's fragment not given yet. */
function reward(player) {
  if (!isShattered(player)) return;
  const reached = Fragments.openSlots(player);
  const { rewards, message } = data.tierFragments;
  for (let tier = (Number(player.getAttribute(REWARDED_ATTRIBUTE)) || 0) + 1; tier <= reached; tier++) {
    player.setAttribute(REWARDED_ATTRIBUTE, tier);
    if (!rewards[tier]) continue;
    const id = pick(player, rewards[tier]);
    if (id === null) continue;
    Fragments.award(player, id);
    player.sendMessage(message.replace("{name}", Fragments.definition(id).name));
  }
}

function pointsChanged({ player }) {
  reward(player);
}

function login({ player }) {
  reward(player);
}

module.exports = function attach(api) {
  api.persistAttribute(REWARDED_ATTRIBUTE, 0);
  api.onCustomEvent("league:highest-tier", answerHighestTier);
  api.onCustomEvent("league:points-changed", pointsChanged);
  api.onCustomEvent("league:login", login);
};

module.exports._test = { candidates, pick, REWARDED_ATTRIBUTE };
