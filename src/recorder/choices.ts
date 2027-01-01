/** Records what was offered and picked, by standing between the UI and what it calls. */
import type { Offer } from "../sim/types.ts";
import { cacheForms } from "../sim/upgrades/cache.ts";
import { waitingCount } from "../sim/upgrades/upgrades.ts";
import type { UiCallbacks } from "../ui/types.ts";
import type { RunRecorder, Watched } from "./recorder.ts";
import { offerList } from "./snapshot.ts";

const choiceName = (offer: Offer): string => (offer.kind === "mythic" || offer.kind === "mod" ? offer.kind : "levelup");

export function recordChoices(inner: UiCallbacks, game: Watched, recorder: RunRecorder): UiCallbacks {
  return {
    ...inner,
    onChoose: (index) => {
      recorder.observe(game);
      const { offers, player, status } = game.world;
      const offer = offers[index];
      if (status === "levelup" && offer) {
        const data = { level: player.level, offers: offerList(offers), pick: offer.id, seconds: recorder.decided() };
        recorder.log(choiceName(offer), data);
      }
      inner.onChoose(index);
    },
    onClaim: (pick) => {
      recorder.observe(game);
      const { reward, status } = game.world;
      if (status === "chest") {
        // Everything shown is granted, unless it is the forms of an evolution: then the one picked is.
        const forms = cacheForms(reward);
        const evolution = pick === undefined ? undefined : forms[pick]?.id;
        const offers = offerList(forms.length > 0 ? forms : reward);
        if (forms.length === 0 || evolution) recorder.log("cache", { offers, evolution, seconds: recorder.decided() });
      }
      inner.onClaim(pick);
    },
    onLater: () => {
      recorder.observe(game);
      const { status } = game.world;
      const offers = offerList(game.world.offers);
      if (status === "levelup")
        recorder.log("later", { offers, waiting: waitingCount(game.world), seconds: recorder.decided() });
      inner.onLater();
    },
    onReroll: () => {
      recorder.observe(game);
      const { rerolls } = game.world;
      const before = offerList(game.world.offers);
      inner.onReroll();
      if (game.world.rerolls < rerolls) recorder.log("reroll", { before, after: offerList(game.world.offers) });
    },
    onBanish: (index) => {
      recorder.observe(game);
      const { banishes } = game.world;
      const banished = game.world.offers[index]?.id;
      inner.onBanish(index);
      if (game.world.banishes < banishes) recorder.log("banish", { banished, after: offerList(game.world.offers) });
    },
    onLock: (index) => {
      recorder.observe(game);
      inner.onLock(index);
      const offer = game.world.offers[index];
      if (offer) recorder.log("lock", { id: offer.id, locked: offer.locked !== undefined });
    },
  };
}
