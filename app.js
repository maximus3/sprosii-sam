"use strict";

const $ = selector => document.querySelector(selector);
const services = new Map([
  ["chatgpt", {
    name: "ChatGPT", icon: "openai", url: "https://chatgpt.com/?q=",
    greeting: "Чем могу помочь?", hint: "Спросите что-нибудь"
  }],
  ["perplexity", {
    name: "Perplexity", icon: "perplexity-color", url: "https://www.perplexity.ai/search?q=",
    greeting: "perplexity", hint: "Спросите что угодно…"
  }],
  ["alice", {
    name: "Алиса AI", icon: "alice", url: "https://alice.yandex.ru/?set_text=",
    greeting: "Привет! Я Алиса", hint: "Напишите Алисе"
  }],
  ["claude", {
    name: "Claude", icon: "claude-color", url: "https://claude.ai/new?q=",
    greeting: "Как я могу помочь?", hint: "Напишите Claude…"
  }]
]);

const samples = [
  "Почему коты так любят коробки?",
  "Как перестать откладывать всё на завтра? Начну завтра.",
  "Если помидор — ягода, то кетчуп — это варенье?",
  "Почему в понедельник так далеко до пятницы, а в пятницу так близко до понедельника?",
  "Объясни квантовую физику на примере пельменей.",
  "Как вежливо сказать «это можно было написать в чате»?",
  "Куда исчезает второй носок после стирки?",
  "Как понять, что кот завёл меня, а не я его?",
  "Сколько чашек кофе нужно, чтобы увидеть звук?"
];

const form = $("#generator");
const question = $("#question");
const result = $("#result");
const urlField = $("#url");

for (const [key, service] of services) {
  const label = document.createElement("label");
  const input = document.createElement("input");
  input.type = "radio";
  input.name = "ai";
  input.value = key;
  input.checked = key === "chatgpt";
  const icon = new Image();
  icon.src = "assets/" + service.icon + ".svg";
  icon.alt = "";
  const title = document.createElement("span");
  title.append(icon, service.name);
  label.append(input, title);
  $("#choices").append(label);
}

$("#info").onclick = () => $("#about").showModal();
for (const dialog of document.querySelectorAll("dialog")) {
  dialog.querySelector(".close").onclick = () => dialog.close();
  dialog.onclick = event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  };
}

function updateQuestion() {
  $("#count").textContent = question.value.length + " / " + question.maxLength;
  question.setCustomValidity(question.value.trim() ? "" : "Введи вопрос для нейросети");
}
question.oninput = updateQuestion;
$("#random").onclick = () => {
  const options = samples.filter(sample => sample !== question.value);
  question.value = options[Math.floor(Math.random() * options.length)];
  updateQuestion();
};

