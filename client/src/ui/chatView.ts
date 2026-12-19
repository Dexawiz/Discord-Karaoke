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
}

export function clearChat(): void {
    const chat = document.getElementById("chat-messages");

    if (chat) {
        chat.replaceChildren();
    }
}
