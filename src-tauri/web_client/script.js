import { renderChatMarkdown } from './markdown.js';

let currentCharacter = "";
let currentChatId = "";
let userName = "User";
let userAvatarUrl = "";
let ws = null;
let wsReconnectDelay = 2000;
let wsReconnectTimer = null;
let currentMessageId = null;
let currentMessageDiv = null;
let historyOffset = 0;
const HISTORY_LIMIT = 50;
let isLoadingHistory = false;
let hasMoreHistory = true;
let avatarConfig = {};
let pendingRegenReload = false;
let streamedThisTurn = false;
let isAssistantStreaming = false;
let hasConnectedOnce = false;
let unreadCount = 0;
const BASE_TITLE = document.title;
function markUnread() {
    unreadCount += 1;
    document.title = `(${unreadCount}) ${BASE_TITLE}`;
}

document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
        unreadCount = 0;
        document.title = BASE_TITLE;
    }
});
let stageUserHidden = false;
const STANDARD_EMOTIONS = [
    "admiration", "amusement", "anger", "annoyance", "approval", "caring",
    "confusion", "curiosity", "desire", "disappointment", "disapproval",
    "disgust", "embarrassment", "excitement", "fear", "gratitude", "grief",
    "love", "nervousness", "neutral", "optimism", "pride", "realization",
    "relief", "remorse", "surprise", "joy", "sadness"
];

const urlParams = new URLSearchParams(window.location.search);
let authToken = urlParams.get('token');
if (authToken) {
    localStorage.setItem('sow_auth_token', authToken);
    // Never keep the token in the address bar / history / shared links.
    try {
        urlParams.delete('token');
        const rest = urlParams.toString();
        window.history.replaceState({}, '', `${window.location.pathname}${rest ? `?${rest}` : ''}${window.location.hash || ''}`);
    } catch (_) {}
} else {
    authToken = localStorage.getItem('sow_auth_token') || '';
}
if (authToken) {
    try {
        document.cookie = `sow_token=${encodeURIComponent(authToken)}; path=/; SameSite=Lax`;
    } catch (_) {}
}

async function authFetch(url, options = {}) {
    options = { ...options };
    if (options.headers instanceof Headers) {
        if (authToken) options.headers.append('X-SOW-Token', authToken);
    } else {
        options.headers = { ...options.headers };
        if (authToken) options.headers['X-SOW-Token'] = authToken;
    }
    return fetch(url, options);
}

function withToken(url) {
    return url + (url.includes('?') ? '&' : '?') + 'token=' + encodeURIComponent(authToken);
}

const settings = Object.assign({
    lang: 'en',
    accent: 'blue',
    accentCustom: '#4BB8FF',
    oled: false,
    fontScale: 100,
    sound: true,
    tts: true,
    avatars: true,
    timestamps: true,
    dim: 72,
    chatWidth: 100,
    stageHeight: 30,
    reduceMotion: false,
    stageCollapsed: false,
}, JSON.parse(localStorage.getItem('sow_web_settings') || '{}'));

function saveSettings() {
    localStorage.setItem('sow_web_settings', JSON.stringify(settings));
}

const I18N = {
    en: {
        chatsTooltip: "Chats (Ctrl + /)",
        stageTooltip: "Character stage",
        charactersTooltip: "Select character",
        settingsTooltip: "Settings",
        scrollDownTooltip: "Scroll down",
        emotionsTooltip: "Emotions & Animations",
        stageTitle: "Stage — Emotions & Animations",
        emotionsHeader: "Emotions",
        animationsHeader: "Animations",
        thinking: "Thinking...",
        stopTooltip: "Stop generating",
        inputPlaceholder: "Type a message...",
        sendTooltip: "Send message (Enter)",
        chatsDrawerTitle: "Chats",
        charactersDrawerTitle: "Characters",
        searchPlaceholder: "Search characters…",
        settingsDrawerTitle: "Settings",
        language: "Language",
        accentColor: "Accent color",
        appearance: "Appearance",
        oledBlack: "OLED black background",
        textSize: "Text size",
        chatWidth: "Chat column width",
        narrow: "Narrow",
        wide: "Wide",
        wallpaperDim: "Wallpaper dimming",
        brighter: "Brighter",
        darker: "Darker",
        stage: "Stage",
        mobileStageHeight: "Mobile stage height",
        collapseStage: "Collapse stage now",
        sound: "Sound",
        messageSounds: "Message sounds",
        voicePlayback: "Voice playback",
        chatSettings: "Chat",
        showAvatars: "Show avatars in messages",
        showTimestamps: "Show timestamps",
        reduceAnimations: "Reduce animations",
        settingsNote: "Settings are stored on this device only.<br>Ctrl + / — chats · Esc — close panels",
        loading: "Loading…",
        connecting: "Connecting…",
        online: "Online",
        offline: "Offline",
        connectionLost: "Connection lost — reconnecting…",
        regenerateFailed: "Regeneration did not start. Try again.",
        turnBusy: "Please wait for the current reply to finish",
        selectCharacter: "Select a character",
        copy: "Copy",
        copied: "Copied to clipboard",
        copyFailed: "Failed to copy",
        edit: "Edit",
        regenerate: "Regenerate",
        regenerating: "Regenerating...",
        delete: "Delete",
        rename: "Rename",
        newChat: "New chat",
        chatName: "Chat name",
        chatCreateFailed: "Could not create chat",
        chatRenameFailed: "Could not rename chat",
        chatDeleteFailed: "Could not delete chat",
        deleteChatConfirm: "Delete chat \"{name}\"?",
        cancel: "Cancel",
        save: "Save",
        saveFailed: "Failed to save changes",
        deletePrompt: "Delete this message?",
        thoughts: "Thoughts",
        toggleThoughts: "Toggle thoughts",
        hideThoughts: "Hide thoughts",
        showThoughts: "Show thoughts",
        copyThoughts: "Copy thoughts",
        prevVariant: "Previous variant",
        nextVariant: "Next variant",
        responseOf: "Response {current} of {total}",
        noMoreVariants: "No other variants",
        variantSwitchFailed: "Failed to switch variant",
        clearChatPrompt: "Clear current conversation history?",
        chatCleared: "Conversation with {name} cleared.",
        clearChatFailed: "Failed to clear conversation",
        failedVRM: "VRM model failed to load",
        noExpressions: "No expressions in this model",
        noAnimations: "No animations found",
        noAnimFor: "No animation for \"{name}\"",
        failedExp: "Expression \"{name}\" failed",
        tabChats: "Chats",
        tabCharacters: "Characters",
        tabStage: "Stage",
        tabSettings: "Settings",
        modalOk: "OK",
        modalCancel: "Cancel",
        modalDeleteTitle: "Delete?",
        connTimeout: "Server is not responding (12s timeout).",
        connTimeoutHint: "Same Wi-Fi, VPN OFF on the phone, proxy OFF for local addresses, the OS firewall allows the port, and the link IP matches the PC's LAN address.",
        connFailed: "Connection failed",
        newChatTitle: "New chat",
        newChatPlaceholder: "Chat name",
        emotions: {
            admiration: "Admiration",
            amusement: "Amusement",
            anger: "Anger",
            annoyance: "Annoyance",
            approval: "Approval",
            caring: "Caring",
            confusion: "Confusion",
            curiosity: "Curiosity",
            desire: "Desire",
            disappointment: "Disappointment",
            disapproval: "Disapproval",
            disgust: "Disgust",
            embarrassment: "Embarrassment",
            excitement: "Excitement",
            fear: "Fear",
            gratitude: "Gratitude",
            grief: "Grief",
            love: "Love",
            nervousness: "Nervousness",
            neutral: "Neutral",
            optimism: "Optimism",
            pride: "Pride",
            realization: "Realization",
            relief: "Relief",
            remorse: "Remorse",
            surprise: "Surprise",
            joy: "Joy",
            sadness: "Sadness"
        }
    },
    ru: {
        chatsTooltip: "Список чатов (Ctrl + /)",
        stageTooltip: "Визуализация персонажа",
        charactersTooltip: "Выбор персонажа",
        settingsTooltip: "Настройки",
        scrollDownTooltip: "Вниз",
        emotionsTooltip: "Эмоции и анимации",
        stageTitle: "Сцена — Эмоции и Анимации",
        emotionsHeader: "Эмоции",
        animationsHeader: "Анимации",
        thinking: "Думает...",
        stopTooltip: "Остановить генерацию",
        inputPlaceholder: "Напишите сообщение...",
        sendTooltip: "Отправить сообщение (Enter)",
        chatsDrawerTitle: "Чаты",
        charactersDrawerTitle: "Персонажи",
        searchPlaceholder: "Поиск персонажей…",
        settingsDrawerTitle: "Настройки",
        language: "Язык",
        accentColor: "Цвет акцента",
        appearance: "Внешний вид",
        oledBlack: "OLED чёрный фон",
        textSize: "Размер текста",
        chatWidth: "Ширина колонки чата",
        narrow: "Узкая",
        wide: "Широкая",
        wallpaperDim: "Затемнение обоев",
        brighter: "Светлее",
        darker: "Темнее",
        stage: "Сцена",
        mobileStageHeight: "Высота сцены на мобильных",
        collapseStage: "Свернуть сцену сейчас",
        sound: "Звук",
        messageSounds: "Звуки сообщений",
        voicePlayback: "Озвучка реплик",
        chatSettings: "Чат",
        showAvatars: "Показывать аватары в сообщениях",
        showTimestamps: "Показывать время сообщений",
        reduceAnimations: "Уменьшить анимации",
        settingsNote: "Настройки сохраняются только на этом устройстве.<br>Ctrl + / — чаты · Esc — закрыть панели",
        loading: "Загрузка…",
        connecting: "Подключение…",
        online: "В сети",
        offline: "Не в сети",
        connectionLost: "Соединение потеряно — переподключение…",
        regenerateFailed: "Перегенерация не началась. Попробуйте ещё раз.",
        turnBusy: "Дождитесь завершения текущего ответа",
        selectCharacter: "Выберите персонажа",
        copy: "Копировать",
        copied: "Скопировано в буфер обмена",
        copyFailed: "Не удалось скопировать",
        edit: "Редактировать",
        regenerate: "Перегенерировать",
        regenerating: "Перегенерация…",
        delete: "Удалить",
        rename: "Переименовать",
        newChat: "Новый чат",
        chatName: "Название чата",
        chatCreateFailed: "Не удалось создать чат",
        chatRenameFailed: "Не удалось переименовать чат",
        chatDeleteFailed: "Не удалось удалить чат",
        deleteChatConfirm: "Удалить чат «{name}»?",
        cancel: "Отмена",
        save: "Сохранить",
        saveFailed: "Не удалось сохранить изменения",
        deletePrompt: "Удалить это сообщение?",
        thoughts: "Мысли",
        toggleThoughts: "Показать/скрыть мысли",
        hideThoughts: "Скрыть мысли",
        showThoughts: "Показать мысли",
        copyThoughts: "Скопировать мысли",
        prevVariant: "Предыдущий вариант",
        nextVariant: "Следующий вариант",
        responseOf: "Ответ {current} из {total}",
        noMoreVariants: "Нет других вариантов",
        variantSwitchFailed: "Не удалось переключить вариант",
        clearChatPrompt: "Очистить историю текущего диалога?",
        chatCleared: "Диалог с {name} очищен.",
        clearChatFailed: "Не удалось очистить диалог",
        failedVRM: "Не удалось загрузить VRM модель",
        noExpressions: "В этой модели нет эмоций",
        noAnimations: "Анимации не найдены",
        noAnimFor: "Нет анимации для \"{name}\"",
        failedExp: "Эмоция \"{name}\" не сработала",
        tabChats: "Чаты",
        tabCharacters: "Персонажи",
        tabStage: "Сцена",
        tabSettings: "Настройки",
        modalOk: "ОК",
        modalCancel: "Отмена",
        modalDeleteTitle: "Удалить?",
        connTimeout: "Сервер не отвечает (таймаут 12 с).",
        connTimeoutHint: "Та же Wi-Fi сеть, VPN на телефоне ВЫКЛ, прокси для локальных адресов ВЫКЛ, брандмауэр ОС разрешает порт, IP в ссылке совпадает с LAN-адресом компьютера.",
        connFailed: "Не удалось подключиться",
        newChatTitle: "Новый чат",
        newChatPlaceholder: "Название чата",
        emotions: {
            admiration: "Восхищение",
            amusement: "Веселье",
            anger: "Гнев",
            annoyance: "Раздражение",
            approval: "Одобрение",
            caring: "Забота",
            confusion: "Замешательство",
            curiosity: "Любопытство",
            desire: "Желание",
            disappointment: "Разочарование",
            disapproval: "Неодобрение",
            disgust: "Отвращение",
            embarrassment: "Смущение",
            excitement: "Восторг",
            fear: "Страх",
            gratitude: "Благодарность",
            grief: "Горе",
            love: "Любовь",
            nervousness: "Нервозность",
            neutral: "Спокойствие",
            optimism: "Оптимизм",
            pride: "Гордость",
            realization: "Осознание",
            relief: "Облегчение",
            remorse: "Раскаяние",
            surprise: "Удивление",
            joy: "Радость",
            sadness: "Грусть"
        }
    }
};
function t(key, params = {}) {
    const lang = settings.lang === 'ru' ? 'ru' : 'en';
    let text = (I18N[lang] && I18N[lang][key]) || I18N.en[key] || key;
    for (const [k, v] of Object.entries(params)) {
        text = text.replace(new RegExp(`\\{${k}\\}`, 'g'), v);
    }
    return text;
}

function emotionLabel(emotion) {
    const raw = String(emotion || '').trim();
    const key = raw.toLowerCase();
    if (!key) return '';
    const lang = settings.lang === 'ru' ? 'ru' : 'en';
    const labels = (I18N[lang] && I18N[lang].emotions) || I18N.en.emotions;
    return labels[key] || raw;
}

function refreshEmotionBadges() {
    document.querySelectorAll('.bubble-emotion-badge').forEach((badge) => {
        const label = badge.querySelector('.bubble-emotion-label');
        if (label) label.textContent = emotionLabel(badge.dataset.emotion || '');
    });
}

