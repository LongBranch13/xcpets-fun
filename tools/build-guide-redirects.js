#!/usr/bin/env node
/* guide-redirect-1205 (Jake Dec 5 2026: "the entire rules section and how we navigate it on the site is not very good"): the four Guide pages became
 * ONE Guide (guide.html) + Exact rules (rules.html). rules-short.html, how-it-works.html and pets.html stay as tiny forwarding pages so old links,
 * HatchBot answers and bookmarks still land on the right chapter. MAPS: old #anchor -> new chapter. tools/guide-nav-test.js checks every target.
 *   node tools/build-guide-redirects.js */
'use strict';
const fs=require('fs'),path=require('path'),R=path.join(__dirname,'..')+'/';
const MAPS={
'rules-short.html':['start',{'g-1-hatch':'hatch','g-2-daily-care':'daily','g-3-gear-and-the-pepe-wheel':'gear','g-4-fight-breed-raid-quest':'fight','g-5-own-gift-sell':'trade','g-6-cemetery-and-gods':'cemetery','g-7-community-pet-halvings-fire-sales':'community','g-fair-play':'fair','retired':'rules.html#retired'}],
'how-it-works.html':['start',{'intro':'start','start':'start','g-1-getting-started':'start','costs':'rules.html#codes','g-2-what-things-cost':'rules.html#codes','hatch':'hatch','g-3-hatch-eggs':'hatch','feed':'feed','g-4-feed-and-grow-to-mythic':'feed','hunger':'death','g-5-feed-daily-or-it-dies':'death','gear':'gear','g-6-gear':'gear','battles':'fight','g-7-x-circus-kekimus-fights':'fight','breeding':'breed','g-8-breeding':'breed','discard':'cleanup','g-9-release-vs-discard':'cleanup','community':'community','g-10-the-community-pet-homer-pepe':'community','ranking':'rankings','g-11-rankings':'rankings','spam-city':'trade','g-spam-city-games-sell-buy-swap-and-gift-pets':'trade','fees':'fair','g-12-bitcoin-fees':'fair'}],
'pets.html':['pets',{'what':'pets','g-what-is-an-xcpets-pet':'pets','species':'pets','g-the-species':'pets','tiers':'tiers','g-rarity-tiers':'tiers','tier-species':'tier-species','g-which-species-can-hatch-at-each-tier':'tier-species','odds':'tier-species','g-hatch-odds-by-species':'tier-species','stats':'stats','g-stats':'stats','looks':'looks','g-looks-patterns-eyes-and-more':'looks','stages':'feed','g-growing-up-six-stages':'feed','gear':'gear','g-gear':'gear','breeding':'breed','g-breeding-and-hybrids':'breed','battles':'fight','g-x-circus-kekimus-fights':'fight','community':'community','g-the-community-pet':'community','lifecycle':'cleanup','g-release-vs-discard':'cleanup','final':'fair','g-burns-are-final':'fair'}]};
if(require.main===module)Object.keys(MAPS).forEach(f=>{const [def,map]=MAPS[f];const to=t=>t.indexOf('.html')>0?t:'guide.html#'+t;
const html=`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>XCPETS Guide</title><link rel="canonical" href="https://xcpets.fun/${to(def)}"><meta name="robots" content="noindex"><meta name="xcpets-redirect" content="${to(def)}">
<!-- guide-redirect-1205 (Jake Dec 5 2026, "the rules section is confusing and hard to navigate"): this page moved into ONE Guide (guide.html) + Exact rules (rules.html). Old links and their #anchors land on the matching chapter. Made by tools/build-guide-redirects.js. -->
<script>(function(){var M=${JSON.stringify(map)},h=(location.hash||'').slice(1),t=M[h]||'${def}';location.replace(t.indexOf('.html')>0?t:'guide.html#'+t);})();</script>
<meta http-equiv="refresh" content="1;url=${to(def)}">
<style>body{background:#100E14;color:#FAFAF5;font:16px system-ui,sans-serif;text-align:center;padding:40px}a{color:#E8B33A}</style></head>
<body><p>The Guide moved. <a href="${to(def)}">Open the XCPETS Guide →</a></p></body></html>
`;fs.writeFileSync(R+f,html);console.log('stub',f);});
module.exports={MAPS};
