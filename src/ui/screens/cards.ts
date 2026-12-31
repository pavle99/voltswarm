import type { EvolutionId, Offer, PassiveId, WeaponId, World } from "../../sim/types.ts";
import { amplifyBonus } from "../../sim/upgrades/amplify.ts";
import { BOON_INFO, type BoonId, isBoon, WEAPON_STEP } from "../../sim/upgrades/boon-info.ts";
/** One upgrade on offer, as drawn on the level-up and chest screens. */
import { canReach, EVOLUTION_PASSIVE, EVOLUTIONS, formsOf } from "../../sim/upgrades/evolutions.ts";
import { PASSIVE_INFO } from "../../sim/upgrades/passive-info.ts";
import { RARITIES } from "../../sim/upgrades/rarity.ts";
import { SLOTS, slotsUsed } from "../../sim/upgrades/slots.ts";
import { WEAPON_INFO } from "../../sim/upgrades/weapon-info.ts";
import { pips } from "../build.ts";
import { button, el } from "../dom.ts";
import { icon, type IconName } from "../icons.ts";
import { WEAPON_IDS } from "../ids.ts";
import { weaponName } from "../mod-text.ts";
import { damageGain } from "../weapon-damage.ts";

/** Name plus one to six diamonds, so rarity doesn't rest on colour alone. */
function rarityBadge(rarity: Offer["rarity"]): HTMLElement {
  const gems = ["common", "uncommon", "rare", "epic", "legendary", "mythic"].indexOf(rarity) + 1;
  return el("span", "vs-rarity", `${"◆".repeat(gems)} ${RARITIES[rarity].name}`);
}

/** Whether a weapon or passive card is half of this weapon's recipe. */
function halfOf(offer: Offer, id: WeaponId): boolean {
  return offer.kind === "weapon" ? id === offer.id : EVOLUTION_PASSIVE[id] === (offer.id as PassiveId);
}

const hasRecipe = (offer: Offer): boolean => offer.kind === "weapon" || offer.kind === "passive";

/** Not yet evolved, and still able to with the cards `together` in the build. */
function open(world: World, weapon: WeaponId, together: readonly Offer[]): boolean {
  return canReach(world, weapon, together) && !world.weapons.find((w) => w.id === weapon)?.evolved;
}

/** The weapon whose evolution this card leads to, if the run can still reach one. */
function leadsTo(world: World, offer: Offer, together: readonly Offer[]): WeaponId | undefined {
  if (!hasRecipe(offer)) return undefined;
  const taken = together.length ? together : [offer];
  return WEAPON_IDS.find((id) => halfOf(offer, id) && open(world, id, taken));
}

function levelHalf(world: World, weapon: WeaponId): [string, boolean] {
  const owned = world.weapons.find((w) => w.id === weapon);
  const max = WEAPON_INFO[weapon].maxLevel;
  return [`${WEAPON_INFO[weapon].name} Lv ${max}`, (owned?.level ?? 0) >= max];
}

function passiveHalf(world: World, weapon: WeaponId): [string, boolean] {
  const passive = EVOLUTION_PASSIVE[weapon];
  return [PASSIVE_INFO[passive].name, (world.passives[passive] ?? 0) > 0];
}

/** What the card's half still needs, and whether that is already owned. */
const otherHalf = (world: World, offer: Offer, weapon: WeaponId): [string, boolean] =>
  offer.kind === "weapon" ? passiveHalf(world, weapon) : levelHalf(world, weapon);

/** The evolution a weapon or passive card leads to, lit once the other half is owned. */
function recipeLine(world: World | null, offer: Offer, together: readonly Offer[]): HTMLElement | null {
  if (!world) return null;
  const weapon = leadsTo(world, offer, together);
  if (!weapon) return null;
  const names = formsOf(world.loadout, weapon)
    .map((id) => EVOLUTIONS[id].name)
    .join(" or ");
  const [partner, ready] = otherHalf(world, offer, weapon);
  return el("span", ready ? "vs-recipe vs-ready" : "vs-recipe", `★ With ${partner}, choose ${names}`);
}

/** The parts of a card that depend on what kind of offer it is. */
interface Face {
  rarityClass: string;
  kind: string;
  art: IconName;
  badge: Node[];
  level: string;
  pips: Node[];
  /** In place of the offer's own description. */
  text?: string;
}

function evolutionFace(offer: Offer): Face {
  const { id, weapon } = EVOLUTIONS[offer.id as EvolutionId];
  return {
    rarityClass: "",
    kind: offer.kind,
    art: id,
    badge: [el("span", "vs-rarity", "★ Evolved form")],
    level: `${WEAPON_INFO[weapon].name} + ${PASSIVE_INFO[EVOLUTION_PASSIVE[weapon]].name}`,
    pips: [],
  };
}

function healFace(offer: Offer): Face {
  return { rarityClass: "", kind: "Repair", art: offer.id, badge: [], level: "Instant", pips: [] };
}