function applyTranslations() {
    document.querySelectorAll('[data-i18n]').forEach(el => {
        const k = el.dataset.i18n;
        const val = t(k);
        if (val) el.innerHTML = val;
    });
    document.querySelectorAll('[data-i18n-title]').forEach(el => {
        const k = el.dataset.i18nTitle;
        const val = t(k);
        if (val) el.title = val;
    });
    document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
        const k = el.dataset.i18nPlaceholder;
        const val = t(k);
        if (val) el.placeholder = val;
    });
    const langSelect = document.getElementById('lang-select');
    if (langSelect) langSelect.value = settings.lang === 'ru' ? 'ru' : 'en';
    refreshEmotionBadges();
}

function hexToRgb(hex) {
    const m = hex.replace('#', '');
    const v = m.length === 3 ? m.split('').map(c => c + c).join('') : m;
    const n = parseInt(v, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function applySettings() {
    const root = document.documentElement;
    root.dataset.accent = settings.accent;
    if (settings.accent === 'custom') {
        const [r, g, b] = hexToRgb(settings.accentCustom);
        root.style.setProperty('--accent', settings.accentCustom);
        root.style.setProperty('--accent-soft', `rgba(${r},${g},${b},.14)`);
        root.style.setProperty('--accent-border', `rgba(${r},${g},${b},.45)`);
        root.style.setProperty('--accent-text', settings.accentCustom);
        root.style.setProperty('--user-bubble',
            `linear-gradient(135deg, rgba(${r},${g},${b},.16), rgba(${r},${g},${b},.09))`);
    } else {
        root.style.removeProperty('--accent');
        root.style.removeProperty('--accent-soft');
        root.style.removeProperty('--accent-border');
        root.style.removeProperty('--accent-text');
        root.style.removeProperty('--user-bubble');
    }

    root.dataset.oled = settings.oled ? '1' : '0';
    root.style.setProperty('--font-scale', settings.fontScale / 100);
    root.style.setProperty('--bg-dim', settings.dim / 100);
    root.style.setProperty('--chat-width', settings.chatWidth / 100);
    root.style.setProperty('--stage-h', settings.stageHeight + 'vh');

    document.body.classList.toggle('no-avatars', !settings.avatars);
    document.body.classList.toggle('no-timestamps', !settings.timestamps);
    document.body.classList.toggle('reduce-motion', settings.reduceMotion);
    document.body.classList.toggle('stage-collapsed', settings.stageCollapsed);

    const $ = id => document.getElementById(id);
    if ($('font-scale')) $('font-scale').value = settings.fontScale;
    if ($('dim-range')) $('dim-range').value = settings.dim;
    if ($('chatwidth-range')) $('chatwidth-range').value = settings.chatWidth;
    if ($('stageheight-range')) $('stageheight-range').value = settings.stageHeight;
    if ($('sound-toggle')) $('sound-toggle').checked = settings.sound;
    if ($('tts-toggle')) $('tts-toggle').checked = settings.tts;
    if ($('avatars-toggle')) $('avatars-toggle').checked = settings.avatars;
    if ($('timestamps-toggle')) $('timestamps-toggle').checked = settings.timestamps;
    if ($('motion-toggle')) $('motion-toggle').checked = settings.reduceMotion;
    if ($('oled-toggle')) $('oled-toggle').checked = settings.oled;
    if ($('collapse-stage-toggle')) $('collapse-stage-toggle').checked = settings.stageCollapsed;
    if ($('accent-custom')) $('accent-custom').value = settings.accentCustom;
    document.querySelectorAll('.accent-swatch').forEach(s => {
        s.classList.toggle('selected', s.dataset.accent === settings.accent);
    });
    applyTranslations();
}

function escapeHtml(s) {
    return String(s ?? "").replace(/[&<>"']/g, c => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
}

function extractThoughtsAndEmotion(rawText) {
    if (!rawText) return { thought: '', cleanText: '', emotion: null };

    let thought = '';
    let cleanText = rawText;

    const thinkRegex = /<\s*(?:think(?:ing)?|thoughts?|reasoning)\s*>([\s\S]*?)<\s*\/\s*(?:think(?:ing)?|thoughts?|reasoning)\s*>/i;
    const match = cleanText.match(thinkRegex);
    if (match) {
        thought = match[1].trim();
        cleanText = cleanText.replace(match[0], '').trim();
    } else {
        const bracketRegex = /\[Thinking:\s*([\s\S]*?)\]/i;
        const bracketMatch = cleanText.match(bracketRegex);
        if (bracketMatch) {
            thought = bracketMatch[1].trim();
            cleanText = cleanText.replace(bracketMatch[0], '').trim();
        }
    }

    const emotionTagRegex = /\[(admiration|amusement|anger|annoyance|approval|caring|confusion|curiosity|desire|disappointment|disapproval|disgust|embarrassment|excitement|fear|gratitude|grief|love|nervousness|neutral|optimism|pride|realization|relief|remorse|surprise|joy|sadness)\]/i;
    let emotion = null;
    const emotMatch = cleanText.match(emotionTagRegex);
    if (emotMatch) {
        emotion = emotMatch[1].toLowerCase();
        cleanText = cleanText.replace(emotMatch[0], '').trim();
    }

    return { thought, cleanText, emotion };
}

const SAFE_HTML_TAGS = new Set([
    'button', 'div', 'span', 'a', 'b', 'blockquote', 'br', 'code', 'del', 'em', 'h1', 'h2', 'h3', 'h4',
    'h5', 'h6', 'hr', 'i', 'img', 'li', 'ol', 'p', 'pre', 's', 'strong',
    'table', 'tbody', 'td', 'th', 'thead', 'tr', 'u', 'ul'
]);
const SAFE_HTML_ATTRS = {
    button: new Set(['type', 'data-sow-copy']),
    div: new Set(['data-sow-code']),
    span: new Set(['class']),
    a: new Set(['href', 'title']),
    img: new Set(['src', 'alt', 'title', 'width', 'height']),
    code: new Set(['class']),
    ol: new Set(['start']),
    td: new Set(['colspan', 'rowspan']),
    th: new Set(['colspan', 'rowspan'])
};
const BLOCKED_HTML_TAGS = 'script,style,iframe,object,embed,link,meta,base,form,input,textarea,select,option,svg,math,template,noscript';

function isSafeUrl(value, allowImageData) {
    const url = String(value || '').trim();
    if (!url) return false;
    if (/^(https?:|mailto:|#|\/|\.\/|\.\.\/)/i.test(url)) return true;
    if (allowImageData && /^data:image\/(png|jpe?g|gif|webp|avif|svg\+xml);/i.test(url)) return true;
    return false;
}

function sanitizeHtml(html) {
    const tpl = document.createElement('template');
    tpl.innerHTML = String(html || '');
    tpl.content.querySelectorAll(BLOCKED_HTML_TAGS).forEach((el) => el.remove());

    const elements = Array.from(tpl.content.querySelectorAll('*')).reverse();
    for (const el of elements) {
        if (!el.parentNode) continue;
        const tag = el.tagName.toLowerCase();
        if (!SAFE_HTML_TAGS.has(tag)) {
            el.replaceWith(...Array.from(el.childNodes));
            continue;
        }
        const allowedAttrs = SAFE_HTML_ATTRS[tag] || new Set();
        for (const attr of Array.from(el.attributes)) {
            const name = attr.name.toLowerCase();
            if (name !== 'style' && !allowedAttrs.has(name)) {
                el.removeAttribute(attr.name);
                continue;
            }
            if (name === 'href' && !isSafeUrl(attr.value, false)) {
                el.removeAttribute('href');
            }
            if (name === 'src' && !isSafeUrl(attr.value, true)) {
                el.removeAttribute('src');
            }
            if (tag === 'code' && name === 'class' && !/^language-[\w+#.-]+$/.test(attr.value)) {
                el.removeAttribute('class');
            }
        }
        if (tag === 'a' && el.getAttribute('href')) {
            el.setAttribute('target', '_blank');
            el.setAttribute('rel', 'noopener noreferrer');
        }
        if (tag === 'img' && !el.getAttribute('src')) {
            el.remove();
        }
    }
    return tpl.innerHTML;
}

function resolveUserName(text, name = userName) {
    return text.replace(/\{\{\s*user\s*\}\}/gi, () => name);
}

function formatMessageContent(text) {
    const html = renderChatMarkdown(text, { copy: t("copy"), copied: t("copied") });
    return sanitizeHtml(resolveUserName(html, escapeHtml(userName)));
}

document.addEventListener("click", async (event) => {
    const button = event.target.closest?.("button[data-sow-copy]");
    const code = button?.closest("[data-sow-code]")?.querySelector("pre");
    if (!code) return;
    try {
        await navigator.clipboard.writeText(code.textContent);
        showToast(t("copied"));
    } catch {
        const range = document.createRange();
        range.selectNodeContents(code);
        const selection = window.getSelection();
        selection?.removeAllRanges();
        selection?.addRange(range);
        showToast(t("copyFailed"));
    }
});

let audioCtx = null;
function playPop(forUser = false) {
    if (!settings.sound) return;
    try {
        audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(forUser ? 620 : 880, audioCtx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(forUser ? 440 : 1180, audioCtx.currentTime + 0.08);
        gain.gain.setValueAtTime(0.06, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 0.16);
        osc.connect(gain).connect(audioCtx.destination);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.18);
    } catch (e) {   }
}

function showToast(text, ms = 2600) {
    const c = document.getElementById('toast-container');
    if (!c) return;
    const t = document.createElement('div');
    t.className = 'toast';
    t.textContent = text;
    c.appendChild(t);
    setTimeout(() => { t.style.opacity = '0'; t.style.transition = 'opacity .3s'; }, ms - 300);
    setTimeout(() => t.remove(), ms);
}

// Styled modal replacing native prompt()/confirm() (blocking, unstyled on
// mobile). Resolves input string / true / null on cancel.
// opts: { title, inputValue?, placeholder?, okLabel?, danger? }
function showModal(opts = {}) {
    return new Promise((resolve) => {
        const root = document.getElementById('modal-root');
        if (!root) { resolve(null); return; }
        const overlay = document.createElement('div');
        overlay.className = 'modal-overlay';
        const card = document.createElement('div');
        card.className = 'modal-card';
        card.setAttribute('role', 'dialog');
        card.setAttribute('aria-modal', 'true');
        const title = document.createElement('h3');
        title.textContent = opts.title || '';
        card.appendChild(title);
        let input = null;
        if (opts.inputValue !== undefined) {
            input = document.createElement('input');
            input.type = 'text';
            input.value = opts.inputValue || '';
            if (opts.placeholder) input.placeholder = opts.placeholder;
            if (opts.maxlength) input.maxLength = opts.maxlength;
            card.appendChild(input);
        }
        const actions = document.createElement('div');
        actions.className = 'modal-actions';
        const cancelBtn = document.createElement('button');
        cancelBtn.type = 'button';
        cancelBtn.textContent = t("modalCancel");
        const okBtn = document.createElement('button');
        okBtn.type = 'button';
        okBtn.textContent = opts.okLabel || t("modalOk");
        if (opts.danger) okBtn.classList.add('danger');
        else okBtn.classList.add('primary');
        actions.appendChild(cancelBtn);
        actions.appendChild(okBtn);
        card.appendChild(actions);
        overlay.appendChild(card);
        root.appendChild(overlay);
        const done = (val) => {
            overlay.remove();
            document.removeEventListener('keydown', onKey, true);
            resolve(val);
        };
        const onKey = (e) => {
            if (e.key === 'Escape') { e.stopPropagation(); done(opts.inputValue !== undefined ? null : false); }
            else if (e.key === 'Enter' && input) { done(input.value); }
        };
        document.addEventListener('keydown', onKey, true);
        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) done(opts.inputValue !== undefined ? null : false);
        });
        cancelBtn.onclick = () => done(opts.inputValue !== undefined ? null : false);
        okBtn.onclick = () => done(input ? input.value : true);
        if (input) { input.focus(); input.select(); }
        else okBtn.focus();
    });
}

let audioQueue = [];
let isPlayingAudio = false;

const chatContainer      = document.getElementById('chat-container');
const charAvatarElement  = document.getElementById('char-avatar');
const statusTextElement  = document.getElementById('status-text');
const statusDotElement   = document.getElementById('status-dot');
const typingIndicator    = document.getElementById('typing-indicator');
const msgInput           = document.getElementById('msg-input');
const sendBtn            = document.getElementById('send-btn');
const stopBtn            = document.getElementById('stop-btn');
const menuBtn            = document.getElementById('menu-btn');
const characterGrid      = document.getElementById('character-grid');
const chatsList          = document.getElementById('chats-list');
const variablesBar       = document.getElementById('variables-bar');
const scrollBottomBtn    = document.getElementById('scroll-bottom-btn');
const drawerOverlay      = document.getElementById('drawer-overlay');
const avatarContainer    = document.getElementById('avatar-container') || document.getElementById('stage-sidebar');
const avatarCanvas       = document.getElementById('avatar-canvas');
const avatarImage        = document.getElementById('avatar-image');
const stageToggleFab     = document.getElementById('stage-fab');
const stagePanel         = document.getElementById('stage-panel');
const stageToggleBtn     = document.getElementById('stage-toggle-btn');
const newChatBtn         = document.getElementById('new-chat-btn');
const charNameElement    = document.getElementById('char-name');

function updateStatus(text, isOnline) {
    if (statusTextElement) {
        statusTextElement.innerText = text;
        statusTextElement.className = isOnline ? 'status-subtitle status-online' : 'status-subtitle status-offline';
    }
    if (statusDotElement) {
        statusDotElement.className = isOnline ? 'status-dot status-online' : 'status-dot status-offline';
    }
}

let drawerReturnFocus = null;
function openDrawer(id) {
    closeDrawers();
    const d = document.getElementById(id);
    if (d) {
        drawerReturnFocus = document.activeElement;
        d.classList.add('open');
        const focusable = d.querySelector('button, input, select, textarea, [tabindex]:not([tabindex="-1"])');
        if (focusable) setTimeout(() => focusable.focus(), 30);
    }
    drawerOverlay.classList.remove('hidden');
    try {
        if (id === 'chats-drawer') setActiveTab('chats');
        else if (id === 'characters-drawer') setActiveTab('characters');
        else if (id === 'settings-drawer') setActiveTab('settings');
    } catch (_) {}
}
function closeDrawers() {
    document.querySelectorAll('.drawer').forEach(d => d.classList.remove('open'));
    drawerOverlay.classList.add('hidden');
    try {
        const sb = document.getElementById('avatar-container');
        if (sb && !sb.classList.contains('hidden') && window.matchMedia &&
            window.matchMedia('(max-width: 768px)').matches) setActiveTab('stage');
        else setActiveTab('');
    } catch (_) {}
    if (drawerReturnFocus && typeof drawerReturnFocus.focus === 'function') {
        try { drawerReturnFocus.focus(); } catch (_) {}
    }
    drawerReturnFocus = null;
}
drawerOverlay.addEventListener('click', closeDrawers);
document.querySelectorAll('[data-close]').forEach(btn => {
    btn.addEventListener('click', closeDrawers);
});
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { closeDrawers(); return; }
    if (e.key !== 'Tab') return;
    const drawer = document.querySelector('.drawer.open');
    if (!drawer) return;
    const focusables = Array.from(drawer.querySelectorAll('button, input, select, textarea, [tabindex]:not([tabindex="-1"])'))
        .filter((el) => !el.disabled && el.offsetParent !== null);
    if (!focusables.length) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
    }
});

let currentAvatarMode = "Nothing";

let threeScene = null;
let threeRenderer = null;
let threeCamera = null;
let currentVrm = null;
let currentMixer = null;
let clock = null;
let lookAtTarget = null;
let targetMouseX = 0;
let targetMouseY = 0;
let jitterX = 0;
let jitterY = 0;
let idleExpressionTime = 0;
let orbitControls = null;
let vrmAnimateRunning = false;
let vrmIdleAction = null;
let vrmCurrentAction = null;
let vrmEmotionBusyUntil = 0;
let vrmLoadToken = 0;
const vrmClipCache = new Map();
let resizeObserver = null;
let vrmMouseHandler = null;
let blinkToken = 0;
let blinkTimer = null;
let blinkResetTimer = null;

function teardownStage() {
    // Images-only stage: just reset DOM visibility. No PIXI/three.js state.
    blinkToken += 1;
    if (blinkTimer) { clearTimeout(blinkTimer); blinkTimer = null; }
    if (blinkResetTimer) { clearTimeout(blinkResetTimer); blinkResetTimer = null; }
    currentVrm = null;
    if (resizeObserver) { resizeObserver.disconnect(); resizeObserver = null; }

    avatarContainer?.classList.add('hidden');
    avatarCanvas?.classList.add('hidden');
    avatarImage?.classList.add('hidden');
    stagePanel?.classList.add('hidden');
}

function getFreshCanvas() {
    let canvas = document.getElementById('avatar-canvas');
    const container = document.getElementById('avatar-container') || avatarContainer;
    if (!container) return canvas;
    if (canvas) {
        canvas.remove();
    }
    const fresh = document.createElement('canvas');
    fresh.id = 'avatar-canvas';
    container.insertBefore(fresh, container.firstChild);
    avatarCanvas = fresh;
    return fresh;
}

function watchStageResize(targetEl, onResize) {
    if (!targetEl || !window.ResizeObserver) return;
    resizeObserver = new ResizeObserver(() => onResize());
    resizeObserver.observe(targetEl);
}

// Web client renders images/GIFs only. Desktop 3D/avatar modes are
// intentionally never initialized here, regardless of the desktop visual mode.
async function loadAvatar(charName) {
    if (!charName || charName === "None") {
        if (avatarContainer) avatarContainer.classList.add('hidden');
        return;
    }
    try {
        const chatQuery = currentChatId ? `?chat_id=${encodeURIComponent(currentChatId)}` : '';
        const resp = await authFetch(`/api/avatar_config/${encodeURIComponent(charName)}${chatQuery}`);
        const nextConfig = await resp.json();
        const unchanged = JSON.stringify(nextConfig) === JSON.stringify(avatarConfig);
        const stillMounted = Boolean(avatarImage && avatarImage.getAttribute('src'));
        if (unchanged && stillMounted && !avatarContainer?.classList.contains('hidden')) {
            return;
        }
        window.__lastWebEmotion = null;
        teardownStage();
        stageUserHidden = false;
        avatarConfig = nextConfig;
        // Force image mode in web: ignore desktop 3D/avatar modes.
        currentAvatarMode = "Expressions Images";
        if (avatarContainer) avatarContainer.classList.remove('hidden');
        if (avatarImage) avatarImage.classList.remove('hidden');
        if (avatarCanvas) avatarCanvas.classList.add('hidden');
        showEmotionImage(avatarConfig.current_emotion || 'neutral');
    } catch (e) {
        console.error("Failed to load avatar config:", e);
    }
}

function currentEmotion() {
    return window.__lastWebEmotion || null;
}

// VRM is desktop-only. Web keeps images/GIFs. Stub retained so old
// cached callers degrade gracefully instead of throwing.
async function initVRM(canvas, modelUrl) {
    showEmotionImage(window.__lastWebEmotion || avatarConfig.current_emotion || 'neutral');
    return;
    const THREE                                 = await import('three');
    const { GLTFLoader }                        = await import('three/addons/loaders/GLTFLoader.js');
    const { OrbitControls }                     = await import('three/addons/controls/OrbitControls.js');
    const { VRMLoaderPlugin, VRMUtils, VRMLookAt } = await import('@pixiv/three-vrm');

    const container = canvas.parentElement;
    const W = container.clientWidth  || 400;
    const H = container.clientHeight || 600;

    threeRenderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    threeRenderer.setSize(W, H);
    threeRenderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    if ('outputColorSpace' in threeRenderer && THREE.SRGBColorSpace) {
        threeRenderer.outputColorSpace = THREE.SRGBColorSpace;
    }
    threeRenderer.shadowMap.enabled = true;

    threeCamera = new THREE.PerspectiveCamera(30.0, W / H, 0.1, 20.0);
    threeCamera.position.set(0.0, 1.4, 2.0);

    threeScene = new THREE.Scene();

    threeScene.add(new THREE.AmbientLight(0xffffff, 0.6));
    const directionalLight = new THREE.DirectionalLight(0xffffff, Math.PI);
    directionalLight.position.set(1.0, 1.0, 1.0).normalize();
    threeScene.add(directionalLight);

    lookAtTarget = new THREE.Object3D();
    threeCamera.add(lookAtTarget);
    threeScene.add(threeCamera);

    orbitControls = new OrbitControls(threeCamera, threeRenderer.domElement);
    orbitControls.screenSpacePanning = true;
    orbitControls.target.set(0.0, 1.0, 0.0);
    orbitControls.update();

    function installSmoothLookAt(vrm) {
        if (!vrm || !vrm.lookAt) return;
        try {
            class VRMSmoothLookAt extends VRMLookAt {
                constructor(humanoid, applier) {
                    super(humanoid, applier);
                    this.smoothFactor = 10.0;
                    this.yawLimit   = 45.0;
                    this.pitchLimit = 45.0;
                    this._yawDamped   = 0.0;
                    this._pitchDamped = 0.0;
                    this._v3A         = new THREE.Vector3();
                }
                update(delta) {
                    if (this.target && this.autoUpdate) {
                        this.lookAt(this.target.getWorldPosition(this._v3A));
                        if (Math.abs(this._yaw) > this.yawLimit ||
                            Math.abs(this._pitch) > this.pitchLimit) {
                            this._yaw = 0.0; this._pitch = 0.0;
                        }
                        const k = 1.0 - Math.exp(-this.smoothFactor * delta);
                        this._yawDamped   += (this._yaw   - this._yawDamped)   * k;
                        this._pitchDamped += (this._pitch - this._pitchDamped) * k;
                        this.applier.applyYawPitch(this._yawDamped, this._pitchDamped);
                        this._needsUpdate = false;
                    }
                    if (this._needsUpdate) {
                        this._needsUpdate = false;
                        this.applier.applyYawPitch(this._yaw, this._pitch);
                    }
                }
            }
            if (vrm.humanoid && vrm.lookAt.applier) {
                const smooth = new VRMSmoothLookAt(vrm.humanoid, vrm.lookAt.applier);
                smooth.copy(vrm.lookAt);
                vrm.lookAt = smooth;
            }
            vrm.lookAt.target = threeCamera;
        } catch (e) {
            console.warn("[VRM] smooth look-at unavailable, using default:", e);
            try {
                if (vrm.lookAt) vrm.lookAt.target = threeCamera;
            } catch (_) {}
        }
    }

    const loader = new GLTFLoader();
    loader.register(parser => new VRMLoaderPlugin(parser));

    loader.load(
        modelUrl,
        (gltf) => {
            currentVrm = gltf.userData.vrm;
            if (!currentVrm) {
                console.error("[VRM] No VRM in GLTF user data");
                showToast("VRM model format error");
                return;
            }

            try {
                VRMUtils.removeUnnecessaryVertices(gltf.scene);
                VRMUtils.combineSkeletons(gltf.scene);
                VRMUtils.combineMorphs(currentVrm);
            } catch (e) {
                console.warn("[VRM] Optimization skipped:", e);
            }

            gltf.scene.traverse(obj => {
                obj.frustumCulled = false;
            });

            if (currentVrm.lookAt) {
                installSmoothLookAt(currentVrm);
            }
            threeScene.add(currentVrm.scene);
            try {
                VRMUtils.rotateVRM0(currentVrm);
            } catch (e) {
                console.warn("[VRM] rotateVRM0 error:", e);
            }

            if (currentVrm.humanoid) {
                try {
                    const headNode = currentVrm.humanoid.getNormalizedBoneNode('head');
                    if (headNode) {
                        const headPos = new THREE.Vector3();
                        headNode.getWorldPosition(headPos);
                        orbitControls.target.copy(headPos);
                        threeCamera.position.set(headPos.x, headPos.y + 0.1, headPos.z + 1.2);
                        orbitControls.update();
                    }
                } catch (_) {}
            }

            currentMixer = new THREE.AnimationMixer(currentVrm.scene);

            loadVrmAnimation(withToken('/vrm/expressions/neutral.fbx'), true)
                .then(() => renderStagePanel())
                .catch(e => {
                    console.warn("[VRM] idle animation skipped:", e);
                    renderStagePanel();
                });

            startBlinking();
            console.log("[VRM] Model loaded successfully");

            watchStageResize(container, () => {
                if (!threeRenderer || !threeCamera) return;
                const nW = container.clientWidth;
                const nH = container.clientHeight;
                if (!nW || !nH) return;
                threeCamera.aspect = nW / nH;
                threeCamera.updateProjectionMatrix();
                threeRenderer.setSize(nW, nH);
            });
            stageToggleFab?.classList.remove('hidden');
        },
        (progress) => {
            if (progress.total > 0) {
                const pct = Math.round(progress.loaded / progress.total * 100);
                console.log(`[VRM] Loading model… ${pct}%`);
            }
        },
        (error) => {
            console.error("[VRM] Load error:", error);
            showToast(t("failedVRM"));
        }
    );

    if (vrmMouseHandler) document.removeEventListener('mousemove', vrmMouseHandler);
    vrmMouseHandler = (e) => {
        targetMouseX =  (e.clientX / window.innerWidth)  * 2 - 1;
        targetMouseY = -(e.clientY / window.innerHeight) * 2 + 1;
    };
    document.addEventListener('mousemove', vrmMouseHandler);

    const myBlinkToken = blinkToken;
    function startBlinking() {
        if (!currentVrm || !currentVrm.expressionManager) return;
        const delay = 2000 + Math.random() * 6000;
        blinkTimer = setTimeout(() => {
            if (myBlinkToken !== blinkToken || !currentVrm || !currentVrm.expressionManager) return;
            const duration = 80 + Math.random() * 120;
            currentVrm.expressionManager.setValue('blink', 1.0);
            blinkResetTimer = setTimeout(() => {
                if (myBlinkToken === blinkToken && currentVrm && currentVrm.expressionManager) {
                    currentVrm.expressionManager.setValue('blink', 0.0);
                }
            }, duration);
            startBlinking();
        }, delay);
    }

    clock = new THREE.Clock();
    vrmAnimateRunning = true;

    (function animate() {
        if (!vrmAnimateRunning || !threeRenderer || !threeScene) return;
        requestAnimationFrame(animate);

        const delta = clock.getDelta();

        updateIdleJitter(delta);

        if (lookAtTarget) {
            const time = clock.elapsedTime;
            const breathOffset = Math.sin(time * 1.5) * 0.05;
            const finalTargetX = targetMouseX * 3.0 + jitterX;
            const finalTargetY = targetMouseY * 2.0 + jitterY + breathOffset;
            lookAtTarget.position.x += (finalTargetX - lookAtTarget.position.x) * 5.0 * delta;
            lookAtTarget.position.y += (finalTargetY - lookAtTarget.position.y) * 5.0 * delta;
            lookAtTarget.position.z  = -5.0;
        }

        if (currentMixer) currentMixer.update(delta);
        if (currentVrm)   currentVrm.update(delta);
        if (orbitControls) orbitControls.update();

        threeRenderer.render(threeScene, threeCamera);
    })();
}

function updateIdleJitter(deltaTime) {
    if (performance.now() < vrmEmotionBusyUntil) return;

    idleExpressionTime -= deltaTime;
    if (idleExpressionTime <= 0) {
        idleExpressionTime = 2.0 + Math.random() * 3.0;
        if (Math.random() > 0.4) {
            jitterX = (Math.random() - 0.5) * 1.5;
            jitterY = (Math.random() - 0.5) * 1.0;
        } else {
            jitterX = 0;
            jitterY = 0;
        }
        if (currentVrm && currentVrm.expressionManager) {
            const rand = Math.random();
            currentVrm.expressionManager.setValue('relaxed',  0);
            currentVrm.expressionManager.setValue('surprised', 0);
            if (rand < 0.3) {
                currentVrm.expressionManager.setValue('relaxed', 0.10 + Math.random() * 0.1);
            } else if (rand > 0.9) {
                currentVrm.expressionManager.setValue('surprised', 0.05 + Math.random() * 0.08);
            }
        }
    }
}

async function loadVrmAnimation(url, isIdle = false) {
    // Disabled in web (images/GIFs only).
    return null;
    const THREE = await import('three');
    if (!currentVrm || !currentMixer) return null;

    let clip = vrmClipCache.get(url);
    if (!clip) {
        try {
            const { loadMixamoAnimation } = await import('loadMixamo');
            clip = await loadMixamoAnimation(url, currentVrm);
            if (clip) vrmClipCache.set(url, clip);
        } catch (err) {
            console.warn("[VRM] Optional Mixamo animation loader unavailable, skipping animation:", err);
            return null;
        }
    }
    if (!clip) return null;

    const action = currentMixer.clipAction(clip);
    action.reset();
    if (isIdle) {
        action.loop = THREE.LoopRepeat;
        action.clampWhenFinished = false;
        vrmIdleAction = action;
    } else {
        action.loop = THREE.LoopOnce;
        action.clampWhenFinished = true;
    }

    if (vrmCurrentAction && vrmCurrentAction !== action) {
        action.crossFadeFrom(vrmCurrentAction, 0.3, true);
    }
    action.play();
    vrmCurrentAction = action;

    if (!isIdle) {
        const myToken = ++vrmLoadToken;
        vrmEmotionBusyUntil = performance.now() + 15000;
        const onFinish = () => {
            if (myToken !== vrmLoadToken) return;
            vrmEmotionBusyUntil = 0;
            if (vrmIdleAction && vrmCurrentAction && vrmCurrentAction !== vrmIdleAction) {
                try {
                    vrmCurrentAction.crossFadeTo(vrmIdleAction, 0.3, true);
                    vrmIdleAction.reset().play();
                } catch (e) {
                    vrmIdleAction.reset().play();
                }
                vrmCurrentAction = vrmIdleAction;
            }
            currentMixer.removeEventListener('finished', onFinish);
        };
        currentMixer.addEventListener('finished', onFinish);
    }
    return action;
}

function showEmotionImage(emotion) {
    if (!currentCharacter) return;
    const emot = emotion || 'neutral';
    const baseUrl = avatarConfig?.emotion_url || `/api/emotion_image/${encodeURIComponent(currentCharacter)}`;
    const url = withToken(`${baseUrl}?emotion=${encodeURIComponent(emot)}`);

    if (!stageUserHidden) {
        if (avatarContainer) avatarContainer.classList.remove('hidden');
        if (avatarImage) avatarImage.classList.remove('hidden');
        if (avatarCanvas) avatarCanvas.classList.add('hidden');
        stageToggleFab?.classList.remove('hidden');
    }
    if (avatarImage) avatarImage.src = url;
    const exprWrap = document.getElementById('panel-expressions');
    if (exprWrap && !exprWrap.childElementCount) renderStagePanel();
}

if (stageToggleFab && stagePanel) {
    stageToggleFab.onclick = (e) => {
        e.stopPropagation();
        stagePanel.classList.toggle('hidden');
    };
}
document.getElementById('stage-panel-close')?.addEventListener('click', () => {
    stagePanel?.classList.add('hidden');
});

function markActiveChip(containerId, matchFn) {
    const c = document.getElementById(containerId);
    if (!c) return;
    c.querySelectorAll('.l2d-btn').forEach(b =>
        b.classList.toggle('active', !!matchFn(b)));
}

function renderStagePanel() {
    const exprWrap = document.getElementById('panel-expressions');
    const animWrap = document.getElementById('panel-animations');
    const exprSection = document.getElementById('section-expressions');
    const animSection = document.getElementById('section-animations');
    if (!exprWrap || !animWrap) return;
    exprWrap.innerHTML = '';
    animWrap.innerHTML = '';
    // Images/GIFs only: no desktop avatar expressions or VRM motions.
    exprSection?.classList.remove('hidden');
    animSection?.classList.add('hidden');
    renderImageEmotions(exprWrap);
}

function makeChip(label, onClick, title) {
    const btn = document.createElement('button');
    btn.className = 'l2d-btn';
    btn.textContent = label;
    if (title) btn.title = title;
    btn.onclick = onClick;
    return btn;
}

function vrmAvailablePresets() {
    const em = currentVrm?.expressionManager;
    if (!em) return [];
    const out = [];
    ['neutral','happy','angry','sad','relaxed','surprised'].forEach(p => {
        try { if (em.getExpression?.(p) || em.expressions?.has?.(p)) out.push(p); } catch (e) {}
    });
    return out.length ? out : ['neutral'];
}

function renderVrmExpressions(wrap) {
    const presets = vrmAvailablePresets();
    presets.forEach(p => {
        wrap.appendChild(makeChip(p, () => {
            setVrmExpression(p);
            markActiveChip('panel-expressions', b => b.textContent === p);
        }));
    });
}

function renderVrmAnimations(wrap) {
    const grid = document.createElement('div');
    grid.className = 'button-grid';
    grid.id = 'panel-animations-grid';
    STANDARD_EMOTIONS.forEach(emo => {
        grid.appendChild(makeChip(emo, async () => {
            try {
                await loadVrmAnimation(withToken(`/vrm/expressions/${emo}.fbx`), false);
                setVrmPresetForEmotion(emo);
                markActiveChip('panel-animations', b => b.textContent === emo);
            } catch (e) {
                console.warn("[VRM] animation failed:", emo, e);
                showToast(t("noAnimFor", { name: emo }));
            }
        }));
    });
    wrap.appendChild(grid);
}

function renderImageEmotions(wrap) {
    STANDARD_EMOTIONS.forEach(emo => {
        wrap.appendChild(makeChip(emo, () => {
            window.__lastWebEmotion = emo;
            handleAvatarEmotion(emo);
            showEmotionImage(emo);
            markActiveChip('panel-expressions', b => b.textContent === emo);
        }));
    });
}

const VRM_EMOTION_PRESET = {
    anger: 'angry', disapproval: 'angry', annoyance: 'angry', disgust: 'angry',
    admiration: 'happy', amusement: 'happy', approval: 'happy', desire: 'happy',
    gratitude: 'happy', love: 'happy', optimism: 'happy', pride: 'happy', joy: 'happy',
    neutral: 'neutral',
    caring: 'relaxed', relief: 'relaxed',
    disappointment: 'sad', grief: 'sad', remorse: 'sad', sadness: 'sad',
    confusion: 'surprised', curiosity: 'surprised', embarrassment: 'surprised',
    fear: 'surprised', nervousness: 'surprised', realization: 'surprised',
    surprise: 'surprised', excitement: 'surprised',
};

function setVrmExpression(preset) {
    if (!currentVrm?.expressionManager) return;
    const em = currentVrm.expressionManager;
    ['neutral','happy','angry','sad','relaxed','surprised'].forEach(p => {
        try { em.setValue(p, 0); } catch (e) {}
    });
    try { em.setValue(preset, 1.0); } catch (e) {}
}

function setVrmPresetForEmotion(emotion) {
    const preset = VRM_EMOTION_PRESET[emotion] || 'neutral';
    setVrmExpression(preset);
}

// Thin client: emotion always comes from the server (history / message_end /
// emotion_changed / avatar_config). Never synthesize it locally.
function handleAvatarEmotion(emotion) {
    if (!emotion) return;
    const norm = String(emotion).toLowerCase() || 'neutral';
    window.__lastWebEmotion = norm;
    showEmotionImage(norm);
}

function handleAvatarTelemetry(volume) {
    if (currentVrm && currentVrm.expressionManager) {
        try { currentVrm.expressionManager.setValue('aa', volume); } catch (e) {}
    }
}

function applyUserIdentity(config) {
    const previousName = userName;
    userName = (config && config.user_name) || "User";
    userAvatarUrl = (config && config.user_avatar_url) || "";
    const nameEl = document.getElementById('persona-name');
    const avatarEl = document.getElementById('persona-avatar');
    const chipEl = document.getElementById('persona-chip');
    if (nameEl) nameEl.textContent = userName;
    if (chipEl) chipEl.title = userName;
    if (avatarEl) {
        if (userAvatarUrl) {
            avatarEl.onerror = () => {
                avatarEl.onerror = null;
                avatarEl.removeAttribute('src');
                avatarEl.classList.add('hidden');
            };
            avatarEl.src = withToken(userAvatarUrl);
            avatarEl.classList.remove('hidden');
        } else {
            avatarEl.onerror = null;
            avatarEl.removeAttribute('src');
            avatarEl.classList.add('hidden');
        }
    }
    if (previousName !== userName) {
        for (const row of chatContainer.querySelectorAll('.message-row[data-raw-text]')) {
            const raw = row.dataset.rawText;
            if (!/\{\{\s*user\s*\}\}/i.test(raw)) continue;
            const { cleanText, thought } = extractThoughtsAndEmotion(raw);
            const content = row.querySelector('.msg-content');
            const thoughts = row.querySelector('.thought-content');
            if (content) content.innerHTML = formatMessageContent(cleanText);
            if (thoughts) thoughts.innerHTML = formatMessageContent(thought);
        }
    }
    const userBubbles = chatContainer.querySelectorAll('.message-row[data-side="user"]');
    userBubbles.forEach((row) => {
        const author = row.querySelector('.bubble-author');
        if (author) author.textContent = userName;
        const avatar = row.querySelector('.bubble-avatar');
        if (avatar) {
            if (userAvatarUrl) {
                avatar.src = withToken(userAvatarUrl);
                avatar.onerror = null;
            } else {
                avatar.src = USER_AVATAR_PLACEHOLDER;
            }
        }
    });
}

let identityRequest = 0;
async function refreshUserIdentity() {
    const request = ++identityRequest;
    const character = currentCharacter;
    try {
        const resp = await authFetch('/api/config?character=' + encodeURIComponent(character));
        if (!resp.ok) return;
        const config = await resp.json();
        if (request === identityRequest && character === currentCharacter && config.active_character === character) {
            applyUserIdentity(config);
        }
    } catch (e) {
        console.warn("[Config] persona refresh failed:", e);
    }
}

function hidePersonaMenu() {
    const menu = document.getElementById('persona-menu');
    const chip = document.getElementById('persona-chip');
    if (menu) menu.classList.add('hidden');
    if (chip) chip.setAttribute('aria-expanded', 'false');
}

async function loadPersonas() {
    const menu = document.getElementById('persona-menu');
    if (!menu) return;
    try {
        const resp = await authFetch('/api/personas');
        if (!resp.ok) return;
        const data = await resp.json();
        menu.innerHTML = '';
        (data.personas || []).forEach((p) => {
            const item = document.createElement('button');
            item.type = 'button';
            item.className = 'persona-menu-item' + (p.active ? ' active' : '');
            item.setAttribute('role', 'menuitem');
            const avatar = p.avatar_url
                ? `<img src="${withToken(p.avatar_url)}" alt="" data-fallback="1">`
                : `<img src="${USER_AVATAR_PLACEHOLDER}" alt="">`;
            item.innerHTML = `${avatar}<span>${escapeHtml(p.name || p.id)}</span>`;
            const avatarImg = item.querySelector('img');
            if (avatarImg && avatarImg.hasAttribute('data-fallback')) {
                avatarImg.onerror = () => {
                    avatarImg.onerror = null;
                    avatarImg.removeAttribute('data-fallback');
                    avatarImg.src = USER_AVATAR_PLACEHOLDER;
                };
            }
            item.onclick = (e) => {
                e.stopPropagation();
                void switchPersona(p.id);
            };
            menu.appendChild(item);
        });
        if (!menu.childElementCount) {
            menu.innerHTML = `<div class="persona-menu-item">No personas</div>`;
        }
    } catch (e) {
        console.warn("[Persona] load failed:", e);
    }
}

async function switchPersona(personaId) {
    if (!currentCharacter || !personaId) return;
    hidePersonaMenu();
    try {
        const resp = await authFetch('/api/persona/switch', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ character: currentCharacter, persona_id: personaId })
        });
        if (!resp.ok) throw new Error('switch failed');
        await refreshUserIdentity();
    } catch (e) {
        console.warn("[Persona] switch failed:", e);
        showToast("Could not switch persona");
    }
}

