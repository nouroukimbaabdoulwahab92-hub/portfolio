// =========================================================
// Rubrique « Mes certifications »
// - miniature de chaque PDF dessinée avec PDF.js
// - filtre par organisme
// - visionneuse plein écran (PDF.js), avec certificat précédent / suivant
// =========================================================
const PDFJS = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/";
let pdfjs = null;
async function loadPdfjs() {
  if (pdfjs) return pdfjs;
  pdfjs = await import(PDFJS + "pdf.min.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = PDFJS + "pdf.worker.min.mjs";
  return pdfjs;
}

const cards = [...document.querySelectorAll(".cert")];
const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const docs = new Map(); // un PDF n'est chargé qu'une fois

async function getDoc(url) {
  if (!docs.has(url)) docs.set(url, loadPdfjs().then((lib) => lib.getDocument(url).promise));
  return docs.get(url);
}

/* ---------- Miniatures (seulement quand la carte approche de l'écran) ---------- */
async function drawThumb(card) {
  const canvas = card.querySelector(".cert__thumb canvas");
  try {
    const doc = await getDoc(card.dataset.pdf);
    const page = await doc.getPage(1);
    // offsetWidth ignore les transformations : la miniature reste nette même si la carte est en plein vol
    const boxW = card.querySelector(".cert__thumb").offsetWidth;
    const base = page.getViewport({ scale: 1 });
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const scale = (Math.max(boxW, 200) / base.width) * dpr * 1.25;
    const vp = page.getViewport({ scale });
    canvas.width = Math.floor(vp.width);
    canvas.height = Math.floor(vp.height);
    await page.render({ canvasContext: canvas.getContext("2d"), viewport: vp }).promise;
    card.classList.add("is-drawn");
  } catch (e) {
    card.classList.add("is-failed");   // le logo et « PDF » restent affichés
  }
}
if ("IntersectionObserver" in window) {
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      io.unobserve(e.target);
      drawThumb(e.target);
    });
  }, { rootMargin: "1200px 0px" });
  cards.forEach((c) => io.observe(c));
} else cards.forEach(drawThumb);

/* ---------- Filtre par organisme ---------- */
const filters = [...document.querySelectorAll("[data-cert-filter]")];
const pill = document.querySelector(".cert-filters .filters__pill");
const movePill = (btn) => {
  // suit le bouton même quand les filtres passent sur deux lignes (mobile)
  pill.style.width = `${btn.offsetWidth}px`;
  pill.style.height = `${btn.offsetHeight}px`;
  pill.style.top = "0";
  pill.style.transform = `translate(${btn.offsetLeft}px, ${btn.offsetTop}px)`;
};
movePill(filters[0]);
addEventListener("resize", () => movePill(document.querySelector("[data-cert-filter].is-active")));
document.fonts && document.fonts.ready.then(() => movePill(document.querySelector("[data-cert-filter].is-active")));
filters.forEach((btn) => {
  btn.addEventListener("click", () => {
    filters.forEach((b) => b.classList.remove("is-active"));
    btn.classList.add("is-active");
    movePill(btn);
    const f = btn.dataset.certFilter;
    let i = 0;
    cards.forEach((c) => {
      const show = f === "tous" || c.dataset.issuer === f;
      c.classList.toggle("is-hidden", !show);
      c.classList.remove("pop", "reveal", "is-pending");   // une carte pas encore retournée apparaît aussi
      c.classList.add("is-stamped");
      if (show && !reduce) {
        void c.offsetWidth;
        c.style.animationDelay = `${i++ * 50}ms`;
        c.classList.add("pop");
      }
    });
  });
});

/* ---------- Animation « de dingue » ---------- */
const grid = document.querySelector(".certs");
const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

// tampon « Certifié » sur chaque miniature
cards.forEach((c) => {
  const stamp = document.createElement("span");
  stamp.className = "cert__stamp";
  stamp.setAttribute("aria-hidden", "true");
  stamp.innerHTML = "<b>✓</b><i>Certifié</i>";
  const glare = document.createElement("span");
  glare.className = "cert__glare";
  glare.setAttribute("aria-hidden", "true");
  c.querySelector(".cert__thumb").append(glare, stamp);
});

// 1) les cartes arrivent en paquet au centre, se retournent et partent à leur place
function stampCard(card, delay) {
  setTimeout(() => {
    card.classList.add("is-stamped");
    card.animate([
      { transform: "translate(0,0)" }, { transform: "translate(-3px,2px) rotate(-.6deg)" },
      { transform: "translate(3px,-1px) rotate(.5deg)" }, { transform: "translate(0,0)" },
    ], { duration: 260, easing: "ease-out" });
  }, delay);
}

