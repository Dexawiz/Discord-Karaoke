export function renderChatMessage(
    username: string,
    message: string
): void {
    const chat = document.getElementById("chat-messages");

    if (!chat) {
        return;
    }

    const element = document.createElement("p");

    element.textContent =
        `${username}: ${message}`;

    chat.appendChild(element);
    if (chat.childElementCount > 200) chat.firstElementChild?.remove();
    chat.scrollTop = chat.scrollHeight;
    if (document.getElementById("chat")!.hidden || document.body.classList.contains("focused")) {
        document.querySelector('[data-panel="chat"]')!.classList.add("unread");
    }
}

export function clearChat(): void {
    const chat = document.getElementById("chat-messages");

    if (chat) {
        chat.replaceChildren();
    }
}