async function initPersonaMenu() {
    const chip = document.getElementById('persona-chip');
    const menu = document.getElementById('persona-menu');
    if (!chip || !menu) return;
    chip.addEventListener('click', async (e) => {
        e.stopPropagation();
        const willOpen = menu.classList.contains('hidden');
        if (!willOpen) {
            hidePersonaMenu();
            return;
        }
        await loadPersonas();
        menu.classList.remove('hidden');
        chip.setAttribute('aria-expanded', 'true');
    });
    document.addEventListener('click', (e) => {
        if (!e.target.closest('#persona-chip') && !e.target.closest('#persona-menu')) {
            hidePersonaMenu();
        }
    });
}

async function init() {
    if (typeof marked !== 'undefined' && marked && typeof marked.setOptions === 'function') {
        try { marked.setOptions({ breaks: true, gfm: true }); } catch (e) {}
    }
    applySettings();
    void initPersonaMenu();

    try {
        connectWebSocket();
        setupIntersectionObserver();

        // Phone stuck on "Loading…" forever is almost always network, not auth:
        // firewall drop / VPN tunnel / wrong IP hang without ever resolving.
        // Bound the first fetch so the user gets a readable hint instead.
        const ctrl = new AbortController();
        const cfgTimer = setTimeout(() => { try { ctrl.abort(); } catch (_) {} }, 12000);
        let resp;
        try {
            resp = await authFetch('/api/config', { signal: ctrl.signal });
        } catch (e) {
            clearTimeout(cfgTimer);
            const isAbort = e && (e.name === 'AbortError' || /abort/i.test(String(e.message || '')));
            chatContainer.innerHTML = `<div style="text-align:center;color:var(--text-dim);padding:36px 12px;">` +
                (isAbort
                    ? `${escapeHtml(t("connTimeout"))}<br><br>${escapeHtml(t("connTimeoutHint"))}`
                    : `${escapeHtml(t("connFailed"))}: ${escapeHtml(String((e && e.message) || e))}<br><br>${escapeHtml(t("connTimeoutHint"))}`) +
                `</div>`;
            statusTextElement.innerText = t("offline");
            statusTextElement.className = "status-offline";
            return;
        }
        clearTimeout(cfgTimer);
        if (resp.status === 401) {
            chatContainer.innerHTML = `<div style="text-align:center;color:var(--text-dim);padding:36px 12px;">Access denied. Open the web link from the desktop app again.</div>`;
            statusTextElement.innerText = t("offline");
            statusTextElement.className = "status-offline";
            return;
        }
        const config = await resp.json();
        applyUserIdentity(config);

        await loadCharacters();
        await loadBackground(config);

        // Deep link support: ?character=Millie opens that chat directly.
        // Otherwise prefer the last web-selected character stored on this
        // device, so a phone that always talks to Millie never inherits the
        // desktop's active character (e.g. Kurisu) from /api/config.
        const urlChar = new URLSearchParams(window.location.search).get('character');
        const storedWebChar = (() => {
            try { return localStorage.getItem('sow_web_character') || ''; } catch (_) { return ''; }
        })();
        const knownNames = new Set((allCharacters || []).map(c => c.name));
        let targetChar = null;
        if (urlChar && knownNames.has(urlChar)) targetChar = urlChar;
        else if (storedWebChar && knownNames.has(storedWebChar)) targetChar = storedWebChar;
        else if (config.active_character && config.active_character !== "None" && knownNames.has(config.active_character)) targetChar = config.active_character;
        else if (allCharacters.length > 0) targetChar = allCharacters[0].name;
        if (targetChar && targetChar !== "None") {
            currentCharacter = targetChar;
            try { localStorage.setItem('sow_web_character', targetChar); } catch (_) {}
            currentChatId = config.chat_id || "default";
            // If we landed on a different character than the server's global,
            // ask the server for that character's own current chat so we never
            // render/generate in Kurisu's chat while looking at Millie.
            try {
                const sw = await authFetch('/api/character/switch', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ character: targetChar })
                });
                const swData = await sw.json().catch(() => ({}));
                if (swData.chat_id) currentChatId = swData.chat_id;
            } catch (_) {}
            if (targetChar !== config.active_character) await refreshUserIdentity();
            charNameElement.innerText = currentCharacter;
            charAvatarElement.src = withToken(`/api/avatar/${encodeURIComponent(currentCharacter)}`);
            renderCharacters();

            await Promise.all([loadHistory(true), loadChats(), loadVariables()]);

            loadAvatar(currentCharacter).catch(err => console.warn("Avatar load background warning:", err));

            if (ws && ws.readyState === WebSocket.OPEN) {
                statusTextElement.innerText = t("online");
                statusTextElement.className = "status-online";
            }
        } else {
            statusTextElement.innerText = t("selectCharacter");
            statusTextElement.className = "status-offline";
            charNameElement.innerText = t("selectCharacter");
            openDrawer('characters-drawer');
        }
    } catch (error) {
        console.error("Failed to initialize web client:", error);
        statusTextElement.innerText = t("offline");
        statusTextElement.className = "status-offline";
    }
}

