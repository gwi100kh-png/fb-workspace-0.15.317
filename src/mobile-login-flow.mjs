// Mobile Facebook login helpers.
// Used by the "Логин FB 📱" automation.
// Detects screens that appear specifically in the mobile login flow
// and provides click/reload helpers.

export const mobileLoginProbeScript = `(() => {
  const visible = e => !!e && e.getClientRects().length > 0;
  if (document.readyState === 'loading' || !document.body) return { kind: 'waiting' };
  const text = (document.body?.innerText || '').slice(0, 16000);
  const buttons = [...document.querySelectorAll('button,[role="button"],input[type="submit"]')].filter(visible);
  const label = e => (e.innerText || e.getAttribute('aria-label') || e.value || '').trim().replace(/\\s+/g, ' ');
  const find = re => buttons.find(e => re.test(label(e)));

  // Unable to log in. Must be checked before the /login address shortcut,
  // because the Russian error sits on top of that same address.
  if ((/unable to log in/i.test(text) && /unexpected error occurred|try logging in again/i.test(text)) || /невозможно выполнить вход/i.test(text) || /попробуйте войти ещ[её] раз/i.test(text)) {
    return { kind: 'unable-to-login' };
  }
  // Security check that appears after Войти. Same address as the form,
  // but the page already changed, so it must not be reloaded.
  if (/выполняется проверка безопасности|проверяем эту попытку входа|автоматически перенаправлен|security check|checking this login attempt|reviewing this login/i.test(text)) {
    return { kind: 'security' };
  }
  // Captcha / human challenge. A puzzle does not need a Start button.
  if (/complete a challenge to verify you.?re a human|solve a puzzle|running security checks|подтвердите, что вы человек|вы не робот/i.test(text)) {
    return { kind: 'captcha' };
  }
  // Save login info
  if (/save your login info|сохранить данные для входа/i.test(text) && find(/^(?:save|сохранить)$/i)) {
    return { kind: 'save-login' };
  }
  // Meta took steps to protect your account
  if (/meta took steps to protect your account|suspicious activity on your facebook account|защитить ваш аккаунт/i.test(text) && find(/back to facebook|вернуться на facebook|назад в facebook/i)) {
    return { kind: 'back-to-facebook' };
  }
  if (/go to your authentication app/i.test(text) || /enter the 6-digit code/i.test(text) || /код из приложения/i.test(text)) {
    return { kind: 'code' };
  }
  // Any exact login address is the form, even when Facebook draws the
  // words inside its own block and the script cannot read them.
  if (/\/login\/?$/i.test(location.pathname) || /\/login\.php$/i.test(location.pathname)) {
    return { kind: 'login' };
  }
  if (/\/login/i.test(location.pathname) && /войти|log in/i.test(text) && /парол|password/i.test(text)) {
    return { kind: 'login' };
  }
  const hint = e => ((e.placeholder || '') + ' ' + (e.getAttribute('aria-label') || '') + ' ' + (e.name || '') + ' ' + (e.id || '')).toLowerCase();
  const inputs = [...document.querySelectorAll('input,[role="textbox"]')].filter(e => visible(e) && e.type !== 'hidden' && e.type !== 'checkbox' && e.type !== 'radio');
  const password = inputs.find(e => e.type === 'password' || /pass|парол/.test(hint(e)));
  const email = inputs.find(e => e !== password && !/search|поиск/.test(hint(e)));
  const loginRe = /^(?:log in|login|войти)$/i;
  const loginButton = find(loginRe) || [...document.querySelectorAll('div,a,span')].find(e => {
    const r = e.getBoundingClientRect();
    return r.width > 120 && r.height > 28 && r.height < 90 && loginRe.test(label(e));
  });
  if (email && password && loginButton) {
    return { kind: 'login' };
  }
  // Logged-in home. The mobile feed often has no role=navigation, so the
  // home address without a Log in button is enough after Back to Facebook.
  const onAuth = /\/(login|checkpoint|two_step|two_factor|recover|confirmemail)/i.test(location.pathname);
  const home = location.pathname === '/' || /^\/(?:home|index)\.php$/i.test(location.pathname);
  const feed = document.querySelector('[role="feed"],[role="article"],[role="navigation"],[aria-label="Facebook"],[aria-label="Create a post"]');
  const composer = /what['’]s on your mind|create story|что у вас нового|создать истори/i.test(text);
  if (location.hostname.endsWith('facebook.com') && !onAuth && !visible(password) && (feed || composer || (home && !find(/^(?:log in|login|войти)$/i)))) {
    return { kind: 'done' };
  }
  return { kind: 'waiting' };
})()`;

