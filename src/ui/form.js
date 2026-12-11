/**
 * Reservation form: validation in the browser (the server repeats every rule),
 * JSON submit to api/reserve.php, and a WhatsApp link that carries the form values.
 */
export function initForm() {
  const form = document.getElementById('reserve-form');
  if (!form) return;
  const status = document.getElementById('form-status');
  const wa = document.getElementById('wa-link');
  const submit = form.querySelector('[type="submit"]');
  const el = (name) => form.elements.namedItem(name);
  const names = ['name', 'phone', 'date', 'time', 'guests', 'note'];

  const pad = (n) => String(n).padStart(2, '0');
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const today = new Date();
  const last = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 90);
  el('date').min = iso(today);
  el('date').max = iso(last);

  const rules = {
    name: (v) => (v.trim().length >= 2 ? '' : 'Enter your name.'),
    phone: (v) =>
      /^[+\d][\d\s().-]{6,19}$/.test(v.trim()) && v.replace(/\D/g, '').length >= 7
        ? ''
        : 'Enter a phone number with at least 7 digits.',
    date: (v) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return 'Choose a date.';
      if (v < el('date').min) return 'Choose today or a later date.';
      if (v > el('date').max) return 'Choose a date within 90 days.';
      return '';
    },
    time: (v) => (/^\d{2}:\d{2}/.test(v) ? '' : 'Choose a time.'),
    guests: (v) => {
      const n = Number(v);
      return v !== '' && Number.isInteger(n) && n >= 1 && n <= 12 ? '' : 'Guests must be 1 to 12. For a larger group, call us.';
    },
    note: (v) => (v.length <= 500 ? '' : 'Keep the note under 500 characters.'),
  };

  function show(name, message) {
    const input = el(name);
    const error = document.getElementById(`e-${name}`);
    if (!input || !error) return;
    if (message) {
      input.setAttribute('aria-invalid', 'true');
      input.setAttribute('aria-describedby', error.id);
      error.textContent = message;
      error.hidden = false;
    } else {
      input.removeAttribute('aria-invalid');
      input.removeAttribute('aria-describedby');
      error.textContent = '';
      error.hidden = true;
    }
  }
  const check = (name) => {
    const message = rules[name](el(name).value);
    show(name, message);
    return !message;
  };

  // WhatsApp: https://wa.me/<number>?text= with the form values.
  function updateWhatsApp() {
    if (!wa) return;
    const value = (name) => el(name).value.trim();
    const lines = ['Hello, I would like to reserve a table.'];
    if (value('name')) lines.push(`Name: ${value('name')}`);
    if (value('date')) lines.push(`Date: ${value('date')}`);
    if (value('time')) lines.push(`Time: ${value('time')}`);
    if (value('guests')) lines.push(`Guests: ${value('guests')}`);
    if (value('phone')) lines.push(`Phone: ${value('phone')}`);
    if (value('note')) lines.push(`Note: ${value('note')}`);
    wa.href = `https://wa.me/${wa.dataset.number || ''}?text=${encodeURIComponent(lines.join('\n'))}`;
  }

  // Signed timestamp for the server's minimum fill-time check. Fetched on first contact with the form.
  let token = null;
  let tokenAt = 0;
  let tokenRequest = null;
  const MIN_FILL_MS = 4500; // a little over the server's min_fill_seconds
  const getToken = (fresh = false) => {
    if (fresh) tokenRequest = null;
    if (!tokenRequest) {
      tokenRequest = fetch(form.action, { headers: { Accept: 'application/json' } })
        .then((res) => res.json())
        .then((data) => {
          token = data && data.ok ? { ts: data.ts, sig: data.sig } : null;
          tokenAt = performance.now();
        })
        .catch(() => (token = null));
    }
    return tokenRequest;
  };
  form.addEventListener('focusin', () => getToken(), { once: true });
  form.addEventListener('pointerdown', () => getToken(), { once: true });

  form.addEventListener('input', (event) => {
    const name = event.target.name;
    if (rules[name] && event.target.hasAttribute('aria-invalid')) check(name);
    updateWhatsApp();
  });
  form.addEventListener('focusout', (event) => {
    const name = event.target.name;
    if (rules[name] && event.target.value !== '') check(name);
  });
  updateWhatsApp();

  const setStatus = (text, state = '') => {
    status.textContent = text;
    status.dataset.state = state;
  };

  async function send(retry = true) {
    await getToken();
    // A form filled faster than the server's minimum (autofill, say) waits here instead of being rejected.
    const early = MIN_FILL_MS - (performance.now() - tokenAt);
    if (token && early > 0) await new Promise((r) => setTimeout(r, early));
    const body = { website: el('website').value, ts: token ? token.ts : 0, sig: token ? token.sig : '' };
    for (const name of names) body[name] = el(name).value.trim();
    body.guests = Number(body.guests);
    body.time = body.time.slice(0, 5);
    const res = await fetch(form.action, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body),
    });
    let data = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }
    if (data && !data.ok && retry && (data.error === 'expired' || data.error === 'token')) {
      await getToken(true);
      return send(false);
    }
    if (data && !data.ok && retry && data.error === 'too_fast') {
      await new Promise((r) => setTimeout(r, 4200));
      return send(false);
    }
    return data;
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const bad = names.filter((name) => !check(name));
    if (bad.length) {
      el(bad[0]).focus();
      setStatus('Please check the marked fields.', 'error');
      return;
    }
    submit.disabled = true;
    setStatus('Sending your request.');
    try {
      const data = await send();
      if (data && data.ok) {
        form.reset();
        updateWhatsApp();
        getToken(true);
        setStatus('Thank you. Your request is in, and we will call to confirm.', 'ok');
      } else if (data && data.fields) {
        for (const [name, message] of Object.entries(data.fields)) show(name, message);
        const first = Object.keys(data.fields)[0];
        if (el(first)) el(first).focus();
        setStatus('Please check the marked fields.', 'error');
      } else {
        setStatus((data && data.message) || 'We could not send your request. Please call us or use WhatsApp.', 'error');
      }
    } catch {
      setStatus('We could not reach the server. Please call us or use WhatsApp.', 'error');
    } finally {
      submit.disabled = false;
    }
  });
}