let allCharacters = [];

async function loadCharacters() {
    try {
        const resp = await authFetch('/api/characters');
        const data = await resp.json();
        allCharacters = data.characters || [];
        renderCharacters();
    } catch (e) {
        console.error("Failed to load characters list", e);
    }
}

function renderCharacters(filter = "") {
    if (!characterGrid) return;
    characterGrid.innerHTML = "";
    const q = (filter || "").trim().toLowerCase();

    const list = allCharacters.filter(c =>
        !q || c.name.toLowerCase().includes(q) || (c.title || "").toLowerCase().includes(q)
    );

    if (!list.length) {
        characterGrid.innerHTML = `<div style="grid-column:1/-1;text-align:center;color:var(--text-dim);padding:30px 10px;">
            ${allCharacters.length ? "Nothing found for this search." : "No characters yet.<br>Add them in the desktop app first."}</div>`;
        return;
    }

    list.forEach(char => {
        const card = document.createElement('div');
        card.className = 'char-card' + (char.name === currentCharacter ? ' active-char' : '');
        card.innerHTML = `
            <div class="card-avatar-wrap">
                <img class="card-avatar" src="${withToken('/api/avatar/' + encodeURIComponent(char.name))}" alt="" loading="lazy">
                ${char.name === currentCharacter ? '<span class="card-active-badge">Active</span>' : ''}
            </div>
            <h3 class="card-name">${escapeHtml(char.name)}</h3>
            ${char.title ? `<div class="card-title">${escapeHtml(char.title)}</div>` : ''}
            <div class="card-meta">${char.chat_count} chat${char.chat_count === 1 ? '' : 's'}</div>
        `;
        card.onclick = async () => {
            if (char.name === currentCharacter && chatContainer.children.length > 0) {
                closeDrawers();
                return;
            }
            closeDrawers();
            statusTextElement.innerText = t("connecting");
            statusTextElement.className = "status-offline";

            try {
                const resp = await authFetch('/api/character/switch', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ character: char.name })
                });
                const switchData = await resp.json().catch(() => ({}));
                currentCharacter = char.name;
                try { localStorage.setItem('sow_web_character', char.name); } catch (_) {}
                try {
                    const u = new URL(window.location.href);
                    u.searchParams.set('character', char.name);
                    window.history.replaceState({}, '', u.toString());
                } catch (_) {}
                currentChatId = switchData.chat_id || "default";
                historyOffset = 0;
                hasMoreHistory = true;
                chatContainer.innerHTML = "";
                charNameElement.innerText = currentCharacter;
                charAvatarElement.src = withToken(`/api/avatar/${encodeURIComponent(currentCharacter)}`);

                renderCharacters();

                await refreshUserIdentity();
                await Promise.all([loadHistory(true), loadChats(), loadVariables()]);

                loadAvatar(currentCharacter).catch(err => console.warn("Avatar load background warning:", err));
                connectWebSocket();
                if (ws && ws.readyState === WebSocket.OPEN) {
                    statusTextElement.innerText = t("online");
                    statusTextElement.className = "status-online";
                }
                showToast(`Switched to ${currentCharacter}`);
            } catch (e) {
                console.error("Failed to switch character", e);
                statusTextElement.innerText = "Switch failed";
                statusTextElement.className = "status-offline";
            }
        };
        characterGrid.appendChild(card);
    });
}

