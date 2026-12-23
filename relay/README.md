# Oche upload relay

Takes recordings and test data sent from Oche and adds them to a private GitHub repository. It can only add files, never show or delete them.

It runs on Cloudflare. `.github/workflows/relay.yml` puts it there whenever this folder changes. To stop old invite links working, change `INVITE_HASH` in `wrangler.jsonc`. No keys belong in this folder: this repository is public.
