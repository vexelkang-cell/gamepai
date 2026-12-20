import {
  BALL_RADIUS,
  BallState,
  CameraConfig,
  HALF_TABLE_WIDTH,
  NET_HEIGHT,
  NET_OVERHANG,
  NET_Z,
  PaddleState,
  PlayerSide,
  SHOT_COLORS,
  SwipeSample,
  TABLE_LEG_HEIGHT,
  TABLE_LENGTH,
  TABLE_THICKNESS,
} from './types';
import { project3D } from './physics';

interface Particle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

interface TrailPoint {
  x: number;
  y: number;
  z: number;
  t: number;
  shot: BallState['lastShotType'];
}

interface BounceRing {
  active: boolean;
  x: number;
  z: number;
  life: number;
  maxLife: number;
  color: string;
}

export interface RenderContextState {
  ball: BallState;
  playerPaddle: PaddleState;
  aiPaddle: PaddleState;
  elapsedTime: number;
  shakeX: number;
  shakeY: number;
  netShake: number;
  swipeSamples: SwipeSample[];
  showSwipeRibbon: boolean;
  showGuides: boolean;
  isServingPlayer: boolean;
  isTitleMode: boolean;
  serveHintPulse: number;
}

export class PingPongRenderer {
  private readonly particlePool: Particle[] = [];
  private particleCursor = 0;
  private readonly bounceRings: BounceRing[] = [];
  private ringCursor = 0;
  private readonly ballTrail: TrailPoint[] = [];
  private readonly maxTrail = 20;
  private bgLayer: HTMLCanvasElement | null = null;
  private tableLayer: HTMLCanvasElement | null = null;
  private staticLayerW = 0;
  private staticLayerH = 0;

  constructor() {
    for (let i = 0; i < 96; i++) {
      this.particlePool.push({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.4,
        size: 3,
        color: '#ffffff',
      });
    }
    for (let i = 0; i < 10; i++) {
      this.bounceRings.push({
        active: false,
        x: 0,
        z: 0,
        life: 0,
        maxLife: 0.45,
        color: '#ffffff',
      });
    }
  }

  public clearEffects(): void {
    this.ballTrail.length = 0;
    for (const p of this.particlePool) p.active = false;
    for (const r of this.bounceRings) r.active = false;
  }

  public spawnImpactBurst(
    x: number,
    y: number,
    z: number,
    color: string,
    count: number,
    power = 1
  ): void {
    for (let i = 0; i < count; i++) {
      const p = this.particlePool[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % this.particlePool.length;
      const angle = Math.random() * Math.PI * 2;
      const spread = (0.4 + Math.random() * 1.4) * power;
      p.active = true;
      p.x = x;
      p.y = y;
      p.z = z;
      p.vx = Math.cos(angle) * spread;
      p.vy = (0.3 + Math.random() * 1.2) * power;
      p.vz = Math.sin(angle) * spread * 0.7;
      p.life = 0;
      p.maxLife = 0.24 + Math.random() * 0.22;
      p.size = (2 + Math.random() * 2.8) * (power > 1.2 ? 1.25 : 1);
      p.color = color;
    }
  }

  public spawnBounceRing(x: number, z: number, color = '#E0F2FE'): void {
    const r = this.bounceRings[this.ringCursor];
    this.ringCursor = (this.ringCursor + 1) % this.bounceRings.length;
    r.active = true;
    r.x = x;
    r.z = z;
    r.life = 0;
    r.maxLife = 0.46;
    r.color = color;
  }

  public recordTrailPoint(ball: BallState, elapsedTime: number): void {
    if (!ball.active) {
      if (this.ballTrail.length > 0) this.ballTrail.shift();
      return;
    }
    this.ballTrail.push({
      x: ball.x,
      y: ball.y,
      z: ball.z,
      t: elapsedTime,
      shot: ball.lastShotType,
    });
    if (this.ballTrail.length > this.maxTrail) {
      this.ballTrail.shift();
    }
  }

  public updateEffects(dt: number): void {
    for (const p of this.particlePool) {
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        continue;
      }
      p.vy -= 5.4 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
    }
    for (const r of this.bounceRings) {
      if (!r.active) continue;
      r.life += dt;
      if (r.life >= r.maxLife) {
        r.active = false;
      }
    }
  }

  private ensureStaticLayers(cam: CameraConfig): void {
    const w = Math.max(1, Math.round(cam.viewportW));
    const h = Math.max(1, Math.round(cam.viewportH));
    if (
      this.bgLayer &&
      this.tableLayer &&
      this.staticLayerW === w &&
      this.staticLayerH === h
    ) {
      return;
    }
    const bgOff = document.createElement('canvas');
    bgOff.width = w;
    bgOff.height = h;
    const bgCtx = bgOff.getContext('2d');
    if (bgCtx) {
      this.drawArenaBackground(bgCtx, cam);
      this.drawTableUndercarriage(bgCtx, cam);
    }

    const tableOff = document.createElement('canvas');
    tableOff.width = w;
    tableOff.height = h;
    const tCtx = tableOff.getContext('2d');
    if (tCtx) {
      this.drawTableTop(tCtx, cam);
    }

    this.bgLayer = bgOff;
    this.tableLayer = tableOff;
    this.staticLayerW = w;
    this.staticLayerH = h;
  }

