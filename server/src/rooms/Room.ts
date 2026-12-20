export class Room {
    private readonly members = new Set<string>();

    constructor(public readonly id: string) {}

    addMember(clientId: string): void {
        this.members.add(clientId);
    }

    removeMember(clientId: string): void {
        this.members.delete(clientId);
    }

    hasMember(clientId: string): boolean {
        return this.members.has(clientId);
    }

    getMembers(): string[] {
        return [...this.members];
    }

    get memberCount(): number {
        return this.members.size;
    }

    get isEmpty(): boolean {
        return this.members.size === 0;
    }
}