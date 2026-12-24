
import { parse } from './intents.js';

const $ = id => document.getElementById(id);
const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;

let rec, listening = false, speaking = false, pending = null, timer, token = null, onText;
let awaitingCommand = false;

const history = [];

let config = {};
fetch('/api/config').then(r => r.json()).then(c => config = c).catch(console.error);

let contacts = {};
try {
  contacts = JSON.parse(localStorage.getItem('pv-contacts')) || {};
} catch (e) {
  console.warn(e);
}

// --------------------------------------------------
// SPEECH OUTPUT
// --------------------------------------------------

export function say(text) {
  $('reply').textContent = text;

  speechSynthesis.cancel();

  const u = new SpeechSynthesisUtterance(text);

  speaking = true;
  rec?.abort();

  u.onend = u.onerror = () => {
    if (speechSynthesis.speaking) return;

    speaking = false;
    hear();
  };

  speechSynthesis.speak(u);
}

// --------------------------------------------------
// WAKE WORD RECOGNITION
// --------------------------------------------------

function createRecognition() {
  if (!Rec) return false;

  if (!rec) {
    rec = new Rec();

    rec.lang = 'en-US';
    rec.continuous = true;
    rec.interimResults = false;
    rec.maxAlternatives = 1;

    rec.onresult = e => {
      if (speaking) return;

      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (!e.results[i].isFinal) continue;

        const transcript = e.results[i][0].transcript.trim();

        if (!transcript) continue;

        // We have already heard the wake word.
        // Now process the user's actual command.
        if (awaitingCommand) {
          awaitingCommand = false;
          dispatchVoiceCommand(transcript);
          return;
        }

        // Detect POPULARITY anywhere in the sentence.
        const match = /\bpopularity\b/i.exec(transcript);

        if (!match) continue;

        let command = transcript
          .slice(match.index + match[0].length)
          .trim();

        // Allow "POPULARITY VISION" as the wake phrase.
        command = command.replace(/^vision\b[\s,.:;!?-]*/i, '');

        if (command) {
          // Example: "POPULARITY show me a skeleton"
          onText?.(command);
        } else {
          // Example: "POPULARITY"
          awaitingCommand = true;
          say("Yes? I'm listening.");
        }

        return;
      }
    };

    rec.onend = () => {
      if (listening && !speaking) {
        setTimeout(hear, 300);
      }
    };

    rec.onerror = e => {
      if (
        ['not-allowed', 'audio-capture', 'network', 'service-not-allowed']
          .includes(e.error)
      ) {
        stopVoice();

        $('reply').textContent =
          `Voice stopped: ${e.error}. Check microphone permission and try again.`;
      }
    };
  }

  return true;
}

function dispatchVoiceCommand(transcript) {
  const text = String(transcript || '').trim();
  // Speech recognition may split "workspace" into "work space".
  // Normalize either form before the app's local command router sees it.
  if (/\bwork\s*space\b|\bmechanical\s+lab\b|\bmachine\s+workspace\b/i.test(text)) {
    onText?.('open workspace');
    return;
  }
  onText?.(text);
}

function hear() {
  if (!listening || speaking || !rec) return;

  try {
    rec.start();
  } catch (e) {
    if (e.name !== 'InvalidStateError') console.error(e);
  }
}

// --------------------------------------------------
// START AND STOP VOICE
// --------------------------------------------------

export function startVoice() {
  if (!createRecognition()) {
    $('reply').textContent =
      'Voice input needs Chrome or Edge. You can type instead.';
    return;
  }

  if (listening) return;

  listening = true;
  awaitingCommand = false;

  $('mic').textContent = 'Stop voice';

  $('reply').textContent =
    'Wake word active. Say POPULARITY to activate your assistant.';

  hear();
}

export function stopVoice() {
  listening = false;
  awaitingCommand = false;

  rec?.abort();

  speechSynthesis.cancel();
  speaking = false;

  clear();

  $('mic').textContent = 'Start voice';
}

function clear() {
  pending = null;
  clearTimeout(timer);
  $('confirm').hidden = true;
}

// --------------------------------------------------
// CONFIRMATION SYSTEM
// --------------------------------------------------

function confirm(question, action) {
  clear();

  pending = action;
  $('confirm').hidden = false;

  say(`${question} Say yes to continue, or no to cancel.`);

  timer = setTimeout(() => {
    clear();
    say('Cancelled. I did not hear a yes.');
  }, 30000);
}

async function approve() {
  const action = pending;
  clear();

  if (!action) return;

  try {
    await action();
  } catch (e) {
    console.error(e);
    say(`That failed: ${e.message}`);
  }
}

// --------------------------------------------------
// GMAIL
// --------------------------------------------------

async function google(url, options = {}) {
  const r = await fetch(
    'https://gmail.googleapis.com/gmail/v1/users/me/' + url,
    {
      ...options,
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      }
    }
  );

  if (r.status === 401) token = null;

  if (!r.ok) {
    throw new Error(`Gmail returned ${r.status}. Try Connect Gmail again.`);
  }

  return r.json();
}