const charSearch = document.getElementById('char-search');
if (charSearch) {
    charSearch.addEventListener('input', () => renderCharacters(charSearch.value));
}

async function loadChats() {
    if (!currentCharacter) return;
    try {
        const resp = await authFetch(`/api/chats/${encodeURIComponent(currentCharacter)}`);
        const data = await resp.json();
        chatsList.innerHTML = "";

        if (!data.chats.length) {
            chatsList.innerHTML = `<div style="text-align:center;color:var(--text-dim);padding:24px 8px;">No chats yet.</div>`;
            return;
        }

        data.chats.forEach(chat => {
            const item = document.createElement('div');
            item.className = 'chat-item' + (chat.is_current ? ' current' : '');
            item.innerHTML = `
                <div class="ci-top">
                    <span class="ci-name">${escapeHtml(chat.name)}</span>
                    ${chat.is_branch ? '<span class="ci-badge">branch</span>' : ''}
                </div>
                <div class="ci-actions">
                    <button type="button" class="ci-action" data-act="rename" title="${t("rename")}" aria-label="${t("rename")}">✎</button>
                    <button type="button" class="ci-action" data-act="delete" title="${t("delete")}" aria-label="${t("delete")}">×</button>
                </div>
                ${chat.last_message ? `<div class="ci-preview">${escapeHtml(chat.last_message)}</div>` : ''}
                <div class="ci-count">${chat.message_count} messages</div>
            `;
            item.querySelector('[data-act="rename"]').onclick = (e) => {
                e.stopPropagation();
                void renameChat(chat.id, chat.name);
            };
            item.querySelector('[data-act="delete"]').onclick = (e) => {
                e.stopPropagation();
                void deleteChat(chat.id, chat.name);
            };
            item.onclick = () => switchChat(chat.id);
            chatsList.appendChild(item);
        });
    } catch (e) {
        console.error("Failed to load chats", e);
    }
}

async function switchChat(chatId) {
    if (chatId === currentChatId && chatContainer.children.length > 0) { closeDrawers(); return; }
    closeDrawers();
    try {
        const resp = await authFetch('/api/chat/switch', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ character: currentCharacter, chat_id: chatId })
        });
        const switchData = await resp.json().catch(() => ({}));
        currentChatId = switchData.chat_id || chatId;
        historyOffset = 0;
        hasMoreHistory = true;
        chatContainer.innerHTML = "";
        await Promise.all([loadHistory(true), loadChats(), loadVariables()]);
        void refreshUserIdentity();
        showToast("Chat switched");
    } catch (e) {
        console.error("Failed to switch chat", e);
        showToast("Failed to switch chat");
    }
}

async function createChat() {
    if (!currentCharacter) { showToast(t("selectCharacter")); return; }
    const name = await showModal({ title: t("newChatTitle"), inputValue: t("newChat"), placeholder: t("newChatPlaceholder"), maxlength: 80 });
    if (name === null) return;
    try {
        const resp = await authFetch('/api/chats/create', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ character: currentCharacter, name: name.trim() })
        });
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok) throw new Error(data.error || 'create failed');
        currentChatId = data.chat_id || 'default';
        historyOffset = 0;
        hasMoreHistory = true;
        chatContainer.innerHTML = "";
        await Promise.all([loadHistory(true), loadChats(), loadVariables()]);
        closeDrawers();
        showToast(t("newChat"));
    } catch (e) {
        console.warn("[Chat] create failed:", e);
        showToast(t("chatCreateFailed"));
    }
}

async function renameChat(chatId, currentName) {
    if (!currentCharacter) return;
    const name = await showModal({ title: t("chatName"), inputValue: currentName || "", maxlength: 80 });
    if (name === null || !name.trim()) return;
    try {
        const resp = await authFetch('/api/chats/rename', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ character: currentCharacter, chat_id: chatId, name: name.trim() })
        });
        if (!resp.ok) throw new Error('rename failed');
        await loadChats();
    } catch (e) {
        console.warn("[Chat] rename failed:", e);
        showToast(t("chatRenameFailed"));
    }
}

async function deleteChat(chatId, name) {
    if (!currentCharacter) return;
    const ok = await showModal({ title: t("deleteChatConfirm").replace('{name}', name || ''), okLabel: t("delete"), danger: true });
    if (!ok) return;
    try {
        const resp = await authFetch('/api/chats/delete', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ character: currentCharacter, chat_id: chatId })
        });
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok) throw new Error(data.error || 'delete failed');
        currentChatId = data.chat_id || currentChatId;
        historyOffset = 0;
        hasMoreHistory = true;
        chatContainer.innerHTML = "";
        await Promise.all([loadHistory(true), loadChats(), loadVariables()]);
        closeDrawers();
    } catch (e) {
        console.warn("[Chat] delete failed:", e);
        showToast(t("chatDeleteFailed"));
    }
}

async function loadVariables() {
    if (!currentCharacter) return;
    try {
        const resp = await authFetch(`/api/variables/${encodeURIComponent(currentCharacter)}`);
        const data = await resp.json();
        variablesBar.innerHTML = "";

        if (!data.variables.length) {
            variablesBar.classList.add('hidden');
            return;
        }
        variablesBar.classList.remove('hidden');

        const ICONS = {
            heart: "❤️", shield: "🛡️", flask: "🧪", star: "⭐", coin: "🪙", coins: "🪙",
            sword: "⚔️", swords: "⚔️", bag: "🎒", flame: "🔥", moon: "🌙", sun: "☀️",
            skull: "💀", key: "🔑", 'key-round': "🔑", book: "📖", 'book-open': "📖",
            gift: "🎁", crown: "👑", gem: "💎", eye: "👁️", brain: "🧠", clock: "🕐",
            compass: "🧭", map: "📍", 'map-pin': "📍", leaf: "🍃", droplets: "💧",
            zap: "⚡", trophy: "🏆", anchor: "⚓", rocket: "🚀"
        };
        data.variables.forEach(v => {
            const chip = document.createElement('div');
            chip.className = 'var-chip';
            chip.id = `var-${v.id}`;
            const type = String(v.type || 'memo');
            const num = Number(v.value);
            const max = Number(v.max);
            let valueHtml;
            if ((type === 'int' || type === 'counter' || type === 'float') && max > 0 && Number.isFinite(num)) {
                const pct = Math.max(0, Math.min(100, (num / max) * 100));
                valueHtml = `<span class="var-value">${escapeHtml(String(v.value))}/${escapeHtml(String(v.max))}</span>` +
                    `<span class="var-bar"><span style="width:${pct}%"></span></span>`;
            } else if (type === 'bool') {
                valueHtml = `<span class="var-value">${v.value ? 'Yes' : 'No'}</span>`;
            } else if (type === 'list') {
                const count = Array.isArray(v.value) ? v.value.length : 0;
                valueHtml = `<span class="var-value">${count}</span>`;
            } else {
                const text = String(v.value ?? '');
                const short = text.length > 24 ? `${text.slice(0, 24)}…` : text;
                valueHtml = `<span class="var-value" title="${escapeHtml(text)}">${escapeHtml(short)}</span>`;
            }
            chip.innerHTML = `
                <span class="var-icon">${ICONS[v.icon] || escapeHtml(v.icon) || '•'}</span>
                <span class="var-name">${escapeHtml(v.name)}</span>
                ${valueHtml}
            `;
            variablesBar.appendChild(chip);
        });
    } catch (e) {
        console.error("Failed to load variables", e);
    }
}

function bumpVariableChips() {
    variablesBar.querySelectorAll('.var-chip').forEach(c => {
        c.classList.add('bumped');
        setTimeout(() => c.classList.remove('bumped'), 700);
    });
}