// Keep the prompt in the fragment. Base64url avoids percent-encoding every Cyrillic byte.
function encode(text) {
  return btoa(String.fromCharCode(...new TextEncoder().encode(text)))
    .replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

function parseLink(hash) {
  const parts = /^#([a-z]+)\/([a-zA-Z0-9_-]{1,2048})$/.exec(hash);
  if (!parts || !services.has(parts[1])) return null;
  try {
    const binary = atob(parts[2].replaceAll("-", "+").replaceAll("_", "/"));
    const bytes = Uint8Array.from(binary, char => char.charCodeAt(0));
    const text = new TextDecoder("utf-8", {fatal:true}).decode(bytes);
    if (!text.trim() || text.length > question.maxLength || encode(text) !== parts[2]) return null;
    return {key:parts[1], text};
  } catch {
    return null;
  }
}

const shorten = $("#shorten");
const shortNote = $("#shortNote");
const privacyNote = shortNote.textContent;
let fullUrl = "";
let shortUrl = "";
let pending;

function displayLink(url) {
  const isShort = url === shortUrl;
  urlField.value = url;
  $("#copyLink span").textContent = "Скопировать ссылку";
  $("#shorten span").textContent = isShort ? "Вернуть длинную" :
    shortUrl ? "Показать короткую" : "Сократить ссылку";
  shortNote.classList.remove("error");
  shortNote.textContent = shortUrl ? "Короткая ссылка создана через clck.ru." : privacyNote;
}

function cancelShortening() {
  pending?.abort();
  pending = null;
  shorten.disabled = false;
}
result.addEventListener("close", cancelShortening);

shorten.onclick = async () => {
  if (shortUrl) {
    displayLink(urlField.value === fullUrl ? shortUrl : fullUrl);
    return;
  }
  const controller = new AbortController();
  pending = controller;
  const timeout = setTimeout(() => controller.abort(), 10000);
  shorten.disabled = true;
  $("#shorten span").textContent = "Сокращаю…";
  shortNote.classList.remove("error");
  shortNote.textContent = privacyNote;
  try {
    const endpoint = new URL("https://clck.ru/--");
    endpoint.searchParams.set("url", fullUrl);
    const response = await fetch(endpoint, {
      signal: controller.signal, credentials: "omit", redirect: "error", cache: "no-store"
    });
    if (!response.ok) throw new Error("Shortener unavailable");
    const link = (await response.text()).trim();
    if (!/^https:\/\/clck\.ru\/[A-Za-z0-9_-]+$/.test(link)) throw new Error("Invalid short link");
    if (pending !== controller) return;
    shortUrl = link;
    displayLink(shortUrl);
    urlField.select();
  } catch {
    if (pending !== controller) return;
    $("#shorten span").textContent = "Попробовать ещё раз";
    shortNote.classList.add("error");
    shortNote.textContent = "Не удалось сократить ссылку. Длинную по-прежнему можно скопировать.";
  } finally {
    clearTimeout(timeout);
    if (pending === controller) {
      pending = null;
      shorten.disabled = false;
    }
  }
};

form.onsubmit = event => {
  event.preventDefault();
  const link = new URL(location.href);
  link.search = "";
  link.hash = form.elements.ai.value + "/" + encode(question.value.trim());
  cancelShortening();
  if (link.href !== fullUrl) shortUrl = "";
  fullUrl = link.href;
  displayLink(fullUrl);
  result.showModal();
  urlField.select();
};
urlField.onclick = () => urlField.select();
$("#copyLink").onclick = async () => {
  const value = urlField.value;
  let copied = false;
  try {
    await navigator.clipboard.writeText(value);
    copied = true;
  } catch {
    if (urlField.value !== value) return;
    urlField.select();
    copied = document.execCommand("copy");
  }
  if (urlField.value !== value) return;
  $("#copyLink span").textContent = copied ? "Скопировано!" : "Выделено — скопируй вручную";
};

const demo = $("#demo");
const screenArea = $(".screen");
const composer = $(".composer");
const typed = $("#typed");
const mouse = $("#mouse");
const pause = $("#pause");
const openService = $("#open");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
let frameId;

function showEditor() {
  cancelAnimationFrame(frameId);
  $("#editor").hidden = false;
  demo.hidden = true;
  $(".error").hidden = true;
  document.title = "СпросИИ сам — давай я спрошу за тебя";
}

function preview() {
  result.close();
  play(form.elements.ai.value, question.value.trim() || samples[0], true);
}
$("#preview").onclick = preview;
$("#watch").onclick = preview;
$("#back").onclick = () => {
  history.replaceState(null, "", location.pathname);
  showEditor();
  question.focus();
};

function play(key, text, isPreview) {
  cancelAnimationFrame(frameId);
  const service = services.get(key);
  $("#editor").hidden = true;
  demo.hidden = false;
  screenArea.dataset.ai = key;
  $("#serviceIcon").src = "assets/" + service.icon + ".svg";
  $("#serviceName").textContent = service.name;
  $("#greeting").textContent = service.greeting;
  $("#host").textContent = new URL(service.url).hostname.replace(/^www\./, "");
  $("#hint").textContent = service.hint;
  document.title = "СпросИИ сам — " + service.name;
  $("#back").textContent = isPreview ? "К редактору" : "Создать свою ссылку";
  openService.href = service.url + encodeURIComponent(text);
  openService.textContent = "Открыть " + service.name + " ↗";
  openService.hidden = isPreview;
  $(".notice").textContent = isPreview
    ? "Предпросмотр · Переход на сайт отключён"
    : "После показа вопрос откроется в " + service.name + ".";
  window.scrollTo(0, 0);

  const letters = typeof Intl.Segmenter === "function"
    ? Array.from(new Intl.Segmenter("ru").segment(text), part => part.segment)
    : Array.from(text);
  const typingStart = 2700;
  const typingEnd = typingStart + Math.min(6500, 1100 + 62 * letters.length);
  const clickTime = typingEnd + 1450;
  const duration = clickTime + 1750;
  let elapsed = 0;
  let lastTime = null;
  let paused = false;
  let previousCount = -1;
  let stage = -1;
  const captions = [
    "Открываешь сайт " + service.name,
    "Нажимаешь на поле ввода",
    "Вводишь свой вопрос…",
    "Жмёшь на стрелку",
    "Готово! Сложно было? :)"
  ];

  function placeCursor() {
    const area = screenArea.getBoundingClientRect();
    const field = $(".text").getBoundingClientRect();
    const send = $("#send").getBoundingClientRect();
    const start = [area.width * .82, area.height * .18];
    const input = [field.left - area.left + 23, field.top - area.top + 13];
    const end = [send.left - area.left + 15, send.top - area.top + 15];
    const sending = elapsed >= typingEnd;
    const from = sending ? input : start;
    const to = sending ? end : input;
    const t = Math.max(0, Math.min(1, (elapsed - (sending ? typingEnd + 180 : 810)) / 1120));
    // Reduced motion keeps the full tutorial, but snaps to each target.
    const mix = reduced.matches ? Math.round(t) : t * t * (3 - 2 * t);
    const x = from[0] + (to[0] - from[0]) * mix;
    const y = from[1] + (to[1] - from[1]) * mix + Math.sin(mix * Math.PI) * (sending ? 35 : -27);
    const click = Math.min(Math.abs(elapsed - 1980), Math.abs(elapsed - clickTime));
    mouse.style.transform = "translate(" + x + "px," + y + "px) scale(" + (!reduced.matches && click < 90 ? .8 : 1) + ")";
    mouse.classList.toggle("click", click < 270);
  }

  function render() {
    const next = elapsed < 1080 ? 0 : elapsed < typingStart ? 1 :
      elapsed < typingEnd ? 2 : elapsed < clickTime ? 3 : 4;
    if (next !== stage) {
      stage = next;
      $(".caption").textContent = captions[stage];
    }
    const ratio = Math.max(0, Math.min(1, (elapsed - typingStart) / (typingEnd - typingStart)));
    const count = Math.floor(ratio * letters.length);
    if (count !== previousCount) {
      previousCount = count;
      typed.textContent = letters.slice(0, count).join("");
      $("#hint").hidden = count !== 0;
      $(".text").scrollTop = $(".text").scrollHeight;
      composer.classList.toggle("ready", count > 0);
    }
    composer.classList.toggle("focused", elapsed >= 1980 && elapsed < clickTime);
    $("#progress").style.transform = "scaleX(" + elapsed / duration + ")";
    placeCursor();
  }

  function tick(now) {
    // Don't skip the entire tutorial when a background tab becomes visible.
    if (lastTime !== null && !document.hidden) elapsed += Math.min(100, now - lastTime);
    lastTime = now;
    if (elapsed < duration) {
      render();
      frameId = requestAnimationFrame(tick);
    } else {
      elapsed = duration;
      render();
      pause.textContent = "Ещё раз";
      if (!isPreview) location.replace(openService.href);
    }
  }

  pause.textContent = "Пауза";
  pause.onclick = () => {
    if (elapsed === duration) return play(key, text, isPreview);
    paused = !paused;
    pause.textContent = paused ? "Продолжить" : "Пауза";
    cancelAnimationFrame(frameId);
    lastTime = null;
    if (!paused) frameId = requestAnimationFrame(tick);
  };
  render();
  frameId = requestAnimationFrame(tick);
}

function route() {
  showEditor();
  if (!location.hash) return;
  const data = parseLink(location.hash);
  if (data) play(data.key, data.text, false);
  else $(".error").hidden = false;
}

window.addEventListener("hashchange", route);
window.addEventListener("pageshow", updateQuestion);
route();