async function updates() {
  const list = await google('messages?q=is:unread in:inbox&maxResults=5');

  if (!list.messages) {
    return say('You have no unread mail.');
  }

  const mails = await Promise.all(
    list.messages.map(m =>
      google(`messages/${m.id}?format=metadata&metadataHeaders=From&metadataHeaders=Subject`)
    )
  );

  const h = (m, n) =>
    m.payload.headers.find(x => x.name.toLowerCase() === n)?.value || 'unknown';

  say(
    `Your latest unread mail. ` +
    mails.map(m =>
      `From ${h(m, 'from').replace(/<.*>/, '')}: ${h(m, 'subject')}.`
    ).join(' ')
  );
}

async function send(to, body) {
  const mime =
    `To: ${to}\r\n` +
    `Subject: Message from Popularity Vision\r\n` +
    `Content-Type: text/plain; charset=UTF-8\r\n\r\n` +
    body;

  const raw = btoa(
    String.fromCharCode(...new TextEncoder().encode(mime))
  )
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

  await google('messages/send', {
    method: 'POST',
    body: JSON.stringify({ raw })
  });

  say('Mail sent.');
}

// --------------------------------------------------
// COMMAND HANDLING
// --------------------------------------------------

export function handle(text) {
  const word = text.trim().toLowerCase().replace(/[.!]/g, '');

  if (pending) {
    if (word === 'yes') approve();
    else {
      clear();
      say('Cancelled.');
    }

    return true;
  }

  const c = parse(text);

  if (!c) return false;

  const person = c.who && contacts[c.who.toLowerCase()];

  if (c.type === 'updates') {
    if (!token) {
      say('Gmail is not connected. Open Settings and press Connect Gmail.');
    } else {
      confirm('Should I read your unread mail aloud?', updates);
    }

  } else if (c.type === 'call') {
    const num = (person?.phone || c.who).replace(/[\s()-]/g, '');

    if (!/^\+?\d{3,15}$/.test(num)) {
      say(`I have no number for ${c.who}. Add the contact in Settings.`);
    } else {
      confirm(`Call ${c.who} at ${num}?`, () => {
        $('dial').href = 'tel:' + num;
        $('dial').hidden = false;
        $('dial').click();

        say('Opening your calling app. If nothing opens, press Open dialer.');
      });
    }

  } else if (c.type === 'mail') {
    const to =
      person?.email ||
      c.who.replace(/ at /i, '@').replace(/ dot /gi, '.').replace(/\s/g, '');

    if (!/^[^@\s,<>]+@[^@\s,<>]+\.[a-z]{2,}$/i.test(to)) {
      say(`I have no email for ${c.who}. Add the contact in Settings.`);
    } else if (!token) {
      say('Gmail is not connected. Open Settings and press Connect Gmail.');
    } else {
      confirm(
        `Send mail to ${to} saying: ${c.body}?`,
        () => send(to, c.body)
      );
    }

  } else if (c.type === 'mailhelp') {
    say('Say: send mail to Ram saying I will be late.');

  } else {
    fetch('/api/ask', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        question: c.q,
        history
      })
    })
      .then(async r => {
        const d = await r.json();

        if (d.answer) {
          history.push({ q: c.q, a: d.answer });
        }

        history.splice(0, history.length - 4);

        say(d.answer || d.error);
      })
      .catch(e => {
        console.error(e);
        say('I could not reach the server.');
      });
  }

  return true;
}

// --------------------------------------------------
// INITIALIZATION
// --------------------------------------------------

export function initVoice(cb) {
  onText = cb;

  $('yes').onclick = approve;

  $('no').onclick = () => {
    clear();
    say('Cancelled.');
  };

  // Manual voice start/stop remains available.
  $('mic').onclick = () => {
    if (listening) {
      stopVoice();
    } else {
      startVoice();
    }
  };

  $('gmail').onclick = () => {
    if (!config.googleClientId || !window.google) {
      return say('Gmail needs a Google client ID. See the read me file.');
    }

    window.google.accounts.oauth2
      .initTokenClient({
        client_id: config.googleClientId,
        scope:
          'https://www.googleapis.com/auth/gmail.readonly ' +
          'https://www.googleapis.com/auth/gmail.send',
        callback: r => {
          token = r.access_token || null;
          say(token ? 'Gmail connected.' : 'Gmail was not connected.');
        }
      })
      .requestAccessToken();
  };

  $('save').onclick = () => {
    const name = $('cname').value.trim().toLowerCase();

    if (!name) return say('Enter a contact name.');

    contacts[name] = {
      phone: $('cphone').value.trim(),
      email: $('cmail').value.trim()
    };

    try {
      localStorage.setItem('pv-contacts', JSON.stringify(contacts));
      say(`Saved ${name}.`);
    } catch (e) {
      console.warn(e);
      say('Saved for this visit only.');
    }
  };
}
