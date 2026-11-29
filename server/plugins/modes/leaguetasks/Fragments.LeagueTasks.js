/**
 * Shattered Relics' tasks about fragments themselves, which no game deed names:
 * `fragment-sets { count }`, that many set effects active at once, and `fragments-maxed
 * { count | all }`, that many fragments (or every one there is) owned at the last level. Asked of
 * the fragments unit (`league:fragment-progress` { player } -> { activeSets, maxed, total })
 * whenever the slots or a fragment's level change, and at login.
 */
const Common = require("./Common.LeagueTasks");
const Complete = require("./Complete.LeagueTasks");

const KINDS = new Set(["fragment-sets", "fragments-maxed"]);

function reached(trigger, progress) {
  if (trigger.kind === "fragment-sets") return progress.activeSets >= trigger.count;
  return progress.total > 0 && progress.maxed >= (trigger.all ? progress.total : trigger.count);
}

function check({ player }) {
  const type = player ? Common.leagueOf(player) : null;
  if (type === null) return;
  const done = new Set(Common.completedIds(player));
  const open = Common.catalog(type).tasks.filter((task) => KINDS.has(task.trigger?.kind) && !done.has(task.id));
  if (!open.length) return;
  const progress = { player, activeSets: 0, maxed: 0, total: 0 };
  Common.api.emitCustomEvent("league:fragment-progress", progress);
  for (const task of open) if (reached(task.trigger, progress)) Complete.complete(player, task.id, type);
}

module.exports = function attach(api) {
  api.onCustomEvent("league:fragments-changed", check);
  api.onCustomEvent("league:fragment-levelled", check);
  api.onCustomEvent("league:login", check);
};
