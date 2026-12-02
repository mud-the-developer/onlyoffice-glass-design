(function () {
  "use strict";

  const plugin = window.Asc && window.Asc.plugin;
  const status = document.getElementById("status");
  const layouts = document.getElementById("add-layouts");
  const shapes = document.getElementById("style-shapes");
  const picker = document.getElementById("finish");
  const sample = document.getElementById("finish-sample");
  const slider = document.getElementById("transparency");
  const value = document.getElementById("transparency-value");
  const refraction = document.getElementById("refraction");
  const levels = { silver: 0, clear: 85 };
  let frame = 0;
  function preview() {
    const percent = Number(slider.value);
    levels[picker.value] = percent;
    value.textContent = percent + "%";
    slider.setAttribute("aria-valuetext", percent + "%");
    refraction.disabled = percent === 0;
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      sample.style.backgroundImage = `url(${createGlassTexture(picker.value, Number(slider.value), 256)})`;
    });
  }
  picker.onchange = () => { slider.value = levels[picker.value]; preview(); };
  slider.oninput = preview;
  preview();

  if (!plugin) {
    status.textContent = "The local editor SDK could not be loaded.";
    return;
  }

  plugin.onThemeChanged = function (theme) {
    plugin.onThemeChangedBase(theme);
    document.documentElement.style.colorScheme = theme.type === "dark" ? "dark" : "light";
  };

  // Keep keyboard focus on the triggering button while the editor owns the command.
  let busy = false;
  function setBusy(value) {
    busy = value;
    layouts.setAttribute("aria-disabled", String(value));
    picker.disabled = value;
    slider.disabled = value;
    refraction.disabled = value || Number(slider.value) === 0;
    shapes.setAttribute("aria-disabled", String(value));
  }

  function call(command, recalc) {
    return new Promise(resolve => plugin.callCommand(command, false, recalc, resolve));
  }
  // Track only panes explicitly styled with refraction in this panel session.
  // Poll committed geometry: Desktop does not send plugins a drawing-moved event.
  const watched = new Map();
  let timer = 0, updating = null, quiet = null;
  function arm() {
    if (!timer && watched.size) timer = setTimeout(tick, 650);
  }
  async function motion(op, id, stamp, token) {
    const scope = window.Asc.scope;
    scope.glassMotionOp = op;
    scope.glassMotionIds = Array.from(watched.keys());
    scope.glassMotionId = id;
    scope.glassMotionStamp = stamp;
    scope.glassMotionToken = token;
    const raw = await call(window.glassMotionState, op === 'update');
    // Desktop can decline commands briefly while saving or switching documents.
    return typeof raw === 'string' ? JSON.parse(raw) : {ids: [], retry: true};
  }
  async function refresh() {
    const scope = window.Asc.scope, {ids, stamp} = await motion('probe');
    if (!ids.length || quiet !== stamp) { quiet = stamp; return; }
    for (const id of ids) {
      const entry = watched.get(id);
      if (!entry || entry.stamp === stamp) continue;
      scope.glassFollowId = id;
      let message = 'Refraction updated after movement.';
      try {
        const raw = await call(window.glassBackdrop, false);
        if (typeof raw !== 'string') { quiet = null; return; }
        const scene = JSON.parse(raw);
        if (scene.error) throw new Error(scene.error);
        scope.glassTexture = await refractGlassTexture(scene, entry.material, entry.transparency);
      } catch (error) {
        // Do not leave a fragment of the previous backdrop at the new location.
        scope.glassTexture = entry.material;
        message = 'Refraction paused: ' + error.message;
      }
      if (scope.glassTexture === entry.last) {
        entry.stamp = stamp;
        if (message.startsWith('Refraction paused:')) status.textContent = message;
        scope.glassTexture = '';
        continue;
      }
      const rendered = scope.glassTexture;
      const result = await motion('update', id, stamp, entry.token);
      scope.glassTexture = '';
      if (result.detached) { watched.delete(id); continue; }
      if (result.retry || !result.token) { quiet = null; break; }
      entry.token = result.token;
      entry.stamp = stamp;
      entry.last = rendered;
      status.textContent = message;
    }
  }
  async function tick() {
    timer = 0;
    if (!busy && !updating && watched.size) {
      updating = refresh();
      try { await updating; }
      catch (error) { status.textContent = error.message || 'Could not refresh refraction.'; }
      finally {
        window.Asc.scope.glassFollowId = null;
        window.Asc.scope.glassTexture = '';
        updating = null;
      }
    }
    arm();
  }
  async function run(command, progress) {
    if (updating) await updating.catch(() => {});
    if (busy) return;
    setBusy(true);
    status.textContent = progress;
    const scope = window.Asc.scope;
    try {
      const layoutsOnly = command === window.installGlassLayouts;
      const finish = picker.value, transparency = Number(slider.value);
      scope.glassFinish = finish;
      scope.glassTransparency = transparency;
      scope.glassTarget = layoutsOnly ? "layouts" : "selection";
      scope.glassTexture = "";
      scope.glassFollowId = null;
      scope.glassRefractId = null;
      scope.glassBlockIds = [];
      const candidates = JSON.parse(await call(window.glassFillCandidates, false));
      scope.glassBlockIds = await identifyGlassFills(candidates, createGlassTexture,
        layoutsOnly ? { finish, transparency } : null);
      const material = createGlassTexture(finish, transparency);
      let uri = material;
      if (!layoutsOnly && refraction.checked && transparency > 0) {
        const backdrop = JSON.parse(await call(window.glassBackdrop, false));
        if (backdrop.error) throw new Error(backdrop.error);
        uri = await refractGlassTexture(backdrop, uri, transparency);
        scope.glassRefractId = backdrop.id;
      }
      scope.glassTexture = uri;
      const message = await call(command, true);
      status.textContent = typeof message === "string" && message ? message : "The editor did not report a result.";
      if (!layoutsOnly && typeof message === 'string' && message.startsWith('Styled ')) {
        for (const id of scope.glassBlockIds) watched.delete(id);
        const id = scope.glassRefractId;
        if (id != null) {
          scope.glassTexture = '';
          watched.set(id, {material, transparency, last: uri});
          const bound = await motion('bind', id);
          if (bound.token) {
            watched.get(id).token = bound.token;
            // Re-read once in case the stack moved while the first fill was rendering.
            arm();
          } else watched.delete(id);
        }
      }
    } catch (error) {
      status.textContent = error.message || "Could not apply the material.";
    } finally {
      scope.glassTexture = "";
      scope.glassRefractId = null;
      setBusy(false);
    }
  }

  plugin.init = function () {
    if (typeof window.installGlassLayouts !== "function" || typeof window.styleGlassSelection !== "function") {
      status.textContent = "The add-on could not load its commands. Reinstall Glass Design.";
      return;
    }
    layouts.onclick = () => run(window.installGlassLayouts, "Adding glass layouts…");
    shapes.onclick = () => run(window.styleGlassSelection, "Styling selected shapes…");
    layouts.disabled = shapes.disabled = false;
    if (!busy) status.textContent = "Ready.";
  };
})();
