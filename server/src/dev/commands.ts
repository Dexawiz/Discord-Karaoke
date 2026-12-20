import type { MusicAction, MusicState, QueueCommand, Song } from "@karaoke/shared";
import type { MusicService } from "../music/MusicService.js";

interface Controls {
    state(): MusicState | undefined;
    send(action: MusicAction | QueueCommand, id?: string): Promise<void>;
    scan(): Promise<number>;
}

export const help = "search <title or URL> | search local:<title> | search yt:<title> | list | play <n> | queue <n> | queue | remove <n> | now | lyrics on/off | pause | resume | skip | stop | rescan | leave";

function item<T>(list: T[], value: string): T {
    const index = Number(value) - 1;
    if (!/^[1-9]\d*$/.test(value) || !list[index]) throw new Error("Choose a number from the displayed list");
    return list[index];
}

function time(ms: number) {
    return Math.floor(ms / 60000) + ":" + String(Math.floor(ms / 1000) % 60).padStart(2, "0");
}

export function createCommands(service: Pick<MusicService, "search">, controls: Controls,
    print: (line: string) => void = console.log) {
    let results: Song[] = [];
    function showQueue() {
        const entries = controls.state()?.queue ?? [];
        if (!entries.length) print("Queue empty");
        entries.forEach((entry, i) => print(`${i+1}. ${entry.title} — ${entry.artist} · ${entry.addedBy}`));
    }
    return async (line: string): Promise<boolean> => {
        const [word, ...rest] = line.trim().split(/\s+/);
        const command = word.toLowerCase();
        const value = rest.join(" ");
        if (value && !["search", "play", "queue", "remove"].includes(command)) throw new Error(help);
        switch (command) {
            case "": break;
            case "help": print(help); break;
            case "exit":
            case "leave": return false;
            case "rescan":
                results = [];
                print("Local tracks: " + await controls.scan());
                break;
            case "search":
            case "list":
                results = [];
                results = await service.search(value);
                if (!results.length) print("No matches");
                results.forEach((song, i) => print(`${i+1}. ${song.title} — ${song.artist} (${song.provider}) [${time(song.durationMs)}]`));
                break;
            case "play":
                await controls.send("PLAY", item(results, value).id);
                break;
            case "queue":
                if (value) await controls.send({type:"QUEUE_ADD", songId:item(results, value).id});
                showQueue();
                break;
            case "remove": {
                const entry = item(controls.state()?.queue ?? [], value);
                await controls.send({type:"QUEUE_REMOVE", entryId:entry.entryId});
                showQueue();
                break;
            }
            case "now": {
                const state = controls.state();
                print(!state || state.status === "idle" ? "Idle" :
                    `${state.status}: ${state.title} · ${time(state.positionMs)} / ${time(state.durationMs)}`);
                break;
            }
            case "skip":
                if (!controls.state()?.queue?.length) throw new Error("Queue empty");
                await controls.send({type:"QUEUE_SKIP"});
                break;
            case "pause": await controls.send("PAUSE"); break;
            case "resume": await controls.send("RESUME"); break;
            case "stop": await controls.send("STOP"); break;
            default: throw new Error(help);
        }
        return true;
    };
}
