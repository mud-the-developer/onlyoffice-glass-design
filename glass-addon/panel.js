(function () {
  'use strict';
  const plugin = window.Asc && window.Asc.plugin;
  const picker = document.getElementById('finish'), slider = document.getElementById('transparency');
  const status = document.getElementById('status'), value = document.getElementById('transparency-value');
  const sample = document.getElementById('finish-sample'), refraction = document.getElementById('refraction');
  const layouts = document.getElementById('add-layouts'), shapes = document.getElementById('style-shapes');
  const levels = {};
  for (const [id, finish] of Object.entries(glassFinishes)) {
    picker.add(new Option(finish.label, id));
    levels[id] = finish.transparency;
  }
  let frame = 0, busy = false;
  function preview() {
    const percent = Number(slider.value);
    levels[picker.value] = percent;
    value.textContent = percent + '%';
    slider.setAttribute('aria-valuetext', value.textContent);
    refraction.disabled = busy || percent === 0;
    if (!frame) frame = requestAnimationFrame(() => {
      frame = 0;
      sample.style.backgroundImage = `url(${createGlassTexture(picker.value, Number(slider.value), 256)})`;
    });
  }
  picker.onchange = () => { slider.value = levels[picker.value]; preview(); };
  slider.oninput = preview;
  preview();
  if (!plugin) { status.textContent = 'The local editor SDK could not be loaded.'; return; }
  plugin.onThemeChanged = function (theme) {
    plugin.onThemeChangedBase(theme);
    document.documentElement.style.colorScheme = theme.type === 'dark' ? 'dark' : 'light';
  };
  function apply(target) {
    if (!busy) plugin.sendToPlugin('glassApply', {target, finish: picker.value,
      transparency: Number(slider.value), refract: refraction.checked});
  }
  plugin.init = function () {
    plugin.attachEvent('glassState', state => {
      busy = state.busy;
      layouts.disabled = shapes.disabled = picker.disabled = slider.disabled = busy;
      refraction.disabled = busy || Number(slider.value) === 0;
      status.textContent = state.status;
    });
    layouts.onclick = () => apply('layouts');
    shapes.onclick = () => apply('selection');
    plugin.sendToPlugin('glassReady');
  };
})();
