"use strict";

// OPT-IN PREPARATION. Progression remains closed; PvP follows the permanent-world rules; see the preparation document.
module.exports = {
  name: "DeadmanMode",
  description: "Unfinished permanent Deadman mode: character entry, protection, combat brackets, risk, skulls and guarded towns. XP is disabled.",
  members: true,
  config: {
    "DeadmanMode:enabled": {
      type: "boolean", label: "Deadman source preparation", default: false,
      help: "Unfinished permanent Deadman world: PvP by combat bracket and risk outside the guarded towns. Blocks all XP; not yet a playable Deadman world. Restart to change.",
    },
  },
  register(api) {
    require("./deadman/WorldType.DeadmanMode")(api);
    require("./deadman/Preparation.DeadmanMode")(api);
    require("./deadman/Safezones.DeadmanMode")(api);
    require("./deadman/Attack.DeadmanMode")(api);
  },
};
