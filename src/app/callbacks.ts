/** What each button and choice in the UI does. */
import { saveSeenVersion, saveSettings } from "../profile.ts";
import { buyMastery, refundMastery, sellMastery } from "../sim/meta/mastery.ts";
import { buy, refund, sell, type Profile } from "../sim/meta/meta.ts";
import {
  banishOffer,
  chooseUpgrade,
  claimChest,
  closeWaiting,
  rerollOffers,
  toggleLock,
} from "../sim/upgrades/upgrades.ts";
import { nextSpeed } from "../speed.ts";
import type { UiCallbacks } from "../ui/types.ts";
import type { Game } from "./game.ts";

type RunCallbacks = Pick<
  UiCallbacks,
  "onStart" | "onDaily" | "onContinue" | "onMenu" | "onRestart" | "onResume" | "onKeepGoing"
>;
type ChoiceCallbacks = Pick<
  UiCallbacks,
  "onChoose" | "onClaim" | "onReroll" | "onBanish" | "onLock" | "onOpenWaiting" | "onLater"
>;
type ProfileCallbacks = Pick<
  UiCallbacks,
  "onBuy" | "onSell" | "onRefund" | "onMaster" | "onUnmaster" | "onRefundMastery" | "onEquip"
>;
type SettingCallbacks = Omit<UiCallbacks, keyof (RunCallbacks & ChoiceCallbacks & ProfileCallbacks)>;

const runCallbacks = (game: Game): RunCallbacks => ({
  onStart: (seed, chosen) => {
    game.modifiers = [...chosen];
    game.startRun(seed);
  },
  onDaily: () => game.startDaily(),
  onContinue: () => game.continueRun(),
  onMenu: () => game.toMenu(),
  // A daily is replayed as that day's daily, whatever seed is asked for.
  onRestart: (seed) => (game.world.daily === null ? game.startRun(seed) : game.startDaily(game.world.daily)),
  onResume: () => game.setPaused(false),
  onKeepGoing: () => game.keepGoing(),
});

const choiceCallbacks = (game: Game): ChoiceCallbacks => ({
  onChoose: (index) => {
    chooseUpgrade(game.world, index);
    game.persist();
    game.closeChoice();
  },
  onClaim: (pick) => {
    claimChest(game.world, pick);
    game.persist();
    game.closeChoice();
  },
  // Saved at once, so a refresh can't undo a choice.
  onReroll: () => {
    rerollOffers(game.world);
    game.persist();
  },
  onBanish: (index) => {
    banishOffer(game.world, index);
    game.persist();
    // The last mod on the table can be banished, which leaves nothing to choose.
    game.closeChoice();
  },
  onLock: (index) => {
    toggleLock(game.world, index);
    game.persist();
  },
  // Delivered to the sim on the next tick, like a key.
  onOpenWaiting: () => game.input.open(),
  onLater: () => {
    closeWaiting(game.world);
    game.persist();
    game.closeChoice();
  },
});

/** A purchase or sale the rules turn down leaves the profile as it was. */
const accept = (game: Game, next: Profile | null): void => {
  if (next) game.updateProfile(next);
};

const profileCallbacks = (game: Game): ProfileCallbacks => ({
  onBuy: (id) => accept(game, buy(game.profile, id)),
  onSell: (id) => accept(game, sell(game.profile, id)),
  onRefund: () => game.updateProfile(refund(game.profile)),
  onMaster: (weapon) => accept(game, buyMastery(game.profile, weapon)),
  onUnmaster: (weapon) => accept(game, sellMastery(game.profile, weapon)),
  onRefundMastery: () => game.updateProfile(refundMastery(game.profile)),
  onEquip: (equip) => game.updateProfile({ ...game.profile, ...equip }),
});

const settingCallbacks = (game: Game): SettingCallbacks => ({
  onCycleSpeed: () => game.setSpeed(nextSpeed(game.speed)),
  onToggleShake: () => game.toggle("shake"),
  onToggleFlash: () => game.toggle("flash"),
  onToggleMute: () => game.toggleMute(),
  onToggleNumbers: () => game.toggle("numbers"),
  onToggleBars: () => game.toggle("bars"),
  onToggleDamage: () => game.toggle("damage"),
  onToggleBuild: () => game.toggle("buildIcons"),
  onToggleSlowOnLow: () => game.toggle("slowOnLow"),
  onToggleHold: () => game.toggle("holdLevels"),
  onTogglePick: () => game.toggle("pickLevels"),
  onVolume: (kind, value) => {
    game.settings[kind] = value;
    game.audio.setVolume(kind, value);
    saveSettings(game.settings);
  },
  onToggleStats: (open) => {
    game.settings.stats = open;
    saveSettings(game.settings);
  },
  onSeeNews: () => saveSeenVersion(),
});

export const uiCallbacks = (game: Game): UiCallbacks => ({
  ...runCallbacks(game),
  ...choiceCallbacks(game),
  ...profileCallbacks(game),
  ...settingCallbacks(game),
});