  public render(
    ctx: CanvasRenderingContext2D,
    cam: CameraConfig,
    state: RenderContextState
  ): void {
    const { viewportW: w, viewportH: h } = cam;
    this.ensureStaticLayers(cam);

    ctx.save();
    // Apply decaying camera trauma shake on smash
    const hasShake = Math.abs(state.shakeX) > 0.1 || Math.abs(state.shakeY) > 0.1;
    if (hasShake) {
      ctx.fillStyle = '#07101D';
      ctx.fillRect(0, 0, w, h);
      ctx.translate(state.shakeX, state.shakeY);
    }

    // 1. Blit cached arena background & table legs/undercarriage
    if (this.bgLayer) {
      ctx.drawImage(this.bgLayer, 0, 0, w, h);
    }

    // 2. Any ball/trail falling below table level behind or beside the table is drawn BEHIND the slab
    //    so the blue table surface naturally occludes it instead of floating on top!
    const ballUnderTablePlane = state.ball.y < 0 && state.ball.z > 0.02;
    this.drawBallTrail(ctx, cam, state.elapsedTime, state.ball, 'under');
    if (ballUnderTablePlane) {
      this.drawBall(ctx, cam, state.ball);
    }

    // 3. Blit cached table slab surface & front fascia
    if (this.tableLayer) {
      ctx.drawImage(this.tableLayer, 0, 0, w, h);
    }

    // 4. Bounce point ripple rings on table surface
    this.drawBounceRings(ctx, cam);

    // 5. Ball contact shadow on table surface (only while ball is above/on table plane)
    if (
      state.ball.y >= -0.02 &&
      state.ball.z >= -0.06 &&
      state.ball.z <= TABLE_LENGTH + 0.06 &&
      Math.abs(state.ball.x) <= HALF_TABLE_WIDTH + 0.08
    ) {
      this.drawBallShadowOnTable(ctx, cam, state.ball);
    }

    // 6. Serve placement target ring when waiting for player serve
    if (state.isServingPlayer && state.showGuides && !state.isTitleMode) {
      this.drawServeGuide(ctx, cam, state.ball, state.elapsedTime);
    }

    // 7. True depth-ordered scene: AI paddle & ball (if behind net & above table) -> Net -> Player paddle / ball sorted by Z!
    const ballBehindNet = state.ball.z > NET_Z;
    if (ballBehindNet && !ballUnderTablePlane) {
      const ballBehindAi = state.ball.z >= state.aiPaddle.z;
      if (ballBehindAi) {
        this.drawBallTrail(ctx, cam, state.elapsedTime, state.ball, 'over');
        this.drawBall(ctx, cam, state.ball);
        this.drawPaddle(ctx, cam, state.aiPaddle, 'ai', state.elapsedTime);
      } else {
        this.drawPaddle(ctx, cam, state.aiPaddle, 'ai', state.elapsedTime);
        this.drawBallTrail(ctx, cam, state.elapsedTime, state.ball, 'over');
        this.drawBall(ctx, cam, state.ball);
      }
    } else {
      this.drawPaddle(ctx, cam, state.aiPaddle, 'ai', state.elapsedTime);
      if (ballBehindNet) {
        // Still render above-table portion of the trail leading off the edge
        this.drawBallTrail(ctx, cam, state.elapsedTime, state.ball, 'over');
      }
    }

    this.drawNet(ctx, cam, state.netShake);

    if (!ballBehindNet && !ballUnderTablePlane) {
      const ballInFrontOfPlayer = state.ball.z >= state.playerPaddle.z;
      if (ballInFrontOfPlayer) {
        // Player paddle is behind ball -> draw racket FIRST so ball visibly kisses the front rubber face!
        this.drawPaddle(ctx, cam, state.playerPaddle, 'player', state.elapsedTime);
        this.drawBallTrail(ctx, cam, state.elapsedTime, state.ball, 'over');
        this.drawBall(ctx, cam, state.ball);
      } else {
        // Ball has already passed behind player paddle -> draw ball behind racket
        this.drawBallTrail(ctx, cam, state.elapsedTime, state.ball, 'over');
        this.drawBall(ctx, cam, state.ball);
        this.drawPaddle(ctx, cam, state.playerPaddle, 'player', state.elapsedTime);
      }
    } else {
      if (!ballBehindNet) {
        this.drawBallTrail(ctx, cam, state.elapsedTime, state.ball, 'over');
      }
      this.drawPaddle(ctx, cam, state.playerPaddle, 'player', state.elapsedTime);
    }

    // Particles (impact sparks, net puffs, smash shockwaves) drawn on top of contact point
    this.drawParticles(ctx, cam);

    // Crisp fading swipe gesture trail ribbon
    if (state.showSwipeRibbon && state.swipeSamples.length > 1) {
      this.drawSwipeRibbon(ctx, state.swipeSamples, state.elapsedTime);
    }

    ctx.restore();
  }

