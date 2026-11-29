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
  async function run(command, progress) {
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
      scope.glassRefractId = null;
      scope.glassBlockIds = [];
      const candidates = JSON.parse(await call(window.glassFillCandidates, false));
      scope.glassBlockIds = await identifyGlassFills(candidates, createGlassTexture,
        layoutsOnly ? { finish, transparency } : null);
      let uri = createGlassTexture(finish, transparency);
      if (!layoutsOnly && refraction.checked && transparency > 0) {
        const backdrop = JSON.parse(await call(window.glassBackdrop, false));
        if (backdrop.error) throw new Error(backdrop.error);
        uri = await refractGlassTexture(backdrop, uri, transparency);
        scope.glassRefractId = backdrop.id;
      }
      scope.glassTexture = uri;
      const message = await call(command, true);
      status.textContent = typeof message === "string" && message ? message : "The editor did not report a result.";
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
