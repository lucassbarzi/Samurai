// Samurai Bamboo Slasher - Core Engine
// Designed by Antigravity AI

class BambooSegment {
  constructor(length, width) {
    this.length = length;
    this.width = width;
    this.swayOffset = 0; // Dynamic wind sway offset
  }
}

class Bamboo {
  constructor(x, y, isAnchored = true) {
    this.x = x;
    this.y = y;
    this.isAnchored = isAnchored;
    
    // Physics properties for free-falling pieces
    this.vx = 0;
    this.vy = 0;
    this.angle = 0; // Rotation angle
    this.va = 0;    // Angular velocity
    
    // Joint segments (from bottom to top)
    this.segments = [];
    
    // Center of mass (relative to base x,y)
    this.cx = 0;
    this.cy = 0;
  }

  // Calculate coordinates in screen space, applying sway/bending for anchored pieces
  // or full rigid body transformations for free-falling pieces.
  getPoints(windStrength = 0, time = 0) {
    const points = [];
    let currentX = this.x;
    let currentY = this.y;
    let currentAngle = this.angle;

    // Anchor base point
    points.push({ x: currentX, y: currentY, angle: currentAngle, width: this.segments[0]?.width || 25 });

    for (let i = 0; i < this.segments.length; i++) {
      const seg = this.segments[i];
      
      if (this.isAnchored) {
        // Bend progressively higher up the stalk
        // Wind force creates a sway that depends on height, time, and segment index
        const swayFactor = Math.pow((i + 1) / this.segments.length, 1.8);
        const swayAngle = Math.sin(time * 0.002 + i * 0.4) * 0.05 * windStrength * swayFactor;
        const windTilt = 0.02 * windStrength * swayFactor; // constant lean in wind direction
        currentAngle = swayAngle + windTilt;
      } else {
        // For free falling pieces, segments are straight relative to the body angle
        // but can have a tiny residual bend
        currentAngle = this.angle;
      }

      // Calculate next joint position
      currentX += Math.sin(currentAngle) * seg.length;
      currentY -= Math.cos(currentAngle) * seg.length;

      points.push({
        x: currentX,
        y: currentY,
        angle: currentAngle,
        width: seg.width
      });
    }

    return points;
  }

  calculateCenterOfMass(windStrength, time) {
    const pts = this.getPoints(windStrength, time);
    let sumX = 0;
    let sumY = 0;
    for (let i = 0; i < pts.length; i++) {
      sumX += pts[i].x;
      sumY += pts[i].y;
    }
    this.cx = sumX / pts.length;
    this.cy = sumY / pts.length;
  }
}

class Particle {
  constructor(x, y, type = 'leaf') {
    this.x = x;
    this.y = y;
    this.type = type; // 'leaf', 'ink', 'spark'
    
    this.vx = (Math.random() * 2 - 1) * 3;
    this.vy = (Math.random() * 2 - 1) * 3;
    this.life = 1.0; // 1.0 to 0.0
    this.decay = 0.01 + Math.random() * 0.02;
    this.size = 2 + Math.random() * 8;
    this.angle = Math.random() * Math.PI * 2;
    this.va = (Math.random() * 2 - 1) * 0.05;
    
    // Ink-specific
    this.color = '#000000';
    
    if (type === 'leaf') {
      this.vx = (Math.random() * 2 - 2); // blow left slightly
      this.vy = 1 + Math.random() * 2;
      this.decay = 0.005 + Math.random() * 0.01;
      this.size = 5 + Math.random() * 8;
    } else if (type === 'ink') {
      this.vx = (Math.random() * 2 - 1) * 6;
      this.vy = (Math.random() * 2 - 2.5) * 6; // spray upwards slightly
      this.decay = 0.015 + Math.random() * 0.025;
      this.size = 3 + Math.random() * 7;
    } else if (type === 'spark') {
      this.vx = (Math.random() * 2 - 1) * 8;
      this.vy = (Math.random() * 2 - 1) * 8;
      this.decay = 0.03 + Math.random() * 0.04;
      this.size = 1 + Math.random() * 3;
    }
  }

  update(wind, gravity) {
    this.life -= this.decay;
    
    if (this.type === 'leaf') {
      // Wind acts on leaves, gravity is low, they sway
      this.vx += (wind - 2) * 0.02 + Math.sin(this.life * 10) * 0.05;
      this.vy += gravity * 0.02;
      this.angle += this.va;
    } else if (this.type === 'ink') {
      // Ink falls quickly and drifts with wind
      this.vx += wind * 0.015;
      this.vy += gravity * 0.08;
      this.size = Math.max(0.1, this.size - 0.05);
    } else if (this.type === 'spark') {
      // Sparks go fast, slow down, fade fast
      this.vx *= 0.95;
      this.vy *= 0.95;
      this.vy += gravity * 0.02;
    }

    this.x += this.vx;
    this.y += this.vy;
  }
}