// une carte arrivée plus tard (en dessous de l'écran) se retourne seule
function flipIn(card) {
  card.classList.remove("is-pending");
  card.animate([
    { transform: "translateY(60px) rotateX(-25deg) rotateY(120deg) scale(.85)", opacity: 0 },
    { transform: "translateY(-10px) rotateY(-12deg) scale(1.02)", opacity: 1, offset: 0.7 },
    { transform: "none", opacity: 1 },
  ], { duration: 900, easing: "cubic-bezier(.2,.75,.2,1)" });
  stampCard(card, 1000);
}

function deal() {
  const g = grid.getBoundingClientRect();
  const all = visibleCards();
  // le paquet ne concerne que les cartes visibles à l'écran
  const list = all.filter((c) => c.getBoundingClientRect().top < innerHeight);
  const later = all.filter((c) => !list.includes(c));
  const lastBottom = list.length ? Math.max(...list.map((c) => c.getBoundingClientRect().bottom)) : g.top;
  const gx = g.left + g.width / 2, gy = (g.top + Math.min(lastBottom, innerHeight)) / 2;
  later.forEach((c) => c.classList.add("is-pending"));
  if (later.length) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        io.unobserve(e.target);
        flipIn(e.target);
      });
    }, { rootMargin: "0px 0px -10% 0px" });
    later.forEach((c) => io.observe(c));
  }
  list.forEach((card, i) => {
    const r = card.getBoundingClientRect();
    const dx = gx - (r.left + r.width / 2);
    const dy = gy - (r.top + r.height / 2);
    const rz = (Math.random() - 0.5) * 24;
    const delay = 250 + i * 110;
    card.animate([
      { transform: `translate(${dx}px, ${dy + 80}px) rotateZ(${rz}deg) rotateY(180deg) scale(.55)`, opacity: 0 },
      { transform: `translate(${dx}px, ${dy}px) rotateZ(${rz}deg) rotateY(180deg) scale(.7)`, opacity: 1, offset: 0.3 },
      { transform: `translate(${dx * 0.15}px, ${dy * 0.15 - 30}px) rotateZ(${rz * 0.2}deg) rotateY(40deg) scale(1.04)`, offset: 0.75 },
      { transform: "none", opacity: 1 },
    ], { duration: 1300, delay, easing: "cubic-bezier(.2,.75,.2,1)", fill: "backwards" });
    // tampon qui s'écrase juste après l'atterrissage
    stampCard(card, delay + 1300 + 120);
  });
  // le paquet qui « respire » une fois tout posé
  grid.animate([{ filter: "brightness(1)" }, { filter: "brightness(1.15)" }, { filter: "brightness(1)" }],
    { duration: 700, delay: 250 + list.length * 110 + 1300 });
}

