/**
 * animator.js
 *
 * Multi-pose 2D pixel-art character animator on HTML5 Canvas.
 * Combines 5 distinct poses (thumbsUp/idle, wave, point, inspect, cheer)
 * with articulated limb animation (waving arm, pointing arm, walking legs),
 * real movement & jump physics, pose-switch squash/stretch, eye blinking,
 * magnifying-glass glint, and pixel-confetti particles.
 */

const DEFAULT_RIG = {
  rootGlobal: { x: 380, y: 975 },
  skinColor: 'rgb(227, 157, 104)',
  inspectLensGlobal: { x: 233, y: 221, r: 44 },
  eyes: {
    thumbsUp: {
      left: { x: 165, y: 130, rx: 14, ry: 7 },
      right: { x: 243, y: 130, rx: 14, ry: 7 },
    },
    wave: {
      left: { x: 132, y: 110, rx: 14, ry: 7 },
      right: { x: 200, y: 110, rx: 14, ry: 7 },
    },
    point: {
      left: { x: 193, y: 115, rx: 14, ry: 7 },
      right: { x: 257, y: 115, rx: 14, ry: 7 },
    },
    cheer: {
      left: { x: 215, y: 148, rx: 14, ry: 7 },
      right: { x: 279, y: 148, rx: 14, ry: 7 },
    },
  },
  parts: {
    walkUpper: { file: 'assets/walk-upper.png', globalBox: { x: 179, y: 51, width: 410, height: 611 }, pivotLocal: { x: 201, y: 549 }, pivotGlobal: { x: 380, y: 600 } },
    legLeft:   { file: 'assets/leg-left.png',   globalBox: { x: 215, y: 596, width: 164, height: 369 }, pivotLocal: { x: 109, y: 26 }, pivotGlobal: { x: 324, y: 622 } },
    legRight:  { file: 'assets/leg-right.png',  globalBox: { x: 377, y: 596, width: 176, height: 377 }, pivotLocal: { x: 57, y: 26 }, pivotGlobal: { x: 434, y: 622 } },
    waveArm:   { file: 'assets/wave-arm.png',   globalBox: { x: 128, y: 167, width: 141, height: 266 }, pivotLocal: { x: 102, y: 225 }, pivotGlobal: { x: 230, y: 392 } },
    waveBody:  { file: 'assets/wave-body.png',  globalBox: { x: 224, y: 51, width: 333, height: 946 }, pivotLocal: { x: 156, y: 924 }, pivotGlobal: { x: 380, y: 975 } },
    pointArm:  { file: 'assets/point-arm.png',  globalBox: { x: 479, y: 264, width: 166, height: 201 }, pivotLocal: { x: 29, y: 138 }, pivotGlobal: { x: 508, y: 402 } },
    pointBody: { file: 'assets/point-body.png', globalBox: { x: 175, y: 47, width: 350, height: 941 }, pivotLocal: { x: 205, y: 928 }, pivotGlobal: { x: 380, y: 975 } },
    inspect:   { file: 'assets/inspect.png',    globalBox: { x: 147, y: 55, width: 470, height: 938 }, pivotLocal: { x: 233, y: 920 }, pivotGlobal: { x: 380, y: 975 } },
    cheer:     { file: 'assets/cheer.png',      globalBox: { x: 159, y: 51, width: 450, height: 937 }, pivotLocal: { x: 221, y: 924 }, pivotGlobal: { x: 380, y: 975 } },
  },
};

const ZERO_POSE = {
  bodyX: 0,
  bodyY: 0,
  bodyRot: 0,
  legLeftRot: 0,
  legLeftY: 0,
  legRightRot: 0,
  legRightY: 0,
  waveArmRot: 0,
  pointArmRot: 0,
  pointArmX: 0,
  squashX: 1,
  squashY: 1,
};

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

class CharacterAnimator {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.rig = options.rig || DEFAULT_RIG;
    this.images = {};
    this.ready = false;

