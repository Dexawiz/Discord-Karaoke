export interface OnlineCountMessage {
    type: "ONLINE_COUNT";
    count: number;
}

export interface ChatMessage {
    type: "MESSAGE";
    senderId: string;
    message: string;
}

export interface ConnectMessage {
    type: "CONNECTED";
    clientId: string;
}

export type ServerMessage =
    | OnlineCountMessage
    | ChatMessage
    | ConnectMessage;


const message1: ServerMessage = {
    type: "ONLINE_COUNT",
    count: 3
};

const message2: ServerMessage = {
    type: "MESSAGE",
    senderId: "123",
    message: "Hello!"
};

function handleMessage(data: ServerMessage): void {
    if (data.type === "ONLINE_COUNT") {
        console.log(data.count);
    }

    if (data.type === "MESSAGE") {
        console.log(data.senderId);
        console.log(data.message);
    }
}

