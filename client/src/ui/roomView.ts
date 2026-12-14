export function renderRoomState(
    roomId: string,
    members: string[]
): void {
    const roomElement =
        document.getElementById("current-room");

    const membersElement =
        document.getElementById("room-members");

    if (roomElement) {
        roomElement.textContent = `Room: ${roomId}`;
    }

    if (membersElement) {
        membersElement.textContent =
            `Room members: ${members.length}`;
    }
}

export function renderRoomLeft(): void {
    const roomElement =
        document.getElementById("current-room");

    const membersElement =
        document.getElementById("room-members");

    if (roomElement) {
        roomElement.textContent = "No room joined";
    }

    if (membersElement) {
        membersElement.textContent = "Room members: 0";
    }
}