import { randomBytes } from "node:crypto";
import { appendFileSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { checkConfig } from "./relay.js";

const path = new URL("../../.env.local",import.meta.url);
const env = parseEnv(readFileSync(path,"utf8"));
const key = env.KARAOKE_RELAY_KEY || randomBytes(32).toString("hex");
checkConfig(key,env.DEV_USER_ID || "");
if (!env.KARAOKE_RELAY_KEY) appendFileSync(path,"\nKARAOKE_RELAY_KEY="+key+"\n");
console.log("Private settings for Render. Do not share or commit.");
console.log("KARAOKE_LOCAL_BOT=true");
console.log("DEV_USER_ID="+env.DEV_USER_ID);
console.log("KARAOKE_RELAY_KEY="+key);