// Main Game Controller
class DojoSimulation {
  constructor() {
    this.canvas = document.getElementById('bambooCanvas');
    this.ctx = this.canvas.getContext('2d');
    
    this.bamboos = [];
    this.particles = [];
    this.splats = []; // Persistent ink stains on screen background
    
    // Slashing state
    this.slashPoints = [];
    this.isDragging = false;
    this.lastSlashTime = 0;
    
    // Configuration values
    this.wind = 4.0;
    this.gravity = 15.0;
    this.theme = 'sumie'; // 'sumie', 'neon', 'mono'
    this.splatStyle = 'heavy'; // 'heavy', 'light', 'neon'
    this.audioEnabled = true;
    
    // Stats
    this.cutsCount = 0;
    this.regenCount = 0;
    
    // Visual juice
    this.screenShake = 0;
    this.flashAlpha = 0;
    this.samuraiSilhouette = null; // Coordinates/timing for dash drawing
    
    // Sound engine trigger check
    this.hasInteracted = false;

    this.init();
  }

  init() {
    this.resizeCanvas();
    window.addEventListener('resize', () => this.resizeCanvas());
    
    this.setupBambooForest();
    this.setupEvents();
    this.animate(0);
  }

  resizeCanvas() {
    this.canvas.width = window.innerWidth;
    this.canvas.height = window.innerHeight;
  }

  setupBambooForest() {
    this.bamboos = [];
    
    // Create three primary bamboo stalks
    const width = this.canvas.width;
    const height = this.canvas.height;
    
    // Center Stalk (thick, main target)
    this.spawnBamboo(width / 2, height, 7, 30, 85);
    
    // Left Stalk (slightly behind, thinner)
    this.spawnBamboo(width / 2 - 250, height, 6, 22, 75);
    
    // Right Stalk (closer, thinner)
    this.spawnBamboo(width / 2 + 250, height, 8, 20, 70);
  }

  spawnBamboo(x, y, numSegments, baseWidth, segmentLength) {
    const b = new Bamboo(x, y, true);
    let currentWidth = baseWidth;
    
    for (let i = 0; i < numSegments; i++) {
      // Taper the bamboo as it goes up
      const segWidth = currentWidth * (1.0 - (i / numSegments) * 0.4);
      // Give segments slight variation in height
      const segLength = segmentLength * (0.95 + Math.random() * 0.1);
      
      b.segments.push(new BambooSegment(segLength, segWidth));
    }
    
    this.bamboos.push(b);
  }

