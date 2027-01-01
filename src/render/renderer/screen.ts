/** The containers, the camera and the full-screen tints. */
import { Application, Container, Sprite } from "pixi.js";

import { INTRO_SECONDS, introPan } from "../../feel.ts";
import { VIEW_HEIGHT } from "../../sim/constants.ts";
import type { Boss, StageId, World } from "../../sim/types.ts";
import { BACKDROPS, createArena, Parallax, vignetteTexture } from "../background.ts";
import { lerp, type View } from "./view.ts";

const SHAKE_UNITS = 16;
/** Furthest the camera leans towards an arriving boss: the ship stays well on screen. */
const INTRO_PAN = 220;

/** How much of the way to a boss that far off the camera leans. */
function leanShare(dx: number, dy: number, intro: number): number {
  const far = Math.hypot(dx, dy) || 1;
  return (Math.min(INTRO_PAN, far * 0.35) * introPan(1 - intro / INTRO_SECONDS)) / far;
}

/** With two bosses it leans only sideways, where the first comes from: the ship stays below their name card. */
const leanHeight = (bosses: readonly Boss[], camY: number): number => (bosses.length > 1 ? camY : bosses[0].y);

export class Screen {
  private readonly app: Application;
  private readonly view: View;
  /** Each stage's backdrop, built the first time it is shown. */
  private readonly backdrops = new Map<StageId, { parallax: Parallax; arena: Container }>();
  private readonly sky = new Container();
  private shipX = 0;
  private shipY = 0;
  readonly floor = new Container();
  private stage: StageId | null = null;
  private parallax!: Parallax;
  readonly camera = new Container();
  /** Where the ship is from the middle of the window, in CSS pixels. Off it while the camera leans or catches up. */
  readonly shipOffset = { x: 0, y: 0 };
  /** Follows the camera but sits above the screen tints. */
  readonly overlay = new Container();
  private readonly shade = new Sprite(vignetteTexture("0,0,6", 80, 0.7));
  private readonly frost = new Sprite(vignetteTexture("150,222,255", 60, 0.75));
  private readonly vignette = new Sprite(vignetteTexture("255,30,60", 70, 1));

  constructor(app: Application, view: View) {
    this.app = app;
    this.view = view;
  }

  /** Stacks the containers and tints on the Pixi stage. */
  mount(): void {
    this.frost.visible = false;
    this.vignette.visible = false;
    this.app.stage.addChild(this.sky, this.camera, this.shade, this.frost, this.vignette, this.overlay);
  }

  clearTints(): void {
    this.vignette.visible = false;
    this.frost.visible = false;
  }

  showStage(stage: StageId): void {
    if (stage === this.stage) return;
    this.stage = stage;
    let backdrop = this.backdrops.get(stage);
    if (!backdrop) {
      backdrop = { parallax: new Parallax(stage), arena: createArena(stage) };
      this.backdrops.set(stage, backdrop);
    }
    this.parallax = backdrop.parallax;
    this.sky.removeChildren();
    this.sky.addChild(backdrop.parallax.view);
    this.floor.removeChildren();
    this.floor.addChild(backdrop.arena);
    this.app.renderer.background.color = BACKDROPS[stage].clear;
  }

  update(world: World, alpha: number, dt: number): void {
    const { width, height } = this.app.screen;
    this.follow(world, alpha, dt, width, height);
    this.leanToBoss(world, dt);
    this.place(dt, width, height);
    this.shade.width = width;
    this.shade.height = height;
    this.tintStasis(world, width, height);
    this.tintHurt(dt, width, height);
  }

  private follow(world: World, alpha: number, dt: number, width: number, height: number): void {
    const view = this.view;
    const p = world.player;
    const catchUp = Math.exp(-14 * dt);
    view.lagX *= catchUp;
    view.lagY *= catchUp;
    this.shipX = lerp(p.px, p.x, alpha);
    this.shipY = lerp(p.py, p.y, alpha);
    view.camX = this.shipX + view.lagX;
    view.camY = this.shipY + view.lagY;
    view.halfW = width / (height / VIEW_HEIGHT) / 2;
    view.halfH = VIEW_HEIGHT / 2;
  }

  /** Lean towards an arriving boss. It is camera motion, so it follows the shake setting. */
  private leanToBoss(world: World, dt: number): void {
    const view = this.view;
    view.intro = Math.max(0, view.intro - dt);
    const { bosses } = world;
    if (!(view.intro > 0) || bosses.length === 0 || !view.shakeEnabled) return;
    const dx = bosses[0].x - view.camX;
    const dy = leanHeight(bosses, view.camY) - view.camY;
    const lean = leanShare(dx, dy, view.intro);
    view.camX += dx * lean;
    view.camY += dy * lean;
  }

  private place(dt: number, width: number, height: number): void {
    const view = this.view;
    const scale = height / VIEW_HEIGHT;
    view.trauma = Math.max(0, view.trauma - dt * 1.8);
    const shake = view.shakeEnabled ? view.trauma * view.trauma * SHAKE_UNITS : 0;
    const sx = shake * (Math.random() * 2 - 1);
    const sy = shake * (Math.random() * 2 - 1);
    this.camera.scale.set(scale);
    this.camera.position.set(width / 2 - (view.camX + sx) * scale, height / 2 - (view.camY + sy) * scale);
    this.overlay.scale.set(scale);
    this.overlay.position.set(width / 2 - view.camX * scale, height / 2 - view.camY * scale);
    this.parallax.update(width, height, view.camX + sx, view.camY + sy, scale);
    this.shipOffset.x = (this.shipX - view.camX) * scale;
    this.shipOffset.y = (this.shipY - view.camY) * scale;
  }

  private tintStasis(world: World, width: number, height: number): void {
    const frost = Math.min(1, Math.max(0, world.buffs.stasis));
    this.frost.visible = frost > 0.005;
    this.frost.alpha = frost * 0.65;
    this.frost.width = width;
    this.frost.height = height;
  }

  private tintHurt(dt: number, width: number, height: number): void {
    const view = this.view;
    view.hurt = Math.max(0, view.hurt - dt * 2.5);
    const flash = view.flashed(view.hurt * 0.35, 0);
    this.vignette.visible = flash > 0.005;
    this.vignette.alpha = flash;
    this.vignette.width = width;
    this.vignette.height = height;
  }
}
