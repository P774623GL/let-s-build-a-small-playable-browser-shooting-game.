// Simple 2D shooter using canvas
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

const scoreEl = document.getElementById('score');
const livesEl = document.getElementById('lives');
const startBtn = document.getElementById('startBtn');

let W = canvas.width = 800;
let H = canvas.height = 600;

let keys = {};
let mouse = { x: W/2, y: H/2, down:false };

window.addEventListener('resize', () => {
  // keep canvas internal size fixed, CSS scales it
});
document.addEventListener('keydown', e => keys[e.code] = true);
document.addEventListener('keyup', e => keys[e.code] = false);
canvas.addEventListener('mousemove', e=>{
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  mouse.x = (e.clientX - rect.left) * scaleX;
  mouse.y = (e.clientY - rect.top) * scaleY;
});
canvas.addEventListener('mousedown', ()=> mouse.down=true);
canvas.addEventListener('mouseup', ()=> mouse.down=false);
canvas.addEventListener('touchstart', (e)=>{
  e.preventDefault();
  mouse.down = true;
  const touch = e.touches[0];
  const rect = canvas.getBoundingClientRect();
  mouse.x = (touch.clientX - rect.left) * (canvas.width/rect.width);
  mouse.y = (touch.clientY - rect.top) * (canvas.height/rect.height);
});
canvas.addEventListener('touchmove', (e)=>{
  e.preventDefault();
  const touch = e.touches[0];
  const rect = canvas.getBoundingClientRect();
  mouse.x = (touch.clientX - rect.left) * (canvas.width/rect.width);
  mouse.y = (touch.clientY - rect.top) * (canvas.height/rect.height);
});
canvas.addEventListener('touchend', ()=> mouse.down = false);

// Game state
let player, bullets, enemies, particles;
let score = 0;
let lives = 3;
let running = false;
let lastShot = 0;
let spawnTimer = 0;
let lastTime = 0;

class Player {
  constructor(){
    this.w = 48;
    this.h = 20;
    this.x = W/2;
    this.y = H - 60;
    this.speed = 6;
    this.color = '#6ee7b7';
  }
  update(){
    if (keys['ArrowLeft'] || keys['KeyA']) this.x -= this.speed;
    if (keys['ArrowRight'] || keys['KeyD']) this.x += this.speed;

    // follow mouse gently
    const dx = mouse.x - this.x;
    this.x += dx * 0.08;

    // clamp
    this.x = Math.max(this.w/2, Math.min(W - this.w/2, this.x));
  }
  draw(){
    ctx.save();
    ctx.translate(this.x, this.y);
    // simple ship shape
    ctx.fillStyle = this.color;
    ctx.beginPath();
    ctx.moveTo(0,-this.h/2);
    ctx.lineTo(this.w/2, this.h/2);
    ctx.lineTo(-this.w/2, this.h/2);
    ctx.closePath();
    ctx.fill();

    // cockpit
    ctx.fillStyle = '#013';
    ctx.beginPath();
    ctx.ellipse(0, -2, 10, 6, 0, 0, Math.PI*2);
    ctx.fill();
    ctx.restore();
  }
}

class Bullet {
  constructor(x,y,vy=-8, friendly=true){
    this.x = x; this.y = y; this.vy = vy; this.r = 4; this.friendly = friendly;
  }
  update(){
    this.y += this.vy;
  }
  draw(){
    ctx.beginPath();
    ctx.fillStyle = this.friendly ? '#fff' : '#ff8b8b';
    ctx.arc(this.x, this.y, this.r, 0, Math.PI*2);
    ctx.fill();
  }
}

class Enemy {
  constructor(x,y,type=0){
    this.x = x; this.y = y;
    this.r = type===0 ? 18 : 26;
    this.vy = 1 + Math.random()*1.8;
    this.hp = type===0 ? 1 : 3;
    this.color = type===0 ? '#ffcf66' : '#ff6b6b';
    this.type = type;
    this.sway = Math.random()*2*Math.PI;
    this.swaySpeed = 0.01 + Math.random()*0.03;
  }
  update(){
    this.sway += this.swaySpeed;
    this.x += Math.sin(this.sway) * 0.6;
    this.y += this.vy;
    // occasionally shoot
    if (Math.random() < 0.002 + this.type*0.003){
      bullets.push(new Bullet(this.x, this.y+this.r+6, 3 + Math.random()*2, false));
    }
  }
  draw(){
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.fillStyle = this.color;
    ctx.beginPath();
    ctx.arc(0,0,this.r,0,Math.PI*2);
    ctx.fill();
    ctx.fillStyle = '#222';
    ctx.font = '12px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(this.hp, 0, 1);
    ctx.restore();
  }
}

class Particle {
  constructor(x,y,vx,vy,lifetime=40){
    this.x=x;this.y=y;this.vx=vx;this.vy=vy;this.life=lifetime;this.maxlife=lifetime;
  }
  update(){
    this.x+=this.vx; this.y+=this.vy; this.vy+=0.06; this.life--;
  }
  draw(){
    const t = this.life/this.maxlife;
    ctx.globalAlpha = Math.max(0, t);
    ctx.fillStyle = '#ffd';
    ctx.fillRect(this.x, this.y, 2,2);
    ctx.globalAlpha = 1;
  }
}

function spawnEnemy(){
  const x = 30 + Math.random()*(W-60);
  const type = Math.random() < 0.12 ? 1 : 0; // rare stronger enemy
  enemies.push(new Enemy(x, -30, type));
}