function rarityFace(offer: Offer, level: string, row: Node[]): Face {
  return {
    rarityClass: ` vs-rarity-${offer.rarity}`,
    kind: offer.kind,
    art: offer.id,
    badge: [rarityBadge(offer.rarity)],
    level,
    pips: row,
  };
}

/** An Amplify card is about a weapon the run owns, in the form it has now. */
function amplifyFace(offer: Offer, world: World | null): Face {
  const weapon = world?.weapons.find((w) => w.id === offer.id);
  return {
    ...rarityFace(offer, "Repeatable", []),
    art: weapon?.evolved ?? offer.id,
    kind: isBoon(offer) ? "weapon" : offer.kind,
    ...(weapon && { text: damageGain(weapon, amplifyBonus(offer.rarity, offer.times)) }),
  };
}

/** Which slot a new card would take, after the cards `before` it in the same chest. */
function slotText(world: World, kind: keyof typeof SLOTS, before: readonly Offer[]): string {
  const taken = slotsUsed(world, kind) + before.filter((o) => o.isNew && o.kind === kind).length;
  return `New · Slot ${taken + 1} of ${SLOTS[kind]}`;
}

const mythicFace = (offer: Offer, world: World | null, before: readonly Offer[]): Face =>
  rarityFace(offer, world ? slotText(world, "mythic", before) : "New mythic", []);

function levelledFace(offer: Offer, world: World | null, before: readonly Offer[]): Face {
  const fresh = world ? slotText(world, offer.kind as "weapon" | "passive", before) : `New ${offer.kind}`;
  const level = offer.isNew ? fresh : `Level ${offer.level} of ${offer.maxLevel}`;
  return rarityFace(offer, level, [pips(offer.level, offer.maxLevel, true)]);
}

/** A mod card is mostly about where it goes, so the weapon gets a plate of its own. */
function modFace(offer: Offer, world: World | null): Face {
  const id = offer.weapon!;
  const art = world?.weapons.find((w) => w.id === id)?.evolved ?? id;
  return {
    rarityClass: "",
    kind: "Weapon mod",
    art: offer.id,
    badge: [el("span", "vs-mod-target", icon(art), el("b", "", weaponName(world, id)))],
    level: `Mod ${offer.level} of ${offer.maxLevel}`,
    pips: [],
  };
}

/** The corner says what sort of stat it is. */
function boonFace(offer: Offer): Face {
  const id = offer.id as BoonId;
  const level = offer.maxLevel ? `Level ${offer.level} of ${offer.maxLevel}` : `Level ${offer.level}`;
  return { rarityClass: "", kind: BOON_INFO[id].role, art: id, badge: [], level, pips: [] };
}

/** An endless step past the last level of a weapon or passive: which of the two, and how far it is. */
function extraFace(offer: Offer, world: World | null): Face {
  const weapon = world?.weapons.find((w) => w.id === offer.id);
  const kind = offer.id in WEAPON_INFO ? "weapon" : "passive";
  return {
    rarityClass: ` vs-step-${kind}`,
    kind,
    art: weapon?.evolved ?? offer.id,
    badge: [],
    level: `Level ${offer.level} · past ${offer.maxLevel}`,
    pips: [],
    ...(weapon && { text: damageGain(weapon, WEAPON_STEP) }),
  };
}

const FACES: Partial<Record<Offer["kind"], (offer: Offer, world: World | null, before: readonly Offer[]) => Face>> = {
  amplify: amplifyFace,
  evolution: evolutionFace,
  heal: healFace,
  mythic: mythicFace,
  mod: modFace,
  boon: boonFace,
  extra: extraFace,
};

const cardClass = (offer: Offer, face: Face): string =>
  `vs-card vs-card-${offer.kind}${face.rarityClass}${offer.locked ? " vs-locked" : ""}`;

/** `together` is everything in the chest, whose cards are all taken at once. */
export function offerCard(
  world: World | null,
  offer: Offer,
  index: number,
  onPick: (index: number) => void,
  together: readonly Offer[] = [],
): HTMLButtonElement {
  const recipe = recipeLine(world, offer, together);
  const face = (FACES[offer.kind] ?? levelledFace)(offer, world, together.slice(0, index));
  const card = button(
    cardClass(offer, face),
    () => onPick(index),
    el("span", "vs-card-kind", face.kind),
    el("kbd", "vs-key", String(index + 1)),
    el("span", "vs-lock-mark", icon("lock"), "Locked"),
    icon(face.art, "vs-card-icon"),
    ...face.badge,
    el("span", "vs-card-name", offer.name),
    el("span", offer.isNew ? "vs-card-level vs-new" : "vs-card-level", face.level),
    ...face.pips,
    el("span", "vs-card-text", face.text ?? offer.description),
    ...(recipe ? [recipe] : []),
  );
  card.style.setProperty("--n", String(index));
  // Mouse and keyboard share one selection.
  card.addEventListener("mouseenter", () => selectCard(card));
  return card;
}

/** Makes one card the selected one. */
export function selectCard(card: HTMLElement | undefined): void {
  card?.focus({ preventScroll: true });
}