async function loadBackground(config) {
    const chatBackdrop = document.getElementById('chat-backdrop');
    const stageBackdrop = document.getElementById('stage-backdrop');

    document.body.style.backgroundImage = '';

    if (config?.has_chat_wallpaper) {
        if (chatBackdrop) {
            chatBackdrop.style.backgroundImage = `url('${withToken('/api/background')}')`;
            const op = config.chat_wallpaper_opacity !== undefined ? config.chat_wallpaper_opacity : 0.35;
            chatBackdrop.style.opacity = op.toString();
        }
    } else {
        if (chatBackdrop) chatBackdrop.style.backgroundImage = '';
    }

    if (config?.has_stage_background) {
        if (stageBackdrop) {
            stageBackdrop.style.backgroundImage = `url('${withToken('/api/stage_background')}')`;
            const op = config.stage_background_opacity !== undefined ? config.stage_background_opacity : 0.50;
            stageBackdrop.style.opacity = op.toString();
        }
    } else {
        if (stageBackdrop) stageBackdrop.style.backgroundImage = '';
    }
}

function setupIntersectionObserver() {
    chatContainer.addEventListener('scroll', async () => {
        if (chatContainer.scrollTop <= 50 && !isLoadingHistory && hasMoreHistory) {
            const oldScrollHeight = chatContainer.scrollHeight;
            await loadHistory(false);
            chatContainer.scrollTop = chatContainer.scrollHeight - oldScrollHeight;
        }

        const far = chatContainer.scrollHeight - chatContainer.scrollTop - chatContainer.clientHeight > 260;
        scrollBottomBtn.classList.toggle('hidden', !far);
    });
}

function formatTime(iso) {
    if (!iso) return "";
    try {
        const d = new Date(iso);
        if (isNaN(d)) return "";
        return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch (e) { return ""; }
}

async function loadHistory(isFirstLoad = false) {
    if (!currentCharacter || isLoadingHistory) return;
    if (!isFirstLoad && !hasMoreHistory) return;
    isLoadingHistory = true;
    try {
        const chatIdQuery = currentChatId ? `&chat_id=${encodeURIComponent(currentChatId)}` : '';
        const pageQuery = isFirstLoad
            ? `tail=1&limit=${HISTORY_LIMIT}`
            : `offset=${Math.max(0, historyOffset - HISTORY_LIMIT)}&limit=${HISTORY_LIMIT}`;
        const resp = await authFetch(
            `/api/history/${encodeURIComponent(currentCharacter)}?${pageQuery}${chatIdQuery}`
        );
        const data = await resp.json();
        if (data.history && data.history.length > 0) {
            const frag = document.createDocumentFragment();
            data.history.forEach(msg => {
                const el = createMessageElement(msg.text, msg.is_user ? 'user' : 'waifu', msg.id, msg);
                frag.appendChild(el);
            });
            if (isFirstLoad) {
                chatContainer.innerHTML = "";
                chatContainer.appendChild(frag);
                historyOffset = typeof data.start === 'number' ? data.start : 0;
                hasMoreHistory = data.has_more !== undefined ? !!data.has_more : historyOffset > 0;
                scrollToBottom(true);
                // Sync stage with the chat actually being viewed. avatar_config
                // reflects the desktop-global current_chat, so without this the
                // web stage keeps the initial neutral image after reloads.
                try {
                    const lastWithEmotion = [...data.history].reverse().find(m => !m.is_user && m.emotion);
                    if (lastWithEmotion && lastWithEmotion.emotion) {
                        handleAvatarEmotion(lastWithEmotion.emotion);
                    }
                } catch (_) {}
            } else {
                const prevHeight = chatContainer.scrollHeight;
                const prevTop = chatContainer.scrollTop;
                chatContainer.insertBefore(frag, chatContainer.firstChild);
                chatContainer.scrollTop = prevTop + (chatContainer.scrollHeight - prevHeight);
                historyOffset = typeof data.start === 'number'
                    ? data.start
                    : Math.max(0, historyOffset - data.history.length);
                hasMoreHistory = data.has_more !== undefined ? !!data.has_more : historyOffset > 0;
            }
        } else {
            hasMoreHistory = false;
            if (isFirstLoad) {
                historyOffset = 0;
                if (!chatContainer.children.length) {
                    chatContainer.innerHTML = `<div style="text-align:center;color:var(--text-dim);padding:36px 12px;">Start conversation with ${escapeHtml(currentCharacter)}!</div>`;
                }
            }
        }
    } catch (error) {
        console.error("Failed to load history:", error);
    }
    isLoadingHistory = false;
}

function connectWebSocket() {
    clearTimeout(wsReconnectTimer);

    if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
        return;
    }

    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const wsUrl = `${protocol}//${window.location.host}/ws?token=${encodeURIComponent(authToken)}`;
    if (ws) {
        ws.onopen = ws.onmessage = ws.onclose = ws.onerror = null;
        try { ws.close(); } catch (_) {}
    }
    const socket = new WebSocket(wsUrl);
    ws = socket;

    socket.onopen = () => {
        if (ws !== socket) return;
        console.log("WebSocket connected");
        wsReconnectDelay = 2000;
        if (currentCharacter && currentCharacter !== "None") {
            statusTextElement.innerText  = t("online");
            statusTextElement.className  = "status-online";
            void refreshUserIdentity();
            loadAvatar(currentCharacter).catch(err => console.warn("Avatar resync failed:", err));
            if (!isAssistantStreaming) {
                loadVariables().catch(() => {});
            }
            if (hasConnectedOnce && !isAssistantStreaming) {
                historyOffset = 0;
                hasMoreHistory = true;
                chatContainer.innerHTML = "";
                loadHistory(true);
            } else if (isAssistantStreaming) {
                pendingRegenReload = true;
            }
        } else {
            statusTextElement.innerText  = t("selectCharacter");
            statusTextElement.className  = "status-offline";
        }
        hasConnectedOnce = true;
    };

    socket.onmessage = (event) => {
        if (ws !== socket) return;
        try {
            const data = JSON.parse(event.data);
            switch (data.type) {
                case "chunk":            handleIncomingChunk(data.text); break;
                case "message_start":
                    showTypingIndicator();
                    isAssistantStreaming = true;
                    currentMessageId = data.id ? String(data.id) : Date.now().toString();
                    currentMessageDiv = null;
                    streamedThisTurn = false;
                    break;
                case "message_end":
                    hideTypingIndicator();
                    isAssistantStreaming = false;
                    if (data.emotion) {
                        if (data.id) setMessageEmotion(data.id, data.emotion);
                        handleAvatarEmotion(data.emotion);
                    }
                    if (data.id) updateVariantControls(data.id, data.variant_count, data.variant_index);
                    currentMessageId = null; currentMessageDiv = null;
                    playPop(false);
                    loadVariables();
                    loadChats();
                    bumpVariableChips();
                    if (pendingRegenReload) {
                        pendingRegenReload = false;
                        historyOffset = 0;
                        hasMoreHistory = true;
                        chatContainer.innerHTML = "";
                        loadHistory(true);
                    }
                    streamedThisTurn = false;
                    if (document.hidden) markUnread();
                    break;
                case "user_message":     {
                    onBroadcastUserMessage(data.text, data.raw_text);
                    break;
                }
                case "character_changed": location.reload(); break;
                case "persona_changed": refreshUserIdentity(); break;
                case "avatar_config_changed": {
                    if (data.character === currentCharacter) {
                        loadAvatar(currentCharacter).catch(err => console.warn("Avatar reload failed:", err));
                    }
                    break;
                }
                case "chat_switched": {
                    if (data.character === currentCharacter) {
                        historyOffset = 0; hasMoreHistory = true;
                        chatContainer.innerHTML = "";
                        loadHistory(true); loadChats(); loadVariables();
                    }
                    break;
                }
                case "message_deleted":  {
                    if (data.character && data.character !== currentCharacter) break;
                    const el = document.getElementById(`msg-${data.id}`);
                    if (el) el.remove();
                    break;
                }
                case "message_edited":   {
                    if (data.character && data.character !== currentCharacter) break;
                    const el = document.getElementById(`msg-${data.id}`);
                    if (el) {
                        el.dataset.rawText = data.text;
                        const c = el.querySelector('.msg-content');
                        if (c) c.innerHTML = formatMessageContent(data.text);
                        if (data.emotion) setMessageEmotion(data.id, data.emotion);
                    }
                    break;
                }
                case "message_variant_changed": {
                    if (data.character && data.character !== currentCharacter) break;
                    const el = document.getElementById(`msg-${data.id}`);
                    if (el) {
                        el.dataset.rawText = data.text;
                        const c = el.querySelector('.msg-content');
                        if (c) c.innerHTML = formatMessageContent(data.text);
                        if (data.emotion) {
                            setMessageEmotion(data.id, data.emotion);
                            handleAvatarEmotion(data.emotion);
                        }
                        const bar = el.querySelector('.variant-controls');
                        if (bar) {
                            bar.dataset.count = data.total;
                            bar.dataset.index = data.current - 1;
                            if (data.total > 1) bar.classList.add('has-variants');
                            const counter = bar.querySelector('.variant-counter');
                            if (counter) {
                                counter.textContent = `${data.current}/${data.total}`;
                                counter.title = `Response ${data.current} of ${data.total}`;
                            }
                        }
                    }
                    break;
                }
                case "regenerate_start": {
                    const el = document.getElementById(`msg-${data.id}`);
                    if (el) {
                        currentMessageDiv = el;
                        currentMessageId = data.id;
                        el.dataset.rawText = "";
                        const c = el.querySelector('.msg-content');
                        if (c) c.innerHTML = "";
                    }
                    showTypingIndicator();
                    pendingRegenReload = false;
                    break;
                }
                case "regenerate_chunk": {
                    const el = document.getElementById(`msg-${data.id}`);
                    if (!el) break;
                    hideTypingIndicator();
                    if (currentMessageDiv !== el) {
                        currentMessageDiv = el;
                        currentMessageId = data.id;
                    }
                    el.dataset.rawText = (el.dataset.rawText || "") + (data.text || "");
                    // Thin client: streaming text renders without local emotion
                    // guessing; the authoritative emotion arrives via
                    // message_end / emotion_changed / regenerate_end.
                    const parsed = extractThoughtsAndEmotion(el.dataset.rawText);
                    const c = el.querySelector('.msg-content');
                    if (c) c.innerHTML = formatMessageContent(parsed.cleanText);
                    scrollToBottom();
                    break;
                }
                case "regenerate_end": {
                    const el = document.getElementById(`msg-${data.id}`);
                    if (el) {
                        el.dataset.rawText = data.text;
                        const c = el.querySelector('.msg-content');
                        if (c) {
                            const parsedEnd = extractThoughtsAndEmotion(data.text || "");
                            c.innerHTML = formatMessageContent(parsedEnd.cleanText);
                        }
                        if (data.emotion) {
                            setMessageEmotion(data.id, data.emotion);
                            handleAvatarEmotion(data.emotion);
                        }
                        if (data.total) {
                            const bar = el.querySelector('.variant-controls');
                            if (bar) {
                                bar.dataset.count = data.total;
                                bar.dataset.index = (data.current || 1) - 1;
                                if (data.total > 1) bar.classList.add('has-variants');
                                const counter = bar.querySelector('.variant-counter');
                                if (counter) {
                                    counter.textContent = `${data.current}/${data.total}`;
                                    counter.title = `Response ${data.current} of ${data.total}`;
                                }
                            }
                        }
                    }
                    hideTypingIndicator();
                    currentMessageDiv = null;
                    currentMessageId = null;
                    pendingRegenReload = false;
                    playPop(false);
                    loadVariables();
                    loadChats();
                    bumpVariableChips();
                    break;
                }
                case "audio":            if (settings.tts) handleIncomingAudio(data.data); break;
                case "avatar_telemetry": handleAvatarTelemetry(data.volume); break;
                case "emotion_changed":
                    if (!data.character || data.character === currentCharacter) {
                        if (data.message_id) setMessageEmotion(data.message_id, data.emotion);
                        handleAvatarEmotion(data.emotion);
                    }
                    break;
            }
        } catch (e) {
            console.error("Failed to parse WebSocket message:", e);
        }
    };

    socket.onclose = () => {
        if (ws !== socket) return;
        console.log("WebSocket disconnected");
        statusTextElement.innerText = t("offline");
        statusTextElement.className = "status-offline";
        isAssistantStreaming = false;
        hideTypingIndicator();
        showToast(t("connectionLost"));
        scheduleReconnect();
    };
}

function scheduleReconnect() {
    clearTimeout(wsReconnectTimer);
    wsReconnectTimer = setTimeout(connectWebSocket, wsReconnectDelay);
    wsReconnectDelay = Math.min(wsReconnectDelay * 1.6, 15000);
}

let sttEchoTracker = null;

function appendUserMessage(text) {
    const el = createMessageElement(text, 'user', Date.now().toString(), { isNew: true });
    chatContainer.appendChild(el);
    scrollToBottom(true);
    hideTypingIndicator();
    playPop(true);
}

const localSentMessages = new Map();
function cleanOldLocalSentMessages() {
    const now = Date.now();
    for (const [txt, ts] of localSentMessages.entries()) {
        if (now - ts > 15000) localSentMessages.delete(txt);
    }
}

function onBroadcastUserMessage(text, rawText) {
    cleanOldLocalSentMessages();
    const sentKey = rawText || text;
    const sentTime = localSentMessages.get(sentKey);
    if (sentTime && Date.now() - sentTime < 15000) {
        localSentMessages.delete(sentKey);
        return;
    }
    const t = sttEchoTracker;
    if (t && (t.text === sentKey || t.text === text) && Date.now() - t.ts < 10000) {
        if (!t.rendered) {
            t.rendered = true;
            appendUserMessage(text);
        }
        return;
    }
    appendUserMessage(text);
}

function createEmotionBadge(emotion) {
    const raw = String(emotion).trim();
    const badge = document.createElement('span');
    badge.className = 'bubble-emotion-badge';
    badge.dataset.emotion = raw.toLowerCase();

    const text = document.createElement('span');
    text.className = 'bubble-emotion-label';
    text.textContent = emotionLabel(raw);

    badge.appendChild(text);
    return badge;
}