export function mobileLoginClickScript(target) {
  const patterns = {
    login: '^(?:log in|login|войти)$',
    continue: '^(?:continue|продолжить)$',
    save: '^(?:save|сохранить)$',
    back: 'back to facebook|вернуться на facebook|назад в facebook'
  };
  if (!Object.hasOwn(patterns, target)) throw Error('Unknown mobile login action');
  return `(() => {
    const re = new RegExp(${JSON.stringify(patterns[target])}, 'i');
    const label = e => (e.innerText || e.getAttribute('aria-label') || e.value || '').trim().replace(/\\s+/g, ' ');
    const buttons = [...document.querySelectorAll('button,[role="button"],input[type="submit"]')];
    let el = buttons.find(e => e.getClientRects().length && re.test(label(e)));
    if (!el && ${JSON.stringify(target)} === 'login') {
      const wide = [...document.querySelectorAll('div,a,span')].filter(e => {
        const r = e.getBoundingClientRect();
        return r.width > 120 && r.height > 28 && r.height < 90 && re.test(label(e));
      }).sort((a, b) => b.getBoundingClientRect().width - a.getBoundingClientRect().width)[0];
      el = wide || document.querySelector('button[name="login"],#loginbutton button,button#loginbutton,[data-sigil*="login"]');
    }
    if (!el || el.disabled || el.getAttribute('aria-disabled') === 'true') return false;
    const pass = document.querySelector('input[name="pass"],input[id="pass"],input[type="password"]');
    const form = (el.closest && el.closest('form')) || (pass && pass.closest && pass.closest('form'));
    if (form && form.requestSubmit) { try { form.requestSubmit(el.tagName === 'BUTTON' ? el : undefined); } catch(e) {} }
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
    const opts = {bubbles:true, cancelable:true, view:window, clientX:cx, clientY:cy, button:0, buttons:1};
    try { el.dispatchEvent(new PointerEvent('pointerdown', opts)); } catch(e) {}
    el.dispatchEvent(new MouseEvent('mousedown', opts));
    try { el.dispatchEvent(new PointerEvent('pointerup', Object.assign({}, opts, {buttons:0}))); } catch(e) {}
    el.dispatchEvent(new MouseEvent('mouseup', Object.assign({}, opts, {buttons:0})));
    el.dispatchEvent(new MouseEvent('click', Object.assign({}, opts, {buttons:0})));
    el.click();
    if (pass) {
      pass.focus();
      pass.dispatchEvent(new KeyboardEvent('keydown', {key:'Enter', code:'Enter', keyCode:13, which:13, bubbles:true}));
      pass.dispatchEvent(new KeyboardEvent('keyup', {key:'Enter', code:'Enter', keyCode:13, which:13, bubbles:true}));
    }
    return true;
  })()`;
}

export function mobileLoginBoxesScript() {
  return `(() => {
    function tight(re) {
      let best = null;
      const roots = [document];
      for (const frame of document.querySelectorAll('iframe')) {
        try { if (frame.contentDocument) roots.push(frame.contentDocument); } catch (e) {}
      }
      const seen = new Set();
      function visit(root) {
        if (!root || !root.querySelectorAll || seen.has(root)) return;
        seen.add(root);
        for (const el of root.querySelectorAll('*')) {
          const raw = el.innerText || el.placeholder || el.getAttribute('aria-label') || el.value || '';
          const t = String(raw).trim().replace(/\\s+/g, ' ');
          if (re.test(t)) {
            const r = el.getBoundingClientRect();
            const area = r.width * r.height;
            if (r.width >= 40 && r.height >= 16 && area < 200000 && (!best || area < best.area)) {
              best = {x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), area};
            }
          }
          if (el.shadowRoot) visit(el.shadowRoot);
        }
      }
      for (const root of roots) visit(root);
      return best ? {x: best.x, y: best.y} : null;
    }
    return {
      email: tight(/мобильный телефон или эл\\.?\\s*адрес|mobile number or email|электронная почта или телефон/i),
      password: tight(/^(?:пароль|password)$/i),
      button: tight(/^(?:войти|log in|login)$/i)
    };
  })()`;
}

export function mobileLoginPointScript() {
  return `(() => {
    const re = /^(?:log in|login|войти)$/i;
    const label = e => (e.innerText || e.getAttribute('aria-label') || e.value || '').trim().replace(/\\s+/g, ' ');
    const nodes = [...document.querySelectorAll('button,[role="button"],input[type="submit"],div,a,span')];
    const hits = nodes.filter(e => {
      const r = e.getBoundingClientRect();
      return r.width > 40 && r.height > 24 && re.test(label(e));
    });
    hits.sort((a, b) => b.getBoundingClientRect().width - a.getBoundingClientRect().width);
    const el = hits[0] || document.querySelector('button[name="login"],#loginbutton button,button#loginbutton');
    if (!el || !el.getClientRects().length) return null;
    const r = el.getBoundingClientRect();
    return {x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2)};
  })()`;
}

export function mobileLoginFillScript(login, password) {
  return `(() => {
    function setNative(el, value) {
      const proto = Object.getPrototypeOf(el);
      const desc = Object.getOwnPropertyDescriptor(proto, 'value');
      if (desc && desc.set) desc.set.call(el, value); else el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }
    function fill(el, value) {
      if (!el) return false;
      el.focus(); el.click();
      setNative(el, value);
      el.blur();
      return true;
    }
    const email = document.querySelector('input[name="email"],input[id="email"],input[autocomplete="username"],input[placeholder*="mobile" i],input[placeholder*="email" i],input[placeholder*="phone" i],input[placeholder*="телефон" i],input[placeholder*="адрес" i],input[aria-label*="телефон" i],input[aria-label*="адрес" i],input[aria-label*="email" i],input[aria-label*="mobile" i]');
    const pass = document.querySelector('input[name="pass"],input[id="pass"],input[type="password"],input[autocomplete="current-password"],input[placeholder*="парол" i],input[aria-label*="парол" i],input[aria-label*="password" i]');
    const inputs = [...document.querySelectorAll('input,[role="textbox"]')].filter(e => e.getClientRects().length && e.type !== 'hidden' && e.type !== 'checkbox' && e.type !== 'radio');
    const passwordField = pass && pass.getClientRects().length ? pass : inputs.find(e => e.type === 'password' || /pass|парол/i.test((e.placeholder || '') + (e.getAttribute('aria-label') || '') + (e.name || '')));
    const emailField = email && email.getClientRects().length ? email : inputs.find(e => e !== passwordField);
    const ok1 = fill(emailField, ${JSON.stringify(login)});
    const ok2 = fill(passwordField, ${JSON.stringify(password)});
    return ok1 && ok2;
  })()`;
}
