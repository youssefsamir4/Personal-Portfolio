(() => {
  const data = window.PORTFOLIO_DATA;
  if (!data) return;

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));

  /* 1. Brand Logo Strip (Pure Logo Images Only — No Text Names) */
  const brandHTML = (b) => `
    <div class="logo-tile" data-brand="${esc(b.name)}" title="${esc(b.name)}">
      <img src="${esc(b.src)}" alt="${esc(b.name)} logo" class="${esc(b.cls)}" decoding="async">
    </div>
  `;
  const strip = data.brands.map(brandHTML).join('');
  $('brand-track').innerHTML = strip + strip;

  $('marquee-toggle').addEventListener('click', (e) => {
    const paused = $('marquee-window').classList.toggle('paused');
    e.currentTarget.setAttribute('aria-pressed', String(paused));
    e.currentTarget.textContent = paused ? 'Play' : 'Pause';
  });

  function fastScrollTrack(track, delta) {
    if (!track) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      track.scrollLeft += delta;
      return;
    }
    const start = track.scrollLeft;
    const duration = 220;
    let t0 = null;
    const step = (ts) => {
      if (!t0) t0 = ts;
      const p = Math.min(1, (ts - t0) / duration);
      track.scrollLeft = start + delta * (1 - Math.pow(1 - p, 3));
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  /* 2. Shared Video Carousel / Grid + Spotlight Modal Helper */
  const brandPillHTML = (item) => {
    if (!item.brand) return `<span class="reel-tag">${esc(item.badge)}</span>`;
    const avatar = item.brandLogo
      ? `<img src="${esc(item.brandLogo)}" alt="${esc(item.brand)} logo" class="${item.brandContain ? 'logo-contain' : ''}" loading="lazy" decoding="async">`
      : `<span class="collab-brand-mono">${esc(item.brandMono || item.brand.slice(0, 3).toUpperCase())}</span>`;
    return `<span class="collab-brand-pill">${avatar}<span>${esc(item.brand)}</span></span>`;
  };

  function initVideoSection({
    items, trackId, filterGroupId, catAttr, viewToggleId, prevId, nextId, showBrandPill, messages
  }) {
    const track = $(trackId);
    const filterGroup = $(filterGroupId);
    const viewToggle = $(viewToggleId);

    // Sync exact pill counts dynamically
    filterGroup.querySelectorAll('button').forEach((btn) => {
      const cat = btn.dataset[catAttr];
      const count = cat === 'all' ? items.length : items.filter((it) => it.cats.includes(cat)).length;
      btn.textContent = btn.textContent.replace(/\(\d+\)/, `(${count})`);
    });

    track.innerHTML = items.map((r, i) => `
      <button type="button" class="reel-card" data-idx="${i}" data-cats="${esc(r.cats.join(','))}" aria-label="Open ${esc(r.title)}">
        <div class="reel-frame ${r.theme} ${r.thumb ? 'has-thumb' : ''}">
          ${r.thumb ? `<img class="reel-thumb" src="${esc(r.thumb)}" alt="${esc(r.title)} thumbnail" ${i > 3 ? 'loading="lazy"' : ''} decoding="async">` : ''}
          <div class="reel-frame-top">
            ${showBrandPill ? brandPillHTML(r) : `<span class="reel-tag">${esc(r.badge)}</span>`}
            <span class="reel-play" aria-hidden="true">▶</span>
          </div>
          <div class="reel-frame-bottom">
            <div class="reel-stat">${esc(r.stat)}</div>
            <div class="reel-sub">${esc(r.subStat)}</div>
            ${r.engPills ? `<div class="reel-eng-pills">${r.engPills.map((p) => `<span class="reel-eng-pill">${esc(p)}</span>`).join('')}</div>` : ''}
          </div>
        </div>
        <div class="reel-caption">
          <h3>${esc(r.title)}</h3>
          <span>${esc(r.subtitle)}</span>
        </div>
      </button>
    `).join('');

    filterGroup.addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (!btn) return;
      const cat = btn.dataset[catAttr];
      filterGroup.querySelectorAll('button').forEach((b) => {
        const on = b === btn;
        b.classList.toggle('active', on);
        b.setAttribute('aria-selected', String(on));
      });
      track.querySelectorAll('.reel-card').forEach((card) => {
        const cats = (card.dataset.cats || '').split(',');
        card.hidden = cat !== 'all' && !cats.includes(cat);
      });
      track.scrollTo({ left: 0, behavior: 'smooth' });
      if (messages[cat]) reactCompanion(messages[cat], trackId === 'reel-track' ? 'reels' : 'collabs', btn);
    });

    viewToggle.addEventListener('click', (e) => {
      const gridOn = track.classList.toggle('is-grid');
      e.currentTarget.setAttribute('aria-pressed', String(gridOn));
      e.currentTarget.textContent = gridOn ? '▤' : '▦';
    });

    $(prevId).addEventListener('click', (e) => {
      fastScrollTrack(track, -580);
      reactCompanion('Swiping back!', trackId === 'reel-track' ? 'reels' : 'collabs', e.currentTarget);
    });
    $(nextId).addEventListener('click', (e) => {
      fastScrollTrack(track, 580);
      reactCompanion('Check out the next one →', trackId === 'reel-track' ? 'reels' : 'collabs', e.currentTarget);
    });

    if ('IntersectionObserver' in window) {
      const vidObs = new IntersectionObserver((entries) => {
        entries.forEach((en) => {
          const vid = en.target;
          if (en.isIntersecting && !vid.closest('.copy-card[hidden]')) {
            vid.play().catch(() => {});
          } else if (!vid.paused) {
            vid.pause();
          }
        });
      }, { threshold: 0.25 });
      track.querySelectorAll('video').forEach((v) => vidObs.observe(v));
    }

    track.addEventListener('click', (e) => {
      const card = e.target.closest('[data-idx]');
      if (!card) return;
      const r = items[Number(card.dataset.idx)];
      const links = r.links.map((l) => `<a class="btn btn-coral" href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${esc(l.label)}</a>`).join('');
      const statsBlock = r.analytics
        ? `<div class="analytics-grid">${r.analytics.map((a) => `<div class="analytics-cell"><strong>${esc(a.value)}</strong><span>${esc(a.label)}</span></div>`).join('')}</div>`
        : `<div class="modal-kpi"><strong>${esc(r.stat)}</strong><p>${esc(r.subStat)}</p></div>`;
      const headerChip = r.brand ? `<div style="margin-bottom:10px">${brandPillHTML(r)}</div>` : '';
      const bodyHTML = r.thumb
        ? `
          <div class="modal-reel-layout">
            <img class="modal-reel-thumb" src="${esc(r.thumb)}" alt="${esc(r.title)} thumbnail">
            <div>
              ${headerChip}
              <p style="color:var(--coral);font-weight:700;font-size:13px">${esc(r.subtitle)}</p>
              <h2 id="modal-title">${esc(r.title)}</h2>
              ${statsBlock}
              <p>${esc(r.detail)}</p>
              <div class="modal-links">${links}</div>
            </div>
          </div>
        `
        : `
          ${headerChip}
          <p style="color:var(--coral);font-weight:700;font-size:13px">${esc(r.subtitle)}</p>
          <h2 id="modal-title">${esc(r.title)}</h2>
          ${statsBlock}
          <p>${esc(r.detail)}</p>
          <div class="modal-links">${links}</div>
        `;
      openModal(r.brand || r.badge, bodyHTML, card);
      reactCompanion(`Viewing "${r.title}"!`, trackId === 'reel-track' ? 'reels' : 'collabs');
    });
  }

  initVideoSection({
    items: data.reels,
    trackId: 'reel-track',
    filterGroupId: 'reel-filters',
    catAttr: 'reelCat',
    viewToggleId: 'reel-view-toggle',
    prevId: 'reel-prev',
    nextId: 'reel-next',
    showBrandPill: false,
    messages: {
      personal: '11 top personal reels led by 6.8M & 1.4M IG hits!',
      brand: 'Top 10 brand hits led by Clorox (8.3M) & 2oolameme!',
      all: 'Top 21 personal & brand hits sorted by views!'
    }
  });

  initVideoSection({
    items: data.collabs,
    trackId: 'collab-track',
    filterGroupId: 'collab-filters',
    catAttr: 'collabCat',
    viewToggleId: 'collab-view-toggle',
    prevId: 'collab-prev',
    nextId: 'collab-next',
    showBrandPill: true,
    messages: {
      collab: 'Partner brand collabs highlighted with their logos!',
      shoot: 'UGC & brand content shoots across F&B, fragrance & apps!',
      all: 'All brand shoots & partner collabs!'
    }
  });

  /* 2B. Copywriting & Text on Visuals (CAT Agency Samples) */
  (() => {
    const items = data.copySamples || [];
    const track = $('copy-track');
    const filters = $('copy-filters');
    if (!track || !filters) return;

    filters.querySelectorAll('button').forEach((btn) => {
      const cat = btn.dataset.copyCat;
      const count = cat === 'all' ? items.length : items.filter((it) => it.cats.includes(cat)).length;
      btn.textContent = btn.textContent.replace(/\(\d+\)/, `(${count})`);
    });

    track.innerHTML = items.map((c, i) => {
      const dirAttr = /[\u0600-\u06FF]/.test(c.tov) ? ' dir="rtl"' : '';
      return `
      <button type="button" class="copy-card" data-copy-idx="${i}" data-cats="${esc(c.cats.join(','))}" aria-label="Open ${esc(c.brand)} copywriting sample">
        <div class="copy-media ${c.wide ? 'is-wide' : ''}">
          <div class="copy-badge-top">
            ${brandPillHTML(c)}
            <span class="copy-type-pill">${esc(c.type)}</span>
          </div>
          ${c.isVideo
            ? `<video src="${esc(c.media)}#t=0.6" muted loop playsinline preload="metadata"></video><span class="copy-play-badge" aria-hidden="true">▶</span>`
            : `<img src="${esc(c.media)}" alt="${esc(c.brand)} — ${esc(c.tov)}" ${i > 3 ? 'loading="lazy"' : ''} decoding="async">`
          }
        </div>
        <div class="copy-caption">
          <div class="copy-tov"${dirAttr}>${esc(c.tov)}</div>
          <span class="copy-meta">${esc(c.role)}</span>
        </div>
      </button>`;
    }).join('');

    filters.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-copy-cat]');
      if (!btn) return;
      const cat = btn.dataset.copyCat;
      filters.querySelectorAll('button').forEach((b) => {
        const on = b === btn;
        b.classList.toggle('active', on);
        b.setAttribute('aria-selected', String(on));
      });
      track.querySelectorAll('.copy-card').forEach((card) => {
        const cats = (card.dataset.cats || '').split(',');
        card.hidden = cat !== 'all' && !cats.includes(cat);
      });
      track.scrollTo({ left: 0, behavior: 'smooth' });
      reactCompanion(cat === 'all' ? 'All 25 CAT agency TOVs & copy samples!' : `Filtering ${btn.textContent} copywriting samples!`, 'copy', btn);
    });

    $('copy-view-toggle').addEventListener('click', (e) => {
      const gridOn = track.classList.toggle('is-grid');
      e.currentTarget.setAttribute('aria-pressed', String(gridOn));
      e.currentTarget.textContent = gridOn ? '▤' : '▦';
    });

    $('copy-prev').addEventListener('click', (e) => {
      fastScrollTrack(track, -580);
      reactCompanion('Previous TOV sample!', 'copy', e.currentTarget);
    });
    $('copy-next').addEventListener('click', (e) => {
      fastScrollTrack(track, 580);
      reactCompanion('More agency TOVs →', 'copy', e.currentTarget);
    });

    if ('IntersectionObserver' in window) {
      const vidObs = new IntersectionObserver((entries) => {
        entries.forEach((en) => {
          const vid = en.target;
          if (en.isIntersecting && !vid.closest('.copy-card[hidden]')) {
            vid.play().catch(() => {});
          } else if (!vid.paused) {
            vid.pause();
          }
        });
      }, { threshold: 0.25 });
      track.querySelectorAll('video').forEach((v) => vidObs.observe(v));
    }

    track.addEventListener('click', (e) => {
      const card = e.target.closest('[data-copy-idx]');
      if (!card) return;
      const c = items[Number(card.dataset.copyIdx)];
      const mediaHTML = c.isVideo
        ? `<video class="modal-copy-media" src="${esc(c.media)}" controls autoplay loop playsinline></video>`
        : `<img class="modal-copy-media" src="${esc(c.media)}" alt="${esc(c.brand)} visual">`;
      const dirAttr = /[\u0600-\u06FF]/.test(c.tov) ? ' dir="rtl"' : '';
      openModal(`${c.brand} · ${c.type}`, `
        <div style="margin-bottom:12px">${brandPillHTML(c)}</div>
        ${mediaHTML}
        <div class="tov-quote-box"${dirAttr}>“${esc(c.tov)}”</div>
        <h2 id="modal-title" style="font-size:24px">${esc(c.role)}</h2>
        <p>${esc(c.detail)}</p>
      `, card);
      reactCompanion(`Viewing ${c.brand} TOV copy!`, 'copy');
    });
  })();

  /* 3. Bento Case Studies */
  $('work-grid').innerHTML = data.projects.map((p, i) => `
    <button type="button" class="bento-card" data-project="${i}" aria-label="View ${esc(p.title)}">
      <div>
        <div class="bento-top">
          <span class="bento-chip">${esc(p.tag)}</span>
          <span aria-hidden="true">↗</span>
        </div>
        <h3>${esc(p.title)}</h3>
        <p>${esc(p.summary)}</p>
      </div>
      <div class="bento-foot">
        <span>${esc(p.stat)}</span>
        <span>View brief</span>
      </div>
    </button>
  `).join('');

  $('work-filters').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-filter]');
    if (!btn) return;
    const f = btn.dataset.filter;
    $('work-filters').querySelectorAll('button').forEach((b) => {
      const on = b === btn;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', String(on));
    });
    $('work-grid').querySelectorAll('.bento-card').forEach((card) => {
      const cats = data.projects[Number(card.dataset.project)].cat;
      card.hidden = f !== 'all' && !cats.includes(f);
    });
  });

  /* 4. Compact Tabbed Resume */
  const renderResumeTab = (key) => {
    const panel = $('resume-panel');
    if (key === 'journey') {
      panel.innerHTML = data.jobs.map((j, i) => `
        <button type="button" class="resume-row" data-job="${i}">
          <div>
            <b>${esc(j.company)}</b>
            <span>${esc(j.role)}</span>
          </div>
          <small>${esc(j.date)}</small>
        </button>
      `).join('');
    } else if (key === 'skills') {
      panel.innerHTML = data.skills.map((s) => `
        <div class="resume-row">
          <div>
            <b>${esc(s.group)}</b>
            <span>${esc(s.list)}</span>
          </div>
        </div>
      `).join('') + `
        <div class="resume-row">
          <div>
            <b>Certifications (2023–2024)</b>
            <span>${data.certs.map(esc).join(' · ')}</span>
          </div>
        </div>
      `;
    } else {
      panel.innerHTML = data.education.map((ed) => `
        <div class="resume-row">
          <div>
            <b>${esc(ed.title)}</b>
            <span>${esc(ed.meta)}</span>
          </div>
          <small>${esc(ed.kpi)}</small>
        </div>
      `).join('');
    }
  };
  renderResumeTab('journey');

  $('resume-tabs').addEventListener('click', (e) => {
    const tab = e.target.closest('[data-res]');
    if (!tab) return;
    $('resume-tabs').querySelectorAll('button').forEach((b) => {
      const on = b === tab;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', String(on));
    });
    renderResumeTab(tab.dataset.res);
  });

  $('resume-panel').addEventListener('click', (e) => {
    const row = e.target.closest('[data-job]');
    if (!row) return;
    const j = data.jobs[Number(row.dataset.job)];
    openModal(j.date, `
      <p style="color:var(--coral);font-weight:700;font-size:13px">${esc(j.role)}</p>
      <h2 id="modal-title">${esc(j.company)}</h2>
      <ul>${j.items.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
    `, row);
  });

  /* 5. Archive Tabs */
  const renderLibrary = (key) => {
    const box = $('library-panel');
    if (key === 'ugc' || key === 'strategy') {
      box.innerHTML = `<div class="lib-grid">${data.library[key].map((c) => `
        <a class="lib-card" href="${esc(c.url)}" target="_blank" rel="noopener noreferrer">
          <div><span>${esc(c.title)}</span><small>${esc(c.meta)}</small></div>
          <span aria-hidden="true">↗</span>
        </a>
      `).join('')}</div>`;
    } else if (key === 'ieee') {
      const ieee = data.library.ieee;
      box.innerHTML = `
        <div class="lib-label">TikTok Reels (${ieee.tiktok.length})</div>
        <div class="lib-chips">${ieee.tiktok.map((u, i) => `<a class="lib-chip" href="${esc(u)}" target="_blank" rel="noopener noreferrer">Reel ${i + 1} ↗</a>`).join('')}</div>
        <div class="lib-label">Instagram Posts (${ieee.instagram.length})</div>
        <div class="lib-chips">${ieee.instagram.map((u, i) => `<a class="lib-chip" href="${esc(u)}" target="_blank" rel="noopener noreferrer">Post ${i + 1} ↗</a>`).join('')}</div>
      `;
    }
  };
  renderLibrary('ugc');

  $('library-tabs').addEventListener('click', (e) => {
    const tab = e.target.closest('[data-lib]');
    if (!tab) return;
    $('library-tabs').querySelectorAll('button').forEach((b) => {
      const on = b === tab;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', String(on));
    });
    renderLibrary(tab.dataset.lib);
  });

  /* 6. Shared Modal */
  const modal = $('detail-modal');
  const roamingMiniEl = $('roaming-mini');
  let lastTrigger = null;
  let popupAnimator = null;

  function openModal(eyebrow, html, trigger) {
    lastTrigger = trigger;
    $('modal-eyebrow').textContent = eyebrow;
    $('modal-body').innerHTML = html;
    modal.showModal();
    document.body.style.overflow = 'hidden';
    if (roamingMiniEl) roamingMiniEl.classList.add('is-modal-open');
    $('close-modal').focus();
  }

  $('close-modal').addEventListener('click', () => modal.close());
  modal.addEventListener('click', (e) => { if (e.target === modal) modal.close(); });
  modal.addEventListener('close', () => {
    document.body.style.overflow = '';
    popupAnimator = null;
    $('modal-body').innerHTML = '';
    if (roamingMiniEl) roamingMiniEl.classList.remove('is-modal-open');
    if (lastTrigger) lastTrigger.focus({ preventScroll: true });
  });

  $('work-grid').addEventListener('click', (e) => {
    const card = e.target.closest('[data-project]');
    if (!card) return;
    const p = data.projects[Number(card.dataset.project)];
    openModal(p.tag, `
      <h2 id="modal-title">${esc(p.title)}</h2>
      <div class="modal-kpi"><strong>${esc(p.stat)}</strong><p>${esc(p.context)}</p></div>
      <ul>${p.items.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
      ${p.brands.length ? `<div class="modal-links">${p.brands.map((b) => `<span class="bento-chip">${esc(b)}</span>`).join('')}</div>` : ''}
    `, card);
  });

  /* 7. Calm Multi-Pose Character Guide (Safe Gutter Position + WhatsApp Popup) */
  const roamingMini = $('roaming-mini');
  const roamingWhisper = $('roaming-whisper');
  const roamingCanvas = $('roaming-char-canvas');
  const inlineCanvas = $('inline-char-canvas');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const sections = [...document.querySelectorAll('[data-guide]')];
  let activeGuide = 'hero';
  let poseResetTimer = null;
  let inlineResetTimer = null;
  let sharedSprites = null;
  let roamingAnimator = null;
  let inlineAnimator = null;
  let inlineVisible = false;

  if ('IntersectionObserver' in window && inlineCanvas) {
    const inlineObs = new IntersectionObserver((entries) => {
      inlineVisible = entries.some((en) => en.isIntersecting);
    }, { rootMargin: '120px 0px' });
    inlineObs.observe(inlineCanvas);
  } else {
    inlineVisible = true;
  }

  const SECTION_TIPS = {
    hero: "Let's work together! Click to chat.",
    brands: 'Hover logos to pause · Click me to chat!',
    reels: 'Top reels & metrics · Click me to chat!',
    collabs: 'Brand shoots & collabs · Click me to chat!',
    copy: 'Agency TOVs & copy · Click me to chat!',
    work: 'Selected case studies · Click me to chat!',
    about: 'Say hi · Click me to chat on WhatsApp!',
    archive: 'Decks & archive · Click me to chat!',
    contact: "Ready when you are — let's work together!"
  };

  function getAnimatorCtor() {
    if (typeof CharacterAnimator !== 'undefined') return CharacterAnimator;
    return window.CharacterAnimator || null;
  }

  function createAnimator(canvas, scale, initialMode, groundPad) {
    const AnimatorCtor = getAnimatorCtor();
    if (!AnimatorCtor || !canvas) return null;
    const anim = new AnimatorCtor(canvas, {
      scale,
      initialMode,
      groundY: canvas.height - groundPad,
      showGroundLine: false
    });
    if (sharedSprites) {
      anim.images = sharedSprites;
      anim.ready = true;
    }
    return anim;
  }

  async function initAnimators() {
    if (!getAnimatorCtor()) return;
    roamingAnimator = createAnimator(roamingCanvas, 0.255, 'wave', 14);
    inlineAnimator = createAnimator(inlineCanvas, 0.285, 'idle', 14);

    const overrides = {};
    for (const [k, part] of Object.entries(roamingAnimator.rig.parts)) {
      overrides[k] = `assets/character/${part.file.split('/').pop()}`;
    }
    await roamingAnimator.load(overrides);
    sharedSprites = roamingAnimator.images;
    if (inlineAnimator) {
      inlineAnimator.images = sharedSprites;
      inlineAnimator.ready = true;
      inlineAnimator.facing = -1;
    }
    roamingAnimator.facing = -1;
    setTimeout(() => {
      if (roamingAnimator && roamingAnimator.mode === 'wave') roamingAnimator.setMode('idle');
    }, 2200);

    if (reducedMotion) {
      roamingAnimator.update(0);
      roamingAnimator.render();
      if (inlineAnimator) {
        inlineAnimator.update(0);
        inlineAnimator.render();
      }
      return;
    }

    let last = performance.now();
    const tick = (now) => {
      requestAnimationFrame(tick);
      if (document.hidden || now - last < 30) return;
      const dt = (now - last) / 1000;
      last = now;
      if (roamingAnimator && roamingCanvas) {
        roamingAnimator.update(dt);
        roamingAnimator.render();
      }
      if (inlineAnimator && inlineVisible) {
        inlineAnimator.update(dt);
        inlineAnimator.render();
      }
      if (popupAnimator) {
        popupAnimator.update(dt);
        popupAnimator.render();
      }
    };
    requestAnimationFrame(tick);
  }
  initAnimators();

  window.addEventListener('pointermove', (e) => {
    if (reducedMotion) return;
    const updateLook = (anim, canvas) => {
      if (!anim || !canvas) return;
      const r = canvas.getBoundingClientRect();
      if (!r.width) return;
      const nx = ((e.clientX - (r.left + r.width * 0.5)) / Math.max(260, window.innerWidth * 0.4)) * 0.4;
      const ny = ((e.clientY - (r.top + r.height * 0.3)) / Math.max(220, window.innerHeight * 0.4)) * 0.35;
      anim.setLookTarget(nx, ny);
    };
    updateLook(roamingAnimator, roamingCanvas);
    updateLook(inlineAnimator, inlineCanvas);
    if (popupAnimator) updateLook(popupAnimator, $('popup-char-canvas'));
  }, { passive: true });

  function reactCompanion(msg, targetSection, _el, poseName) {
    if (targetSection) activeGuide = targetSection;
    if (roamingWhisper && msg) roamingWhisper.textContent = msg;
    if (!roamingAnimator || reducedMotion) return;
    if (poseName && roamingAnimator.mode !== poseName) {
      roamingAnimator.setMode(poseName);
      clearTimeout(poseResetTimer);
      poseResetTimer = setTimeout(() => {
        if (roamingAnimator) roamingAnimator.setMode('idle');
      }, 2000);
    }
  }

  if ('IntersectionObserver' in window) {
    const secObs = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        const gk = en.target.dataset.guide;
        if (gk && gk !== activeGuide) {
          activeGuide = gk;
          navLinks.forEach((a) => a.classList.toggle('active', a.getAttribute('href') === `#${gk === 'hero' ? 'home' : gk === 'collabs' ? 'brand-collabs' : gk === 'copy' ? 'copywriting' : gk}`));
          if (roamingWhisper && SECTION_TIPS[gk]) roamingWhisper.textContent = SECTION_TIPS[gk];
          if (roamingAnimator && !reducedMotion) {
            const briefPose = gk === 'brands' || gk === 'copy' ? 'inspect' : (gk === 'contact' ? 'wave' : null);
            if (briefPose) reactCompanion(SECTION_TIPS[gk], gk, null, briefPose);
          }
        }
      });
    }, { rootMargin: '-25% 0px -55% 0px' });
    sections.forEach((s) => secObs.observe(s));
  }

  if (roamingMini) {
    roamingMini.addEventListener('mouseenter', () => {
      if (roamingAnimator && !reducedMotion) roamingAnimator.setMode('wave');
    });
    roamingMini.addEventListener('mouseleave', () => {
      if (roamingAnimator) roamingAnimator.setMode('idle');
    });
    roamingMini.addEventListener('click', () => {
      openCollabPopup(roamingMini);
    });
  }

  function openCollabPopup(trigger) {
    openModal("Let's Collaborate", `
      <div class="collab-popup">
        <div class="collab-popup-stage">
          <canvas class="popup-char-canvas" id="popup-char-canvas" width="260" height="310" aria-label="Youssef in thumbs-up pose"></canvas>
        </div>
        <div class="collab-popup-copy">
          <h2 id="modal-title">Let's work together!</h2>
          <p>Got a brand campaign, viral reel series, or sharp copywriting brief? Text me directly on WhatsApp and let's make something unignorable.</p>
          <div class="collab-popup-actions">
            <a class="btn btn-whatsapp" href="https://wa.me/201024731673" target="_blank" rel="noopener noreferrer">
              Text me on WhatsApp ↗
            </a>
            <span class="wa-number-note">+20 102 473 1673</span>
          </div>
        </div>
      </div>
    `, trigger);

    const popupCanvas = $('popup-char-canvas');
    if (popupCanvas && getAnimatorCtor()) {
      popupAnimator = createAnimator(popupCanvas, 0.30, 'idle', 14);
      if (popupAnimator) {
        popupAnimator.facing = 1;
        if (!popupAnimator.ready) {
          const overrides = {};
          for (const [k, part] of Object.entries(popupAnimator.rig.parts)) {
            overrides[k] = `assets/character/${part.file.split('/').pop()}`;
          }
          popupAnimator.load(overrides).then(() => popupAnimator && popupAnimator.render());
        } else {
          popupAnimator.update(0);
          popupAnimator.render();
        }
        popupCanvas.addEventListener('click', () => {
          if (popupAnimator) popupAnimator.jump(true);
        });
      }
    }
  }

  if ($('inline-character')) {
    $('inline-character').addEventListener('click', () => {
      openCollabPopup($('inline-character'));
    });
  }

  $('character-prompts').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-reply]');
    if (!btn) return;
    $('character-prompts').querySelectorAll('button').forEach((b) => b.classList.toggle('active', b === btn));
    $('inline-speech').innerHTML = `<p>"${btn.dataset.reply}"</p>`;
    if (inlineAnimator && !reducedMotion) {
      const txt = btn.textContent.toLowerCase();
      inlineAnimator.setMode(txt.includes('brand') ? 'inspect' : txt.includes('cred') ? 'wave' : 'point');
      clearTimeout(inlineResetTimer);
      inlineResetTimer = setTimeout(() => {
        if (inlineAnimator) inlineAnimator.setMode('idle');
      }, 3000);
    }
  });

  let lastBrandHovered = '';
  $('marquee-window').addEventListener('pointerover', (e) => {
    const item = e.target.closest('[data-brand]');
    if (!item || item.dataset.brand === lastBrandHovered) return;
    lastBrandHovered = item.dataset.brand;
    reactCompanion(`${item.dataset.brand} — great collaboration!`, 'brands');
  });
  $('marquee-window').addEventListener('pointerleave', () => { lastBrandHovered = ''; });

  $('work-filters').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-filter]');
    if (btn) reactCompanion(`Showing ${btn.textContent} case studies!`, 'work');
  });

  $('library-tabs').addEventListener('click', (e) => {
    const tab = e.target.closest('[data-lib]');
    if (tab) reactCompanion(`Browsing ${tab.textContent}!`, 'archive');
  });

  const heroCanvas = $('hero-canvas');
  if (heroCanvas && !reducedMotion) {
    const layers = heroCanvas.querySelectorAll('[data-depth]');
    heroCanvas.addEventListener('mousemove', (e) => {
      const r = heroCanvas.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      layers.forEach((el) => {
        const d = Number(el.dataset.depth) || 8;
        el.style.transform = `translate3d(${(x * d).toFixed(1)}px, ${(y * d).toFixed(1)}px, 0)`;
      });
    });
    heroCanvas.addEventListener('mouseleave', () => {
      layers.forEach((el) => { el.style.transform = ''; });
    });
  }

  /* 8. Scroll Reveal */
  const navLinks = [...$('nav-links').querySelectorAll('a')];
  if ('IntersectionObserver' in window) {
    const rev = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (en.isIntersecting) {
          en.target.classList.add('is-visible');
          rev.unobserve(en.target);
        }
      });
    }, { threshold: 0.01, rootMargin: '120px 0px' });
    document.querySelectorAll('.reveal').forEach((el) => rev.observe(el));
  } else {
    document.querySelectorAll('.reveal').forEach((el) => el.classList.add('is-visible'));
  }

  /* 9. Mobile Menu, Copy Email, Back to Top */
  const setMenu = (open) => {
    $('nav-links').classList.toggle('open', open);
    $('menu-toggle').setAttribute('aria-expanded', String(open));
    $('menu-toggle').textContent = open ? '×' : '☰';
  };
  $('menu-toggle').addEventListener('click', () => setMenu(!$('nav-links').classList.contains('open')));
  navLinks.forEach((a) => a.addEventListener('click', () => setMenu(false)));

  let toastTimer = null;
  const toast = (msg) => {
    $('toast').textContent = msg;
    $('toast').hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { $('toast').hidden = true; }, 3000);
  };

  $('copy-email').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText('youssef.khodeirr@gmail.com');
      toast('Email copied!');
      reactCompanion('Email copied — talk soon!', 'contact');
    } catch (_) {
      toast('youssef.khodeirr@gmail.com');
    }
  });

  $('backtop').addEventListener('click', () => window.scrollTo({ top: 0, behavior: reducedMotion ? 'instant' : 'smooth' }));
})();