function setMessageEmotion(id, emotion) {
    const el = document.getElementById(`msg-${id}`);
    if (!el) return;
    const card = el.querySelector('.message-card');
    if (!card) return;
    let badge = card.querySelector('.bubble-emotion-badge');
    const normalized = String(emotion || '').trim().toLowerCase();
    if (normalized && normalized !== 'neutral') {
        if (!badge) {
            badge = createEmotionBadge(emotion);
            const spacer = card.querySelector('.bubble-header-spacer');
            if (spacer) spacer.parentElement.insertBefore(badge, spacer);
        } else {
            badge.dataset.emotion = normalized;
            const label = badge.querySelector('.bubble-emotion-label');
            if (label) label.textContent = emotionLabel(emotion);
        }
    } else if (badge) {
        badge.remove();
    }
}

function updateVariantControls(id, total, current) {
    const el = document.getElementById(`msg-${id}`);
    if (!el) return;
    const bar = el.querySelector('.variant-controls');
    if (!bar) return;
    const count = Math.max(1, Number(total) || 1);
    const index = Math.max(0, Number(current) || 0);
    bar.dataset.count = String(count);
    bar.dataset.index = String(index);
    bar.classList.toggle('hidden', count <= 1);
    const counter = bar.querySelector('.variant-counter');
    if (counter) counter.textContent = `${Math.min(index + 1, count)}/${count}`;
}

function handleIncomingChunk(text) {
    hideTypingIndicator();
    streamedThisTurn = true;
    if (!currentMessageDiv) {
        currentMessageDiv = currentMessageId
            ? document.getElementById(`msg-${currentMessageId}`)
            : null;
        if (currentMessageDiv) {
            // Regeneration reuses the existing bubble: start its text from scratch.
            currentMessageDiv.dataset.rawText = "";
            const existingCard = currentMessageDiv.querySelector('.message-card');
            if (existingCard) {
                const content = existingCard.querySelector('.msg-content');
                if (content) content.innerHTML = "";
                const thought = existingCard.querySelector('.thought-box');
                if (thought) thought.remove();
                const badge = existingCard.querySelector('.bubble-emotion-badge');
                if (badge) badge.remove();
            }
        } else {
            currentMessageDiv = createMessageElement("", 'waifu', currentMessageId);
            chatContainer.appendChild(currentMessageDiv);
        }
    }
    currentMessageDiv.dataset.rawText = (currentMessageDiv.dataset.rawText || "") + text;
    const raw = currentMessageDiv.dataset.rawText;
    // Thin client: strip thoughts for display, but do NOT guess emotion
    // locally. Server sends the authoritative emotion via message_end /
    // emotion_changed, which updates both badge and stage image.
    const { thought, cleanText } = extractThoughtsAndEmotion(raw);

    const card = currentMessageDiv.querySelector('.message-card');
    if (!card) return;

    let thoughtBox = card.querySelector('.thought-box');
    if (thought) {
        if (!thoughtBox) {
            thoughtBox = createThoughtBox(thought);
            const contentDiv = card.querySelector('.msg-content');
            card.insertBefore(thoughtBox, contentDiv);
        } else {
            const tc = thoughtBox.querySelector('.thought-content');
            if (tc) tc.innerHTML = formatMessageContent(thought);
        }
    } else if (thoughtBox) {
        thoughtBox.remove();
    }

    const contentDiv = card.querySelector('.msg-content');
    if (contentDiv) {
        contentDiv.innerHTML = formatMessageContent(cleanText);
    }
    scrollToBottom();
}

const USER_AVATAR_PLACEHOLDER = "data:image/svg+xml;utf8," + encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="60" height="60"><rect width="60" height="60" rx="30" fill="#1F2937"/><circle cx="30" cy="24" r="10" fill="#4B5563"/><path d="M12 52c2-10 9-14 18-14s16 4 18 14" fill="#4B5563"/></svg>`
);
function createThoughtBox(thoughtText) {
    const box = document.createElement('div');
    box.className = 'thought-box';
    const header = document.createElement('div');
    header.className = 'thought-header';
    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = 'thought-toggle-btn';
    toggleBtn.innerHTML = `
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="thought-brain-icon"><path d="M12 5a3 3 0 1 0-5.997.125 4 4 0 0 0-2.526 5.77 4 4 0 0 0 .556 6.588A4 4 0 1 0 12 18Z"/><path d="M12 5a3 3 0 1 1 5.997.125 4 4 0 0 1 2.526 5.77 4 4 0 0 1-.556 6.588A4 4 0 1 1 12 18Z"/><path d="M15 13a4.5 4.5 0 0 1-3-4 4.5 4.5 0 0 1-3 4"/><path d="M12 18v4"/><path d="M8 22h8"/></svg>
        <span class="thought-toggle-label">${t("hideThoughts")}</span>
    `;

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'thought-copy-btn';
    copyBtn.title = t("copyThoughts");
    copyBtn.innerHTML = `
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
        <span class="thought-copy-text">${t("copy")}</span>
    `;

    const content = document.createElement('div');
    content.className = 'thought-content';
    content.innerHTML = formatMessageContent(thoughtText);

    let isExpanded = true;
    toggleBtn.onclick = (e) => {
        e.stopPropagation();
        isExpanded = !isExpanded;
        content.classList.toggle('hidden', !isExpanded);
        const lbl = toggleBtn.querySelector('.thought-toggle-label');
        if (lbl) lbl.textContent = isExpanded ? t("hideThoughts") : t("showThoughts");
    };

    copyBtn.onclick = async (e) => {
        e.stopPropagation();
        try {
            await navigator.clipboard.writeText(content.innerText || thoughtText);
            const copyTxt = copyBtn.querySelector('.thought-copy-text');
            if (copyTxt) copyTxt.textContent = t("copied");
            setTimeout(() => {
                if (copyTxt) copyTxt.textContent = t("copy");
            }, 1800);
            showToast(t("copied"));
        } catch (_) {
            showToast(t("copyFailed"));
        }
    };

    header.appendChild(toggleBtn);
    header.appendChild(copyBtn);
    box.appendChild(header);
    box.appendChild(content);
    return box;
}

function createMessageElement(text, side, id, meta = {}) {
    const row = document.createElement('div');
    row.className = 'message-row';
    if (id) row.id = `msg-${id}`;
    row.dataset.rawText = text || "";
    row.dataset.side = side;

    const card = document.createElement('div');
    card.className = `message-card ${side === 'user' ? 'user-card' : 'waifu-card'}`;

    const header = document.createElement('div');
    header.className = 'bubble-header';

    const avatar = document.createElement('img');
    avatar.className = 'bubble-avatar';
    avatar.loading = 'lazy';
    if (side === 'waifu') {
        avatar.src = withToken('/api/avatar/' + encodeURIComponent(currentCharacter));
        avatar.alt = currentCharacter;
    } else {
        avatar.src = userAvatarUrl ? withToken(userAvatarUrl) : USER_AVATAR_PLACEHOLDER;
        avatar.onerror = () => {
            avatar.onerror = null;
            avatar.src = USER_AVATAR_PLACEHOLDER;
        };
        avatar.alt = userName;
    }
    header.appendChild(avatar);

    const authorSpan = document.createElement('span');
    authorSpan.className = 'bubble-author';
    const author = side === 'user' ? userName : (meta.author || currentCharacter);
    authorSpan.textContent = author;
    header.appendChild(authorSpan);

    const time = formatTime(meta.created_at) || (meta.isNew ? formatTime(new Date().toISOString()) : "");
    if (time) {
        const timeSpan = document.createElement('span');
        timeSpan.className = 'bubble-time';
        timeSpan.textContent = time;
        header.appendChild(timeSpan);
    }

    // Server emotion is the single source of truth; local tag parsing is
    // only for stripping thought blocks, never for the badge.
    const parsed = extractThoughtsAndEmotion(text || "");
    const emotion = meta.emotion || null;
    if (emotion && String(emotion).trim().toLowerCase() !== 'neutral') {
        header.appendChild(createEmotionBadge(emotion));
    }

    const spacer = document.createElement('div');
    spacer.className = 'bubble-header-spacer';
    header.appendChild(spacer);

    const copyBtn = document.createElement('button');
    copyBtn.className = 'bubble-header-btn';
    copyBtn.title = t("copy");
    copyBtn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`;
    copyBtn.onclick = async (e) => {
        e.stopPropagation();
        try {
            const raw = row.dataset.rawText || "";
            const { cleanText } = extractThoughtsAndEmotion(raw);
            await navigator.clipboard.writeText(resolveUserName(cleanText || raw));
            showToast(t("copied"));
        } catch (err) {
            showToast(t("copyFailed"));
        }
    };
    header.appendChild(copyBtn);

    card.appendChild(header);

    if (parsed.thought) {
        const thoughtBox = createThoughtBox(parsed.thought);
        card.appendChild(thoughtBox);
    }

    const contentDiv = document.createElement('div');
    contentDiv.className = 'msg-content';
    contentDiv.innerHTML = formatMessageContent(parsed.cleanText);
    card.appendChild(contentDiv);

    if (id) {
        const footer = document.createElement('div');
        footer.className = 'bubble-footer';

        if (side === 'waifu') {
            const vc = meta.variant_count || 1;
            const vi = meta.variant_index || 0;
            const varControls = document.createElement('div');
            varControls.className = 'variant-controls';
            varControls.dataset.count = vc;
            varControls.dataset.index = vi;
            if (vc <= 1) varControls.classList.add('hidden');

            const prevBtn = document.createElement('button');
            prevBtn.className = 'variant-btn';
            prevBtn.title = t("prevVariant");
            prevBtn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="15 18 9 12 15 6"/></svg>`;
            prevBtn.onclick = (e) => { e.stopPropagation(); switchVariant(id, -1); };

            const counter = document.createElement('span');
            counter.className = 'variant-counter';
            counter.textContent = `${vi + 1}/${vc}`;
            counter.title = t("responseOf", { current: vi + 1, total: vc });

            const nextBtn = document.createElement('button');
            nextBtn.className = 'variant-btn';
            nextBtn.title = t("nextVariant");
            nextBtn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 18 15 12 9 6"/></svg>`;
            nextBtn.onclick = (e) => { e.stopPropagation(); switchVariant(id, 1); };

            varControls.appendChild(prevBtn);
            varControls.appendChild(counter);
            varControls.appendChild(nextBtn);
            footer.appendChild(varControls);
        } else {
            const emptyLeft = document.createElement('div');
            footer.appendChild(emptyLeft);
        }

        const actions = document.createElement('div');
        actions.className = 'bubble-footer-actions';
        actions.style.display = 'flex';
        actions.style.alignItems = 'center';
        actions.style.gap = '4px';

        const editBtn = document.createElement('button');
        editBtn.className = 'bubble-header-btn';
        editBtn.title = t("edit");
        editBtn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>`;
        editBtn.onclick = () => enableEditMode(row, id);
        actions.appendChild(editBtn);

        if (side === 'waifu') {
            const regenBtn = document.createElement('button');
            regenBtn.className = 'bubble-header-btn';
            regenBtn.title = t("regenerate");
            regenBtn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/></svg>`;
            regenBtn.onclick = () => {
                showToast(t("regenerating"));
                pendingRegenReload = true;
                regenerateMessage(id);
            };
            actions.appendChild(regenBtn);
        }

        const delBtn = document.createElement('button');
        delBtn.className = 'bubble-header-btn';
        delBtn.title = t("delete");
        delBtn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>`;
        delBtn.onclick = () => deleteMessage(id);
        actions.appendChild(delBtn);

        footer.appendChild(actions);
        card.appendChild(footer);
    }

    row.appendChild(card);
    return row;
}

function enableEditMode(row, id) {
    const card = row.querySelector('.message-card');
    if (!card || card.querySelector('.edit-input')) return;
    const contentDiv = card.querySelector('.msg-content');
    const rawText = row.dataset.rawText || "";

    card.classList.add('editing');

    const input = document.createElement('textarea');
    input.className = 'edit-input';
    input.value = rawText;
    input.style.width = '100%';
    input.style.minHeight = '60px';
    input.style.background = 'rgba(0,0,0,0.5)';
    input.style.color = '#fff';
    input.style.border = '1px solid var(--accent, rgba(255,255,255,0.2))';
    input.style.borderRadius = '8px';
    input.style.padding = '8px 12px';
    input.style.fontSize = '14px';
    input.style.fontFamily = 'inherit';
    input.style.resize = 'none';
    input.style.overflow = 'hidden';
    input.style.marginBottom = '8px';
    input.style.boxSizing = 'border-box';

    const autoResize = () => {
        input.style.height = 'auto';
        input.style.height = Math.max(60, input.scrollHeight) + 'px';
    };
    input.addEventListener('input', autoResize);
    requestAnimationFrame(autoResize);

    const actions = document.createElement('div');
    actions.className = 'edit-actions';
    actions.style.display = 'flex';
    actions.style.gap = '8px';
    actions.style.justifyContent = 'flex-end';
    actions.style.marginBottom = '8px';

    const cancelEdit = () => {
        card.classList.remove('editing');
        input.remove();
        actions.remove();
        contentDiv.style.display = 'block';
    };

    const saveBtn = document.createElement('button');
    saveBtn.innerText = t("save");
    saveBtn.className = 'control-btn';
    saveBtn.style.padding = '4px 12px';
    saveBtn.style.borderRadius = '6px';
    saveBtn.style.background = 'var(--accent, #a855f7)';
    saveBtn.style.color = '#fff';
    saveBtn.style.cursor = 'pointer';
    saveBtn.onclick = async () => {
        const newText = input.value;
        const resp = await authFetch(`/api/messages/${id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ character: currentCharacter, chat_id: currentChatId, text: newText })
        });
        if (resp.ok) {
            cancelEdit();
            row.dataset.rawText = newText;
            const parsed = extractThoughtsAndEmotion(newText);
            let thoughtBox = card.querySelector('.thought-box');
            if (parsed.thought) {
                if (!thoughtBox) {
                    thoughtBox = createThoughtBox(parsed.thought);
                    card.insertBefore(thoughtBox, contentDiv);
                } else {
                    const tc = thoughtBox.querySelector('.thought-content');
                    if (tc) tc.innerHTML = formatMessageContent(parsed.thought);
                }
            } else if (thoughtBox) {
                thoughtBox.remove();
            }
            contentDiv.innerHTML = formatMessageContent(parsed.cleanText);
        } else {
            showToast(t("saveFailed"));
        }
    };

    const cancelBtn = document.createElement('button');
    cancelBtn.innerText = t("cancel");
    cancelBtn.className = 'control-btn';
    cancelBtn.style.padding = '4px 12px';
    cancelBtn.style.borderRadius = '6px';
    cancelBtn.style.background = 'rgba(255,255,255,0.1)';
    cancelBtn.style.color = '#fff';
    cancelBtn.style.cursor = 'pointer';
    cancelBtn.onclick = cancelEdit;

    actions.appendChild(cancelBtn);
    actions.appendChild(saveBtn);

    contentDiv.style.display = 'none';
    const footer = card.querySelector('.bubble-footer');
    if (footer) {
        card.insertBefore(input, footer);
        card.insertBefore(actions, footer);
    } else {
        card.appendChild(input);
        card.appendChild(actions);
    }
    input.focus();
}