function resetGame(){
  player = new Player();
  bullets = [];
  enemies = [];
  particles = [];
  score = 0;
  lives = 3;
  running = true;
  spawnTimer = 0;
  lastShot = 0;
  updateUI();
  lastTime = performance.now();
  requestAnimationFrame(loop);
}

function updateUI(){
  scoreEl.textContent = `Score: ${score}`;
  livesEl.textContent = `Lives: ${lives}`;
}

function createExplosion(x,y,amount=10){
  for(let i=0;i<amount;i++){
    const ang = Math.random()*Math.PI*2;
    const speed = 1 + Math.random()*3;
    particles.push(new Particle(x,y,Math.cos(ang)*speed,Math.sin(ang)*speed,20 + Math.floor(Math.random()*30)));
  }
}

function loop(t){
  const dt = t - lastTime;
  lastTime = t;
  if (!running) return;

  // clear
  ctx.clearRect(0,0,W,H);

  // background subtle stars
  for(let i=0;i<40;i++){
    const sx = (i*37 + Math.floor(t/100)) % W;
    ctx.fillStyle = (i%5===0)?'rgba(255,255,255,0.04)':'rgba(255,255,255,0.02)';
    ctx.fillRect((sx+i*7)%W, (i*13)%H, 1, 1);
  }

  // update player
  player.update();
  player.draw();

  // shooting (space or mouse/touch)
  if ((keys['Space'] || mouse.down) && t - lastShot > 160){
    bullets.push(new Bullet(player.x, player.y - 18, -9, true));
    bullets.push(new Bullet(player.x-12, player.y - 12, -8.5, true));
    bullets.push(new Bullet(player.x+12, player.y - 12, -8.5, true));
    lastShot = t;
  }

  // update bullets
  for (let i = bullets.length-1; i>=0; i--){
    const b = bullets[i];
    b.update();
    b.draw();
    // out of bounds
    if (b.y < -20 || b.y > H + 30) bullets.splice(i,1);
  }

  // spawn enemies
  spawnTimer += dt;
  const spawnInterval = Math.max(600 - Math.min(400, score*4), 220);
  if (spawnTimer > spawnInterval){
    spawnTimer = 0;
    spawnEnemy();
  }

  // update enemies
  for (let i = enemies.length-1; i>=0; i--){
    const e = enemies[i];
    e.update();
    e.draw();

    // enemy reached bottom
    if (e.y - e.r > H){
      createExplosion(e.x, H-20, 12);
      enemies.splice(i,1);
      lives--;
      updateUI();
      if (lives <= 0) endGame();
      continue;
    }

    // check collision with friendly bullets
    for (let j = bullets.length-1; j>=0; j--){
      const b = bullets[j];
      if (!b.friendly) continue;
      const dx = b.x - e.x;
      const dy = b.y - e.y;
      const dist = Math.sqrt(dx*dx + dy*dy);
      if (dist < b.r + e.r){
        // hit
        bullets.splice(j,1);
        e.hp--;
        createExplosion(b.x,b.y,6);
        if (e.hp <= 0){
          score += (e.type===0 ? 10 : 40);
          updateUI();
          createExplosion(e.x,e.y,18);
          enemies.splice(i,1);
        }
        break;
      }
    }

    // check collision with player (enemy bullets or contact)
    const dxp = player.x - e.x;
    const dyp = player.y - e.y;
    if (Math.sqrt(dxp*dxp + dyp*dyp) < e.r + Math.max(player.w, player.h)/2 - 6){
      // hit player
      createExplosion(player.x, player.y, 20);
      enemies.splice(i,1);
      lives--;
      updateUI();
      if (lives <= 0) endGame();
    }
  }

  // enemy bullets vs player
  for (let i = bullets.length-1; i>=0; i--){
    const b = bullets[i];
    if (b.friendly) continue;
    const dx = b.x - player.x;
    const dy = b.y - player.y;
    if (Math.sqrt(dx*dx + dy*dy) < b.r + player.h/2){
      bullets.splice(i,1);
      createExplosion(player.x, player.y, 15);
      lives--;
      updateUI();
      if (lives <= 0) endGame();
    }
  }

  // update particles
  for (let i = particles.length-1; i>=0; i--){
    const p = particles[i];
    p.update();
    p.draw();
    if (p.life <= 0) particles.splice(i,1);
  }

  // HUD
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.fillRect(0, H-8, W, 8);

  requestAnimationFrame(loop);
}

function endGame(){
  running = false;
  // draw game over overlay
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillRect(0,0,W,H);
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.font = '48px sans-serif';
  ctx.fillText('GAME OVER', W/2, H/2 - 20);
  ctx.font = '20px sans-serif';
  ctx.fillText(`Score: ${score}`, W/2, H/2 + 20);
  ctx.font = '16px sans-serif';
  ctx.fillText('Click Start / Restart to play again', W/2, H/2 + 56);
  ctx.restore();
}

startBtn.addEventListener('click', ()=>{
  resetGame();
});

// start paused, give a hint overlay
(function initialScreen(){
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.fillRect(0,0,W,H);
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.font = '36px sans-serif';
  ctx.fillText('Simple Shooter', W/2, H/2 - 30);
  ctx.font = '16px sans-serif';
  ctx.fillText('Use ← → or A/D, or move mouse. Space / Click to shoot.', W/2, H/2 + 6);
  ctx.fillText('Press Start / Restart to begin', W/2, H/2 + 40);
})();
