const paths = {
    play: 'M6 4L20 12 6 20Z', pause: 'M6 5H10V19H6ZM14 5H18V19H14Z',
    stop: 'M6 6H18V18H6Z', skip:'M5 5L16 12 5 19ZM18 5V19',
    sound:'M3 9H7L12 5V19L7 15H3ZM16 8Q20 12 16 16M19 5Q26 12 19 19',
    people:'M15 20V18C15 13 3 13 3 18V20M12.5 7.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0M16 4Q22 7 16 11M18 15Q22 16 21 20',
    mic:'M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0ZM5 10v1a7 7 0 0 0 14 0v-1M12 18v4M9 22h6',
    search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0ZM16 16l5 5',
    queue:'M3 6H21M3 12H13M3 18H13M17 11l5 4-5 4z',
    chat:'M20 15a4 4 0 0 1-4 4H9l-5 3V8a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4ZM8 10H16M8 14H13',
    expand:'M4 9V4H9M15 4H20V9M20 15V20H15M9 20H4V15',
    shrink:'M9 4V9H4M15 4V9H20M20 15H15V20M9 20V15H4',
    plus:'M5 12H19M12 5V19', close:'M6 6L18 18M6 18L18 6',
    send:'M3 3L22 12 3 21 6 12ZM6 12H21', loading:'M21 12a9 9 0 1 1-9-9'
};
type Icon = keyof typeof paths;
export function icon(name: Icon) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns,'svg');
    svg.setAttribute('viewBox','0 0 24 24');
    svg.setAttribute('aria-hidden','true');
    svg.setAttribute('class',name);
    const path = document.createElementNS(ns,'path');
    path.setAttribute('d',paths[name]);
    svg.append(path);
    return svg;
}

export function paint(element: HTMLElement, id: string, title: string, coverUrl?: string | null) {
    const url = coverUrl && /^\/api\/covers\/[\w-]{11}$/.test(coverUrl) ? coverUrl : "";
    if (element.dataset.song === id && element.dataset.cover === url) return;
    element.replaceChildren();
    element.dataset.cover = url;
    element.dataset.song = id;
    const demo = !id || title === 'Night Tram';
    const hue = [...id].reduce((n,c) => (n * 31 + c.charCodeAt(0)) % 360, 9);
    element.classList.toggle('abstract', !demo);
    element.dataset.pattern = String(Math.floor(hue / 7) % 4);
    element.style.setProperty('--h',String(hue));
    const main = element.id === 'cover';
    if (main) document.body.style.setProperty('--h', String(demo ? 9 : hue));
    if (!url) return;
    const image = new Image();
    image.alt = "";
    image.decoding = "async";
    image.loading = main ? "eager" : "lazy";
    image.fetchPriority = main ? "high" : "low";
    image.onload = () => image.classList.add("loaded");
    image.onerror = () => image.remove();
    element.append(image);
    image.src = url;
}

export function initDesign() {
    document.querySelectorAll<HTMLElement>('[data-icon]').forEach(node => node.replaceWith(icon(node.dataset.icon as Icon)));
    const tabs = document.querySelectorAll<HTMLButtonElement>('[data-panel]');
    tabs.forEach(tab => tab.onclick = () => {
        tabs.forEach(other => {
            other.setAttribute('aria-pressed',String(tab === other));
            document.getElementById(other.dataset.panel!)!.hidden = tab !== other;
        });
        if (tab.dataset.panel === 'chat') {
            tab.classList.remove('unread');
            const log = document.getElementById('chat-messages')!;
            log.scrollTop = log.scrollHeight;
        }
    });
    const focus = document.querySelector<HTMLButtonElement>('#focus')!;
    function toggle() {
        const on = document.body.classList.toggle('focused');
        focus.setAttribute('aria-pressed',String(on));
        focus.title = on ? 'Show sidebar' : 'Focus on lyrics';
        focus.setAttribute('aria-label',focus.title);
        focus.replaceChildren(icon(on ? 'shrink' : 'expand'));
    }
    focus.onclick = toggle;
    document.addEventListener('keydown',e => {
        if (e.key === 'Escape' && document.body.classList.contains('focused')) toggle();
    });
    for (const [input, button] of [['message-input','send-button'],['room-input','join-room-button']]) {
        document.getElementById(input)!.onkeydown = event => {
            if (event.key === 'Enter' && !event.isComposing) document.getElementById(button)!.click();
        };
    }
}