    this.scale = options.scale || 0.36;
    this.x = options.startX ?? canvas.width / 2;
    this.groundY = options.groundY ?? canvas.height - 42;
    this.y = 0;
    this.vx = 0;
    this.vy = 0;
    this.facing = 1;
    this.facingVisual = 1;

    // Modes: 'idle' | 'walk' | 'run' | 'wave' | 'point' | 'inspect' | 'cheer'
    this.mode = options.initialMode || 'idle';
    this.autoPatrol = false;
    this.patrolDir = 1;
    this.showRig = false;
    this.showGroundLine = options.showGroundLine !== false;
    this.time = 0;
    this.stridePhase = 0;
    this.posePop = 0;
    this.landSquash = 0;
    this.pose = { ...ZERO_POSE };

    this.blinkTimer = 2.1;
    this.blinkAmount = 0;
    this.lookTarget = { x: 0, y: 0 };
    this.walkTargetX = null;
    this.afterWalkMode = null;

    this.keys = { left: false, right: false, shift: false };
    this.particles = [];
    this.prevStepSign = 1;
    this.onStateChange = options.onStateChange || null;
  }

  async load(srcOverrides = null) {
    const entries = Object.entries(this.rig.parts);
    await Promise.all(
      entries.map(
        ([name, part]) =>
          new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => {
              this.images[name] = img;
              resolve();
            };
            img.onerror = () => reject(new Error(`Failed to load ${part.file}`));
            img.src = srcOverrides?.[name] || part.file;
          })
      )
    );
    this.ready = true;
  }

  setMode(nextMode) {
    const changed = this.mode !== nextMode;
    this.mode = nextMode;
    this.walkTargetX = null;
    this.afterWalkMode = null;
    this.autoPatrol = nextMode === 'walk' || nextMode === 'run';

    if (changed) {
      this.posePop = 0.14;
      if (nextMode === 'cheer') {
        this.jump(true);
      }
      if (nextMode === 'wave') {
        this.blinkTimer = 0.2;
      }
    }
    if (this.onStateChange) this.onStateChange(this.getStatusLabel());
  }

  walkTo(targetX, arrivalMode = 'wave') {
    this.autoPatrol = false;
    this.walkTargetX = clamp(targetX, 60, this.canvas.width - 60);
    this.afterWalkMode = arrivalMode;
    this.mode = 'walk';
    if (this.onStateChange) this.onStateChange(this.getStatusLabel());
  }

  setLookTarget(normX, normY) {
    this.lookTarget.x = clamp(normX, -1, 1);
    this.lookTarget.y = clamp(normY, -1, 1);
  }

  jump(withConfetti = false) {
    if (this.y >= -1) {
      this.vy = -560;
      this.landSquash = -0.14;
      this.spawnDust(this.x, this.groundY, 6);
      if (withConfetti || this.mode === 'cheer') {
        this.spawnConfetti(this.x, this.groundY - 190, 14);
      }
      if (this.onStateChange) this.onStateChange(this.getStatusLabel());
    }
  }

  getStatusLabel() {
    if (this.y < -4) return this.mode === 'cheer' ? 'Cheering!' : 'Jumping';
    const labels = {
      idle: 'Thumbs Up',
      walk: 'Walking',
      run: 'Running',
      wave: 'Waving',
      point: 'Pointing',
      inspect: 'Inspecting',
      cheer: 'Cheering',
    };
    return labels[this.mode] || 'Thumbs Up';
  }

  spawnDust(x, y, count = 4) {
    for (let i = 0; i < count; i++) {
      this.particles.push({
        kind: 'dust',
        x: x + (Math.random() - 0.5) * 34,
        y: y - 3 - Math.random() * 6,
        vx: (Math.random() - 0.5) * 95,
        vy: -20 - Math.random() * 55,
        size: 4 + Math.random() * 4,
        color: 'rgba(148, 163, 184, 0.55)',
        life: 0.36 + Math.random() * 0.2,
        maxLife: 0.54,
      });
    }
  }

  spawnConfetti(x, y, count = 12) {
    const palette = ['#22c55e', '#38bdf8', '#facc15', '#f97316', '#a855f7'];
    for (let i = 0; i < count; i++) {
      const angle = -Math.PI * 0.85 + Math.random() * Math.PI * 0.7;
      const speed = 130 + Math.random() * 190;
      this.particles.push({
        kind: 'confetti',
        x: x + (Math.random() - 0.5) * 40,
        y: y + (Math.random() - 0.5) * 30,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 60,
        size: 5 + Math.random() * 4,
        color: palette[i % palette.length],
        life: 0.7 + Math.random() * 0.45,
        maxLife: 1.15,
      });
    }
  }

  update(dt) {
    const clampedDt = Math.min(dt, 0.05);
    this.time += clampedDt;

    let moveDir = 0;
    const isRunning = this.keys.shift || this.mode === 'run';
    if (this.keys.left) moveDir -= 1;
    if (this.keys.right) moveDir += 1;

    if (moveDir !== 0) {
      this.autoPatrol = false;
      this.walkTargetX = null;
      this.afterWalkMode = null;
      this.mode = isRunning ? 'run' : 'walk';
    } else if (this.walkTargetX !== null) {
      const dx = this.walkTargetX - this.x;
      if (Math.abs(dx) > 10) {
        moveDir = Math.sign(dx);
        this.mode = 'walk';
      } else {
        this.walkTargetX = null;
        this.mode = this.afterWalkMode || 'idle';
        this.afterWalkMode = null;
        this.posePop = 0.12;
        if (this.onStateChange) this.onStateChange(this.getStatusLabel());
      }
    } else if (this.autoPatrol && (this.mode === 'walk' || this.mode === 'run')) {
      moveDir = this.patrolDir;
      const margin = 88;
      if (this.x > this.canvas.width - margin) this.patrolDir = -1;
      if (this.x < margin) this.patrolDir = 1;
    } else if (this.mode === 'walk' || this.mode === 'run') {
      this.mode = 'idle';
    }

    const targetSpeed = moveDir * (isRunning ? 270 : 145);
    this.vx = lerp(this.vx, targetSpeed, 1 - Math.exp(-12 * clampedDt));
    this.x = clamp(this.x + this.vx * clampedDt, 60, this.canvas.width - 60);

    if (Math.abs(this.vx) > 12) {
      this.facing = this.vx >= 0 ? 1 : -1;
    }
    this.facingVisual = lerp(this.facingVisual, this.facing, 1 - Math.exp(-16 * clampedDt));

    // Jump gravity
    if (this.y < -1 || this.vy < 0) {
      this.vy += 1550 * clampedDt;
      this.y += this.vy * clampedDt;
      if (this.y >= 0) {
        this.y = 0;
        this.vy = 0;
        this.landSquash = 0.22;
        this.spawnDust(this.x, this.groundY, 8);
      }
    }
    this.landSquash = lerp(this.landSquash, 0, 1 - Math.exp(-14 * clampedDt));
    this.posePop = lerp(this.posePop, 0, 1 - Math.exp(-12 * clampedDt));

    // Walk / Run stride phase
    const speedRatio = Math.abs(this.vx) / 145;
    if (speedRatio > 0.08 && this.y >= -2) {
      const freq = isRunning ? 11.5 : 8.2;
      this.stridePhase += clampedDt * freq * clamp(speedRatio, 0.4, 1.8);
      const stepSign = Math.sin(this.stridePhase) >= 0 ? 1 : -1;
      if (stepSign !== this.prevStepSign && isRunning) {
        this.spawnDust(this.x, this.groundY, 3);
      }
      this.prevStepSign = stepSign;
    }

    // Eye blink timer
    this.blinkTimer -= clampedDt;
    if (this.blinkTimer <= 0) {
      const p = -this.blinkTimer / 0.15;
      if (p < 1) {
        this.blinkAmount = Math.sin(p * Math.PI);
      } else {
        this.blinkAmount = 0;
        this.blinkTimer = Math.random() < 0.18 ? 0.18 : 2.1 + Math.random() * 2.8;
      }
    }

    // Smooth pose interpolation
    const target = this.computeTargetPose();
    const blend = 1 - Math.exp(-14 * clampedDt);
    for (const k of Object.keys(ZERO_POSE)) {
      this.pose[k] = lerp(this.pose[k], target[k], blend);
    }

    // Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.x += pt.vx * clampedDt;
      pt.y += pt.vy * clampedDt;
      pt.vy += (pt.kind === 'confetti' ? 360 : 85) * clampedDt;
      pt.life -= clampedDt;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }
  }

  computeTargetPose() {
    const t = this.time;
    const pose = { ...ZERO_POSE };
    const speedNorm = clamp(Math.abs(this.vx) / 145, 0, 1.8);

    if (this.y < -4) {
      const rising = this.vy < 0;
      pose.bodyRot = rising ? -0.04 : 0.05;
      pose.legLeftRot = rising ? 0.22 : -0.14;
      pose.legRightRot = rising ? -0.22 : 0.14;
      pose.legLeftY = -14;
      pose.legRightY = -14;
      pose.squashX = rising ? 0.93 : 0.98;
      pose.squashY = rising ? 1.08 : 1.03;
    } else if (speedNorm > 0.12) {
      const s = Math.sin(this.stridePhase);
      const c = Math.cos(this.stridePhase);
      const bob = Math.abs(c);
      const amp = clamp(speedNorm, 0.4, 1.55);

      pose.bodyY = -bob * 16 * amp;
      pose.bodyX = s * 4 * amp;
      pose.bodyRot = 0.045 * amp + c * 0.025 * amp;
      pose.legLeftRot = s * 0.34 * amp;
      pose.legRightRot = -s * 0.34 * amp;
      pose.legLeftY = -Math.max(0, c) * 24 * amp;
      pose.legRightY = -Math.max(0, -c) * 24 * amp;
    } else if (this.mode === 'wave') {
      const breath = Math.sin(t * 2.5);
      pose.bodyY = breath * 4;
      pose.bodyRot = Math.sin(t * 1.4) * 0.025 + this.lookTarget.x * 0.03;
      pose.waveArmRot = Math.sin(t * 7.2) * 0.22 - 0.06;
      pose.squashX = 1 + breath * 0.012;
      pose.squashY = 1 - breath * 0.012;
    } else if (this.mode === 'point') {
      const pulse = Math.sin(t * 4.5);
      pose.bodyY = Math.sin(t * 2.2) * 3;
      pose.bodyRot = 0.02 + this.lookTarget.x * 0.03;
      pose.pointArmRot = pulse * 0.07;
      pose.pointArmX = Math.max(0, pulse) * 10;
    } else if (this.mode === 'inspect') {
      const scan = Math.sin(t * 2.1);
      pose.bodyX = scan * 12;
      pose.bodyY = Math.abs(Math.cos(t * 2.1)) * 5;
      pose.bodyRot = scan * 0.045 + this.lookTarget.x * 0.04;
      pose.squashX = 1.015;
      pose.squashY = 0.985;
    } else if (this.mode === 'cheer') {
      const bounce = Math.abs(Math.sin(t * 6.2));
      pose.bodyY = -bounce * 18;
      pose.bodyRot = Math.sin(t * 3.1) * 0.05;
      pose.squashX = 1 + (1 - bounce) * 0.04;
      pose.squashY = 1 - (1 - bounce) * 0.04;
    } else {
      // Idle / Thumbs Up
      const breath = Math.sin(t * 2.2);
      const sway = Math.sin(t * 1.1);
      pose.bodyY = breath * 3.5;
      pose.bodyX = sway * 3;
      pose.bodyRot = sway * 0.018 + this.lookTarget.x * 0.04;
      pose.squashX = 1 + breath * 0.012;
      pose.squashY = 1 - breath * 0.014;
    }

    const combinedSquash = this.landSquash + this.posePop;
    if (Math.abs(combinedSquash) > 0.002) {
      pose.squashY *= 1 - combinedSquash;
      pose.squashX *= 1 + combinedSquash * 0.72;
      pose.bodyY += combinedSquash * 30;
    }
    return pose;
  }

  drawPart(name, dx, dy, rotation = 0, extraDraw = null) {
    const part = this.rig.parts[name];
    const img = this.images[name];
    if (!part || !img) return;
    const { ctx } = this;
    ctx.save();
    ctx.translate(dx, dy);
    if (rotation) ctx.rotate(rotation);
    ctx.drawImage(img, -part.pivotLocal.x, -part.pivotLocal.y);
    if (extraDraw) extraDraw(ctx, part);
    ctx.restore();
  }

  drawEyesBlink(ctx, part, poseKey) {
    if (this.blinkAmount <= 0.05) return;
    const eyeSet = this.rig.eyes[poseKey];
    if (!eyeSet) return;
    ctx.fillStyle = this.rig.skinColor;
    for (const eye of [eyeSet.left, eyeSet.right]) {
      const lx = eye.x - part.pivotLocal.x;
      const ly = eye.y - part.pivotLocal.y;
      ctx.beginPath();
      ctx.ellipse(lx, ly, eye.rx, eye.ry * this.blinkAmount, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  render() {
    const { ctx, canvas, rig } = this;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (this.showGroundLine) {
      ctx.save();
      ctx.strokeStyle = 'rgba(128, 128, 128, 0.22)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(28, this.groundY + 2);
      ctx.lineTo(canvas.width - 28, this.groundY + 2);
      ctx.stroke();
      ctx.restore();
    }

    // Particles (dust & confetti)
    for (const pt of this.particles) {
      const alpha = clamp(pt.life / pt.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = pt.kind === 'dust' ? alpha * 0.55 : alpha;
      ctx.fillStyle = pt.color;
      if (pt.kind === 'confetti') {
        ctx.fillRect(Math.round(pt.x), Math.round(pt.y), pt.size, pt.size);
      } else {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    if (!this.ready) return;

    // Ground shadow
    const airRatio = clamp(-this.y / 220, 0, 1);
    const shadowRx = 56 * (1 - airRatio * 0.45);
    const shadowAlpha = 0.24 * (1 - airRatio * 0.65);
    ctx.save();
    ctx.fillStyle = `rgba(0, 0, 0, ${shadowAlpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(this.x, this.groundY, shadowRx, 10 * (1 - airRatio * 0.35), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const p = this.pose;
    const rootX = rig.rootGlobal.x;
    const rootY = rig.rootGlobal.y;
    const rel = (name) => ({
      x: rig.parts[name].pivotGlobal.x - rootX,
      y: rig.parts[name].pivotGlobal.y - rootY,
    });
    const flipX = Math.abs(this.facingVisual) < 0.08 ? 0.08 * Math.sign(this.facing) : this.facingVisual;

    ctx.save();
    ctx.translate(this.x, this.groundY + this.y);
    ctx.scale(this.scale * flipX * p.squashX, this.scale * p.squashY);
    ctx.imageSmoothingEnabled = false;

    const joints = [];
    const activePose = this.y < -4 && this.mode === 'cheer' ? 'cheer' : this.mode;

    if (activePose === 'wave') {
      const bodyRel = rel('waveBody');
      const armRel = rel('waveArm');
      ctx.save();
      ctx.translate(bodyRel.x + p.bodyX, bodyRel.y + p.bodyY);
      ctx.rotate(p.bodyRot);
      // Waving arm sits behind the sleeve cuff
      this.drawPart('waveArm', armRel.x - bodyRel.x, armRel.y - bodyRel.y, p.waveArmRot);
      this.drawPart('waveBody', 0, 0, 0, (c, part) => this.drawEyesBlink(c, part, 'wave'));
      ctx.restore();
      joints.push({ x: bodyRel.x, y: bodyRel.y }, { x: armRel.x, y: armRel.y });
    } else if (activePose === 'point') {
      const bodyRel = rel('pointBody');
      const armRel = rel('pointArm');
      ctx.save();
      ctx.translate(bodyRel.x + p.bodyX, bodyRel.y + p.bodyY);
      ctx.rotate(p.bodyRot);
      this.drawPart('pointArm', armRel.x - bodyRel.x + p.pointArmX, armRel.y - bodyRel.y, p.pointArmRot);
      this.drawPart('pointBody', 0, 0, 0, (c, part) => this.drawEyesBlink(c, part, 'point'));
      ctx.restore();
      joints.push({ x: bodyRel.x, y: bodyRel.y }, { x: armRel.x, y: armRel.y });
    } else if (activePose === 'inspect') {
      const bodyRel = rel('inspect');
      ctx.save();
      ctx.translate(bodyRel.x + p.bodyX, bodyRel.y + p.bodyY);
      ctx.rotate(p.bodyRot);
      this.drawPart('inspect', 0, 0, 0, (c) => {
        // Subtle animated glint inside the magnifying glass lens
        const lx = rig.inspectLensGlobal.x - rootX;
        const ly = rig.inspectLensGlobal.y - rootY;
        const r = rig.inspectLensGlobal.r;
        const sweep = ((this.time * 0.8) % 2.4) - 0.6;
        if (sweep >= 0 && sweep <= 1) {
          c.save();
          c.beginPath();
          c.arc(lx, ly, r - 6, 0, Math.PI * 2);
          c.clip();
          c.fillStyle = 'rgba(255, 255, 255, 0.36)';
          c.translate(lx - r + sweep * r * 2.2, ly - r);
          c.rotate(0.55);
          c.fillRect(-10, -20, 18, r * 3);
          c.restore();
        }
      });
      ctx.restore();
      joints.push({ x: bodyRel.x, y: bodyRel.y }, { x: rig.inspectLensGlobal.x - rootX, y: rig.inspectLensGlobal.y - rootY });
    } else if (activePose === 'cheer') {
      const bodyRel = rel('cheer');
      ctx.save();
      ctx.translate(bodyRel.x + p.bodyX, bodyRel.y + p.bodyY);
      ctx.rotate(p.bodyRot);
      this.drawPart('cheer', 0, 0, 0, (c, part) => this.drawEyesBlink(c, part, 'cheer'));
      ctx.restore();
      joints.push({ x: bodyRel.x, y: bodyRel.y });
    } else {
      // ThumbsUp / Walk / Run / Jump articulated rig
      const lRel = rel('legLeft');
      const rRel = rel('legRight');
      const uRel = rel('walkUpper');

      this.drawPart('legLeft', lRel.x + p.bodyX * 0.5, lRel.y + p.bodyY * 0.5 + p.legLeftY, p.legLeftRot);
      this.drawPart('legRight', rRel.x + p.bodyX * 0.5, rRel.y + p.bodyY * 0.5 + p.legRightY, p.legRightRot);
      this.drawPart('walkUpper', uRel.x + p.bodyX, uRel.y + p.bodyY, p.bodyRot, (c, part) => this.drawEyesBlink(c, part, 'thumbsUp'));

      joints.push(
        { x: lRel.x, y: lRel.y },
        { x: rRel.x, y: rRel.y },
        { x: uRel.x, y: uRel.y }
      );
    }

    if (this.showRig) {
      ctx.save();
      ctx.fillStyle = '#38bdf8';
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
      ctx.lineWidth = 4;
      for (const j of joints) {
        ctx.beginPath();
        ctx.arc(j.x, j.y, 10, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.restore();
  }
}

if (typeof window !== 'undefined') {
  window.CharacterAnimator = CharacterAnimator;
  window.DEFAULT_RIG = DEFAULT_RIG;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { CharacterAnimator, DEFAULT_RIG };
}
