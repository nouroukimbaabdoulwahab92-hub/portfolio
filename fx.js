// =========================================================
// Effets « encore plus fous » :
// écran d'intro, curseur personnalisé, boutons magnétiques,
// bandeaux 3D croisés, titres qui se décodent, accueil en 3D au défilement.
// Tout s'arrête si l'appareil demande moins d'animations.
// =========================================================
(() => {
  const html = document.documentElement;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  const isPaused = () => html.classList.contains("is-paused");

  /* ---------- 1. Écran d'intro ---------- */
  const loader = document.querySelector(".loader");
  const ready = () => {
    html.classList.add("is-ready");
    window.dispatchEvent(new Event("site:ready"));
  };
  if (!loader || reduce) {
    if (loader) loader.remove();
    ready();
  } else {
    const count = loader.querySelector(".loader__count");
    const bar = loader.querySelector(".loader__bar");
    const start = performance.now();
    const MIN = 2400, MAX = 3800;   // assez long pour voir le logo s'animer
    let loaded = document.readyState === "complete";
    window.addEventListener("load", () => { loaded = true; });
    const tick = (now) => {
      const el = now - start;
      // avance jusqu'à 90 % pendant le chargement, puis termine
      const target = loaded || el > MAX ? 1 : 0.9;
      const p = Math.min(target, el / MIN);
      const shown = Math.round(p * 100);
      count.textContent = shown;
      bar.style.transform = `scaleX(${p})`;
      if (p >= 1) {
        loader.classList.add("is-done");
        setTimeout(ready, 250);
        setTimeout(() => loader.remove(), 1400);
      } else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  /* ---------- 2. Curseur personnalisé ---------- */
  if (finePointer && !reduce) {
    const cursor = document.createElement("div");
    cursor.className = "cursor";
    cursor.setAttribute("aria-hidden", "true");
    cursor.innerHTML = '<div class="cursor__ring"><span class="cursor__label"></span></div><div class="cursor__dot"></div>';
    document.body.appendChild(cursor);
    html.classList.add("has-cursor");
    const ring = cursor.querySelector(".cursor__ring");
    const dot = cursor.querySelector(".cursor__dot");
    const label = cursor.querySelector(".cursor__label");
    let mx = innerWidth / 2, my = innerHeight / 2, rx = mx, ry = my;

    window.addEventListener("pointermove", (e) => {
      mx = e.clientX; my = e.clientY;
      dot.style.transform = `translate(${mx}px, ${my}px)`;
      cursor.classList.add("is-visible");
    }, { passive: true });
    document.addEventListener("pointerleave", () => cursor.classList.remove("is-visible"));
    window.addEventListener("pointerdown", () => cursor.classList.add("is-down"));
    window.addEventListener("pointerup", () => cursor.classList.remove("is-down"));

    const loop = () => {
      rx += (mx - rx) * 0.18;
      ry += (my - ry) * 0.18;
      ring.style.transform = `translate(${rx}px, ${ry}px)`;
      requestAnimationFrame(loop);
    };
    loop();

    // ce que le curseur annonce selon l'élément survolé
    const states = [
      [".globe__canvas", "Glisser", "is-label"],
      [".reel", "Lire", "is-label"],
      [".project", "Voir", "is-label"],
      [".cert__thumb", "Voir", "is-label"],
      ["a, button, .filter", "", "is-link"],
    ];
    document.addEventListener("pointerover", (e) => {
      cursor.classList.remove("is-label", "is-link");
      label.textContent = "";
      for (const [sel, text, cls] of states) {
        const hit = e.target.closest(sel);
        if (!hit) continue;
        // un bouton dans une carte reste un lien
        if (cls === "is-label" && sel !== ".cert__thumb" && e.target.closest("a, button")) continue;
        if (sel === ".reel" && hit.classList.contains("is-playing")) continue;
        if (sel === ".project" && !hit.querySelector(".project__link")) continue;   // « Voir » seulement s'il y a un lien
        cursor.classList.add(cls);
        label.textContent = text;
        break;
      }
    });
  }

  /* ---------- 3. Boutons magnétiques ---------- */
  if (finePointer && !reduce) {
    document.querySelectorAll(".btn, .nav__cta, .copy, .reel__play, .socials a, .project__link, .contact__mail, .to-top").forEach((el) => {
      const strength = el.classList.contains("reel__play") ? 0.45 : 0.3;
      el.addEventListener("pointermove", (e) => {
        const r = el.getBoundingClientRect();
        const dx = e.clientX - (r.left + r.width / 2);
        const dy = e.clientY - (r.top + r.height / 2);
        el.style.translate = `${(dx * strength).toFixed(1)}px ${(dy * strength).toFixed(1)}px`;
      });
      el.addEventListener("pointerleave", () => { el.style.translate = ""; });
    });
  }

  /* ---------- 4. Bandeaux 3D croisés ---------- */
  const tracks = [...document.querySelectorAll(".band__track")];
  if (tracks.length) {
    tracks.forEach((t) => { t.innerHTML += t.innerHTML; });   // contenu doublé pour une boucle sans couture
    const pos = tracks.map(() => 0);
    let lastY = scrollY, boost = 0;
    const run = () => {
      const dy = scrollY - lastY;
      lastY = scrollY;
      boost += (Math.min(40, Math.abs(dy)) - boost) * 0.1;
      if (!isPaused() && !reduce) {
        tracks.forEach((t, i) => {
          const half = t.scrollWidth / 2;
          const dir = i % 2 ? 1 : -1;
          pos[i] += dir * (0.6 + boost * 0.35);
          if (pos[i] <= -half) pos[i] += half;
          if (pos[i] >= 0) pos[i] -= half;
          t.style.transform = `translate3d(${pos[i].toFixed(1)}px,0,0)`;
        });
      }
      requestAnimationFrame(run);
    };
    if (!reduce) run();
  }

  /* ---------- 5. Titres qui se décodent ---------- */
  const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&*+<>/";
  function scramble(el) {
    const final = el.dataset.text || el.textContent;
    el.dataset.text = final;
    const len = final.length;
    const start = performance.now(), dur = 700;
    const step = (now) => {
      const p = Math.min(1, (now - start) / dur);
      let out = "";
      for (let i = 0; i < len; i++) {
        const ch = final[i];
        if (ch === " " || i / len < p) out += ch;
        else out += GLYPHS[(Math.random() * GLYPHS.length) | 0];
      }
      el.textContent = out;
      if (p < 1) requestAnimationFrame(step);
      else el.textContent = final;
    };
    requestAnimationFrame(step);
  }
  if (!reduce && "IntersectionObserver" in window) {
    const labels = document.querySelectorAll(".section__label");
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        scramble(e.target);
        io.unobserve(e.target);
      });
    }, { threshold: 1 });
    labels.forEach((l) => io.observe(l));
    // et à nouveau au survol
    labels.forEach((l) => l.addEventListener("pointerenter", () => scramble(l)));
  }

  /* ---------- 5 bis. Carrousel 3D des formats story ---------- */
  const rail = document.querySelector(".rail");
  if (rail) {
    const items = [...rail.querySelectorAll(".rail__item")];
    const counter = document.querySelector(".rail-count");
    const step = () => items[0].getBoundingClientRect().width + parseFloat(getComputedStyle(rail).columnGap || 24);
    let current = 0;

    const update = () => {
      const rc = rail.getBoundingClientRect();
      const cx = rc.left + rc.width / 2;
      let best = 0, bestD = Infinity;
      items.forEach((li, i) => {
        const r = li.getBoundingClientRect();
        const d = (r.left + r.width / 2 - cx) / r.width;     // distance au centre, en largeurs de carte
        const ad = Math.min(Math.abs(d), 3);
        if (Math.abs(d) < bestD) { bestD = Math.abs(d); best = i; }
        if (!reduce) {
          const ry = Math.max(-55, Math.min(55, -d * 30));
          li.style.transform = `rotateY(${ry.toFixed(2)}deg) translateZ(${(-ad * 110).toFixed(1)}px) scale(${(1 - ad * 0.05).toFixed(3)})`;
          li.style.opacity = (1 - Math.max(0, ad - 1.6) * 0.45).toFixed(3);
        }
        li.classList.toggle("is-center", Math.abs(d) < 0.5);
      });
      if (best !== current) {
        // la vidéo qui quitte le centre s'arrête
        const prev = items[current] && items[current].querySelector(".reel.is-playing video");
        if (prev) prev.pause();
        current = best;
      }
      counter.textContent = String(best + 1).padStart(2, "0");
    };
    let raf = 0;
    rail.addEventListener("scroll", () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(update); }, { passive: true });
    addEventListener("resize", update);

    // flèches
    document.querySelectorAll(".rail-btn").forEach((b) => {
      b.addEventListener("click", () => rail.scrollBy({ left: Number(b.dataset.dir) * step(), behavior: reduce ? "auto" : "smooth" }));
    });
    // clavier quand le carrousel a le focus
    rail.tabIndex = 0;
    rail.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        rail.scrollBy({ left: (e.key === "ArrowRight" ? 1 : -1) * step(), behavior: "smooth" });
      }
    });
    // glisser à la souris
    let down = false, moved = 0, sx = 0, sl = 0;
    rail.addEventListener("pointerdown", (e) => {
      if (e.pointerType !== "mouse" || e.target.closest(".reel__play, video[controls]")) return;
      down = true; moved = 0; sx = e.clientX; sl = rail.scrollLeft;
    });
    addEventListener("pointermove", (e) => {
      if (!down) return;
      moved = Math.abs(e.clientX - sx);
      if (moved > 4) rail.classList.add("is-drag");
      rail.scrollLeft = sl - (e.clientX - sx) * 1.2;
    });
    addEventListener("pointerup", () => {
      if (!down) return;
      down = false;
      if (moved <= 4) return;                       // simple clic : on ne bouge rien
      rail.classList.remove("is-drag");
      // recentre sur la carte la plus proche
      const target = items[current];
      if (target) target.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
    });

    // départ sur la 2e vidéo, pour que le carrousel soit plein des deux côtés
    requestAnimationFrame(() => {
      rail.scrollLeft = step() * 1;
      update();
    });
  }

  /* ---------- 6. L'accueil bascule en 3D quand on descend ---------- */
  const heroText = document.querySelector(".hero__text");
  if (heroText && !reduce) {
    const onScroll = () => {
      const s = Math.min(1, Math.max(0, scrollY / innerHeight));
      heroText.style.transform = `perspective(900px) translate3d(0, ${(-s * 90).toFixed(1)}px, 0) rotateX(${(s * 18).toFixed(2)}deg)`;
      heroText.style.opacity = (1 - s * 1.25).toFixed(3);
    };
    addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }
})();
