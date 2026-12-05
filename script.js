const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// ===== Année dans le pied de page =====
document.getElementById("annee").textContent = new Date().getFullYear();

// ===== En-tête + barre de progression =====
const header = document.querySelector(".header");
const progress = document.querySelector(".progress");
function onScroll() {
  header.classList.toggle("is-scrolled", window.scrollY > 10);
  const max = document.documentElement.scrollHeight - window.innerHeight;
  progress.style.transform = `scaleX(${max > 0 ? window.scrollY / max : 0})`;
}
window.addEventListener("scroll", onScroll, { passive: true });
onScroll();

// ===== Menu mobile =====
const toggle = document.querySelector(".nav-toggle");
const nav = document.querySelector(".nav");
toggle.addEventListener("click", () => {
  const open = nav.classList.toggle("is-open");
  toggle.setAttribute("aria-expanded", open);
  toggle.setAttribute("aria-label", open ? "Fermer le menu" : "Ouvrir le menu");
});
nav.querySelectorAll("a").forEach((link) => {
  link.addEventListener("click", () => {
    nav.classList.remove("is-open");
    toggle.setAttribute("aria-expanded", false);
  });
});

// ===== Lumière du héros qui suit la souris =====
const hero = document.querySelector(".hero");
const glow = document.querySelector(".hero__glow");
if (!reduceMotion) {
  hero.addEventListener("pointermove", (e) => {
    const r = hero.getBoundingClientRect();
    glow.style.setProperty("--mx", `${e.clientX - r.left}px`);
    glow.style.setProperty("--my", `${e.clientY - r.top}px`);
  });
}

// ===== Compteurs des chiffres clés =====
function formatNumber(n) {
  return n.toLocaleString("fr-FR").replace(/ | /g, " ");
}
document.querySelectorAll("[data-count]").forEach((el) => {
  const target = Number(el.dataset.count);
  if (reduceMotion) { el.textContent = formatNumber(target); return; }
  const start = performance.now() + 600;
  const dur = 1400;
  el.textContent = "0";
  function tick(now) {
    const t = Math.min(Math.max((now - start) / dur, 0), 1);
    const eased = 1 - Math.pow(1 - t, 3);
    el.textContent = formatNumber(Math.round(target * eased));
    if (t < 1) requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
});

// ===== Pause / lecture des animations en boucle =====
const motionBtn = document.querySelector(".motion-toggle");
const map = document.querySelector(".map");
function setPaused(paused) {
  document.documentElement.classList.toggle("is-paused", paused);
  motionBtn.setAttribute("aria-pressed", paused);
  motionBtn.querySelector(".motion-toggle__label").textContent = paused ? "Lecture" : "Pause";
  paused ? map.pauseAnimations() : map.unpauseAnimations();
}
motionBtn.addEventListener("click", () => {
  setPaused(motionBtn.getAttribute("aria-pressed") !== "true");
});
if (reduceMotion) setPaused(true);

// ===== Filtre des projets avec pastille animée =====
const filters = document.querySelectorAll("#projets .filter");
const pill = document.querySelector("#projets .filters__pill");
const projects = document.querySelectorAll(".project");

function movePill(btn) {
  pill.style.width = `${btn.offsetWidth}px`;
  pill.style.transform = `translateX(${btn.offsetLeft}px)`;
}
movePill(document.querySelector("#projets .filter.is-active"));
window.addEventListener("resize", () => movePill(document.querySelector("#projets .filter.is-active")));
document.fonts && document.fonts.ready.then(() => movePill(document.querySelector("#projets .filter.is-active")));

filters.forEach((btn) => {
  btn.addEventListener("click", () => {
    filters.forEach((b) => b.classList.remove("is-active"));
    btn.classList.add("is-active");
    movePill(btn);

    const choix = btn.dataset.filter;
    let i = 0;
    projects.forEach((p) => {
      const show = choix === "tous" || p.dataset.type.split(" ").includes(choix);
      p.classList.toggle("is-hidden", !show);
      p.classList.remove("pop", "reveal");
      if (show && !reduceMotion) {
        void p.offsetWidth; // relance l'animation
        p.style.animationDelay = `${i++ * 60}ms`;
        p.classList.add("pop");
      }
    });
  });
});

// ===== Lumière qui suit la souris sur les cartes =====
projects.forEach((card) => {
  card.addEventListener("pointermove", (e) => {
    const r = card.getBoundingClientRect();
    card.style.setProperty("--x", `${e.clientX - r.left}px`);
    card.style.setProperty("--y", `${e.clientY - r.top}px`);
  });
});

// ===== Vidéos de motion design =====
// Survol : aperçu muet. Clic sur le bouton : lecture avec le son et les commandes.
document.querySelectorAll(".reel").forEach((reel) => {
  const video = reel.querySelector("video");
  const play = reel.querySelector(".reel__play");
  const canHover = window.matchMedia("(hover: hover)").matches;

  if (canHover && !reduceMotion) {
    reel.addEventListener("pointerenter", () => {
      if (!reel.classList.contains("is-playing")) video.play().catch(() => {});
    });
    reel.addEventListener("pointerleave", () => {
      if (!reel.classList.contains("is-playing")) { video.pause(); video.currentTime = 0; }
    });
  }

  play.addEventListener("click", () => {
    // une seule vidéo avec le son à la fois
    document.querySelectorAll(".reel.is-playing video").forEach((v) => { if (v !== video) v.pause(); });
    reel.classList.add("is-playing");
    video.muted = false;
    video.loop = false;
    video.controls = true;
    video.currentTime = 0;
    video.play().catch(() => {});
  });

  video.addEventListener("ended", () => {
    reel.classList.remove("is-playing");
    video.controls = false;
    video.muted = true;
    video.loop = true;
    video.currentTime = 0;
  });
});

// ===== Couvertures vidéo des projets : jouent quand elles sont visibles =====
const coverVideos = document.querySelectorAll(".cover--video video");
if (!reduceMotion && "IntersectionObserver" in window) {
  const coverObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      const v = entry.target;
      const paused = document.documentElement.classList.contains("is-paused");
      if (entry.isIntersecting && !paused) v.play().catch(() => {});
      else v.pause();
    });
  }, { threshold: 0.3 });
  coverVideos.forEach((v) => coverObserver.observe(v));
}
// le bouton Pause du héros arrête aussi ces vidéos
motionBtn.addEventListener("click", () => {
  const paused = document.documentElement.classList.contains("is-paused");
  coverVideos.forEach((v) => (paused ? v.pause() : v.play().catch(() => {})));
});