async function deleteMessage(id) {
    const okDel = await showModal({ title: t("deletePrompt"), okLabel: t("delete"), danger: true });
    if (!okDel) return;
    const resp = await authFetch(`/api/messages/${id}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ character: currentCharacter, chat_id: currentChatId })
    });
    if (resp.ok) {
        const el = document.getElementById(`msg-${id}`);
        if (el) el.remove();
    }
}

async function regenerateMessage(id) {
    currentMessageId = String(id);
    currentMessageDiv = null;
    streamedThisTurn = false;
    pendingRegenReload = true;
    const targetId = String(id);
    setTimeout(() => {
        if (pendingRegenReload && !streamedThisTurn && !isAssistantStreaming && currentMessageId === targetId) {
            pendingRegenReload = false;
            showToast(t("regenerateFailed"));
        }
    }, 12000);
    await authFetch(`/api/messages/${id}/regenerate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ character: currentCharacter, chat_id: currentChatId })
    });
}

async function switchVariant(id, direction) {
    try {
        const resp = await authFetch(`/api/messages/${id}/variant`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ character: currentCharacter, chat_id: currentChatId, direction })
        });
        if (!resp.ok) {
            const err = await resp.json().catch(() => ({}));
            showToast(err.message || t("noMoreVariants"));
            return;
        }
        const data = await resp.json();
        const row = document.getElementById(`msg-${id}`);
        if (row && data.text !== undefined) {
            row.dataset.rawText = data.text;
            const card = row.querySelector('.message-card');
            if (card) {
                const parsed = extractThoughtsAndEmotion(data.text);
                let thoughtBox = card.querySelector('.thought-box');
                if (parsed.thought) {
                    if (!thoughtBox) {
                        thoughtBox = createThoughtBox(parsed.thought);
                        const cDiv = card.querySelector('.msg-content');
                        card.insertBefore(thoughtBox, cDiv);
                    } else {
                        const tc = thoughtBox.querySelector('.thought-content');
                        if (tc) tc.innerHTML = formatMessageContent(parsed.thought);
                    }
                } else if (thoughtBox) {
                    thoughtBox.remove();
                }
                const cDiv = card.querySelector('.msg-content');
                if (cDiv) cDiv.innerHTML = formatMessageContent(parsed.cleanText);

                const varControls = card.querySelector('.variant-controls');
                if (varControls && data.total) {
                    varControls.classList.toggle('hidden', data.total <= 1);
                    varControls.dataset.count = data.total;
                    varControls.dataset.index = (data.current || 1) - 1;
                    const counter = varControls.querySelector('.variant-counter');
                    if (counter) {
                        counter.textContent = `${data.current}/${data.total}`;
                        counter.title = t("responseOf", { current: data.current, total: data.total });
                    }
                }
            }
        }
    } catch (e) {
        console.error("switchVariant failed", e);
        showToast(t("variantSwitchFailed"));
    }
}

function showTypingIndicator() {
    // Fixed overlay inside #chat-column (CSS absolute): never reparent it —
    // moving it in/out of #chat-container used to shift scrollHeight mid-stream.
    typingIndicator.classList.remove('hidden');
    typingIndicator.classList.add('visible');
    scrollToBottom();
}

function hideTypingIndicator() {
    typingIndicator.classList.remove('visible');
    typingIndicator.classList.add('hidden');
}

let isSendingMessage = false;
function sendMessage() {
    if (isSendingMessage) return;
    const text = msgInput.value.trim();
    if (!text) return;

    if (!currentCharacter) { showToast(t("selectCharacter")); return; }
    if (isAssistantStreaming) { showToast(t("turnBusy")); return; }

    if (!ws || ws.readyState !== WebSocket.OPEN) {
        showToast("Connection lost — reconnecting…");
        msgInput.value = text;
        scheduleReconnect();
        return;
    }

    msgInput.value = "";
    msgInput.style.height = 'auto';
    sendBtn.classList.remove('active');

    isSendingMessage = true;
    setTimeout(() => { isSendingMessage = false; }, 350);

    localSentMessages.set(text, Date.now());
    ws.send(JSON.stringify({ type: "user_input", character: currentCharacter, chat_id: currentChatId, text }));

    appendUserMessage(text);
    showTypingIndicator();
}

function scrollToBottom(force = false) {
    if (force) {
        chatContainer.scrollTop = chatContainer.scrollHeight;
        scrollBottomBtn.classList.add('hidden');
        return;
    }
    const threshold = 150;
    const isNearBottom = (chatContainer.scrollHeight - chatContainer.scrollTop - chatContainer.clientHeight) < threshold;
    if (isNearBottom) {
        chatContainer.scrollTop = chatContainer.scrollHeight;
    }
}

scrollBottomBtn.onclick = () => scrollToBottom(true);

msgInput.addEventListener('input', function() {
    this.style.height = 'auto';
    this.style.height = Math.min(this.scrollHeight, 140) + 'px';
});

sendBtn.onclick           = sendMessage;
msgInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        sendMessage();
    }
});
msgInput.oninput          = (e) => { sendBtn.classList.toggle('active', e.target.value.trim().length > 0); };
if (stopBtn) stopBtn.onclick = async () => {
    await authFetch('/api/generation/stop', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ character: currentCharacter, chat_id: currentChatId })
    });
    hideTypingIndicator();
};

function handleIncomingAudio(b64Audio) {
    if (!settings.tts) return;
    audioQueue.push(b64Audio);
    if (!isPlayingAudio) playNextAudio();
}

function playNextAudio() {
    if (audioQueue.length === 0) { isPlayingAudio = false; return; }
    isPlayingAudio = true;
    const audio = new Audio("data:audio/wav;base64," + audioQueue.shift());
    audio.onended  = () => playNextAudio();
    audio.onerror  = () => playNextAudio();
    audio.play().catch(() => playNextAudio());
}

if (menuBtn) menuBtn.onclick = (e) => {
    e.stopPropagation();
    loadCharacters();
    openDrawer('characters-drawer');
};

document.getElementById('chats-btn').onclick = (e) => {
    e.stopPropagation();
    loadChats();
    openDrawer('chats-drawer');
};

document.getElementById('settings-btn').onclick = (e) => {
    e.stopPropagation();
    openDrawer('settings-drawer');
};

// Single show/hide control for the character stage (avatar + emotion images).
// Used by both the bottom "Stage" tab and the topbar toggle button. Unlike the
// old tab handler (show-only), this is a real toggle, and hiding sets
// stageUserHidden so incoming emotion updates don't force the stage back.
function toggleStage() {
    const sb = document.getElementById('avatar-container');
    if (!sb) return;
    const willShow = sb.classList.contains('hidden') || document.body.classList.contains('stage-collapsed');
    sb.classList.toggle('hidden', !willShow);
    document.body.classList.toggle('stage-collapsed', !willShow);
    stageUserHidden = !willShow;
    setActiveTab(willShow ? 'stage' : '');
    if (willShow) {
        if (threeRenderer && threeCamera && avatarCanvas) {
            const container = avatarCanvas.parentElement;
            if (container && container.clientWidth && container.clientHeight) {
                threeCamera.aspect = container.clientWidth / container.clientHeight;
                threeCamera.updateProjectionMatrix();
                threeRenderer.setSize(container.clientWidth, container.clientHeight);
            }
        }
    }
}

// Bottom tab bar (mobile-first nav). Reuses the same drawers / stage toggle.
const tabbarBtns = Array.from(document.querySelectorAll('#tabbar .tab-btn'));
const railBtnMap = {
    chats: 'chats-btn',
    characters: 'menu-btn',
    settings: 'settings-btn',
    stage: 'stage-toggle-btn',
};
function setActiveTab(name) {
    tabbarBtns.forEach((b) => b.classList.toggle('active', b.dataset.tab === name));
    document.querySelectorAll('.app-rail .rail-btn').forEach((b) => b.classList.remove('active'));
    const railId = railBtnMap[name];
    if (railId) {
        const el = document.getElementById(railId);
        if (el) el.classList.add('active');
    }
}
tabbarBtns.forEach((b) => {
    b.onclick = (e) => {
        e.stopPropagation();
        const k = b.dataset.tab;
        setActiveTab(k);
        if (k === 'chats') { loadChats(); openDrawer('chats-drawer'); }
        else if (k === 'characters') { loadCharacters(); openDrawer('characters-drawer'); }
        else if (k === 'settings') { openDrawer('settings-drawer'); }
        else if (k === 'stage') { toggleStage(); }
    };
});

// Phone default: chat first, stage hidden until the user opens it.
try {
    if (!localStorage.getItem('sow_web_settings') &&
        window.matchMedia && window.matchMedia('(max-width: 768px)').matches) {
        settings.stageCollapsed = true;
    }
} catch (_) {}

// Keep the keyboard from covering inputs inside bottom sheets.
if (window.visualViewport) {
    const vv = window.visualViewport;
    let vvTimer = null;
    vv.addEventListener('resize', () => {
        clearTimeout(vvTimer);
        vvTimer = setTimeout(() => {
            const ae = document.activeElement;
            if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA')) {
                try { ae.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (_) {}
            }
        }, 120);
    });
}

document.getElementById('topbar-identity').onclick = () => {
    loadChats();
    openDrawer('chats-drawer');
};

if (newChatBtn) {
    newChatBtn.onclick = (e) => {
        e.stopPropagation();
        void createChat();
    };
}

if (stageToggleBtn) {
    stageToggleBtn.onclick = () => {
        toggleStage();
    };
}

document.querySelectorAll('.accent-swatch').forEach(s => {
    s.addEventListener('click', () => {
        settings.accent = s.dataset.accent;
        saveSettings();
        applySettings();
    });
});
document.getElementById('accent-custom')?.addEventListener('input', (e) => {
    settings.accent = 'custom';
    settings.accentCustom = e.target.value;
    saveSettings();
    applySettings();
});
document.getElementById('font-scale').addEventListener('input', (e) => {
    settings.fontScale = parseInt(e.target.value, 10);
    saveSettings();
    applySettings();
});
document.getElementById('dim-range')?.addEventListener('input', (e) => {
    settings.dim = parseInt(e.target.value, 10);
    saveSettings();
    applySettings();
});
document.getElementById('chatwidth-range')?.addEventListener('input', (e) => {
    settings.chatWidth = parseInt(e.target.value, 10);
    saveSettings();
    applySettings();
});
document.getElementById('stageheight-range')?.addEventListener('input', (e) => {
    settings.stageHeight = parseInt(e.target.value, 10);
    saveSettings();
    applySettings();
});
document.getElementById('sound-toggle').addEventListener('change', (e) => {
    settings.sound = e.target.checked; saveSettings();
    if (settings.sound) playPop(false);
});
document.getElementById('tts-toggle').addEventListener('change', (e) => {
    settings.tts = e.target.checked; saveSettings();
    if (!settings.tts) { audioQueue = []; }
});
document.getElementById('avatars-toggle').addEventListener('change', (e) => {
    settings.avatars = e.target.checked; saveSettings(); applySettings();
});
document.getElementById('timestamps-toggle').addEventListener('change', (e) => {
    settings.timestamps = e.target.checked; saveSettings(); applySettings();
});
document.getElementById('motion-toggle')?.addEventListener('change', (e) => {
    settings.reduceMotion = e.target.checked; saveSettings(); applySettings();
});
document.getElementById('oled-toggle')?.addEventListener('change', (e) => {
    settings.oled = e.target.checked; saveSettings(); applySettings();
});
document.getElementById('collapse-stage-toggle')?.addEventListener('change', (e) => {
    settings.stageCollapsed = e.target.checked; saveSettings(); applySettings();
});
document.getElementById('lang-select')?.addEventListener('change', (e) => {
    settings.lang = e.target.value;
    saveSettings();
    applyTranslations();
});

document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { closeDrawers(); stagePanel?.classList.add('hidden'); }
    if ((e.ctrlKey || e.metaKey) && e.key === '/') {
        e.preventDefault();
        openDrawer('chats-drawer'); loadChats();
    }
});

function checkStylesheetHealth() {
    setTimeout(() => {
        let ok = true;
        try {
            const shell = document.querySelector('.app-shell');
            const topbar = document.querySelector('.topbar');
            const marker = getComputedStyle(document.documentElement).getPropertyValue('--rail-w').trim();
            ok = !!shell && !!topbar && marker.length > 0 &&
                 getComputedStyle(shell).display === 'flex' &&
                 getComputedStyle(topbar).display === 'flex';
        } catch (e) { ok = false; }

        if (!ok) {
            console.error('[SoW] Stylesheet did not apply — reloading with cache bust');
            if (!sessionStorage.getItem('sow_css_reload_done')) {
                sessionStorage.setItem('sow_css_reload_done', '1');
                const sep = location.search ? '&' : '?';
                location.replace(location.href.split('#')[0] + sep + '_css=' + Date.now());
            } else {
                showToast("Styles failed to load — refresh the page or check connection", 6000);
            }
        } else {
            sessionStorage.removeItem('sow_css_reload_done');
        }
    }, 900);
}

checkStylesheetHealth();
if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('/sw.js').catch((err) => {
            console.warn('[SoW] Service worker registration failed:', err);
        });
    });
}
init();
