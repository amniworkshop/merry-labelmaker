const snow = document.getElementById("snow");
const ctx = snow.getContext("2d");
const flakes = [];

function resize() {
  snow.width = window.innerWidth;
  snow.height = window.innerHeight;
}
function spawn() {
  flakes.length = 0;
  const count = Math.min(70, Math.floor(window.innerWidth / 18));
  for (let i = 0; i < count; i += 1) {
    flakes.push({
      x: Math.random() * snow.width,
      y: Math.random() * snow.height,
      r: 1 + Math.random() * 2.4,
      s: 0.4 + Math.random() * 1.1,
      a: 0.35 + Math.random() * 0.5,
    });
  }
}
function tick() {
  ctx.clearRect(0, 0, snow.width, snow.height);
  ctx.fillStyle = "#fff";
  for (const flake of flakes) {
    flake.y += flake.s;
    flake.x += Math.sin(flake.y / 40) * 0.4;
    if (flake.y > snow.height) {
      flake.y = -4;
      flake.x = Math.random() * snow.width;
    }
    ctx.globalAlpha = flake.a;
    ctx.beginPath();
    ctx.arc(flake.x, flake.y, flake.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  requestAnimationFrame(tick);
}

if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
  resize();
  spawn();
  tick();
  window.addEventListener("resize", () => {
    resize();
    spawn();
  });
}

const copyBtn = document.getElementById("copyLink");
const copyStatus = document.getElementById("copyStatus");
copyBtn?.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(window.location.href);
    copyStatus.hidden = false;
  } catch {
    copyStatus.hidden = false;
    copyStatus.textContent = "Copy this address from the browser bar: " + window.location.href;
  }
});
