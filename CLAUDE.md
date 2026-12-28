# Working in this repo

This is the site behind https://www.loseii.com/. `README.md` has the layout,
`docs/ARCHITECTURE.md` the moving parts, and each tool folder its own README.
Read those before changing a tool.

## Shipping: do it without asking

The owner wants finished work on the live site without being asked at each
step. When a change the owner asked for is done:

1. Run `npm run check` from the repo root. It must exit 0.
2. For a change to a page, load that page in a browser and use the part that
   changed. No console errors, no broken layout at desktop and phone widths.
3. Commit, push the working branch, and open a pull request against `main`.
4. When every check on the pull request has passed and there is no merge
   conflict, merge it with a merge commit.
5. Cloudflare Pages deploys `main` in a minute or two. Load the live page and
   confirm it serves the new version, then tell the owner it is live.

Do not stop to ask before opening the pull request or before merging it.

Stop and ask first when:

- a check fails and the fix is not small and plainly part of the same change;
- the change removes a tool, a page, or stored data;
- the change touches a Worker, a workflow under `.github/`, secrets, DNS or
  anything billed;
- the owner only asked a question, or asked for a draft or a plan;
- a pull request was opened by someone else.

Never skip, disable or loosen a test or a check to get a merge through.

## The cache rule

The zone caches `.js` and `.css` for hours. Every local `.js`, `.css` and
`.json` is loaded with a `?v=` pin, and a change is not live until its pin
moves. Bump the pin of every file you change, in every page that loads it;
`npm run check` catches most misses.

## The tool list

`shared/tools.js` is the one list of tools. Change a tool's name, address or
blurb there first, then run `node tools/check-tools.mjs --write` and update
its card in the root `index.html`.
