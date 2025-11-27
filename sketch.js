// Elastic Touch — p5.js
// Touch to draw elastic lines; particles feel elasticity and you can pull nodes.

let particles = [];
let lines = [];
let drawMode = true;
let drawing = false;
let currentLine = null;
let grabbedNode = null; // {line, idx}

const NUM_PARTICLES = 420;

function setup() {
  createCanvas(windowWidth, windowHeight);
  pixelDensity(displayDensity());
  colorMode(HSB, 360, 100, 100, 100);
  background(8, 40, 8);

  for (let i = 0; i < NUM_PARTICLES; i++) {
    particles.push(new Particle(random(width), random(height)));
  }

  const drawBtn = document.getElementById('draw');
  drawBtn.addEventListener('click', () => {
    drawMode = !drawMode;
    drawBtn.textContent = drawMode ? 'Draw' : 'Interact';
  });

  const clearBtn = document.getElementById('clear');
  clearBtn.addEventListener('click', () => { lines = []; });

  // prevent scrolling while touching canvas
  document.body.addEventListener('touchmove', e => { e.preventDefault(); }, { passive:false });
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
}

function draw() {
  // fade background - trail
  noStroke();
  fill(210, 10, 6, 12);
  rect(0,0,width,height);

  // update physics on lines
  for (let l of lines) l.update();

  // particle physics and draw with additive glow
  blendMode(ADD);
  for (let p of particles) {
    p.update(lines);
    p.edges();
    p.display();
  }
  blendMode(BLEND);

  // draw lines
  for (let l of lines) l.display();

  // draw current drawing line (if any)
  if (currentLine) currentLine.display(true);
}

// Touch / Mouse handlers
function touchStarted() {
  const pos = pointerPos();
  if (drawMode) {
    drawing = true;
    currentLine = new ElasticLine(pos.x, pos.y);
    lines.push(currentLine);
  } else {
    // try to grab a nearby node
    let found = findNearestNode(pos, 24);
    if (found) {
      grabbedNode = found;
      // lock node to pointer
      grabbedNode.line.nodes[grabbedNode.idx].locked = true;
      grabbedNode.line.nodes[grabbedNode.idx].pos.set(pos.x, pos.y);
    }
  }
  return false;
}

function touchMoved() {
  const pos = pointerPos();
  if (drawMode && drawing && currentLine) {
    currentLine.follow(pos.x, pos.y);
  } else if (grabbedNode) {
    // move grabbed node
    grabbedNode.line.nodes[grabbedNode.idx].pos.set(pos.x, pos.y);
  }
  return false;
}

function touchEnded() {
  if (drawMode && drawing && currentLine) {
    currentLine.finish();
    currentLine = null;
    drawing = false;
  }
  if (grabbedNode) {
    // unlock after release
    grabbedNode.line.nodes[grabbedNode.idx].locked = false;
    grabbedNode = null;
  }
  return false;
}

function pointerPos() {
  if (touches && touches.length > 0) return { x: touches[0].x, y: touches[0].y };
  return { x: mouseX, y: mouseY };
}

function findNearestNode(pos, radius) {
  let best = null;
  let bestD = radius * radius;
  for (let l of lines) {
    for (let i = 0; i < l.nodes.length; i++) {
      let n = l.nodes[i];
      let d2 = (n.pos.x - pos.x)*(n.pos.x - pos.x) + (n.pos.y - pos.y)*(n.pos.y - pos.y);
      if (d2 < bestD) { bestD = d2; best = { line: l, idx: i }; }
    }
  }
  return best;
}

// ElasticLine: simple verlet + distance constraints
class ElasticLine {
  constructor(x, y) {
    this.nodes = [];
    this.rest = 28; // preferred segment length
    this.iter = 4; // relaxation iterations
    this.damping = 0.996;
    this.hue = random(150, 300);
    this.addNode(x,y, true);
    this.isDrawing = true;
  }

  addNode(x, y, locked=false) {
    this.nodes.push({ pos: createVector(x,y), prev: createVector(x,y), locked: locked });
  }

  follow(x, y) {
    let last = this.nodes[this.nodes.length-1];
    let d = dist(last.pos.x, last.pos.y, x, y);
    if (d > this.rest * 0.4) {
      this.addNode(x,y, true);
    } else {
      last.pos.set(x,y);
    }
  }

  finish() {
    for (let n of this.nodes) n.locked = false;
    this.isDrawing = false;
  }

