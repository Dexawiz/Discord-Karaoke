export function renderChatMessage(
    senderId: string,
    message: string
): void {
    const chat = document.getElementById("chat-messages");

    if (!chat) {
        return;
    }

    const element = document.createElement("p");

    element.textContent =
        `${senderId.slice(0, 8)}: ${message}`;

    chat.appendChild(element);
}

export function clearChat(): void {
    const chat = document.getElementById("chat-messages");

    if (chat) {
        chat.replaceChildren();
    }
}