  setupEvents() {
    const c = this.canvas;
    
    // Mouse Down
    c.addEventListener('mousedown', (e) => this.startSlash(e.clientX, e.clientY));
    c.addEventListener('touchstart', (e) => {
      if (e.touches.length > 0) {
        this.startSlash(e.touches[0].clientX, e.touches[0].clientY);
      }
    });

    // Mouse Move
    c.addEventListener('mousemove', (e) => this.dragSlash(e.clientX, e.clientY));
    c.addEventListener('touchmove', (e) => {
      if (e.touches.length > 0) {
        this.dragSlash(e.touches[0].clientX, e.touches[0].clientY);
      }
    });

    // Mouse Up
    window.addEventListener('mouseup', () => this.endSlash());
    window.addEventListener('touchend', () => this.endSlash());

    // Spacebar Key Action (Quick cinematic dash-slash)
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space') {
        e.preventDefault();
        this.triggerKatanaDash();
      }
    });

    // UI Wire-up
    document.getElementById('audioToggle').addEventListener('click', (e) => {
      this.audioEnabled = !this.audioEnabled;
      const btn = e.currentTarget;
      const indicator = btn.querySelector('.status-txt');
      if (this.audioEnabled) {
        btn.classList.add('active');
        indicator.textContent = 'LIGADO';
      } else {
        btn.classList.remove('active');
        indicator.textContent = 'DESLIGADO';
      }
      window.audioEngine.toggle(this.audioEnabled);
      this.triggerInteraction();
    });

    const windSlider = document.getElementById('windSlider');
    const windVal = document.getElementById('windVal');
    windSlider.addEventListener('input', (e) => {
      this.wind = parseFloat(e.target.value);
      if (this.wind === 0) windVal.textContent = 'Sem vento';
      else if (this.wind < 3) windVal.textContent = 'Brisa';
      else if (this.wind < 7) windVal.textContent = 'Moderado';
      else windVal.textContent = 'Tempestade';
      
      if (window.audioEngine) {
        window.audioEngine.updateWindForce(this.wind);
      }
      this.triggerInteraction();
    });

    const gravitySlider = document.getElementById('gravitySlider');
    const gravityVal = document.getElementById('gravityVal');
    gravitySlider.addEventListener('input', (e) => {
      this.gravity = parseFloat(e.target.value);
      if (this.gravity === 0) gravityVal.textContent = 'Zero G';
      else if (this.gravity < 15) gravityVal.textContent = 'Lunar';
      else if (this.gravity < 30) gravityVal.textContent = 'Normal';
      else gravityVal.textContent = 'Pesada';
      this.triggerInteraction();
    });

    // Theme Switchers
    const themes = ['btnThemeSumie', 'btnThemeNeon', 'btnThemeMono'];
    themes.forEach(id => {
      document.getElementById(id).addEventListener('click', (e) => {
        themes.forEach(t => document.getElementById(t).classList.remove('active'));
        e.currentTarget.classList.add('active');
        this.theme = e.currentTarget.dataset.theme;
        this.triggerInteraction();
      });
    });

    // Splat Style Switchers
    const splats = ['btnSplatHeavy', 'btnSplatLight', 'btnSplatNeon'];
    splats.forEach(id => {
      document.getElementById(id).addEventListener('click', (e) => {
        splats.forEach(s => document.getElementById(s).classList.remove('active'));
        e.currentTarget.classList.add('active');
        this.splatStyle = e.currentTarget.dataset.splat;
        this.triggerInteraction();
      });
    });

    // Regenerate Button
    document.getElementById('btnRegen').addEventListener('click', () => {
      this.setupBambooForest();
      this.splats = []; // clear background paint
      this.regenCount++;
      document.getElementById('statRegens').textContent = this.regenCount;
      this.triggerInteraction();
      
      // Play a quick wind swoop sound for regen
      if (window.audioEngine && this.audioEnabled) {
        window.audioEngine.playSwoosh();
      }
    });
  }

  triggerInteraction() {
    if (!this.hasInteracted) {
      this.hasInteracted = true;
      if (window.audioEngine) {
        window.audioEngine.init();
        window.audioEngine.toggle(this.audioEnabled);
        window.audioEngine.updateWindForce(this.wind);
      }
    }
  }

  startSlash(x, y) {
    this.triggerInteraction();
    this.isDragging = true;
    this.slashPoints = [{ x, y, time: Date.now() }];
  }

  dragSlash(x, y) {
    if (!this.isDragging) return;
    
    const now = Date.now();
    const lastPt = this.slashPoints[this.slashPoints.length - 1];
    
    // Add point
    this.slashPoints.push({ x, y, time: now });
    
    // Only keep points younger than 250ms
    this.slashPoints = this.slashPoints.filter(p => now - p.time < 250);
    
    // Calculate speed of dragging to play swoosh occasionally
    if (lastPt) {
      const dist = Math.hypot(x - lastPt.x, y - lastPt.y);
      if (dist > 30 && now - this.lastSlashTime > 150) {
        if (window.audioEngine && this.audioEnabled) {
          window.audioEngine.playSwoosh();
        }
        this.lastSlashTime = now;
      }
      
      // Perform line-intersection check with bamboo segment lines
      this.checkCollisions(lastPt, { x, y });
    }
  }

  endSlash() {
    this.isDragging = false;
    // Don't clear immediately, let it fade out in draw loop
  }

  // Linear line segment intersection helper
  // Returns false or the exact intersection {x, y}
  lineIntersection(p1, p2, p3, p4) {
    const denom = (p4.y - p3.y) * (p2.x - p1.x) - (p4.x - p3.x) * (p2.y - p1.y);
    if (denom === 0) return null; // Parallel
    
    const ua = ((p4.x - p3.x) * (p1.y - p3.y) - (p4.y - p3.y) * (p1.x - p3.x)) / denom;
    const ub = ((p2.x - p1.x) * (p1.y - p3.y) - (p2.y - p1.y) * (p1.x - p3.x)) / denom;
    
    // Check if intersection lies inside both segments
    if (ua >= 0 && ua <= 1 && ub >= 0 && ub <= 1) {
      return {
        x: p1.x + ua * (p2.x - p1.x),
        y: p1.y + ua * (p2.y - p1.y)
      };
    }
    
    return null;
  }

  checkCollisions(slashStart, slashEnd) {
    const time = Date.now();
    
    // Loop backwards so we can split and alter array safely
    for (let bIndex = this.bamboos.length - 1; bIndex >= 0; bIndex--) {
      const bamboo = this.bamboos[bIndex];
      if (bamboo.segments.length === 0) continue;
      
      // Get joint coords
      const pts = bamboo.getPoints(this.wind, time);
      
      // Check each segment line
      for (let sIndex = 0; sIndex < pts.length - 1; sIndex++) {
        const pA = pts[sIndex];
        const pB = pts[sIndex + 1];
        
        // Check collision between slash segment and segment center line
        const hit = this.lineIntersection(slashStart, slashEnd, pA, pB);
        if (hit) {
          this.splitBamboo(bIndex, sIndex, hit, slashStart, slashEnd);
          break; // break segment loop so we don't double cut in one frame
        }
      }
    }
  }

  splitBamboo(bIndex, segmentIdx, hitPoint, slashStart, slashEnd) {
    const bamboo = this.bamboos[bIndex];
    
    // Increment Stats
    this.cutsCount++;
    document.getElementById('statCuts').textContent = this.cutsCount;
    
    // Sound FX
    if (window.audioEngine && this.audioEnabled) {
      window.audioEngine.playCut();
    }
    
    // Shake screen and create flash
    this.screenShake = 12;
    this.flashAlpha = 0.45;
    
    // Calculate cutting angle
    const slashAngle = Math.atan2(slashEnd.y - slashStart.y, slashEnd.x - slashStart.x);
    const normalAngle = slashAngle + Math.PI / 2;
    
    // Create ink splatters
    this.createInkSplat(hitPoint.x, hitPoint.y, slashAngle);
    
    // Separate segments into bottom and top sets
    const bottomSegs = bamboo.segments.slice(0, segmentIdx + 1);
    const topSegs = bamboo.segments.slice(segmentIdx + 1);
    
    // If the hit happened inside the cut segment, adjust lengths
    // Let's assume it cut at hitPoint height relative to pA
    const pts = bamboo.getPoints(this.wind, Date.now());
    const pA = pts[segmentIdx];
    const segmentLength = bamboo.segments[segmentIdx].length;
    const distFromStart = Math.hypot(hitPoint.x - pA.x, hitPoint.y - pA.y);
    const cutRatio = Math.min(0.9, Math.max(0.1, distFromStart / segmentLength));
    
    // Adjust bottom segment length
    const originalWidth = bamboo.segments[segmentIdx].width;
    bamboo.segments[segmentIdx].length = segmentLength * cutRatio;
    
    // Modify current bamboo to be only the bottom part
    bamboo.segments = bottomSegs;
    
    if (topSegs.length > 0) {
      // Create top piece as a new free-falling bamboo object
      const topBamboo = new Bamboo(hitPoint.x, hitPoint.y, false);
      
      // Let the first segment of the top piece have the remaining length
      const topFirstSeg = new BambooSegment(segmentLength * (1 - cutRatio), originalWidth);
      topBamboo.segments.push(topFirstSeg);
      
      // Add all other upper segments
      topBamboo.segments.push(...topSegs);
      
      // Launch dynamics
      const pushSpeed = 4 + Math.random() * 5;
      topBamboo.vx = Math.cos(normalAngle) * pushSpeed + (Math.random() - 0.5) * 2;
      topBamboo.vy = Math.sin(normalAngle) * pushSpeed - (2 + Math.random() * 4); // throw up slightly
      topBamboo.angle = bamboo.angle;
      topBamboo.va = (Math.random() - 0.5) * 0.15 + (Math.cos(normalAngle) * 0.05); // spin
      
      this.bamboos.push(topBamboo);
    }
  }

  triggerKatanaDash() {
    this.triggerInteraction();
    
    // Audio Swing + Hit
    if (window.audioEngine && this.audioEnabled) {
      window.audioEngine.playSwoosh();
      setTimeout(() => {
        window.audioEngine.playCut();
      }, 80);
    }
    
    // Screen Juice
    this.screenShake = 22;
    this.flashAlpha = 0.75;
    
    // Setup samurai dash coordinates
    const startY = this.canvas.height * (0.3 + Math.random() * 0.4);
    const endY = startY + (Math.random() * 200 - 100);
    
    this.samuraiSilhouette = {
      xStart: -200,
      xEnd: this.canvas.width + 200,
      yStart: startY,
      yEnd: endY,
      progress: 0,
      duration: 12, // frames
    };
    
    // Construct simulated slash points spanning across the screen
    const midX = this.canvas.width / 2;
    const midY = (startY + endY) / 2;
    const slashStart = { x: 50, y: startY };
    const slashEnd = { x: this.canvas.width - 50, y: endY };
    
    // Check collisions for this sweeping quick slash line
    this.checkCollisions(slashStart, slashEnd);
    
    // Add visual trail
    this.slashPoints = [
      { x: slashStart.x, y: slashStart.y, time: Date.now() },
      { x: midX, y: midY, time: Date.now() },
      { x: slashEnd.x, y: slashEnd.y, time: Date.now() }
    ];
  }

  createInkSplat(x, y, slashAngle) {
    // Determine color based on theme
    let inkColor1 = '#0f0f12';
    let inkColor2 = '#2e7d32'; // green
    
    if (this.theme === 'neon') {
      inkColor1 = '#00ff66';
      inkColor2 = '#ffffff';
    } else if (this.theme === 'mono') {
      inkColor1 = '#0a0a0a';
      inkColor2 = '#666666';
    } else {
      // sumie
      inkColor1 = '#121215'; // charcoal black
      inkColor2 = '#265828'; // dark deep ink green
    }

    const qty = this.splatStyle === 'heavy' ? 45 : (this.splatStyle === 'neon' ? 30 : 15);
    
    for (let i = 0; i < qty; i++) {
      const p = new Particle(x, y, 'ink');
      // Mix colors
      p.color = Math.random() > 0.4 ? inkColor1 : inkColor2;
      
      // Adjust velocities to explode along the normal/direction of cut
      const angle = slashAngle + (Math.random() - 0.5) * 1.0;
      const speed = 3 + Math.random() * 10;
      p.vx = Math.cos(angle) * speed + (Math.random() - 0.5) * 3;
      p.vy = Math.sin(angle) * speed - (1 + Math.random() * 3);
      
      this.particles.push(p);
    }
    
    // Create random static ink splats on canvas background
    const bgSplatQty = this.splatStyle === 'heavy' ? 3 : (this.splatStyle === 'neon' ? 2 : 1);
    for (let i = 0; i < bgSplatQty; i++) {
      this.splats.push({
        x: x + (Math.random() - 0.5) * 80,
        y: y + (Math.random() - 0.5) * 80,
        radius: 4 + Math.random() * 22,
        color: Math.random() > 0.35 ? inkColor1 : inkColor2,
        alpha: 0.15 + Math.random() * 0.35,
        growth: 1 + Math.random() * 3,
        currentRadius: 1
      });
    }

    // Spawn green leaves flying out from cut branches
    const leafQty = 3 + Math.floor(Math.random() * 6);
    for (let i = 0; i < leafQty; i++) {
      const leaf = new Particle(x, y, 'leaf');
      leaf.vx = (Math.random() * 2 - 1) * 4;
      leaf.vy = -Math.random() * 4 - 2;
      this.particles.push(leaf);
    }
  }

  // Draw background ink stains
  drawSplats() {
    this.splats.forEach(s => {
      // Grow splat when first created
      if (s.currentRadius < s.radius) {
        s.currentRadius += s.growth;
      }
      
      this.ctx.save();
      this.ctx.globalAlpha = s.alpha;
      this.ctx.fillStyle = s.color;
      this.ctx.beginPath();
      
      // Draw irregular ink drop shapes
      const segments = 8;
      for (let j = 0; j < segments; j++) {
        const theta = (j / segments) * Math.PI * 2;
        const radNoise = 0.85 + Math.sin(theta * 3 + s.radius) * 0.15;
        const r = s.currentRadius * radNoise;
        const lx = s.x + Math.cos(theta) * r;
        const ly = s.y + Math.sin(theta) * r;
        if (j === 0) this.ctx.moveTo(lx, ly);
        else this.ctx.lineTo(lx, ly);
      }
      
      this.ctx.closePath();
      this.ctx.fill();
      this.ctx.restore();
    });
  }

  drawBambooStalk(bamboo, time) {
    const pts = bamboo.getPoints(this.wind, time);
    
    for (let i = 0; i < pts.length - 1; i++) {
      const p1 = pts[i];
      const p2 = pts[i + 1];
      
      // Calculate normal direction
      const angle = Math.atan2(p2.y - p1.y, p2.x - p1.x);
      const nx = -Math.sin(angle);
      const ny = Math.cos(angle);
      
      this.ctx.save();
      
      // Style setting
      if (this.theme === 'neon') {
        // Neon cyber bamboo
        this.ctx.strokeStyle = '#00ff66';
        this.ctx.shadowBlur = 15;
        this.ctx.shadowColor = '#00ff66';
        this.ctx.lineWidth = 2;
        this.ctx.fillStyle = '#08080a';
        
        // Draw the tube segment
        this.ctx.beginPath();
        this.ctx.moveTo(p1.x - nx * p1.width * 0.5, p1.y - ny * p1.width * 0.5);
        this.ctx.lineTo(p2.x - nx * p2.width * 0.5, p2.y - ny * p2.width * 0.5);
        this.ctx.lineTo(p2.x + nx * p2.width * 0.5, p2.y + ny * p2.width * 0.5);
        this.ctx.lineTo(p1.x + nx * p1.width * 0.5, p1.y + ny * p1.width * 0.5);
        this.ctx.closePath();
        this.ctx.fill();
        this.ctx.stroke();

        // Draw joint ring
        this.ctx.beginPath();
        this.ctx.arc(p2.x, p2.y, p2.width * 0.65, 0, Math.PI * 2);
        this.ctx.fillStyle = '#00ff66';
        this.ctx.fill();
        
      } else {
        // Sumi-e or Monochrome ink style
        // We use gradients to simulate ink roundness & brush outlines
        const strokeColor = this.theme === 'mono' ? '#111' : '#1b2c1c';
        
        const grad = this.ctx.createLinearGradient(
          p1.x - nx * p1.width * 0.5, p1.y - ny * p1.width * 0.5,
          p1.x + nx * p1.width * 0.5, p1.y + ny * p1.width * 0.5
        );
        
        if (this.theme === 'mono') {
          grad.addColorStop(0, '#111111');
          grad.addColorStop(0.35, '#444444');
          grad.addColorStop(0.7, '#666666');
          grad.addColorStop(0.9, '#222222');
          grad.addColorStop(1, '#050505');
        } else {
          // sumie (ink tones with green touch)
          grad.addColorStop(0, '#1c281e');
          grad.addColorStop(0.3, '#354d38');
          grad.addColorStop(0.65, '#5c7a60');
          grad.addColorStop(0.85, '#2e4231');
          grad.addColorStop(1, '#141c15');
        }
        
        this.ctx.fillStyle = grad;
        this.ctx.strokeStyle = strokeColor;
        this.ctx.lineWidth = 1.5;
        
        // Tube paths curving slightly inward (organic bamboo silhouette)
        const midX = (p1.x + p2.x) / 2;
        const midY = (p1.y + p2.y) / 2;
        const midW = (p1.width + p2.width) * 0.45; // slight pinch
        
        this.ctx.beginPath();
        this.ctx.moveTo(p1.x - nx * p1.width * 0.5, p1.y - ny * p1.width * 0.5);
        this.ctx.quadraticCurveTo(
          midX - nx * midW, midY - ny * midW,
          p2.x - nx * p2.width * 0.5, p2.y - ny * p2.width * 0.5
        );
        // Joint top lip
        this.ctx.lineTo(p2.x + nx * p2.width * 0.5, p2.y + ny * p2.width * 0.5);
        this.ctx.quadraticCurveTo(
          midX + nx * midW, midY + ny * midW,
          p1.x + nx * p1.width * 0.5, p1.y + ny * p1.width * 0.5
        );
        this.ctx.closePath();
        this.ctx.fill();
        this.ctx.stroke();

        // Draw Calligraphic ink node (the joint ring bulge)
        this.ctx.beginPath();
        this.ctx.ellipse(
          p2.x, p2.y,
          p2.width * 0.65, p2.width * 0.2,
          angle,
          0, Math.PI * 2
        );
        this.ctx.fillStyle = strokeColor;
        this.ctx.fill();
        
        // Draw elegant thin bamboo branches sprouting from joints
        if (i > 1 && i % 2 === 0) {
          this.drawBranch(p2.x, p2.y, angle + (i % 4 === 0 ? 1 : -1) * 1.3, i, time);
        }
      }
      
      this.ctx.restore();
    }
  }

  // Draw details for Sumi-e branch and leaves
  drawBranch(bx, by, baseAngle, idx, time) {
    const branchLength = 40 + (idx * 5);
    const endX = bx + Math.sin(baseAngle) * branchLength;
    const endY = by - Math.cos(baseAngle) * branchLength;
    
    this.ctx.beginPath();
    this.ctx.moveTo(bx, by);
    this.ctx.quadraticCurveTo(
      (bx + endX) / 2 + Math.sin(time * 0.001) * 3,
      (by + endY) / 2,
      endX, endY
    );
    this.ctx.strokeStyle = this.theme === 'mono' ? '#222' : '#1e3020';
    this.ctx.lineWidth = 2.5;
    this.ctx.stroke();
    
    // Draw 2-3 leaves at the end of the branch
    const leafCount = 3;
    for (let k = 0; k < leafCount; k++) {
      const leafAngle = baseAngle + (k - 1) * 0.45 + Math.sin(time * 0.002 + idx) * 0.08;
      this.drawLeaf(endX, endY, leafAngle);
    }
  }

  drawLeaf(lx, ly, leafAngle) {
    this.ctx.save();
    this.ctx.translate(lx, ly);
    this.ctx.rotate(leafAngle);
    
    this.ctx.beginPath();
    this.ctx.moveTo(0, 0);
    // Draw elegant leaf curves
    this.ctx.quadraticCurveTo(8, -12, 4, -28);
    this.ctx.quadraticCurveTo(-4, -12, 0, 0);
    this.ctx.closePath();
    
    if (this.theme === 'neon') {
      this.ctx.fillStyle = '#00ff66';
      this.ctx.shadowBlur = 10;
      this.ctx.shadowColor = '#00ff66';
    } else if (this.theme === 'mono') {
      this.ctx.fillStyle = '#222222';
    } else {
      // sumie green-black ink
      this.ctx.fillStyle = Math.random() > 0.5 ? '#1f3821' : '#3c643f';
    }
    
    this.ctx.fill();
    this.ctx.restore();
  }

  drawSwordTrail() {
    if (this.slashPoints.length < 2) return;
    
    this.ctx.save();
    
    // Setup trail glow
    if (this.theme === 'neon') {
      this.ctx.strokeStyle = '#ffffff';
      this.ctx.shadowBlur = 25;
      this.ctx.shadowColor = '#00ff66';
    } else if (this.theme === 'mono') {
      this.ctx.strokeStyle = 'rgba(0,0,0,0.85)';
      this.ctx.shadowBlur = 2;
    } else {
      // sumie
      this.ctx.strokeStyle = '#00ff66'; // glowing neon green trail contrast on B&W brush canvas
      this.ctx.shadowBlur = 18;
      this.ctx.shadowColor = 'rgba(0, 255, 102, 0.6)';
    }

    this.ctx.lineCap = 'round';
    this.ctx.lineJoin = 'round';
    
    // Draw fading trail width based on point age
    const now = Date.now();
    for (let i = 1; i < this.slashPoints.length; i++) {
      const p1 = this.slashPoints[i - 1];
      const p2 = this.slashPoints[i];
      const age = now - p2.time;
      const alpha = Math.max(0, 1 - age / 250);
      
      this.ctx.beginPath();
      this.ctx.moveTo(p1.x, p1.y);
      this.ctx.lineTo(p2.x, p2.y);
      
      this.ctx.lineWidth = Math.max(1.5, 12 * alpha);
      
      if (this.theme === 'mono') {
        this.ctx.strokeStyle = `rgba(0, 0, 0, ${alpha})`;
      } else if (this.theme === 'neon') {
        this.ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
      } else {
        // blend charcoal black to neon green
        this.ctx.strokeStyle = `rgba(0, 255, 102, ${alpha})`;
      }
      
      this.ctx.stroke();
    }
    
    this.ctx.restore();
  }

  // Draw background details, e.g. brush strokes or soft glowing grids
  drawBackground() {
    const w = this.canvas.width;
    const h = this.canvas.height;
    
    if (this.theme === 'neon') {
      // Deep cyberpunk dark sky
      const grad = this.ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#060608');
      grad.addColorStop(1, '#0e0e14');
      this.ctx.fillStyle = grad;
      this.ctx.fillRect(0, 0, w, h);
      
      // Draw grid lines
      this.ctx.save();
      this.ctx.strokeStyle = 'rgba(0, 255, 102, 0.02)';
      this.ctx.lineWidth = 1;
      const gridSize = 60;
      for (let x = 0; x < w; x += gridSize) {
        this.ctx.beginPath();
        this.ctx.moveTo(x, 0);
        this.ctx.lineTo(x, h);
        this.ctx.stroke();
      }
      for (let y = 0; y < h; y += gridSize) {
        this.ctx.beginPath();
        this.ctx.moveTo(0, y);
        this.ctx.lineTo(w, y);
        this.ctx.stroke();
      }
      this.ctx.restore();
    } else {
      // Sumi-e / Mono: textured rice paper background
      const grad = this.ctx.createLinearGradient(0, 0, 0, h);
      if (this.theme === 'mono') {
        grad.addColorStop(0, '#e5e5e5');
        grad.addColorStop(1, '#c0c0c0');
      } else {
        // warm sepia paper / green undertone
        grad.addColorStop(0, '#f2f1eb');
        grad.addColorStop(1, '#e2dfd2');
      }
      this.ctx.fillStyle = grad;
      this.ctx.fillRect(0, 0, w, h);
      
      // Draw a subtle rising sun / circle background element in dark grey/red
      this.ctx.save();
      this.ctx.beginPath();
      this.ctx.arc(w * 0.35, h * 0.45, 180, 0, Math.PI * 2);
      if (this.theme === 'mono') {
        this.ctx.fillStyle = 'rgba(0, 0, 0, 0.025)';
      } else {
        this.ctx.fillStyle = 'rgba(46, 125, 50, 0.035)'; // soft zen green disk
      }
      this.ctx.fill();
      this.ctx.restore();
    }
  }

  // Draw a quick black ninja/samurai shadow silhouette executing a strike
  drawSamuraiDash(time) {
    if (!this.samuraiSilhouette) return;
    
    const dash = this.samuraiSilhouette;
    dash.progress++;
    
    const ratio = dash.progress / dash.duration;
    if (ratio >= 1.0) {
      this.samuraiSilhouette = null;
      return;
    }
    
    // Interpolate position
    const curX = dash.xStart + (dash.xEnd - dash.xStart) * ratio;
    const curY = dash.yStart + (dash.yEnd - dash.yStart) * ratio;
    
    this.ctx.save();
    
    // Drawing a stylized vector silhouette of a samurai slashing mid-air
    this.ctx.translate(curX, curY);
    this.ctx.scale(1.2, 1.2);
    
    // Silhouette color
    if (this.theme === 'neon') {
      this.ctx.fillStyle = '#ffffff';
      this.ctx.shadowBlur = 20;
      this.ctx.shadowColor = '#00ff66';
    } else {
      this.ctx.fillStyle = 'rgba(10, 10, 15, 0.85)'; // Ink black
    }
    
    // Samurai body path
    this.ctx.beginPath();
    this.ctx.moveTo(0, 0); // torso
    this.ctx.quadraticCurveTo(-20, -10, -35, 10); // trailing robe back
    this.ctx.lineTo(-10, 15);
    this.ctx.lineTo(20, 5); // front foot
    this.ctx.quadraticCurveTo(15, -15, 0, -25); // shoulder
    this.ctx.arc(0, -30, 8, 0, Math.PI*2); // head/helmet (kabuto)
    this.ctx.closePath();
    this.ctx.fill();
    
    // Sword slash extension line
    this.ctx.beginPath();
    this.ctx.moveTo(0, -25);
    this.ctx.lineTo(45, -30); // katana extension
    this.ctx.strokeStyle = this.theme === 'neon' ? '#00ff66' : '#fff';
    this.ctx.lineWidth = 3;
    this.ctx.stroke();
    
    this.ctx.restore();
  }

  animate(time) {
    // Clear screen
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    
    // Handle screen shake
    this.ctx.save();
    if (this.screenShake > 0.1) {
      const dx = (Math.random() - 0.5) * this.screenShake;
      const dy = (Math.random() - 0.5) * this.screenShake;
      this.ctx.translate(dx, dy);
      this.screenShake *= 0.9; // decay
    }
    
    // 1. Draw Background
    this.drawBackground();
    this.drawSplats();
    
    // 2. Update and Draw Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.update(this.wind, this.gravity);
      
      if (p.life <= 0 || p.size <= 0.1) {
        this.particles.splice(i, 1);
        continue;
      }
      
      this.ctx.save();
      this.ctx.globalAlpha = Math.max(0, p.life);
      
      if (p.type === 'leaf') {
        // Draw leaf
        this.ctx.translate(p.x, p.y);
        this.ctx.rotate(p.angle);
        this.ctx.beginPath();
        this.ctx.ellipse(0, 0, p.size, p.size * 0.4, 0, 0, Math.PI * 2);
        
        if (this.theme === 'neon') {
          this.ctx.fillStyle = '#00ff66';
        } else if (this.theme === 'mono') {
          this.ctx.fillStyle = '#333333';
        } else {
          this.ctx.fillStyle = '#2d5a27';
        }
        this.ctx.fill();
      } else if (p.type === 'ink') {
        // Draw ink drop
        this.ctx.fillStyle = p.color;
        this.ctx.beginPath();
        this.ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        this.ctx.fill();
      }
      
      this.ctx.restore();
    }
    
    // Ambient falling leaves (spawn occasionally)
    if (Math.random() < 0.03 + (this.wind * 0.005)) {
      const leaf = new Particle(
        Math.random() * this.canvas.width + 100, // spawn offscreen right
        -20,
        'leaf'
      );
      this.particles.push(leaf);
    }

    // 3. Update and Draw Bamboo Stalks
    for (let i = this.bamboos.length - 1; i >= 0; i--) {
      const b = this.bamboos[i];
      
      if (b.segments.length === 0) {
        this.bamboos.splice(i, 1);
        continue;
      }
      
      if (!b.isAnchored) {
        // Free fall physics
        b.vx += (this.wind - 2) * 0.01; // Wind drift
        b.vy += this.gravity * 0.02; // Gravity
        
        b.x += b.vx;
        b.y += b.vy;
        b.angle += b.va;
        
        // Remove if way off screen
        if (b.y > this.canvas.height + 400 || b.x < -200 || b.x > this.canvas.width + 200) {
          this.bamboos.splice(i, 1);
          continue;
        }
      }
      
      this.drawBambooStalk(b, time);
    }
    
    // 4. Draw samurai dash shadow
    this.drawSamuraiDash(time);
    
    // 5. Draw sword slash trail
    this.drawSwordTrail();
    
    this.ctx.restore(); // end of screen shake
    
    // 6. Draw screen slash flash overlay (if any)
    if (this.flashAlpha > 0.01) {
      this.ctx.save();
      this.ctx.fillStyle = this.theme === 'neon' ? 'rgba(0, 255, 102, ' + this.flashAlpha + ')' : 'rgba(255, 255, 255, ' + this.flashAlpha + ')';
      this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
      this.ctx.restore();
      this.flashAlpha *= 0.82; // decay flash
    }
    
    // Loop
    requestAnimationFrame((t) => this.animate(t));
  }
}

// Instantiate simulation
window.addEventListener('load', () => {
  window.dojoSim = new DojoSimulation();
});
