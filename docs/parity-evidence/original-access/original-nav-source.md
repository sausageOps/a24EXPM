# Original reference — mobile navigation markup evidence

**Provenance**

- Source: `https://validator.w3.org/nu/?doc=https%3A%2F%2Fa24.raviklaassens.com%2F&showsource=yes`
  — the W3C Nu Html Checker fetched the live original page and published its
  complete source listing ("Source" section, 1 line per output row). Checked
  2026-12-02 (vnu 26.11.28). The checker's own markup errors quote the same
  source lines (e.g. line 71 `<li id="">`, line 229 `data-film-target="title"`),
  confirming the listing is the original document, not a reconstruction.
- Corroboration: Wayback Machine raw capture `20261119182251id_` of the same URL
  (2026-11-19) and the 2026-12-02 content-parity fetches
  ([`../content-parity/original-records.json`](../content-parity/original-records.json)).

**Question:** does the original website have a mobile menu trigger (the runtime's
`[data-menu-button]` machine implies one)?

**Answer: no — the trigger does not exist in the original markup.** The entire
`<nav>` element runs from source line 65 to line 180 and contains exactly:
the logo, Films, Television, the Index dropdown toggle + panel, and inert
containers. No `[data-menu-button]`, no `w-nav-button`, no burger/hamburger
element, no "Open menu"/"Close menu" labels. The runtime handler
(`experienceCore.js`, click → `data-menu-status` open/closed + `aria-expanded`)
is guarded (`s && s.addEventListener(...)`) and therefore inert on the original
exactly as it is locally.

**Verbatim structure (original source lines 65–180; SVG path data elided):**

```html
    <nav data-theme-target="nav" data-menu-status="closed" class="nav theme-dark">
      <div class="nav-container">
        <div class="nav-bg"></div>
        <div class="nav-inner">
          <div class="nav-center">
            <ul class="nav-center__list">
              <li id="">
                <a href="/" aria-current="page" class="nav-logo w-inline-block w--current"><svg ... class="a24-logo">
                  <path ...></path><path ...></path>
                </svg></a>
              </li>
              <li>
                <a data-hover="" data-barba-update="" href="/" aria-current="page" class="nav-link w-inline-block w--current"><span data-hover-target="" class="nav-link__label">Films</span></a>
              </li>
              <li>
                <a data-hover="" data-barba-update="" href="/television" class="nav-link w-inline-block"><span data-hover-target="" class="nav-link__label">Television</span></a>
              </li>
              <li><button data-dropdown-toggle="" class="nav-link"><span class="nav-link__label">Index</span><svg ... class="nav-link__dropdown-icon">
                    <path ...></path>
                  </svg></button>
                <div class="nav-dropdown">
                  <div class="nav-dropdown__overflow">
                    <div class="nav-dropdown__overflow-inner">
                      <div class="nav-dropdown__content w-dyn-list">
                        <div role="list" class="nav-dropdown__content-li w-dyn-items">
                          <div role="listitem" class="w-dyn-item">
                            <a data-film-scroll="Backrooms" href="/production/backrooms" class="nav-dropdown__link w-inline-block" data-barba-prevent="">
                              <div class="nav-dropdown__link-inner">
                                <h2 class="nav-dropdown__link-label">Backrooms</h2><span class="nav-dropdown__link-label">2026</span>
                              </div>
                            </a>
                          </div>
                          … 11 more productions, identical shape …
                        </div>
                      </div>
                    </div>
                  </div>
                  <div class="nav-dropdown__scrollbar">
                    <div class="nav-dropdown__scrollbar-progress"></div>
                  </div>
                </div>
              </li>
            </ul>
          </div>
          <div></div>
        </div>
      </div>
      <div class="page-bg"></div>
    </nav>
```

**Related finding (explains a red herring):** the original's preload CSS
(source lines 42–53) hides the dock during the intro gate:

```css
html[data-preload]:not(.wf-design-mode) body:not(.w-editor) .nav :is(.nav-bg, .nav-center__list > li) {
  visibility: hidden;
}
```

Nav items reporting `visibility: hidden` early in the page lifetime is the
20-second `data-preload` intro gate (removed by the runtime after the intro),
not evidence of a collapsed mobile menu.

**Local parity:** `src/components/Navbar.tsx` renders the same structure and the
same absence of a trigger; the approved `tests/visual-baselines/films-mobile.png`
(and the captured `../responsive/mobile-390x844__home.png`) show the persistent
bottom dock (logo / Films / Television / Index) — navigation is reachable at all
times without any menu panel.

**Classification (see VISUAL_PARITY_AUDIT.md §5):** *Intentionally absent in the
reference — verified equivalent behaviour.* No local functionality is missing;
no change made or needed.
