import { Room } from "./Room.js";

export class RoomManager {
    private readonly rooms = new Map<string, Room>();

    private readonly clientRooms = new Map<string, string>();

    getRoom(roomId: string): Room | undefined {
        return this.rooms.get(roomId);
    }

    getClientRoom(clientId: string): Room | undefined {
        const roomId = this.clientRooms.get(clientId);

        if (roomId === undefined) {
            return undefined;
        }

        return this.rooms.get(roomId);
    }

    joinRoom(clientId: string, roomId: string): Room {
        const currentRoom = this.getClientRoom(clientId);

        if (currentRoom?.id === roomId) {
            return currentRoom;
        }

        this.leaveRoom(clientId);

        let room = this.rooms.get(roomId);

        if (!room) {
            room = new Room(roomId);
            this.rooms.set(roomId, room);
        }

        room.addMember(clientId);
        this.clientRooms.set(clientId, roomId);

        return room;
    }

    leaveRoom(clientId: string): Room | undefined {
        const room = this.getClientRoom(clientId);

        if (!room) {
            return undefined;
        }

        room.removeMember(clientId);
        this.clientRooms.delete(clientId);

        if (room.isEmpty) {
            this.rooms.delete(room.id);
        }

        return room;
    }

    get roomCount(): number {
        return this.rooms.size;
    }
}