  update() {
    // verlet
    for (let n of this.nodes) {
      if (n.locked) continue;
      let vel = p5.Vector.sub(n.pos, n.prev).mult(this.damping);
      let next = p5.Vector.add(n.pos, vel);
      n.prev.set(n.pos.x, n.pos.y);
      n.pos.set(next.x, next.y);
    }
    // constraints
    for (let k=0;k<this.iter;k++) {
      for (let i=0;i<this.nodes.length-1;i++) {
        let a = this.nodes[i];
        let b = this.nodes[i+1];
        let delta = p5.Vector.sub(b.pos, a.pos);
        let d = delta.mag();
        if (d === 0) continue;
        let diff = (d - this.rest)/d;
        let corr = delta.mult(0.5 * diff);
        if (!a.locked) a.pos.add(corr);
        if (!b.locked) b.pos.sub(corr);
      }
    }
    // optional slight pull back to center to avoid runaway
    for (let n of this.nodes) {
      // small boundary check: wrap
      if (n.pos.x < -200) n.pos.x = width+200;
      if (n.pos.x > width+200) n.pos.x = -200;
      if (n.pos.y < -200) n.pos.y = height+200;
      if (n.pos.y > height+200) n.pos.y = -200;
    }
  }

  display(isPreview=false) {
    if (this.nodes.length < 2) return;
    push();
    blendMode(ADD);
    noFill();
    for (let layer=6; layer>=1; layer--) {
      stroke(this.hue, 90, 100, isPreview? 8*layer : 6*layer);
      strokeWeight(layer*2.6);
      beginShape();
      for (let p of this.nodes) curveVertex(p.pos.x, p.pos.y);
      endShape();
    }
    // core
    stroke(this.hue, 95, 100, isPreview? 100: 90);
    strokeWeight(2.2);
    beginShape();
    for (let p of this.nodes) curveVertex(p.pos.x, p.pos.y);
    endShape();
    blendMode(BLEND);

    // nodes as small dots
    noStroke();
    for (let p of this.nodes) {
      fill(this.hue, 95, 100, 12);
      ellipse(p.pos.x, p.pos.y, 6, 6);
    }
    pop();
  }

  // return closest point on polyline to given point and distance
  closestPoint(pt) {
    let best = null; let bestD = 1e9; let bestP = null;
    for (let i=0;i<this.nodes.length-1;i++) {
      let a = this.nodes[i].pos;
      let b = this.nodes[i+1].pos;
      let proj = projectPointToSegment(pt, a, b);
      let d = dist(pt.x, pt.y, proj.x, proj.y);
      if (d < bestD) { bestD = d; best = proj; }
    }
    return { point: best, dist: bestD };
  }
}

function projectPointToSegment(p, a, b) {
  let ap = p5.Vector.sub(p, a);
  let ab = p5.Vector.sub(b, a);
  let ab2 = ab.magSq();
  if (ab2 === 0) return a.copy();
  let t = constrain(ap.dot(ab)/ab2, 0, 1);
  return p5.Vector.add(a, ab.mult(t));
}

class Particle {
  constructor(x, y) {
    this.pos = createVector(x, y);
    this.prev = this.pos.copy();
    this.vel = p5.Vector.random2D().mult(random(0.3,1.2));
    this.maxSpeed = 6;
  }

  update(lines) {
    // small wandering
    this.vel.add(p5.Vector.random2D().mult(0.06));

    // feel lines: spring force toward closest point
    for (let l of lines) {
      if (!l || l.nodes.length < 2) continue;
      let c = l.closestPoint(this.pos);
      if (!c.point) continue;
      let d = c.dist;
      let maxRange = 160;
      if (d < maxRange) {
        let dir = p5.Vector.sub(c.point, this.pos);
        let k = 0.02; // spring strength
        let influence = (1 - (d/maxRange));
        let f = dir.mult(k * influence);
        this.vel.add(f);
      }
    }

    // damping and limit
    this.vel.mult(0.995);
    this.vel.limit(this.maxSpeed);
    this.prev.set(this.pos.x, this.pos.y);
    this.pos.add(this.vel);
  }

  edges() {
    if (this.pos.x < 0) this.pos.x = width;
    if (this.pos.x > width) this.pos.x = 0;
    if (this.pos.y < 0) this.pos.y = height;
    if (this.pos.y > height) this.pos.y = 0;
  }

  display() {
    // color based on speed
    let sp = this.vel.mag();
    let h = map(sp, 0, this.maxSpeed, 200, 300);
    let a = map(sp, 0, this.maxSpeed, 8, 42);
    stroke(h, 90, 100, a);
    strokeWeight(constrain(sp*0.9, 0.5, 3.2));
    line(this.prev.x, this.prev.y, this.pos.x, this.pos.y);
  }
}

// keyboard
function keyPressed() {
  if (key === 'd' || key === 'D') {
    drawMode = !drawMode;
    document.getElementById('draw').textContent = drawMode ? 'Draw' : 'Interact';
  } else if (key === 'c' || key === 'C') {
    lines = [];
  }
}