  private drawArenaBackground(ctx: CanvasRenderingContext2D, cam: CameraConfig): void {
    const { viewportW: w, viewportH: h } = cam;

    // Deep arena hall backdrop gradient
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#07101D');
    bg.addColorStop(0.28, '#0D1C31');
    bg.addColorStop(0.54, '#11243D');
    bg.addColorStop(1, '#08121F');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle overhead arena floodlight pool centered behind/over table
    const spot = ctx.createRadialGradient(
      w * 0.5,
      h * 0.34,
      w * 0.04,
      w * 0.5,
      h * 0.42,
      Math.max(w, h) * 0.62
    );
    spot.addColorStop(0, 'rgba(56, 130, 210, 0.22)');
    spot.addColorStop(0.45, 'rgba(20, 56, 102, 0.12)');
    spot.addColorStop(1, 'rgba(6, 12, 22, 0)');
    ctx.fillStyle = spot;
    ctx.fillRect(0, 0, w, h);

    // Arena horizon line & stadium court surround barriers (behind AI)
    const farLeft = project3D(-2.6, -TABLE_LEG_HEIGHT, TABLE_LENGTH + 1.5, cam);
    const farRight = project3D(2.6, -TABLE_LEG_HEIGHT, TABLE_LENGTH + 1.5, cam);
    const nearLeft = project3D(-3.2, -TABLE_LEG_HEIGHT, -0.6, cam);
    const nearRight = project3D(3.2, -TABLE_LEG_HEIGHT, -0.6, cam);

    if (farLeft.visible && nearLeft.visible) {
      // Matte championship court surround floor (subtle crimson-slate tint)
      ctx.beginPath();
      ctx.moveTo(farLeft.x, farLeft.y);
      ctx.lineTo(farRight.x, farRight.y);
      ctx.lineTo(nearRight.x, nearRight.y);
      ctx.lineTo(nearLeft.x, nearLeft.y);
      ctx.closePath();
      const courtGrad = ctx.createLinearGradient(0, farLeft.y, 0, nearLeft.y);
      courtGrad.addColorStop(0, '#0C1829');
      courtGrad.addColorStop(0.5, '#13233A');
      courtGrad.addColorStop(1, '#091321');
      ctx.fillStyle = courtGrad;
      ctx.fill();

      // Subtle perspective court boundary lines on the floor
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
      ctx.lineWidth = 1.25;
      ctx.stroke();

      // Low perimeter sponsor-style barrier wall behind AI
      const wallTopL = project3D(-2.6, -0.05, TABLE_LENGTH + 1.5, cam);
      const wallTopR = project3D(2.6, -0.05, TABLE_LENGTH + 1.5, cam);
      ctx.beginPath();
      ctx.moveTo(wallTopL.x, wallTopL.y);
      ctx.lineTo(wallTopR.x, wallTopR.y);
      ctx.lineTo(farRight.x, farRight.y);
      ctx.lineTo(farLeft.x, farLeft.y);
      ctx.closePath();
      const wallGrad = ctx.createLinearGradient(0, wallTopL.y, 0, farLeft.y);
      wallGrad.addColorStop(0, '#0D1E35');
      wallGrad.addColorStop(1, '#07111F');
      ctx.fillStyle = wallGrad;
      ctx.fill();

      // Crisp subtle barrier accent trim stripe
      ctx.beginPath();
      ctx.moveTo(wallTopL.x, wallTopL.y);
      ctx.lineTo(wallTopR.x, wallTopR.y);
      ctx.strokeStyle = 'rgba(220, 38, 38, 0.55)';
      ctx.lineWidth = 2.2;
      ctx.stroke();

      // Subtle championship board branding centered on back wall
      const wallMidX = (wallTopL.x + wallTopR.x) * 0.5;
      const wallMidY = (wallTopL.y + farLeft.y) * 0.54;
      const wallH = Math.max(10, farLeft.y - wallTopL.y);
      if (wallH > 14) {
        ctx.save();
        ctx.fillStyle = 'rgba(226, 232, 240, 0.14)';
        ctx.font = `700 ${Math.round(wallH * 0.42)}px "Barlow Condensed", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('VEXEL   ·   CHAMPIONSHIP ARENA   ·   VEXEL', wallMidX, wallMidY);
        ctx.restore();
      }

      // Soft ambient architectural ceiling light bars high in arena
      const barY = wallTopL.y - h * 0.14;
      if (barY > 12) {
        const barW = Math.min(w * 0.56, 360);
        const barGrad = ctx.createLinearGradient(w * 0.5 - barW * 0.5, 0, w * 0.5 + barW * 0.5, 0);
        barGrad.addColorStop(0, 'rgba(186, 230, 253, 0)');
        barGrad.addColorStop(0.5, 'rgba(186, 230, 253, 0.18)');
        barGrad.addColorStop(1, 'rgba(186, 230, 253, 0)');
        ctx.fillStyle = barGrad;
        ctx.fillRect(w * 0.5 - barW * 0.5, barY, barW, 3);
      }
    }
  }

  private drawTableUndercarriage(ctx: CanvasRenderingContext2D, cam: CameraConfig): void {
    // Soft ambient floor shadow beneath table
    const sfL = project3D(-HALF_TABLE_WIDTH * 1.18, -TABLE_LEG_HEIGHT, TABLE_LENGTH + 0.15, cam);
    const sfR = project3D(HALF_TABLE_WIDTH * 1.18, -TABLE_LEG_HEIGHT, TABLE_LENGTH + 0.15, cam);
    const snR = project3D(HALF_TABLE_WIDTH * 1.16, -TABLE_LEG_HEIGHT, -0.05, cam);
    const snL = project3D(-HALF_TABLE_WIDTH * 1.16, -TABLE_LEG_HEIGHT, -0.05, cam);

    ctx.beginPath();
    ctx.moveTo(sfL.x, sfL.y);
    ctx.lineTo(sfR.x, sfR.y);
    ctx.lineTo(snR.x, snR.y);
    ctx.lineTo(snL.x, snL.y);
    ctx.closePath();
    ctx.fillStyle = 'rgba(2, 6, 14, 0.62)';
    ctx.fill();

    // Angled dark steel legs (back and front pairs)
    const legs: [number, number, number, number][] = [
      [-HALF_TABLE_WIDTH * 0.78, TABLE_LENGTH * 0.88, -HALF_TABLE_WIDTH * 0.88, TABLE_LENGTH * 0.92],
      [HALF_TABLE_WIDTH * 0.78, TABLE_LENGTH * 0.88, HALF_TABLE_WIDTH * 0.88, TABLE_LENGTH * 0.92],
      [-HALF_TABLE_WIDTH * 0.78, TABLE_LENGTH * 0.12, -HALF_TABLE_WIDTH * 0.88, TABLE_LENGTH * 0.08],
      [HALF_TABLE_WIDTH * 0.78, TABLE_LENGTH * 0.12, HALF_TABLE_WIDTH * 0.88, TABLE_LENGTH * 0.08],
    ];

    ctx.strokeStyle = '#142030';
    ctx.lineCap = 'round';
    for (const [topX, topZ, botX, botZ] of legs) {
      const top = project3D(topX, -TABLE_THICKNESS, topZ, cam);
      const bot = project3D(botX, -TABLE_LEG_HEIGHT, botZ, cam);
      ctx.lineWidth = Math.max(4, top.scale * 0.042);
      ctx.beginPath();
      ctx.moveTo(top.x, top.y);
      ctx.lineTo(bot.x, bot.y);
      ctx.stroke();

      // Subtle rim highlight on leg
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
      ctx.lineWidth = Math.max(1, top.scale * 0.008);
      ctx.stroke();
      ctx.strokeStyle = '#142030';
    }

    // Crossbar apron
    const apL = project3D(-HALF_TABLE_WIDTH * 0.82, -TABLE_LEG_HEIGHT * 0.42, TABLE_LENGTH * 0.12, cam);
    const apR = project3D(HALF_TABLE_WIDTH * 0.82, -TABLE_LEG_HEIGHT * 0.42, TABLE_LENGTH * 0.12, cam);
    ctx.strokeStyle = '#1A2A3F';
    ctx.lineWidth = Math.max(3, apL.scale * 0.025);
    ctx.beginPath();
    ctx.moveTo(apL.x, apL.y);
    ctx.lineTo(apR.x, apR.y);
    ctx.stroke();
  }

  private drawTableTop(ctx: CanvasRenderingContext2D, cam: CameraConfig): void {
    const fl = project3D(-HALF_TABLE_WIDTH, 0, TABLE_LENGTH, cam);
    const fr = project3D(HALF_TABLE_WIDTH, 0, TABLE_LENGTH, cam);
    const nr = project3D(HALF_TABLE_WIDTH, 0, 0, cam);
    const nl = project3D(-HALF_TABLE_WIDTH, 0, 0, cam);

    // Table front vertical fascia (thickness bevel for genuine 3D slab feel)
    const nlBot = project3D(-HALF_TABLE_WIDTH, -TABLE_THICKNESS, 0, cam);
    const nrBot = project3D(HALF_TABLE_WIDTH, -TABLE_THICKNESS, 0, cam);
    ctx.beginPath();
    ctx.moveTo(nl.x, nl.y);
    ctx.lineTo(nr.x, nr.y);
    ctx.lineTo(nrBot.x, nrBot.y);
    ctx.lineTo(nlBot.x, nlBot.y);
    ctx.closePath();
    const frontGrad = ctx.createLinearGradient(0, nl.y, 0, nlBot.y);
    frontGrad.addColorStop(0, '#0D386E');
    frontGrad.addColorStop(0.75, '#071F40');
    frontGrad.addColorStop(1, '#041226');
    ctx.fillStyle = frontGrad;
    ctx.fill();

    // Subtle red side accent band inside front table skirt
    ctx.beginPath();
    const midY1 = nl.y + (nlBot.y - nl.y) * 0.55;
    const midY2 = nr.y + (nrBot.y - nr.y) * 0.55;
    ctx.moveTo(nl.x, midY1);
    ctx.lineTo(nr.x, midY2);
    ctx.strokeStyle = 'rgba(220, 38, 38, 0.72)';
    ctx.lineWidth = Math.max(1.5, (nlBot.y - nl.y) * 0.16);
    ctx.stroke();

    // Main matte ITTF blue playing surface
    ctx.beginPath();
    ctx.moveTo(fl.x, fl.y);
    ctx.lineTo(fr.x, fr.y);
    ctx.lineTo(nr.x, nr.y);
    ctx.lineTo(nl.x, nl.y);
    ctx.closePath();

    const surfaceGrad = ctx.createLinearGradient(0, fl.y, 0, nl.y);
    surfaceGrad.addColorStop(0, '#0F4485');
    surfaceGrad.addColorStop(0.42, '#165CAB');
    surfaceGrad.addColorStop(0.78, '#13539D');
    surfaceGrad.addColorStop(1, '#0E4280');
    ctx.fillStyle = surfaceGrad;
    ctx.fill();

    // Soft overhead floodlight specular sheen across table middle
    ctx.save();
    ctx.clip();
    const sheenCenter = project3D(0, 0, TABLE_LENGTH * 0.48, cam);
    const sheenGrad = ctx.createRadialGradient(
      sheenCenter.x,
      sheenCenter.y,
      10,
      sheenCenter.x,
      sheenCenter.y,
      (nr.x - nl.x) * 0.58
    );
    sheenGrad.addColorStop(0, 'rgba(186, 230, 253, 0.17)');
    sheenGrad.addColorStop(0.6, 'rgba(125, 211, 252, 0.04)');
    sheenGrad.addColorStop(1, 'rgba(125, 211, 252, 0)');
    ctx.fillStyle = sheenGrad;
    ctx.fillRect(0, 0, cam.viewportW, cam.viewportH);

    // Subtle crisp dark edge vignette on outer playing surface
    ctx.restore();

    // Crisp ITTF white boundary lines
    ctx.beginPath();
    ctx.moveTo(fl.x, fl.y);
    ctx.lineTo(fr.x, fr.y);
    ctx.lineTo(nr.x, nr.y);
    ctx.lineTo(nl.x, nl.y);
    ctx.closePath();
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.92)';
    ctx.lineWidth = Math.max(2, nl.scale * 0.015);
    ctx.stroke();

    // White doubles center line (essential serve & visual depth guide)
    const cFar = project3D(0, 0, TABLE_LENGTH, cam);
    const cNear = project3D(0, 0, 0, cam);
    ctx.beginPath();
    ctx.moveTo(cFar.x, cFar.y);
    ctx.lineTo(cNear.x, cNear.y);
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.78)';
    ctx.lineWidth = Math.max(1.5, cNear.scale * 0.0085);
    ctx.stroke();

    // Subtle painted net baseline shadow strip directly below the net
    const nShadowL = project3D(-HALF_TABLE_WIDTH, 0, NET_Z - 0.04, cam);
    const nShadowR = project3D(HALF_TABLE_WIDTH, 0, NET_Z - 0.04, cam);
    const nShadowBL = project3D(-HALF_TABLE_WIDTH, 0, NET_Z + 0.06, cam);
    const nShadowBR = project3D(HALF_TABLE_WIDTH, 0, NET_Z + 0.06, cam);
    ctx.beginPath();
    ctx.moveTo(nShadowL.x, nShadowL.y);
    ctx.lineTo(nShadowR.x, nShadowR.y);
    ctx.lineTo(nShadowBR.x, nShadowBR.y);
    ctx.lineTo(nShadowBL.x, nShadowBL.y);
    ctx.closePath();
    ctx.fillStyle = 'rgba(5, 18, 38, 0.34)';
    ctx.fill();
  }

  private drawNet(ctx: CanvasRenderingContext2D, cam: CameraConfig, netShake: number): void {
    const span = HALF_TABLE_WIDTH + NET_OVERHANG;
    const wobble = Math.sin(netShake * 38) * netShake * 0.025;

    const bl = project3D(-span, 0, NET_Z, cam);
    const br = project3D(span, 0, NET_Z, cam);
    const tl = project3D(-span, NET_HEIGHT + wobble, NET_Z, cam);
    const tr = project3D(span, NET_HEIGHT - wobble, NET_Z, cam);

    // Semi-transparent woven dark mesh backing
    ctx.beginPath();
    ctx.moveTo(tl.x, tl.y);
    ctx.lineTo(tr.x, tr.y);
    ctx.lineTo(br.x, br.y);
    ctx.lineTo(bl.x, bl.y);
    ctx.closePath();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.56)';
    ctx.fill();

    // Mesh grid lines (vertical + horizontal)
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.28)';
    ctx.lineWidth = 1;

    const vCols = 28;
    for (let i = 1; i < vCols; i++) {
      const u = i / vCols;
      const topX = tl.x + (tr.x - tl.x) * u;
      const topY = tl.y + (tr.y - tl.y) * u + Math.sin(u * Math.PI) * netShake * 5;
      const botX = bl.x + (br.x - bl.x) * u;
      const botY = bl.y + (br.y - bl.y) * u;
      ctx.beginPath();
      ctx.moveTo(topX, topY);
      ctx.lineTo(botX, botY);
      ctx.stroke();
    }

    const hRows = 6;
    for (let j = 1; j < hRows; j++) {
      const v = j / hRows;
      const lx = tl.x + (bl.x - tl.x) * v;
      const ly = tl.y + (bl.y - tl.y) * v;
      const rx = tr.x + (br.x - tr.x) * v;
      const ry = tr.y + (br.y - tr.y) * v;
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.lineTo(rx, ry);
      ctx.stroke();
    }
    ctx.restore();

    // Crisp white top net cord tape
    ctx.beginPath();
    ctx.moveTo(tl.x, tl.y);
    ctx.quadraticCurveTo(
      (tl.x + tr.x) * 0.5,
      (tl.y + tr.y) * 0.5 + 2 + netShake * 6,
      tr.x,
      tr.y
    );
    ctx.strokeStyle = '#F8FAFC';
    ctx.lineWidth = Math.max(2.5, tl.scale * 0.017);
    ctx.stroke();

    // Steel net clamps / posts on left & right edges
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = Math.max(3.5, bl.scale * 0.022);
    ctx.beginPath();
    ctx.moveTo(bl.x, bl.y + 4);
    ctx.lineTo(tl.x, tl.y - 3);
    ctx.moveTo(br.x, br.y + 4);
    ctx.lineTo(tr.x, tr.y - 3);
    ctx.stroke();

    // Metallic post caps
    ctx.fillStyle = '#94A3B8';
    ctx.beginPath();
    ctx.arc(tl.x, tl.y - 3, Math.max(2.5, tl.scale * 0.012), 0, Math.PI * 2);
    ctx.arc(tr.x, tr.y - 3, Math.max(2.5, tr.scale * 0.012), 0, Math.PI * 2);
    ctx.fill();
  }

  private drawBounceRings(ctx: CanvasRenderingContext2D, cam: CameraConfig): void {
    for (const r of this.bounceRings) {
      if (!r.active) continue;
      const p = project3D(r.x, 0.002, r.z, cam);
      if (!p.visible) continue;
      const t = r.life / r.maxLife;
      const radiusX = p.scale * (0.032 + t * 0.095);
      const radiusY = radiusX * 0.42;
      ctx.save();
      ctx.globalAlpha = (1 - t) * 0.72;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = Math.max(1.2, (1 - t) * 2.6);
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, radiusX, radiusY, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawBallShadowOnTable(
    ctx: CanvasRenderingContext2D,
    cam: CameraConfig,
    ball: BallState
  ): void {
    const p = project3D(ball.x, 0.001, ball.z, cam);
    if (!p.visible) return;

    const h = Math.max(0, ball.y);
    const rx = p.scale * (BALL_RADIUS * (1.05 + h * 0.85));
    const ry = rx * 0.45;
    const alpha = Math.max(0.14, 0.56 - h * 0.48);

    ctx.save();
    ctx.fillStyle = `rgba(3, 10, 24, ${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawServeGuide(
    ctx: CanvasRenderingContext2D,
    cam: CameraConfig,
    ball: BallState,
    elapsedTime: number
  ): void {
    const p = project3D(ball.x, ball.y, ball.z, cam);
    if (!p.visible) return;
    const pulse = 0.5 + 0.5 * Math.sin(elapsedTime * 5.2);
    const r = p.scale * BALL_RADIUS * (1.9 + pulse * 0.55);

    ctx.save();
    ctx.strokeStyle = `rgba(245, 158, 11, ${0.42 + pulse * 0.35})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.stroke();

    // Subtle upward flick arrow chevron above the serve ball
    const arrowY = p.y - r - 10 - pulse * 7;
    ctx.strokeStyle = `rgba(248, 250, 252, ${0.48 + pulse * 0.35})`;
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(p.x - 8, arrowY + 5);
    ctx.lineTo(p.x, arrowY - 3);
    ctx.lineTo(p.x + 8, arrowY + 5);
    ctx.stroke();
    ctx.restore();
  }

  private drawBallTrail(
    ctx: CanvasRenderingContext2D,
    cam: CameraConfig,
    elapsedTime: number,
    ball: BallState,
    pass: 'under' | 'over' | 'all' = 'all'
  ): void {
    if (this.ballTrail.length < 2) return;
    const isSmash = ball.lastShotType === 'smash';
    const baseColor = SHOT_COLORS[ball.lastShotType] || '#FFFFFF';

    for (let i = 1; i < this.ballTrail.length; i++) {
      const a = this.ballTrail[i - 1];
      const b = this.ballTrail[i];
      const age = elapsedTime - b.t;
      if (age > 0.28) continue;

      if (pass !== 'all') {
        const midY = (a.y + b.y) * 0.5;
        const midZ = (a.z + b.z) * 0.5;
        const isUnder = midY < 0 && midZ > 0.02;
        if (pass === 'under' && !isUnder) continue;
        if (pass === 'over' && isUnder) continue;
      }

      const pa = project3D(a.x, a.y, a.z, cam);
      const pb = project3D(b.x, b.y, b.z, cam);
      if (!pa.visible || !pb.visible) continue;

      const ratio = i / this.ballTrail.length;
      const alpha = ratio * (isSmash ? 0.62 : 0.36);
      const width = pb.scale * BALL_RADIUS * (isSmash ? 1.65 : 1.05) * ratio;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = baseColor;
      ctx.lineWidth = Math.max(1.2, width);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y);
      ctx.lineTo(pb.x, pb.y);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawBall(
    ctx: CanvasRenderingContext2D,
    cam: CameraConfig,
    ball: BallState
  ): void {
    const p = project3D(ball.x, ball.y, ball.z, cam);
    if (!p.visible) return;
    const r = Math.max(4, p.scale * BALL_RADIUS);
    const spinMag = Math.hypot(ball.spinX, ball.spinY);

    ctx.save();
    ctx.translate(p.x, p.y);

    // Subtle spin halo swirl ring when ball carries noticeable spin or smash energy
    if (spinMag > 4.5 && ball.active) {
      const ringColor = SHOT_COLORS[ball.lastShotType] || '#38BDF8';
      ctx.save();
      ctx.rotate(ball.rotX * 0.9 + ball.rotY * 0.6);
      ctx.strokeStyle = ringColor;
      ctx.globalAlpha = Math.min(0.62, spinMag / 16);
      ctx.lineWidth = Math.max(1.2, r * 0.14);
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.28, 0.2, Math.PI * 0.95);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.28, Math.PI + 0.2, Math.PI * 1.95);
      ctx.stroke();
      ctx.restore();
    }

    // Main celluloid competition ball sphere (crisp high-contrast ivory-orange/white)
    const grad = ctx.createRadialGradient(-r * 0.32, -r * 0.34, r * 0.1, 0, 0, r);
    if (ball.lastShotType === 'smash' && ball.active) {
      grad.addColorStop(0, '#FFFBEB');
      grad.addColorStop(0.55, '#FDE68A');
      grad.addColorStop(1, '#D97706');
    } else {
      grad.addColorStop(0, '#FFFFFF');
      grad.addColorStop(0.62, '#F1F5F9');
      grad.addColorStop(1, '#94A3B8');
    }

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    // Subtle dark outer contour for crisp separation against white table lines
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
    ctx.lineWidth = Math.max(0.9, r * 0.08);
    ctx.stroke();

    // Rotating brand/seam dot so players literally see topspin/backspin/sidespin rotation!
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.92, 0, Math.PI * 2);
    ctx.clip();
    const seamOffsetX = Math.sin(ball.rotY) * r * 0.56;
    const seamOffsetY = Math.sin(ball.rotX) * r * 0.56;
    ctx.fillStyle = spinMag > 5 ? SHOT_COLORS[ball.lastShotType] : 'rgba(220, 38, 38, 0.65)';
    ctx.globalAlpha = 0.72;
    ctx.beginPath();
    ctx.ellipse(seamOffsetX, seamOffsetY, r * 0.24, r * 0.14, ball.rotZ, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Top-left glossy studio specular spot
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.beginPath();
    ctx.arc(-r * 0.3, -r * 0.32, r * 0.22, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private drawPaddle(
    ctx: CanvasRenderingContext2D,
    cam: CameraConfig,
    paddle: PaddleState,
    side: PlayerSide,
    elapsedTime: number
  ): void {
    const p = project3D(paddle.x, paddle.y, paddle.z, cam);
    if (!p.visible) return;

    const isPlayer = side === 'player';
    const bladeRadius = p.scale * (isPlayer ? 0.118 : 0.098);

    // Swing animation progress (0 = impact locked onto ball, 0.25..1 = follow-through & recovery)
    let swingEase = 0;
    let followEase = 0;
    if (paddle.swingTimer > 0 && paddle.swingDuration > 0) {
      const progress = 1 - paddle.swingTimer / paddle.swingDuration;
      swingEase = Math.sin(progress * Math.PI);
      // Zero offset right at impact (progress ~ 0..0.14) so ball visibly kisses rubber center!
      followEase = swingEase * Math.min(1, Math.max(0, (progress - 0.12) * 3.2));
    }

    const baseTilt = isPlayer
      ? paddle.x * -0.45 + (paddle.swingSide === 'backhand' ? 0.32 : -0.22)
      : paddle.x * 0.35;
    let extraTilt = 0;
    let pitchScaleY = 0.96;
    let swingOffsetX = 0;
    let swingOffsetY = 0;

    if (swingEase > 0) {
      switch (paddle.swingShot) {
        case 'smash':
          pitchScaleY = 0.72;
          extraTilt = isPlayer ? -0.32 * swingEase : 0.32 * swingEase;
          swingOffsetY = isPlayer ? -bladeRadius * 0.42 * followEase : bladeRadius * 0.36 * followEase;
          break;
        case 'topspin':
          pitchScaleY = 0.8;
          extraTilt = -0.24 * swingEase;
          swingOffsetY = -bladeRadius * 0.36 * followEase;
          swingOffsetX = bladeRadius * 0.22 * followEase * (paddle.swingSide === 'forehand' ? -1 : 1);
          break;
        case 'backspin':
          pitchScaleY = 0.66;
          extraTilt = 0.18 * swingEase;
          swingOffsetY = bladeRadius * 0.32 * followEase;
          break;
        case 'sidespin_left':
          extraTilt = -0.48 * swingEase;
          swingOffsetX = -bladeRadius * 0.34 * followEase;
          break;
        case 'sidespin_right':
          extraTilt = 0.48 * swingEase;
          swingOffsetX = bladeRadius * 0.34 * followEase;
          break;
        default:
          swingOffsetY = (isPlayer ? -1 : 1) * bladeRadius * 0.16 * followEase;
          break;
      }
    }

    // Subtle idle breathing bob (paused cleanly during swing/contact so bat stays glued to ball)
    const idleFactor = paddle.swingTimer > 0 || paddle.hitFlash > 0 ? 0 : 1;
    const breath = Math.sin(elapsedTime * 2.6 + (isPlayer ? 0 : Math.PI)) * 2.2 * idleFactor;

    ctx.save();
    ctx.translate(p.x + swingOffsetX, p.y + swingOffsetY + breath);

    // Subtle drop shadow directly below paddle for depth separation
    if (isPlayer) {
      ctx.save();
      ctx.translate(0, bladeRadius * 0.22);
      ctx.rotate(baseTilt + extraTilt);
      ctx.fillStyle = 'rgba(2, 6, 16, 0.36)';
      ctx.beginPath();
      ctx.ellipse(0, 0, bladeRadius * 0.94, bladeRadius * 1.06 * pitchScaleY, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.rotate(baseTilt + extraTilt);

    // Wooden flared handle angled downward (player) or upward (AI)
    const handleDir = isPlayer ? 1 : -1;
    const hLen = bladeRadius * 1.08;
    const hWidthTop = bladeRadius * 0.28;
    const hWidthBot = bladeRadius * 0.42;

    ctx.beginPath();
    ctx.moveTo(-hWidthTop * 0.5, handleDir * bladeRadius * 0.72);
    ctx.lineTo(hWidthTop * 0.5, handleDir * bladeRadius * 0.72);
    ctx.lineTo(hWidthBot * 0.5, handleDir * (bladeRadius * 0.72 + hLen));
    ctx.lineTo(-hWidthBot * 0.5, handleDir * (bladeRadius * 0.72 + hLen));
    ctx.closePath();

    const woodGrad = ctx.createLinearGradient(-hWidthBot * 0.5, 0, hWidthBot * 0.5, 0);
    woodGrad.addColorStop(0, '#9A6B43');
    woodGrad.addColorStop(0.5, '#D4A373');
    woodGrad.addColorStop(1, '#7C4F2B');
    ctx.fillStyle = woodGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(42, 24, 12, 0.65)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Handle inlay stripe
    ctx.strokeStyle = isPlayer ? 'rgba(220, 38, 38, 0.7)' : 'rgba(15, 23, 42, 0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, handleDir * bladeRadius * 0.85);
    ctx.lineTo(0, handleDir * (bladeRadius * 0.62 + hLen));
    ctx.stroke();

    // Blade rim (laminated wood edge thickness)
    ctx.fillStyle = '#C89D70';
    ctx.beginPath();
    ctx.ellipse(
      0,
      handleDir * Math.max(2, bladeRadius * 0.08),
      bladeRadius * 0.96,
      bladeRadius * 1.07 * pitchScaleY,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();

    // ITTF Rubber face: Player uses Crimson Red, AI uses Matte Obsidian Black
    const rubberGrad = ctx.createRadialGradient(
      -bladeRadius * 0.25,
      -bladeRadius * 0.35 * handleDir,
      bladeRadius * 0.1,
      0,
      0,
      bladeRadius * 1.15
    );
    if (isPlayer) {
      rubberGrad.addColorStop(0, '#F04438');
      rubberGrad.addColorStop(0.58, '#DC2626');
      rubberGrad.addColorStop(1, '#991B1B');
    } else {
      rubberGrad.addColorStop(0, '#334155');
      rubberGrad.addColorStop(0.58, '#1E293B');
      rubberGrad.addColorStop(1, '#0B1220');
    }

    ctx.fillStyle = rubberGrad;
    ctx.beginPath();
    ctx.ellipse(0, 0, bladeRadius * 0.92, bladeRadius * 1.02 * pitchScaleY, 0, 0, Math.PI * 2);
    ctx.fill();

    // Subtle crisp edge tape outline
    ctx.strokeStyle = isPlayer ? 'rgba(255, 228, 230, 0.28)' : 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = Math.max(1.2, bladeRadius * 0.045);
    ctx.stroke();

    // Glossy impact sheen / flash when hitting ball
    if (paddle.hitFlash > 0) {
      ctx.fillStyle = `rgba(255, 255, 255, ${(paddle.hitFlash * 0.65).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(0, 0, bladeRadius * 0.92, bladeRadius * 1.02 * pitchScaleY, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Soft diagonal rubber studio reflection
      ctx.fillStyle = isPlayer ? 'rgba(255, 255, 255, 0.11)' : 'rgba(255, 255, 255, 0.07)';
      ctx.beginPath();
      ctx.ellipse(
        -bladeRadius * 0.22,
        -bladeRadius * 0.25,
        bladeRadius * 0.45,
        bladeRadius * 0.18 * pitchScaleY,
        -0.55,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }

    // Sweet-spot subtle arc mark near top of player blade for aim readability
    if (isPlayer) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, bladeRadius * 0.46, Math.PI * 1.2, Math.PI * 1.8);
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawParticles(ctx: CanvasRenderingContext2D, cam: CameraConfig): void {
    for (const p of this.particlePool) {
      if (!p.active) continue;
      const proj = project3D(p.x, p.y, p.z, cam);
      if (!proj.visible) continue;
      const t = p.life / p.maxLife;
      ctx.save();
      ctx.globalAlpha = 1 - t;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(proj.x, proj.y, Math.max(1.2, p.size * (1 - t * 0.5)), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawSwipeRibbon(
    ctx: CanvasRenderingContext2D,
    samples: SwipeSample[],
    elapsedTimeMs: number
  ): void {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 1; i < samples.length; i++) {
      const a = samples[i - 1];
      const b = samples[i];
      const age = elapsedTimeMs - b.t;
      if (age > 240) continue;
      const ratio = i / samples.length;
      const alpha = Math.max(0, (1 - age / 240) * ratio * 0.55);
      ctx.strokeStyle = `rgba(248, 250, 252, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 2 + ratio * 6.5;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.restore();
  }
}
