import type { EvolutionId, Offer, PassiveId, WeaponId, World } from "../../sim/types.ts";
/** One upgrade on offer, as drawn on the level-up and chest screens. */
import { EVOLUTION_PASSIVE, EVOLUTIONS, PATHS } from "../../sim/upgrades/evolutions.ts";
import { RARITIES } from "../../sim/upgrades/rarity.ts";
import { PASSIVE_INFO } from "../../sim/upgrades/upgrades.ts";
import { WEAPON_INFO } from "../../sim/upgrades/weapon-info.ts";
import { pips, reachable } from "../build.ts";
import { button, el } from "../dom.ts";
import { icon, type IconName } from "../icons.ts";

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

/** Not yet evolved, and unlocked. */
function open(world: World, weapon: WeaponId): boolean {
  return reachable(world, weapon) && !world.weapons.find((w) => w.id === weapon)?.evolved;
}

/** The weapon whose evolution this card leads to, if the run can still reach one. */
function leadsTo(world: World, offer: Offer): WeaponId | undefined {
  if (!hasRecipe(offer)) return undefined;
  const weapon = (Object.keys(PATHS) as WeaponId[]).find((id) => halfOf(offer, id));
  return weapon && open(world, weapon) ? weapon : undefined;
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
function recipeLine(world: World | null, offer: Offer): HTMLElement | null {
  if (!world) return null;
  const weapon = leadsTo(world, offer);
  if (!weapon) return null;
  const names = PATHS[weapon].map((id) => EVOLUTIONS[id].name).join(" or ");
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

const mythicFace = (offer: Offer): Face => rarityFace(offer, "One of a kind", []);

function levelledFace(offer: Offer): Face {
  const level = offer.isNew ? `New ${offer.kind}` : `Level ${offer.level} of ${offer.maxLevel}`;
  return rarityFace(offer, level, [pips(offer.level, offer.maxLevel, true)]);
}

const FACES: Partial<Record<Offer["kind"], (offer: Offer) => Face>> = {
  evolution: evolutionFace,
  heal: healFace,
  mythic: mythicFace,
};

const cardClass = (offer: Offer, face: Face): string =>
  `vs-card vs-card-${offer.kind}${face.rarityClass}${offer.locked ? " vs-locked" : ""}`;

export function offerCard(
  world: World | null,
  offer: Offer,
  index: number,
  onPick: (index: number) => void,
): HTMLButtonElement {
  const recipe = recipeLine(world, offer);
  const face = (FACES[offer.kind] ?? levelledFace)(offer);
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
    el("span", "vs-card-text", offer.description),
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