// le compteur « 11 » défile
function countUp() {
  document.querySelectorAll(".cert-stats b").forEach((b) => {
    const target = Number(b.textContent);
    const t0 = performance.now();
    const tick = (now) => {
      const p = Math.min(1, (now - t0) / 1400);
      b.textContent = Math.round(target * (1 - Math.pow(1 - p, 3)));
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

if (!reduce && "IntersectionObserver" in window) {
  grid.classList.add("is-waiting");
  const once = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return;
    once.disconnect();
    grid.classList.remove("is-waiting");
    deal();
    countUp();
  }, { threshold: 0, rootMargin: "0px 0px -25% 0px" });   // dès que le haut de la grille est bien à l'écran
  once.observe(grid);
} else {
  cards.forEach((c) => c.classList.add("is-stamped"));
}

// 2) reflet holographique qui suit la souris
if (finePointer && !reduce) {
  cards.forEach((card) => {
    const thumb = card.querySelector(".cert__thumb");
    thumb.addEventListener("pointermove", (e) => {
      const r = thumb.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      thumb.style.setProperty("--hx", `${(x * 100).toFixed(1)}%`);
      thumb.style.setProperty("--hy", `${(y * 100).toFixed(1)}%`);
      thumb.style.setProperty("--ha", `${(x * 160 + y * 60).toFixed(0)}deg`);
    });
  });
}

/* ---------- Visionneuse ---------- */
const viewer = document.querySelector(".viewer");
const pages = viewer.querySelector(".viewer__pages");
const vTitle = viewer.querySelector(".viewer__title");
const vIssuer = viewer.querySelector(".viewer__issuer");
const vDownload = viewer.querySelector(".viewer__download");
const vVerify = viewer.querySelector(".viewer__verify");
let currentIndex = 0;

const visibleCards = () => cards.filter((c) => !c.classList.contains("is-hidden"));

async function show(card) {
  const list = visibleCards();
  currentIndex = Math.max(0, list.indexOf(card));
  vTitle.textContent = card.dataset.title;
  vIssuer.textContent = `${card.dataset.name} · ${card.dataset.date}`;
  vDownload.href = card.dataset.pdf;
  vVerify.hidden = !card.dataset.verify;
  if (card.dataset.verify) vVerify.href = card.dataset.verify;
  pages.innerHTML = '<p class="viewer__loading">Chargement du certificat…</p>';
  if (!viewer.open) {
    viewer.showModal();
    // 3) la visionneuse jaillit de la miniature en pivotant (morphing 3D)
    if (!reduce) {
      const from = card.querySelector(".cert__thumb").getBoundingClientRect();
      const to = viewer.getBoundingClientRect();
      const dx = from.left + from.width / 2 - (to.left + to.width / 2);
      const dy = from.top + from.height / 2 - (to.top + to.height / 2);
      viewer.animate([
        { transform: `translate(${dx}px, ${dy}px) scale(${from.width / to.width}, ${from.height / to.height}) rotateY(-35deg)`, opacity: 0.2, borderRadius: "40px" },
        { transform: `translate(${dx * 0.2}px, ${dy * 0.2}px) scale(1.02) rotateY(6deg)`, opacity: 1, offset: 0.7 },
        { transform: "none", opacity: 1, borderRadius: "20px" },
      ], { duration: 650, easing: "cubic-bezier(.2,.8,.2,1)" });
    }
  } else if (!reduce) {
    // changement de certificat : la page tourne comme une carte
    pages.animate([
      { transform: "perspective(1200px) rotateY(0)", opacity: 1 },
      { transform: "perspective(1200px) rotateY(-90deg)", opacity: 0, offset: 0.45 },
      { transform: "perspective(1200px) rotateY(90deg)", opacity: 0, offset: 0.55 },
      { transform: "perspective(1200px) rotateY(0)", opacity: 1 },
    ], { duration: 560, easing: "ease-in-out" });
  }
  document.documentElement.classList.add("has-viewer");

  try {
    const doc = await getDoc(card.dataset.pdf);
    const frag = document.createDocumentFragment();
    const cs = getComputedStyle(pages);
    const availW = pages.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const availH = pages.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      const base = page.getViewport({ scale: 1 });
      // la page entière tient à l'écran (largeur et hauteur)
      const width = Math.floor(Math.min(availW, 1100, availH * (base.width / base.height)));
      const vp = page.getViewport({ scale: (width / base.width) * dpr });
      const c = document.createElement("canvas");
      c.width = Math.floor(vp.width);
      c.height = Math.floor(vp.height);
      c.style.width = `${width}px`;
      c.setAttribute("aria-label", `${card.dataset.title}, page ${n}`);
      await page.render({ canvasContext: c.getContext("2d"), viewport: vp }).promise;
      frag.appendChild(c);
    }
    pages.innerHTML = "";
    pages.appendChild(frag);
  } catch (e) {
    // sans PDF.js : le lecteur PDF du navigateur
    pages.innerHTML = `<iframe class="viewer__frame" src="${card.dataset.pdf}" title="${card.dataset.title}"></iframe>`;
  }
}

function step(dir) {
  const list = visibleCards();
  if (!list.length) return;
  currentIndex = (currentIndex + dir + list.length) % list.length;
  show(list[currentIndex]);
}

cards.forEach((card) => {
  card.querySelector(".cert__thumb").addEventListener("click", () => show(card));
  card.querySelector(".cert__view").addEventListener("click", () => show(card));
});
viewer.querySelector(".viewer__close").addEventListener("click", () => viewer.close());
viewer.querySelector(".viewer__nav--prev").addEventListener("click", () => step(-1));
viewer.querySelector(".viewer__nav--next").addEventListener("click", () => step(1));
viewer.addEventListener("close", () => document.documentElement.classList.remove("has-viewer"));
// clic sur le fond sombre = fermer
viewer.addEventListener("click", (e) => { if (e.target === viewer) viewer.close(); });
viewer.addEventListener("keydown", (e) => {
  if (e.key === "ArrowRight") step(1);
  if (e.key === "ArrowLeft") step(-1);
});