// ===== Effet 3D : les cartes s'inclinent sous la souris =====
if (!reduceMotion && window.matchMedia("(hover: hover)").matches) {
  const MAX = 7; // degrés
  document.querySelectorAll(".project, .reels .reel, .skills__group, .about__photo, .cert").forEach((el) => {
    el.classList.add("tilt");
    el.addEventListener("pointermove", (e) => {
      const r = el.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width - 0.5;
      const py = (e.clientY - r.top) / r.height - 0.5;
      el.classList.add("is-tilting");
      el.style.transform = `perspective(1000px) rotateX(${(-py * MAX).toFixed(2)}deg) rotateY(${(px * MAX).toFixed(2)}deg) translateY(-2px)`;
    });
    el.addEventListener("pointerleave", () => {
      el.classList.remove("is-tilting");
      el.style.transform = "";
    });
  });

  // Le titre du contact suit la souris en 3D
  const contact = document.querySelector(".contact");
  const accent = document.querySelector(".contact__title .accent");
  contact.addEventListener("pointermove", (e) => {
    const r = contact.getBoundingClientRect();
    accent.style.setProperty("--ry", `${(((e.clientX - r.left) / r.width - 0.5) * 24).toFixed(1)}deg`);
    accent.style.setProperty("--rx", `${(-((e.clientY - r.top) / r.height - 0.5) * 18).toFixed(1)}deg`);
  });
  contact.addEventListener("pointerleave", () => {
    accent.style.setProperty("--ry", "0deg");
    accent.style.setProperty("--rx", "0deg");
  });
}

// ===== Copier l'email =====
const copyBtn = document.querySelector(".copy");
copyBtn.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(copyBtn.dataset.copy);
    copyBtn.textContent = "Copié ✓";
  } catch {
    copyBtn.textContent = "Sélectionne l'email";
  }
  copyBtn.classList.add("is-done");
  setTimeout(() => {
    copyBtn.textContent = "Copier l'email";
    copyBtn.classList.remove("is-done");
  }, 2000);
});

// ===== Apparition douce des blocs au défilement =====
if (!reduceMotion && "IntersectionObserver" in window) {
  const groups = [
    ".section__label", ".section__title", ".about__photo", ".about__text p:not(.section__label)",
    ".timeline li", ".about__facts", ".project", ".reels .reel", ".section__intro", ".cert-stats", ".skills__group", ".certifs",
    ".contact__title", ".contact__row", ".socials",
  ];
  const blocs = document.querySelectorAll(groups.join(","));
  blocs.forEach((el) => {
    el.classList.add("reveal");
    // petit décalage entre les éléments voisins
    const siblings = [...el.parentElement.children].filter((c) => c.matches(groups.join(",")));
    el.style.setProperty("--d", `${Math.min(siblings.indexOf(el), 4) * 80}ms`);
  });
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        const el = entry.target;
        el.classList.add("is-visible");
        observer.unobserve(el);
        // une fois apparu, on rend la main aux animations de survol
        setTimeout(() => el.classList.remove("reveal", "is-visible"), 1300);
      }
    });
  }, { threshold: 0.12, rootMargin: "0px 0px -40px 0px" });
  blocs.forEach((el) => observer.observe(el));
}
