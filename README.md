# portfolio

A one-page site for three projects: [paved-road-ai](https://github.com/your-github-username/paved-road-ai), [market-pulse](https://github.com/your-github-username/market-pulse) and [secure-landing-zone](https://github.com/your-github-username/secure-landing-zone). Plain HTML, CSS and a little JS. No build step, no dependencies, no trackers.

## Preview locally

```bash
python3 -m http.server 8000
# open http://localhost:8000
```

## Set your links

Edit the config block at the top of [`assets/site.js`](assets/site.js):

```js
const GITHUB_USER = "your-github-username"; // builds every repo link on the page
const LINKS = { linkedin: "", email: "" };   // empty links are hidden
```

The `href`s in `index.html` are only fallbacks for visitors without JavaScript. Replace `your-github-username` there too (and in the links above) if you want those to work.

## Live demos

Each project section links to a static demo at `demos/<project>/`. The demos are built locally in each project's own repo and **committed here**; CI does not build them.

```bash
./scripts/sync-demos.sh     # copies the three builds into demos/, fails if any is missing
git add demos/
```

Sources: `market-pulse/dist/static-demo/`, `paved-road-ai/agent/dist/static-demo/` (or `paved-road-ai/dist/static-demo/`), `secure-landing-zone/console/dist/`, all under `~/Projects` (override with `PROJECTS_DIR`). Demos must use relative asset paths, because the site is served from a subpath on GitHub Pages.

## Screenshots

Drop `assets/paved-road-ai.png`, `assets/market-pulse.png` and `assets/secure-landing-zone.png` in place (3:2 works best). Until then the page shows a placeholder box. Update the `alt` text in `index.html` to match what each screenshot shows.

## Deploy

Push to `main`. [`.github/workflows/pages.yaml`](.github/workflows/pages.yaml) publishes everything committed in the repo (site and `demos/`) with GitHub Pages. One-time setup: repo Settings, Pages, Source: **GitHub Actions**.

## License

MIT
