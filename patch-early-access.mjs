#!/usr/bin/env node
/**
 * Post-export patch for the Framer static export.
 *
 * WHY THIS EXISTS:
 *   site/index.html is a GENERATED artifact. Every Unframer/Framer re-export
 *   overwrites it, so manual edits don't survive. Run this script after each
 *   export to re-apply the "Request early access" change.
 *
 * WHAT IT DOES:
 *   Injects a single runtime enforcer <script> before <!-- End of bodyEnd -->.
 *   That script runs AFTER Framer's React hydration and:
 *     1. removes every "TRY FOR FREE TODAY" button (matched by text), and
 *     2. replaces the hero CTA (the "SEE HOW IT WORKS" button's container)
 *        with an email input + green "REQUEST EARLY ACCESS" button.
 *
 *   Matching is by TEXT + runtime-captured classes, NOT by Framer's hashed
 *   class names — so it keeps working even when those hashes change.
 *
 * USAGE:
 *   node patch-early-access.mjs            # patches ./site/index.html
 *   node patch-early-access.mjs path.html  # patches a specific file
 *
 * Idempotent: a marker prevents double-injection.
 */

import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const MARKER = "data-early-access-patch";
const target = resolve(process.argv[2] || "site/index.html");

const ENFORCER = `
    <script ${MARKER}="1">
    /* Early-access placeholder: removes "TRY FOR FREE TODAY" buttons and swaps the
       hero CTA for an email capture form. Runs after Framer's React hydration so the
       changes stick even if hydration re-renders the original buttons. Idempotent. */
    (function () {
      var TRY = "try for free today", SEE = "see how it works";
      function norm(el) { return (el.textContent || "").trim().toLowerCase(); }
      function buildForm(btnClass, textDivClass) {
        var form = document.createElement("form");
        form.setAttribute("data-early-access", "1");
        form.style.cssText = "display:flex;flex-wrap:nowrap;gap:10px;align-items:center;width:100%;max-width:560px";
        form.innerHTML =
          '<input type="email" name="email" required placeholder="Enter your email" aria-label="Email address" style="flex:1 1 auto;width:100%;max-width:400px;min-width:0;height:54px;padding:0 16px;border-radius:10px;border:1px solid rgba(255,255,255,0.2);background:rgba(255,255,255,0.08);color:#fff;font-family:Poppins,sans-serif;font-size:16px;outline:none">' +
          '<button type="submit" class="' + btnClass + '" data-border="true" data-reset="button" style="background:rgb(34,197,94);flex:0 0 auto;white-space:nowrap"><div class="' + textDivClass + '" data-framer-component-type="RichTextContainer" style="transform:none"><p class="framer-text framer-styles-preset-1vbsozv" data-styles-preset="YcxhGNwFE" dir="auto" style="--framer-text-color:rgb(255, 255, 255)">REQUEST EARLY ACCESS</p></div></button>';
        form.addEventListener("submit", function (e) {
          e.preventDefault();
          var inp = form.querySelector("input");
          if (!inp.checkValidity()) { inp.reportValidity(); return; }
          form.innerHTML = '<p class="framer-text" style="color:#fff;font-family:Poppins,sans-serif;font-size:18px;margin:0">Thanks &mdash; you\\'re on the early access list. ✨</p>';
        });
        return form;
      }
      function enforce() {
        var clickable = document.querySelectorAll("a,button");
        var heroSee = null, heroBtnClass = "", heroTextClass = "";
        clickable.forEach(function (b) { if (norm(b) === SEE) heroSee = b; });
        if (heroSee) {
          heroBtnClass = heroSee.className;
          var td = heroSee.querySelector('[data-framer-component-type="RichTextContainer"]');
          heroTextClass = td ? td.className : "";
        }
        clickable.forEach(function (b) { if (norm(b) === TRY) b.remove(); });
        if (heroSee) {
          var cta = heroSee.closest('[data-framer-name="CTA"]') || heroSee.parentElement;
          if (cta && !cta.querySelector('form[data-early-access]')) {
            cta.innerHTML = "";
            cta.appendChild(buildForm(heroBtnClass, heroTextClass));
          }
        }
      }
      function run() { try { enforce(); } catch (e) {} }
      if (document.readyState !== "loading") run(); else document.addEventListener("DOMContentLoaded", run);
      window.addEventListener("load", run);
      [300, 800, 1500, 2500].forEach(function (ms) { setTimeout(run, ms); });
    })();
    </script>
`;

async function main() {
  let html;
  try {
    html = await readFile(target, "utf8");
  } catch (err) {
    console.error(`[patch] Cannot read ${target}: ${err.message}`);
    process.exit(1);
  }

  if (html.includes(MARKER)) {
    console.log(`[patch] Already patched (${target}). Nothing to do.`);
    return;
  }

  const anchor = "<!-- End of bodyEnd -->";
  let patched;
  if (html.includes(anchor)) {
    patched = html.replace(anchor, `${ENFORCER}    ${anchor}`);
  } else if (html.includes("</body>")) {
    console.warn("[patch] '<!-- End of bodyEnd -->' not found; injecting before </body>.");
    patched = html.replace("</body>", `${ENFORCER}</body>`);
  } else {
    console.error("[patch] No injection point found (no bodyEnd marker, no </body>).");
    process.exit(1);
  }

  await writeFile(target, patched, "utf8");
  console.log(`[patch] Injected early-access enforcer into ${target}.`);
}

main();
